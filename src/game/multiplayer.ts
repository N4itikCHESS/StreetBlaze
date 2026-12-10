import './peerjs-bundle.js';
import { CODE_AL, SPOILERS, STRIPES, TAILLIGHTS, TRK_DATA } from './constants';
import { clamp } from './rules';

export interface PlayerNetInfo {
  n: string;
  c: number;
  k: number;
  sp?: number;
  tl?: number;
  st?: number;
}

export interface LobbyState {
  pl: number[];
  track: number;
  laps: number;
  inf: (PlayerNetInfo | null)[];
  specs?: number;
}

export interface RaceStartPacket {
  seed: number;
  track: number;
  laps: number;
  slots: number[];
  inf: (PlayerNetInfo | null)[];
  spectate?: boolean;
}

export interface NetCallbacks {
  getMyInf: () => PlayerNetInfo;
  getSaveTrack: () => number;
  getSaveLaps: () => number;
  onGo: (mode: string) => void;
  onSfx: (name: 'ok' | 'no') => void;
  onSilence: () => void;
  onStartRace: (pkt: RaceStartPacket) => void;
  onRemoteState: (slot: number, p: number, x: number, v: number) => void;
  onRemoteFinish: (slot: number, tm: number) => void;
  onDropRemote: (slot: number) => void;
  getCurrentMode: () => string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    Peer?: any;
    A6_PEER_CFG?: any;
    A6_MQ_CFG?: any;
  }
}

const PFX = 'a6x240-';
const MQ_BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export function cleanInf(x: any, d: PlayerNetInfo | null = null): PlayerNetInfo | null {
  if (!x || typeof x !== 'object') return d;
  const n =
    String(x.n || '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .trim()
      .slice(0, 8) || 'PLAYER';
  return {
    n,
    c: clamp(x.c | 0, 0, 7),
    k: clamp(x.k | 0, 0, 7),
    sp: clamp(x.sp | 0, 0, SPOILERS.length - 1),
    tl: clamp(x.tl | 0, 0, TAILLIGHTS.length - 1),
    st: clamp(x.st | 0, 0, STRIPES.length - 1),
  };
}

function peerOpts() {
  const q = new URLSearchParams(location.search);
  const o: any = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' },
        {
          urls: [
            'turn:openrelay.metered.ca:80',
            'turn:openrelay.metered.ca:443',
            'turn:openrelay.metered.ca:443?transport=tcp',
          ],
          username: 'openrelayproject',
          credential: 'openrelayproject',
        },
      ],
    },
  };
  if (q.get('ph')) {
    o.host = q.get('ph');
    o.port = +(q.get('pp') || 443);
    o.path = q.get('pa') || '/';
    o.secure = q.get('ps') !== '0';
  }
  return Object.assign(o, window.A6_PEER_CFG || {});
}

function mqBrokers(): string[] {
  return (window.A6_MQ_CFG && window.A6_MQ_CFG.brokers) || MQ_BROKERS;
}

function mqB(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}
function mqS(a: Uint8Array, i: number, j: number): string {
  return new TextDecoder().decode(a.subarray(i, j));
}
function mqStr(s: string): Uint8Array {
  const b = mqB(s);
  const o = new Uint8Array(b.length + 2);
  o[0] = b.length >> 8;
  o[1] = b.length & 255;
  o.set(b, 2);
  return o;
}
function mqPkt(h: number, parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let n = 0;
  for (const p of parts) n += p.length;
  const r: number[] = [];
  let x = n;
  do {
    let b = x & 127;
    x >>= 7;
    if (x) b |= 128;
    r.push(b);
  } while (x);
  const o = new Uint8Array(new ArrayBuffer(1 + r.length + n));
  o[0] = h;
  o.set(r, 1);
  let q = 1 + r.length;
  for (const p of parts) {
    o.set(p, q);
    q += p.length;
  }
  return o;
}

function MQLink(
  url: string,
  sub: string[],
  onmsg: (L: any, topic: string, str: string) => void,
  onready: (L: any) => void,
  onfail: (L: any) => void,
) {
  const L: any = { ws: null, ok: 0, dead: 0, t: 0, ct: 0 };
  let ws: WebSocket;
  let buf = new Uint8Array(0);
  let ready = 0;
  const kill = () => {
    L.dead = 1;
    clearInterval(L.t);
    clearTimeout(L.ct);
    try {
      ws.close();
    } catch {
      // ignore
    }
  };
  const fail = () => {
    if (L.dead) return;
    kill();
    onfail(L);
  };
  try {
    ws = new WebSocket(url, 'mqtt');
  } catch {
    L.dead = 1;
    setTimeout(() => onfail(L), 0);
    return L;
  }
  ws.binaryType = 'arraybuffer';
  L.ws = ws;
  L.ct = setTimeout(() => {
    if (!ready) fail();
  }, 6000);
  ws.onopen = () => {
    try {
      ws.send(
        mqPkt(0x10, [
          new Uint8Array([0, 4, 77, 81, 84, 84, 4, 2, 0, 30]),
          mqStr('a6' + Math.random().toString(36).slice(2, 10)),
        ]),
      );
    } catch {
      fail();
    }
  };
  ws.onerror = fail;
  ws.onclose = fail;
  ws.onmessage = (ev) => {
    const d = new Uint8Array(ev.data as ArrayBuffer);
    const nb = new Uint8Array(buf.length + d.length);
    nb.set(buf);
    nb.set(d, buf.length);
    buf = nb;
    while (buf.length >= 2) {
      let i = 1;
      let len = 0;
      let sh = 0;
      let b: number;
      do {
        if (i >= buf.length) return;
        b = buf[i++];
        len |= (b & 127) << sh;
        sh += 7;
      } while (b & 128 && sh < 28);
      if (buf.length < i + len) return;
      const h = buf[0];
      const ty = h >> 4;
      const body = buf.subarray(i, i + len);
      buf = buf.slice(i + len);
      if (ty === 2) {
        if (body[1] !== 0) {
          fail();
          return;
        }
        L.ok = 1;
        const parts: Uint8Array[] = [new Uint8Array([0, 1])];
        for (const t of sub) {
          parts.push(mqStr(t));
          parts.push(new Uint8Array([0]));
        }
        ws.send(mqPkt(0x82, parts));
        L.t = setInterval(() => {
          try {
            ws.send(new Uint8Array([0xc0, 0]));
          } catch {
            // ignore
          }
        }, 20000);
      } else if (ty === 9) {
        if (!ready) {
          ready = 1;
          clearTimeout(L.ct);
          onready(L);
        }
      } else if (ty === 3) {
        const qos = (h >> 1) & 3;
        const tl = (body[0] << 8) | body[1];
        const off = 2 + tl + (qos ? 2 : 0);
        onmsg(L, mqS(body, 2, 2 + tl), mqS(body, off, body.length));
      }
    }
  };
  L.pub = (topic: string, str: string) => {
    if (!L.dead && ws.readyState === 1) {
      try {
        ws.send(mqPkt(0x30, [mqStr(topic), mqB(str)]));
      } catch {
        // ignore
      }
    }
  };
  L.close = kill;
  return L;
}

function mqEmitter(o: any) {
  o.ev = {};
  o.ls = {};
  o.on = function (e: string, f: (a?: any) => void) {
    (this.ev[e] = this.ev[e] || []).push(f);
    return this;
  };
  o._emit = function (e: string, a?: any) {
    for (const f of this.ev[e] || []) {
      try {
        f(a);
      } catch {
        // ignore
      }
    }
  };
  o._thr = function (d: any) {
    if (d && d.t === 'S') {
      const n = Date.now();
      if (n - (this.ls[d.i] || 0) < 80) return 1;
      this.ls[d.i] = n;
    }
    return 0;
  };
  return o;
}

function mqHost(code: string, onConn: (c: any) => void, onAllFail?: () => void) {
  const base = 'a6x240/' + code;
  const H: any = { open: true, conns: new Map(), links: [], dead: 0 };
  let fails = 0;
  const urls = mqBrokers();
  H.timer = setInterval(() => {
    const now = Date.now();
    for (const c of [...H.conns.values()]) {
      if (now - c.rx > 9000) c._drop();
      else c._raw('p');
    }
  }, 2000);
  for (const u of urls) {
    H.links.push(
      MQLink(
        u,
        [base + '/h'],
        (L, _t, s) => {
          let m: any;
          try {
            m = JSON.parse(s);
          } catch {
            return;
          }
          if (!m || typeof m.c !== 'string' || m.c.length > 12) return;
          let c = H.conns.get(m.c);
          if (m.k === 'j') {
            if (!c) {
              c = mqEmitter({ open: true, link: L, rx: Date.now(), slot: null, spec: false, cid: m.c });
              c._raw = function (k: string, d?: any) {
                if (this.link) this.link.pub(base + '/c/' + this.cid, JSON.stringify({ k, d }));
              };
              c.send = function (d: any) {
                if (this._thr(d)) return;
                this._raw('d', d);
              };
              c.close = function () {
                this._raw('x');
                this._drop();
              };
              c._drop = function () {
                if (!this.open) return;
                this.open = false;
                H.conns.delete(this.cid);
                this._emit('close');
              };
              H.conns.set(m.c, c);
              onConn(c);
            }
            c.link = L;
            c.rx = Date.now();
            c._raw('a');
            return;
          }
          if (!c) return;
          c.rx = Date.now();
          c.link = L;
          if (m.k === 'd') c._emit('data', m.d);
          else if (m.k === 'x') c._drop();
        },
        () => {},
        () => {
          if (++fails >= urls.length && onAllFail) onAllFail();
        },
      ),
    );
  }
  H.destroy = () => {
    if (H.dead) return;
    H.dead = 1;
    clearInterval(H.timer);
    for (const c of [...H.conns.values()]) c._raw('x');
    for (const L of H.links) L.close();
    H.conns.clear();
  };
  return H;
}

function mqJoin(code: string, setup: (c: any) => void, onFail: (msg: string) => void) {
  const cid = Math.random().toString(36).slice(2, 8);
  const base = 'a6x240/' + code;
  const urls = mqBrokers();
  const J: any = { dead: 0, L: null, idx: 0, open: true };
  let acked = 0;
  let jt: any = 0;
  let jto: any = 0;
  const c = mqEmitter({ open: false, rx: Date.now(), slot: null });
  c._pub = function (k: string, d?: any) {
    if (J.L) J.L.pub(base + '/h', JSON.stringify({ c: cid, k, d }));
  };
  c.send = function (d: any) {
    if (this._thr(d)) return;
    this._pub('d', d);
  };
  c.close = function () {
    this._pub('x');
    this._drop();
  };
  c._drop = function () {
    if (!this.open) return;
    this.open = false;
    this._emit('close');
  };
  const next = () => {
    clearInterval(jt);
    clearTimeout(jto);
    if (J.dead || acked) return;
    if (J.idx >= urls.length) {
      onFail('HOST NOT FOUND');
      return;
    }
    const url = urls[J.idx++];
    J.L = MQLink(
      url,
      [base + '/c/' + cid],
      (_L, _t, s) => {
        let m: any;
        try {
          m = JSON.parse(s);
        } catch {
          return;
        }
        if (!m) return;
        c.rx = Date.now();
        if (m.k === 'a') {
          if (!acked) {
            acked = 1;
            clearInterval(jt);
            clearTimeout(jto);
            c.open = true;
            c._emit('open');
          }
        } else if (m.k === 'd') c._emit('data', m.d);
        else if (m.k === 'x') c._drop();
      },
      (L) => {
        const sj = () => {
          if (!acked && !J.dead && J.L === L) c._pub('j');
        };
        sj();
        jt = setInterval(sj, 1000);
        jto = setTimeout(() => {
          if (!acked && J.L === L) {
            L.close();
            next();
          }
        }, 5000);
      },
      (L) => {
        if (J.dead || J.L !== L) return;
        if (!acked) next();
        else c._drop();
      },
    );
  };
  setup(c);
  next();
  J.hb = setInterval(() => {
    if (!acked) return;
    c._pub('p');
    if (Date.now() - c.rx > 9000) c._drop();
  }, 2000);
  J.destroy = () => {
    if (J.dead) return;
    if (acked) c._pub('x');
    J.dead = 1;
    clearInterval(jt);
    clearTimeout(jto);
    clearInterval(J.hb);
    if (J.L) J.L.close();
  };
  return J;
}

function netErr(e: any): string {
  const t = e && e.type;
  return t === 'peer-unavailable'
    ? 'ROOM NOT FOUND'
    : t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed'
      ? 'NO SERVER'
      : t === 'browser-incompatible'
        ? 'NO WEBRTC'
        : t === 'webrtc'
          ? 'NET BLOCKED'
          : 'NET ERROR';
}

export class MultiplayerManager {
  public st = '';
  public host = 0;
  public peer: any = null;
  public mq: any = null;
  public conn: any = null;
  public inf: (PlayerNetInfo | null)[] = [null, null, null, null];
  public pl: ({ conn: any } | null)[] = [null, null, null, null];
  public specs: { conn: any; inf: PlayerNetInfo }[] = [];
  public slot = 0;
  public isSpectator = false;
  public code = '';
  public err = '';
  public ready = 0;
  public racing = 0;
  public to: any = 0;
  public lastRaceSeed = 0;
  public lastRaceSlots: number[] = [];
  public lob: LobbyState = { pl: [1, 0, 0, 0], track: 0, laps: 2, inf: [null, null, null, null], specs: 0 };

  private cb: NetCallbacks;

  constructor(cb: NetCallbacks) {
    this.cb = cb;
  }

  public reset(): void {
    clearTimeout(this.to);
    try {
      this.peer && this.peer.destroy();
    } catch {
      // ignore
    }
    try {
      this.mq && this.mq.destroy();
    } catch {
      // ignore
    }
    this.mq = null;
    this.peer = this.conn = null;
    this.pl = [null, null, null, null];
    this.inf = [null, null, null, null];
    this.specs = [];
    this.host = 0;
    this.ready = 0;
    this.racing = 0;
    this.isSpectator = false;
    this.code = '';
  }

  public send(m: any, except?: any): void {
    try {
      if (this.host) {
        for (let i = 1; i < 4; i++) {
          const p = this.pl[i];
          if (p && p.conn !== except && p.conn.open) p.conn.send(m);
        }
        for (const sp of this.specs) {
          if (sp.conn !== except && sp.conn.open) sp.conn.send(m);
        }
      } else if (this.conn && this.conn.open) {
        this.conn.send(m);
      }
    } catch {
      // ignore
    }
  }

  public leave(): void {
    this.reset();
    this.cb.onSilence();
    this.cb.onGo('main');
  }

  public fail(m: string): void {
    this.err = m;
    this.reset();
    this.cb.onSilence();
    this.cb.onGo('mp');
  }

  public toLobby(): void {
    if (this.host) {
      this.racing = 0;
      // Promote any waiting spectators into open player slots
      this.promoteSpectators();
      this.send({ t: 'B' });
      this.lobbyCast();
    }
    this.cb.onGo('lobby');
  }

  private promoteSpectators(): void {
    const remaining: { conn: any; inf: PlayerNetInfo }[] = [];
    for (const sp of this.specs) {
      let sl = -1;
      for (let i = 1; i < 4; i++) {
        if (!this.pl[i]) {
          sl = i;
          break;
        }
      }
      if (sl >= 0) {
        sp.conn.slot = sl;
        sp.conn.spec = false;
        this.pl[sl] = { conn: sp.conn };
        const f = { ...sp.inf };
        while (this.inf.some((q, j) => q && j !== sl && q.n === f.n)) {
          f.n = f.n.slice(0, 6) + (sl + 1);
        }
        this.inf[sl] = f;
        try {
          sp.conn.send({ t: 'W', slot: sl });
        } catch {
          // ignore
        }
      } else {
        remaining.push(sp);
      }
    }
    this.specs = remaining;
  }

  public hostGame(): void {
    this.reset();
    this.err = '';
    this.host = 1;
    this.slot = 0;
    this.st = 'CONNECTING..';
    this.inf = [this.cb.getMyInf(), null, null, null];
    this.lob = {
      pl: [1, 0, 0, 0],
      track: this.cb.getSaveTrack(),
      laps: this.cb.getSaveLaps(),
      inf: this.inf.slice(),
      specs: 0,
    };
    let tries = 0;
    let retry = 0;
    if (typeof window.Peer === 'undefined' || !window.RTCPeerConnection) {
      this.cb.onGo('lobby');
      this.mqOnlyHost();
      return;
    }
    const open = () => {
      const code = Array.from({ length: 4 }, () => CODE_AL[(Math.random() * CODE_AL.length) | 0]).join('');
      let p: any;
      try {
        p = new window.Peer(PFX + code, peerOpts());
      } catch {
        this.mqOnlyHost();
        return;
      }
      this.peer = p;
      p.on('open', () => {
        this.code = code;
        this.st = 'ROOM READY';
        if (!this.mq) this.mq = mqHost(code, (c) => this.hostConn(c));
      });
      p.on('connection', (c: any) => this.hostConn(c));
      p.on('disconnected', () => {
        if (this.peer === p && !p.destroyed) {
          try {
            p.reconnect();
          } catch {
            // ignore
          }
        }
      });
      p.on('error', (e: any) => {
        if (this.peer !== p) return;
        if (e.type === 'unavailable-id' && ++tries < 6) {
          try {
            p.destroy();
          } catch {
            // ignore
          }
          open();
        } else if (!this.code) {
          if (netErr(e) === 'NO SERVER' && ++retry < 3) {
            try {
              p.destroy();
            } catch {
              // ignore
            }
            this.st = 'RETRYING..';
            setTimeout(() => {
              if (this.host && !this.peer.open) open();
            }, 1500);
          } else {
            try {
              p.destroy();
            } catch {
              // ignore
            }
            this.mqOnlyHost();
          }
        }
      });
    };
    open();
    this.cb.onGo('lobby');
  }

  private mqOnlyHost(): void {
    if (this.mq || !this.host) return;
    clearTimeout(this.to);
    const code = Array.from({ length: 4 }, () => CODE_AL[(Math.random() * CODE_AL.length) | 0]).join('');
    this.mq = mqHost(
      code,
      (c) => this.hostConn(c),
      () => {
        if (this.peer === this.mq) this.fail('NO SERVER');
      },
    );
    this.peer = this.mq;
    this.code = code;
    this.st = 'ROOM READY';
  }

  private hostConn(c: any): void {
    c.on('data', (d: any) => this.hostData(c, d));
    c.on('close', () => this.hostDrop(c));
    c.on('error', () => this.hostDrop(c));
  }

  private hostData(c: any, d: any): void {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'H') {
      if (c.slot != null || c.spec) return;
      const f = cleanInf(d, { n: 'PLAYER', c: 1, k: 0 })!;
      let sl = -1;
      for (let i = 1; i < 4; i++) {
        if (!this.pl[i]) {
          sl = i;
          break;
        }
      }
      // Late join while race is running OR room full -> allow as Spectator!
      if (this.racing || sl < 0) {
        if (this.specs.length >= 6) {
          try {
            c.send({ t: 'X', r: 'ROOM FULL' });
          } catch {
            // ignore
          }
          setTimeout(() => {
            try {
              c.close();
            } catch {
              // ignore
            }
          }, 500);
          return;
        }
        c.spec = true;
        this.specs.push({ conn: c, inf: f });
        try {
          if (this.racing) {
            c.send({
              t: 'SP',
              seed: this.lastRaceSeed,
              track: this.lob.track,
              laps: this.lob.laps,
              slots: this.lastRaceSlots,
              inf: this.inf,
            });
          } else {
            c.send({ t: 'W', slot: -1, spec: 1 });
          }
        } catch {
          // ignore
        }
        this.lobbyCast();
        return;
      }
      c.slot = sl;
      this.pl[sl] = { conn: c };
      while (this.inf.some((q, j) => q && j !== sl && q.n === f.n)) {
        f.n = f.n.slice(0, 6) + (sl + 1);
      }
      this.inf[sl] = f;
      try {
        c.send({ t: 'W', slot: sl });
      } catch {
        // ignore
      }
      this.lobbyCast();
    } else if (c.slot != null && (d.t === 'S' || d.t === 'F')) {
      d.i = c.slot;
      this.applyMsg(d);
      this.send(d, c);
    }
  }

  private hostDrop(c: any): void {
    if (c.spec) {
      this.specs = this.specs.filter((s) => s.conn !== c);
      c.spec = false;
      this.lobbyCast();
      return;
    }
    const sl = c.slot;
    if (sl == null || !this.pl[sl] || this.pl[sl]!.conn !== c) return;
    this.pl[sl] = null;
    this.inf[sl] = null;
    c.slot = null;
    this.cb.onDropRemote(sl);
    this.lobbyCast();
  }

  public lobbyCast(): void {
    this.lob = {
      pl: [1, this.pl[1] ? 1 : 0, this.pl[2] ? 1 : 0, this.pl[3] ? 1 : 0],
      track: this.lob.track,
      laps: this.lob.laps,
      inf: this.inf.slice(),
      specs: this.specs.length,
    };
    this.send({
      t: 'L',
      pl: this.lob.pl,
      track: this.lob.track,
      laps: this.lob.laps,
      inf: this.lob.inf,
      specs: this.specs.length,
    });
  }

  public hostStart(isRematch = false): void {
    if (isRematch) {
      this.promoteSpectators();
      this.lobbyCast();
    }
    const slots = [0, 1, 2, 3].filter((i) => this.lob.pl[i]);
    if (slots.length < 2) {
      this.cb.onSfx('no');
      return;
    }
    const seed = (Math.random() * 1e9) | 0;
    this.racing = 1;
    this.lastRaceSeed = seed;
    this.lastRaceSlots = slots;
    this.cb.onSfx('ok');
    this.send({
      t: 'G',
      seed,
      track: this.lob.track,
      laps: this.lob.laps,
      slots,
      inf: this.inf,
    });
    this.cb.onStartRace({
      seed,
      track: this.lob.track,
      laps: this.lob.laps,
      slots,
      inf: this.inf.slice(),
    });
  }

  public joinGame(code: string): void {
    this.reset();
    this.err = '';
    this.cb.onGo('lobby');
    this.code = code;
    this.st = 'CONNECTING..';
    this.lob = { pl: [1, 0, 0, 0], track: 0, laps: 2, inf: [] };
    let retry = 0;
    if (typeof window.Peer === 'undefined' || !window.RTCPeerConnection) {
      this.joinMQ(code);
      return;
    }
    const toMQ = (p: any) => {
      try {
        p.destroy();
      } catch {
        // ignore
      }
      this.joinMQ(code);
    };
    const start = () => {
      let p: any;
      try {
        p = new window.Peer(undefined, peerOpts());
      } catch {
        this.joinMQ(code);
        return;
      }
      this.peer = p;
      clearTimeout(this.to);
      this.to = setTimeout(() => {
        if (!this.ready && this.peer === p) toMQ(p);
      }, 14000);
      p.on('open', () => {
        this.st = 'FINDING HOST';
        const c = p.connect(PFX + code, { serialization: 'json', reliable: true });
        this.conn = c;
        c.on('open', () => {
          this.st = 'LINKING...';
          try {
            const me = this.cb.getMyInf();
            c.send({ t: 'H', ...me });
          } catch {
            // ignore
          }
        });
        c.on('iceStateChanged', (st: string) => {
          if (st === 'failed' && !this.ready && this.peer === p) toMQ(p);
        });
        c.on('data', (d: any) => this.applyMsg(d));
        c.on('close', () => {
          setTimeout(() => {
            if (this.peer === p && !this.host) this.fail('HOST LEFT');
          }, 400);
        });
      });
      p.on('error', (e: any) => {
        if (this.peer !== p || this.ready) return;
        const m = netErr(e);
        if (m === 'NO SERVER' && ++retry < 3) {
          try {
            p.destroy();
          } catch {
            // ignore
          }
          this.st = 'RETRYING..';
          setTimeout(() => {
            if (this.peer === p && !this.ready) start();
          }, 1500);
        } else {
          toMQ(p);
        }
      });
    };
    start();
  }

  private joinMQ(code: string): void {
    this.st = 'CONNECTING..';
    clearTimeout(this.to);
    const J = mqJoin(
      code,
      (c) => {
        this.conn = c;
        c.on('open', () => {
          this.st = 'LINKING...';
          try {
            c.send({ t: 'H', ...this.cb.getMyInf() });
          } catch {
            // ignore
          }
        });
        c.on('data', (d: any) => this.applyMsg(d));
        c.on('close', () => {
          setTimeout(() => {
            if (this.peer === J && !this.host) this.fail('HOST LEFT');
          }, 400);
        });
      },
      (m) => {
        if (this.peer === J) this.fail(m);
      },
    );
    this.peer = J;
    this.to = setTimeout(() => {
      if (!this.ready && this.peer === J) this.fail('HOST NOT FOUND');
    }, 20000);
  }

  public applyMsg(d: any): void {
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'W':
        if (d.spec || d.slot < 0) {
          this.isSpectator = true;
          this.slot = -1;
        } else {
          this.isSpectator = false;
          this.slot = clamp(d.slot | 0, 1, 3);
        }
        this.ready = 1;
        clearTimeout(this.to);
        break;
      case 'X':
        this.fail(String(d.r || 'REFUSED').slice(0, 16).toUpperCase());
        break;
      case 'L':
        if (Array.isArray(d.pl)) {
          this.lob = {
            pl: d.pl.slice(0, 4).map((v: any) => (v ? 1 : 0)),
            track: clamp(d.track | 0, 0, TRK_DATA.length - 1),
            laps: clamp(d.laps | 0, 1, 3),
            inf: Array.isArray(d.inf) ? d.inf.slice(0, 4).map((x: any) => cleanInf(x)) : [],
            specs: Number(d.specs) | 0,
          };
          for (let i = 0; i < 4; i++) {
            if (!this.lob.pl[i] && i !== this.slot) this.cb.onDropRemote(i);
          }
        }
        break;
      case 'G':
        if (!this.host && this.ready && Array.isArray(d.slots)) {
          const slots = d.slots.map((v: any) => v | 0);
          const inf = Array.isArray(d.inf) ? d.inf.slice(0, 4).map((x: any) => cleanInf(x)) : [];
          const spectate = this.isSpectator || !slots.includes(this.slot);
          this.cb.onStartRace({
            seed: d.seed,
            track: clamp(d.track | 0, 0, TRK_DATA.length - 1),
            laps: clamp(d.laps | 0, 1, 3),
            slots,
            inf,
            spectate,
          });
        }
        break;
      case 'SP':
        if (!this.host && Array.isArray(d.slots)) {
          this.isSpectator = true;
          this.slot = -1;
          this.ready = 1;
          clearTimeout(this.to);
          const slots = d.slots.map((v: any) => v | 0);
          const inf = Array.isArray(d.inf) ? d.inf.slice(0, 4).map((x: any) => cleanInf(x)) : [];
          this.cb.onStartRace({
            seed: d.seed,
            track: clamp(d.track | 0, 0, TRK_DATA.length - 1),
            laps: clamp(d.laps | 0, 1, 3),
            slots,
            inf,
            spectate: true,
          });
        }
        break;
      case 'S':
        if (Number.isFinite(d.p) && Number.isFinite(d.x) && Number.isFinite(d.v)) {
          this.cb.onRemoteState(d.i | 0, +d.p, clamp(+d.x, -2, 2), clamp(+d.v, 0, 200));
        }
        break;
      case 'F':
        if (Number.isFinite(d.tm)) {
          this.cb.onRemoteFinish(d.i | 0, +d.tm);
        }
        break;
      case 'B':
        if (!this.host) {
          this.racing = 0;
          const m = this.cb.getCurrentMode();
          if (m === 'race' || m === 'result') {
            this.cb.onSilence();
            this.cb.onGo('lobby');
          }
        }
        break;
    }
  }
}
