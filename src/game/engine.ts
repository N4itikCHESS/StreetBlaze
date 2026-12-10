import { ASSETS, FONT_MAP } from './assets';
import { SoundEngine, type SfxName } from './audio';
import {
  CAREER_EVENTS,
  CAR_SPOILER_NAMES,
  CAR_STRIPE_NAMES,
  CARS,
  CARW,
  CK,
  CODE_AL,
  DIFFK,
  DIFFS,
  GRID,
  H,
  HOR,
  HWB,
  LANES,
  NAME_AL,
  PCN,
  PCOL,
  PY,
  RACE_CONDITIONS,
  RACE_MODES,
  SPOILERS,
  STEP,
  STRIPE,
  STRIPES,
  TAILLIGHTS,
  TRK_DATA,
  UPMAX,
  UPN,
  VS,
  W,
  ZK,
  ZMAX,
  ZP,
  type CarSpec,
  type RaceModeId,
  type TimeOfDayId,
  type TrackSpec,
  type WeatherId,
} from './constants';
import {
  MultiplayerManager,
  type PlayerNetInfo,
  type RaceStartPacket,
} from './multiplayer';
import {
  claimDailyReward,
  clamp,
  computeDrivingModifiers,
  computeRaceRewards,
  computeTiltSteer,
  createDefaultSave,
  evaluateKnockoutLap,
  getCarBodyColor,
  getCarCosmetics,
  getCareerUnlockStatus,
  getDailyRewardStatus,
  getMpCarCosmetics,
  getRaceConditionByIndex,
  getRaceConditionIndex,
  lerp,
  normalizeSave,
  recordGhostSample,
  sampleGhostFrame,
  starsForRank,
  updateBestRecords,
  type GhostSample,
  type SaveData,
} from './rules';
import {
  buildWorldSprites,
  carSprite,
  mip,
  mix,
  mk,
  OBJW,
  type MippedCanvas,
} from './sprites';

const SAVE_KEY = 'asphalt6_240x320_v1';
const GFXN = ['AUTO', 'HIGH', 'MED', 'LOW'];

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function mulberry(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

function fmt(t: number): string {
  t = Math.max(0, t);
  const m = (t / 60) | 0;
  const s = t % 60 | 0;
  const c = (t * 100) % 100 | 0;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + (c < 10 ? '0' : '') + c;
}

function fmtS(t: number): string {
  t = Math.max(0, t);
  const m = (t / 60) | 0;
  const s = t % 60 | 0;
  const c = (t * 100) % 100 | 0;
  return m + ':' + (s < 10 ? '0' : '') + s + '.' + (c < 10 ? '0' : '') + c;
}

function wrapRel(a: number, b: number, L: number): number {
  return ((((a - b) % L) + L + L / 2) % L) - L / 2;
}

interface RowCols {
  g: [string, string];
  rd: [string, string];
  ru: [string, string];
  ln: string;
}

interface BuiltTrack extends TrackSpec {
  curve: Float32Array;
  objects: { p: number; x: number; t: string }[];
  colsDay: RowCols[];
  colsNight: RowCols[];
  colsRainDay: RowCols[];
  colsRainNight: RowCols[];
  skyC: string;
  skyNight: string;
}

interface TrafficCar {
  pos: number;
  p0: number;
  x: number;
  tx: number;
  v: number;
  img: MippedCanvas;
  bc: string;
  rp: number;
  nm: number;
  tr: 1;
  kind: 'civilian' | 'police' | 'ambulance';
  chasing?: boolean;
  chaseTime?: number;
  escaped?: boolean;
  ambActive?: boolean;
  ambYielded?: boolean;
  sirenT?: number;
}

interface RivalCar {
  remote?: number;
  slot?: number;
  pos: number;
  tp?: number;
  x: number;
  tx: number;
  v: number;
  skill?: number;
  name: string;
  img: MippedCanvas;
  bc: string;
  fin: number;
  ft?: number;
  rp: number;
  nm: number;
  col: string;
  eliminated?: boolean;
}

interface PlayerCar {
  pos: number;
  x: number;
  v: number;
  st: number;
  nit: number;
  nOn: number;
  hit: number;
  drift: boolean;
  lapDone: number;
  img: MippedCanvas;
  tlColor: string;
}

interface RaceState {
  T: BuiltTrack;
  trackIdx: number;
  myName: string;
  myC: number;
  L: number;
  laps: number;
  total: number;
  state: 'count' | 'go' | 'finish' | 'done';
  cd: number;
  t: number;
  tm: number;
  gt: number;
  bgH: number;
  bgX: number;
  mp: boolean;
  ns: number;
  qt: number;
  maxV: number;
  car: CarSpec;
  carIdx: number;
  rank_live: number;
  rank: number;
  near: number;
  crashes: number;
  drift: number;
  escapedPolice: number;
  yieldedAmbulance: number;
  finishT: number;
  shake: number;
  flash: number;
  lastCd: number;
  p: PlayerCar;
  traffic: TrafficCar[];
  rivals: RivalCar[];
  obs: (TrafficCar | RivalCar)[];
  dyn: (TrafficCar | RivalCar | PlayerCar)[];
  // Extended features
  mode: RaceModeId;
  weather: WeatherId;
  isNight: boolean;
  isCareer: boolean;
  careerEventIdx: number;
  dnf: boolean;
  dnfReason: string;
  // Lap tracking
  lapStartTm: number;
  bestLap: number | null;
  lastLapTm: number | null;
  // Ghost car (Time Trial)
  ghostPlayback: GhostSample[] | null;
  ghostRec: GhostSample[];
  ghostImg: MippedCanvas | null;
  ghostPos: number;
  ghostX: number;
  ghostActive: boolean;
  // Checkpoint timer
  cpTimer: number;
  nextCpPos: number;
  cpInterval: number;
  checkpointsHit: number;
  // Knockout
  koLapChecked: number;
  // Emergency traffic timers
  ambCooldown: number;
  ambWarnT: number;
  ambWarnLane: number;
  policeActive: boolean;
  noBrakeWarnT: number;
  // Spectator mode (MP)
  spectating: boolean;
  specTargetIdx: number;
  // Results snapshot
  time: number;
  cash: number;
  modeBonus: number;
  starBonus: number;
  earnedStars: number;
  newBest: boolean;
  newBestLap: boolean;
}

interface HitRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  fn: (x: number, y: number) => void;
}

interface MenuItem {
  t: string | (() => string);
  v?: number;
  a: (dir: number) => void;
}

export interface EngineMountOpts {
  canvas: HTMLCanvasElement;
  appEl: HTMLElement;
  onUiSync?: (ui: {
    mode: string;
    inMp: boolean;
    leftHand: boolean;
    padVis: boolean;
    tiltOn: boolean;
  }) => void;
}

interface HelpRow {
  badge: string;
  col: string;
  title: string;
  sub: string;
}

const HELP_PAGES: { heading: string; rows: HelpRow[] }[] = [
  {
    heading: 'CONTROLS',
    rows: [
      { badge: '< > / 4 6', col: '#ffe040', title: 'STEER', sub: 'AUTO GAS ALWAYS ON' },
      { badge: 'DN / 8', col: '#ff6060', title: 'BRAKE', sub: 'SHARP TURNS & DRIFT' },
      { badge: 'SPC / 5', col: '#40e0ff', title: 'NITRO', sub: 'FILL BY NEAR MISS' },
      { badge: 'P / ESC', col: '#60ff80', title: 'PAUSE', sub: 'M: MUTE  0: BACK' },
    ],
  },
  {
    heading: 'RACE MODES',
    rows: [
      { badge: 'CAREER', col: '#ffe040', title: '20 LEVELS', sub: 'WIN STARS TO UNLOCK' },
      { badge: 'TRIAL', col: '#40f0ff', title: 'GHOST RUN', sub: 'BEAT YOUR OWN GHOST' },
      { badge: 'KNOCKOUT', col: '#ff5858', title: 'LAST OUT', sub: 'SURVIVE EVERY LAP' },
      { badge: 'NO BRAKE', col: '#ff9838', title: '+35% CASH', sub: 'CHECKPOINT & STORM' },
    ],
  },
  {
    heading: 'PRO TIPS',
    rows: [
      { badge: 'MP FREE', col: '#60ff80', title: 'ALL STYLES', sub: 'WINGS & PAINT FREE' },
      { badge: 'WEATHER', col: '#40c8ff', title: 'RAIN GRIP', sub: 'DAY NIGHT & RAIN' },
      { badge: 'SIRENS', col: '#ff5858', title: 'DODGE!', sub: 'POLICE & AMBULANCE' },
      { badge: 'KEYPAD', col: '#ffe040', title: '240X360', sub: 'PAD, TILT & VIBRATE' },
    ],
  },
];

export class AsphaltEngine {
  private cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private appEl: HTMLElement;
  private onUiSync?: EngineMountOpts['onUiSync'];

  public save: SaveData;
  public sound = new SoundEngine();
  public NET: MultiplayerManager;

  public S: {
    mode: string;
    t: number;
    sel: number;
    confirm: number;
    hp: number;
    gi?: number;
    gf: number;
    us: number;
    cosRow: number;
    cosTab: number;
    cosIdx: number;
    optScroll: number;
    trackFocus: number;
    careerIdx: number;
    jp: number;
    jc: string[];
    nm: string[];
    dailyClaimedFlash: number;
    boardFrom?: string;
    cosFrom?: string;
  };

  public R: RaceState | null = null;
  private demo = { pos: 3, x: 0, bg: 0 };
  private IMG: { bg: HTMLImageElement[]; font: HTMLImageElement | null; icon: HTMLImageElement | null } = {
    bg: [],
    font: null,
    icon: null,
  };
  private SPR: Record<string, HTMLCanvasElement> = {};
  private tracks: (BuiltTrack | null)[] = TRK_DATA.map(() => null);
  private fontCache: Record<string, HTMLCanvasElement> = {};
  private tcache = new Map<string, HTMLCanvasElement>();
  private titleLogoCanvas: HTMLCanvasElement | null = null;

  private QSTEP = 2;
  private FDT = 1 / 60;
  private xs = new Float32Array(H + 2);
  private SP: { z: number; x: number; t: string; o?: TrafficCar | RivalCar; ghost?: boolean }[] = [];
  private PT: { x: number; y: number; vx: number; vy: number; life: number; col: string }[] = [];
  private RAIN: { x: number; y: number; l: number; s: number }[] = [];
  private STARS: { x: number; y: number; b: number }[] = [];
  private MSGS: { t: string; col: string; life: number }[] = [];

  public held: Record<string, number> = { l: 0, r: 0, n: 0, b: 0 };
  public tHeld: Record<string, number> = { l: 0, r: 0, n: 0, b: 0 };
  private padH: Record<string, number> = { l: 0, r: 0, n: 0, b: 0 };
  private padPtr = new Map<number, string | null>();
  private ptrs = new Map<number, [number, number]>();
  private padEls: Record<string, HTMLElement> = {};
  private hits: HitRegion[] = [];
  private touchSeen = false;
  private padVis = false;
  private lastPad = -1;
  private lastLeftHand = -1;
  private netUp = navigator.onLine !== false;

  // Tilt steering state
  private tiltSteer = 0;

  // Loop & cleanup
  private rafId = 0;
  private lastTs = 0;
  private pSum = 0;
  private pN = 0;
  private destroyed = false;
  private cleanups: (() => void)[] = [];
  private lastSyncedUiKey = '';

  constructor(opts: EngineMountOpts) {
    this.cv = opts.canvas;
    this.ctx = this.cv.getContext('2d', { alpha: false })!;
    this.ctx.imageSmoothingEnabled = false;
    this.appEl = opts.appEl;
    this.onUiSync = opts.onUiSync;

    let loaded: unknown = null;
    try {
      loaded = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    } catch {
      loaded = null;
    }
    this.save = normalizeSave(loaded);
    this.sound.sfxEnabled = !!this.save.opt.sfx;
    this.sound.musEnabled = !!this.save.opt.mus;
    this.sound.vibEnabled = !!this.save.opt.vib;
    this.applyGfx();

    this.S = {
      mode: 'title',
      t: 0,
      sel: 0,
      confirm: 0,
      hp: 0,
      gf: 0,
      us: 0,
      cosRow: 0,
      cosTab: 0,
      cosIdx: 0,
      optScroll: 0,
      trackFocus: 0,
      careerIdx: 0,
      jp: 0,
      jc: ['A', 'A', 'A', 'A'],
      nm: this.save.name.padEnd(8).split(''),
      dailyClaimedFlash: 0,
    };

    // Pre-generate deterministic stars & rain streaks
    const rr = mulberry(1337);
    for (let i = 0; i < 42; i++) {
      this.STARS.push({ x: rr() * W, y: 4 + rr() * (HOR - 18), b: rr() });
    }
    for (let i = 0; i < 46; i++) {
      this.RAIN.push({ x: rr() * W, y: rr() * H, l: 8 + rr() * 10, s: 220 + rr() * 140 });
    }

    this.NET = new MultiplayerManager({
      getMyInf: () => {
        const cos = getMpCarCosmetics(this.save, this.save.mcar);
        return {
          n: this.save.name,
          c: this.save.col,
          k: this.save.mcar,
          sp: cos.spoiler,
          tl: cos.taillight,
          st: cos.stripe,
        };
      },
      getSaveTrack: () => this.save.track,
      getSaveLaps: () => this.save.opt.laps,
      onGo: (m) => this.go(m),
      onSfx: (n) => this.sound.sfx(n),
      onSilence: () => this.sound.silenceEngine(),
      onStartRace: (pkt) => this.startMpRace(pkt),
      onRemoteState: (slot, p, x, v) => {
        const r = this.R && this.R.mp && this.R.rivals.find((q) => q.slot === slot);
        if (r && !r.fin) {
          r.tp = p;
          r.tx = x;
          r.v = v;
        }
      },
      onRemoteFinish: (slot, tm) => {
        const r = this.R && this.R.mp && this.R.rivals.find((q) => q.slot === slot);
        if (r && !r.fin) {
          r.fin = 1;
          r.ft = tm;
          this.rebuildObs();
          // If spectating and everyone finished, jump to results
          if (this.R && this.R.spectating && this.R.rivals.every((q) => q.fin)) {
            this.endRace();
          }
        }
      },
      onDropRemote: (slot) => {
        if (this.R && this.R.mp) {
          this.R.rivals = this.R.rivals.filter((q) => q.slot !== slot);
          this.rebuildObs();
        }
      },
      getCurrentMode: () => this.S.mode,
    });
  }

  public persist(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // ignore storage errors
    }
  }

  private applyGfx(): void {
    const g = this.save.opt.gfx;
    if (g) this.QSTEP = g === 1 ? 1 : g === 2 ? 2 : 3;
  }

  private upLv(i: number): number[] {
    return this.save.up[String(i)] || [0, 0, 0];
  }

  private upCost(i: number, lvl: number): number {
    return Math.round(((400 + CARS[i].price * 0.05) * (lvl + 1)) / 50) * 50;
  }

  private effCar(i: number): CarSpec {
    const c = CARS[i];
    const u = this.upLv(i);
    return {
      ...c,
      top: c.top + 5 * u[0],
      acc: c.acc + 0.012 * u[1],
      hand: c.hand + 0.04 * u[2],
    };
  }

  private buyUp(i: number, k: number): void {
    const u = this.upLv(i).slice();
    const lv = u[k];
    if (lv >= UPMAX) {
      this.sound.sfx('no');
      return;
    }
    const cost = this.upCost(i, lv);
    if (this.save.cash < cost) {
      this.sound.sfx('no');
      return;
    }
    this.save.cash -= cost;
    u[k] = lv + 1;
    this.save.up[String(i)] = u;
    this.persist();
    this.sound.sfx('buy');
  }

  public async mount(): Promise<void> {
    this.bindInputs();
    this.buildPadIcons();
    this.resize();

    const imgs = await Promise.all([
      ...ASSETS.bg.map(loadImg),
      loadImg(ASSETS.font),
      loadImg(ASSETS.icon),
    ]);
    if (this.destroyed) return;
    this.IMG.bg = imgs.slice(0, ASSETS.bg.length);
    this.IMG.font = imgs[ASSETS.bg.length];
    this.IMG.icon = imgs[ASSETS.bg.length + 1];
    this.SPR = buildWorldSprites();
    for (let i = 0; i < TRK_DATA.length; i++) this.buildTrack(i);

    // Expose handle for debugging / verification
    (window as unknown as Record<string, unknown>).__A6 = this;

    // Support ?autostart=1 for instant gameplay verification
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startRace();
    } else {
      this.syncBodyState();
    }

    this.lastTs = performance.now();
    const loop = (now: number) => {
      if (this.destroyed) return;
      this.rafId = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public unmount(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.sound.silenceEngine();
    this.NET.reset();
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
  }

  private on<K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    handler: (ev: WindowEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void;
  private on<K extends keyof DocumentEventMap>(
    target: Document,
    type: K,
    handler: (ev: DocumentEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void;
  private on<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void;
  private on(
    target: EventTarget,
    type: string,
    handler: EventListener,
    opts?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler, opts);
    this.cleanups.push(() => target.removeEventListener(type, handler, opts));
  }

  private bindInputs(): void {
    for (const b of Array.from(this.appEl.querySelectorAll<HTMLElement>('[data-k]'))) {
      const k = b.dataset.k;
      if (k) this.padEls[k] = b;
    }

    this.on(window, 'online', () => {
      this.netUp = true;
    });
    this.on(window, 'offline', () => {
      this.netUp = false;
    });

    const KEYS: Record<string, string> = {
      ArrowLeft: 'l',
      a: 'l',
      A: 'l',
      4: 'l',
      ArrowRight: 'r',
      d: 'r',
      D: 'r',
      6: 'r',
      ArrowDown: 'b',
      s: 'b',
      S: 'b',
      8: 'b',
      z: 'b',
      Z: 'b',
      0: 'b',
      ArrowUp: 'n',
      w: 'n',
      W: 'n',
      ' ': 'n',
      x: 'n',
      X: 'n',
      5: 'n',
      Shift: 'n',
      2: 'n',
    };
    const NAV: Record<string, string> = {
      ArrowUp: 'up',
      w: 'up',
      W: 'up',
      2: 'up',
      ArrowDown: 'down',
      s: 'down',
      S: 'down',
      8: 'down',
      ArrowLeft: 'left',
      a: 'left',
      A: 'left',
      4: 'left',
      ArrowRight: 'right',
      d: 'right',
      D: 'right',
      6: 'right',
      Enter: 'ok',
      ' ': 'ok',
      5: 'ok',
      SoftLeft: 'ok',
      Call: 'ok',
      Escape: 'back',
      Backspace: 'back',
      0: 'back',
      SoftRight: 'back',
    };

    this.on(window, 'keydown', (e) => {
      this.sound.init();

      if (this.S.mode === 'title') {
        if (
          !e.repeat &&
          e.key !== 'Shift' &&
          e.key !== 'Control' &&
          e.key !== 'Alt' &&
          e.key !== 'Meta' &&
          e.key !== 'CapsLock' &&
          e.key !== 'NumLock'
        ) {
          e.preventDefault();
          this.menuKey('ok');
        }
        return;
      }

      if (
        e.key in NAV ||
        e.key in KEYS ||
        e.key === 'p' ||
        e.key === 'P' ||
        e.key === 'm' ||
        e.key === 'M'
      ) {
        e.preventDefault();
      }
      if (e.key === 'm' || e.key === 'M') {
        const next = this.save.opt.mus || this.save.opt.sfx ? 0 : 1;
        this.save.opt.mus = next;
        this.save.opt.sfx = next;
        this.sound.sfxEnabled = !!next;
        this.sound.musEnabled = !!next;
        this.sound.applyVol();
        this.persist();
        return;
      }
      if (this.S.mode === 'join' && /^[a-zA-Z]$/.test(e.key)) {
        const ch = e.key.toUpperCase();
        if (CODE_AL.includes(ch)) {
          this.S.jc[this.S.jp] = ch;
          this.S.jp = Math.min(3, this.S.jp + 1);
          this.sound.sfx('sel');
        }
        return;
      }
      if (this.S.mode === 'name' && /^[a-zA-Z0-9 ]$/.test(e.key)) {
        this.S.nm[this.S.jp] = e.key.toUpperCase();
        this.S.jp = Math.min(7, this.S.jp + 1);
        this.sound.sfx('sel');
        return;
      }
      if (this.S.mode === 'name' && e.key === 'Backspace') {
        this.S.nm[this.S.jp] = ' ';
        this.S.jp = Math.max(0, this.S.jp - 1);
        return;
      }
      if (this.S.mode === 'join' && e.key === 'Backspace') {
        this.S.jp = Math.max(0, this.S.jp - 1);
        return;
      }
      if (this.S.mode === 'race') {
        if (this.R?.spectating) {
          if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
            this.cycleSpectateTarget(-1);
            return;
          }
          if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
            this.cycleSpectateTarget(1);
            return;
          }
          if (e.key === 'Enter' && this.R.state === 'finish') {
            this.endRace();
            return;
          }
        }
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || e.key === 'Enter') {
          if (!e.repeat) this.pauseRace();
          return;
        }
        const k = KEYS[e.key];
        if (k) this.held[k] = 1;
        return;
      }
      const k = KEYS[e.key];
      if (k) this.held[k] = 1;
      const n = NAV[e.key] || (e.key === 'p' || e.key === 'P' ? 'back' : '');
      if (n) this.menuKey(n);
    });

    this.on(window, 'keyup', (e) => {
      const k = KEYS[e.key];
      if (k) this.held[k] = 0;
    });

    // Clear held inputs on blur without auto-opening pause modal
    this.on(window, 'blur', () => {
      for (const k in this.held) this.held[k] = 0;
    });

    this.on(document, 'visibilitychange', () => {
      if (document.hidden) {
        for (const k in this.held) this.held[k] = 0;
        if (this.S.mode === 'race' && this.R && !this.R.mp) this.pauseRace();
        if (!(this.R && this.R.mp && this.S.mode === 'race')) this.sound.suspend();
      } else {
        this.sound.resume();
        if (this.NET.peer && this.NET.host && this.NET.peer.disconnected && !this.NET.peer.destroyed) {
          try {
            this.NET.peer.reconnect();
          } catch {
            // ignore
          }
        }
      }
    });

    // Tilt steering (DeviceOrientation for Android & mobile)
    this.on(window, 'deviceorientation', (e: DeviceOrientationEvent) => {
      if (!this.save.opt.tilt) {
        this.tiltSteer = 0;
        return;
      }
      const isLandscape = window.innerWidth > window.innerHeight * 1.1;
      this.tiltSteer = computeTiltSteer(e.gamma, e.beta, isLandscape);
    });

    // External gamepad buttons
    const PNAV: Record<string, string> = { l: 'left', r: 'right', b: 'back', n: 'ok' };
    const padKeyAt = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const b = el && el.closest ? el.closest<HTMLElement>('[data-k]') : null;
      return b ? b.dataset.k || null : null;
    };

    this.on(this.appEl, 'pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      const b = target && target.closest ? target.closest<HTMLElement>('[data-k]') : null;
      if (!b || !b.dataset.k) return;
      e.preventDefault();
      this.sound.init();
      this.touchSeen = true;
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.padPtr.set(e.pointerId, b.dataset.k);
      if (this.S.mode !== 'race') {
        this.menuKey(PNAV[b.dataset.k]);
      } else if (this.R?.spectating) {
        if (b.dataset.k === 'l') this.cycleSpectateTarget(-1);
        else if (b.dataset.k === 'r') this.cycleSpectateTarget(1);
        else if (b.dataset.k === 'n' && this.R.state === 'finish') this.endRace();
      }
      this.padSync();
    });

    this.on(this.appEl, 'pointermove', (e) => {
      if (this.padPtr.has(e.pointerId)) {
        const k = padKeyAt(e);
        if (k !== this.padPtr.get(e.pointerId)) {
          this.padPtr.set(e.pointerId, k);
          this.padSync();
        }
      }
    });

    const padUp = (e: PointerEvent) => {
      if (this.padPtr.delete(e.pointerId)) this.padSync();
    };
    this.on(this.appEl, 'pointerup', padUp);
    this.on(this.appEl, 'pointercancel', padUp);
    this.on(this.appEl, 'lostpointercapture', padUp);

    // Canvas pointer events
    this.on(this.cv, 'pointerdown', (e) => {
      e.preventDefault();
      this.sound.init();
      try {
        this.cv.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const [x, y] = this.ptrXY(e);
      if (e.pointerType === 'touch' && !this.touchSeen) {
        this.touchSeen = true;
        this.resize();
      }
      if (this.S.mode === 'race') {
        // Check hit regions (e.g., spectate switch/results buttons)
        for (let i = this.hits.length - 1; i >= 0; i--) {
          const h = this.hits[i];
          if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
            h.fn(x, y);
            return;
          }
        }
        if (x > 190 && y < 40) {
          this.pauseRace();
          return;
        }
        this.ptrs.set(e.pointerId, [x, y]);
        this.recomputeTouch();
        return;
      }
      for (let i = this.hits.length - 1; i >= 0; i--) {
        const h = this.hits[i];
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          h.fn(x, y);
          return;
        }
      }
      if (this.S.mode === 'title') this.menuKey('ok');
    });

    this.on(this.cv, 'pointermove', (e) => {
      if (this.ptrs.has(e.pointerId)) {
        this.ptrs.set(e.pointerId, this.ptrXY(e));
        this.recomputeTouch();
      }
    });

    const pUp = (e: PointerEvent) => {
      this.ptrs.delete(e.pointerId);
      this.recomputeTouch();
    };
    this.on(this.cv, 'pointerup', pUp);
    this.on(this.cv, 'pointercancel', pUp);
    this.on(this.cv, 'lostpointercapture', pUp);
    this.on(this.cv, 'contextmenu', (e) => e.preventDefault());
    this.on(window, 'resize', () => this.resize());
  }

  private ptrXY(e: PointerEvent): [number, number] {
    const r = this.cv.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  }

  private getCanvasTouchBtns(): Record<string, [number, number, number, number]> {
    if (this.save.opt.leftHand) {
      return {
        b: [4, 236, 52, 50],
        n: [60, 236, 52, 50],
        l: [128, 236, 52, 50],
        r: [184, 236, 52, 50],
      };
    }
    return {
      l: [4, 236, 52, 50],
      r: [60, 236, 52, 50],
      b: [128, 236, 52, 50],
      n: [184, 236, 52, 50],
    };
  }

  private padOn(): boolean {
    const o = this.save.opt.pad | 0;
    if (o === 1) return true;
    if (o === 2) return false;
    // Keep 240x360 keypad phones at full crisp 1:1 native 240x320 resolution unless touch is actually used
    if (window.innerWidth <= 260 && !this.touchSeen) return false;
    const coarse =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer:coarse)').matches : false;
    return this.touchSeen || coarse;
  }

  private padSync(): void {
    this.padH.l = this.padH.r = this.padH.n = this.padH.b = 0;
    for (const k of this.padPtr.values()) if (k) this.padH[k] = 1;
    for (const k in this.padEls) this.padEls[k].classList.toggle('on', !!this.padH[k]);
    this.recomputeTouch();
  }

  private recomputeTouch(): void {
    this.tHeld.l = this.tHeld.r = this.tHeld.n = this.tHeld.b = 0;
    const BTN = this.getCanvasTouchBtns();
    if (!this.padVis) {
      for (const [x, y] of this.ptrs.values()) {
        for (const k in BTN) {
          const b = BTN[k];
          if (x >= b[0] - 4 && x <= b[0] + b[2] + 4 && y >= b[1] - 6 && y <= b[1] + b[3] + 6) {
            this.tHeld[k] = 1;
          }
        }
      }
    }
    for (const k in this.padH) if (this.padH[k]) this.tHeld[k] = 1;
  }

  public resize(): void {
    this.padVis = this.padOn();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const land = vw > vh * 1.1;
    const lh = !!this.save.opt.leftHand;
    this.appEl.className = (this.padVis ? (land ? 'ls' : 'pt') : 'off') + (lh ? ' lh' : '');
    let aw = vw;
    let ah = vh;
    if (this.padVis) {
      if (land) aw = vw - 2 * Math.min(190, vw * 0.24);
      else ah = vh - Math.max(130, vh * 0.24);
    }
    let s = Math.min(aw / W, ah / H);
    const si = Math.floor(s * dpr) / dpr;
    if (si >= 1 && si >= s * 0.88) s = si;
    if (s <= 0) s = 1;
    this.cv.style.width = W * s + 'px';
    this.cv.style.height = H * s + 'px';
    if (this.padVis !== (this.lastPad === 1) || (lh ? 1 : 0) !== this.lastLeftHand) {
      this.lastPad = this.padVis ? 1 : 0;
      this.lastLeftHand = lh ? 1 : 0;
      if (!this.padVis) {
        this.padPtr.clear();
        this.padSync();
      }
      this.syncBodyState();
    }
  }

  private buildPadIcons(): void {
    const mkc = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    const outline = (c: HTMLCanvasElement) => {
      const g = c.getContext('2d')!;
      const w = c.width;
      const h = c.height;
      const id = g.getImageData(0, 0, w, h);
      const d = id.data;
      const o: number[] = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3]) continue;
          if (
            (x > 0 && d[(y * w + x - 1) * 4 + 3]) ||
            (x < w - 1 && d[(y * w + x + 1) * 4 + 3]) ||
            (y > 0 && d[((y - 1) * w + x) * 4 + 3]) ||
            (y < h - 1 && d[((y + 1) * w + x) * 4 + 3])
          ) {
            o.push((y * w + x) * 4);
          }
        }
      }
      for (const k of o) {
        d[k] = 20;
        d[k + 1] = 22;
        d[k + 2] = 26;
        d[k + 3] = 255;
      }
      g.putImageData(id, 0, 0);
    };
    const fit = (c: HTMLCanvasElement, z: number, mw?: string) => {
      c.style.width = c.width * z + 'px';
      c.style.maxWidth = mw || '62%';
      c.style.height = 'auto';
      c.style.aspectRatio = c.width + '/' + c.height;
      return c;
    };
    const arrow = (dir: number) => {
      const c = mkc(11, 15);
      const g = c.getContext('2d')!;
      for (let r = 0; r < 13; r++) {
        const n = Math.min(r, 12 - r) + 1;
        const x = dir < 0 ? 8 - n : 1;
        g.fillStyle = '#e6e9ed';
        g.fillRect(x, r + 1, n, 1);
        g.fillStyle = '#b4b9c0';
        g.fillRect(dir < 0 ? x : x + n - 1, r + 1, 1, 1);
      }
      outline(c);
      return fit(c, 5);
    };
    const tyre = () => {
      const N = 20;
      const c = mkc(N, N);
      const g = c.getContext('2d')!;
      const m = (N - 1) / 2;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const dx = x - m;
          const dy = y - m;
          const r = Math.sqrt(dx * dx + dy * dy);
          const a = Math.atan2(dy, dx);
          let col: string | null = null;
          if (r <= 9.6) {
            col = '#2b2e34';
            if (r > 7.9) col = Math.floor(((a + 3.1416) / 6.2832) * 16) & 1 ? '#1a1c20' : '#3a3e46';
            else if (r > 6.3) col = '#4a4e57';
            else if (r > 3.3) {
              col = '#b9bec6';
              const sp = Math.abs(Math.sin(a * 2.5));
              if (sp > 0.93 || r < 3.9) col = '#7d838c';
            } else col = '#8a9099';
            if (r <= 1.4) col = '#2b2e34';
            if (r > 3.3 && r <= 6.3 && dx + dy < -3) col = col === '#b9bec6' ? '#e2e5e9' : col;
          }
          if (col) {
            g.fillStyle = col;
            g.fillRect(x, y, 1, 1);
          }
        }
      }
      outline(c);
      return fit(c, 6);
    };
    const bottle = () => {
      const c = mkc(14, 22);
      const g = c.getContext('2d')!;
      const R = (x: number, y: number, w: number, h: number, col: string) => {
        g.fillStyle = col;
        g.fillRect(x, y, w, h);
      };
      R(4, 0, 6, 2, '#7d838c');
      R(5, 0, 4, 1, '#b4b9c0');
      R(6, 2, 2, 2, '#9a9fa8');
      R(3, 4, 8, 1, '#c8ccd2');
      R(2, 5, 10, 1, '#c8ccd2');
      R(1, 6, 12, 14, '#aeb4bc');
      R(1, 6, 3, 14, '#dfe3e8');
      R(10, 6, 3, 14, '#7d838c');
      R(12, 6, 1, 14, '#5e636b');
      R(1, 10, 12, 4, '#4a4e56');
      R(2, 11, 10, 2, '#e6e9ed');
      R(6, 10, 1, 1, '#4a4e56');
      R(7, 11, 1, 1, '#4a4e56');
      R(5, 12, 2, 1, '#4a4e56');
      R(6, 13, 1, 1, '#4a4e56');
      R(1, 20, 12, 1, '#5e636b');
      R(2, 21, 10, 1, '#4a4e56');
      outline(c);
      return fit(c, 6, '40%');
    };
    for (const k in this.padEls) {
      this.padEls[k].innerHTML = '';
      this.padEls[k].appendChild(
        k === 'l' ? arrow(-1) : k === 'r' ? arrow(1) : k === 'b' ? tyre() : bottle(),
      );
    }
  }

  /* ---------------- bitmap font ---------------- */
  private fontCol(col: string): HTMLCanvasElement {
    if (this.fontCache[col]) return this.fontCache[col];
    const f = this.IMG.font!;
    const c = document.createElement('canvas');
    c.width = f.width;
    c.height = f.height;
    const g = c.getContext('2d')!;
    g.drawImage(f, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = col;
    g.fillRect(0, 0, c.width, c.height);
    return (this.fontCache[col] = c);
  }

  private textW(s: string, sc: number): number {
    let w = 0;
    for (const ch of s) {
      const g = FONT_MAP[ch];
      w += (g ? g[2] : 4) + 1;
    }
    return Math.max(0, w - 1) * sc;
  }

  private drawStr(
    g: CanvasRenderingContext2D,
    s: string,
    x: number,
    y: number,
    sc: number,
    col: string,
  ): void {
    const f = this.fontCol(col);
    for (const ch of s) {
      const gl = FONT_MAP[ch];
      if (!gl) {
        x += 5 * sc;
        continue;
      }
      g.drawImage(f, gl[0], gl[1] + 3, gl[2], 11, x, y - 2 * sc, gl[2] * sc, 11 * sc);
      x += (gl[2] + 1) * sc;
    }
  }

  private renderStyledWord(
    word: string,
    sc: number,
    bands: [number, string][],
  ): HTMLCanvasElement {
    const w = this.textW(word, sc) + 8;
    const h = 14 * sc;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    this.drawStr(g, word, 4, 2 * sc + 2, sc, '#ffffff');
    g.globalCompositeOperation = 'source-atop';
    let py = 0;
    for (const [frac, col] of bands) {
      const ny = Math.round(h * frac);
      g.fillStyle = col;
      g.fillRect(0, py, w, Math.max(1, ny - py));
      py = ny;
    }
    return c;
  }

  private getTitleLogo(): HTMLCanvasElement {
    if (this.titleLogoCanvas) return this.titleLogoCanvas;
    const LW = W;
    const LH = 126;
    const c = document.createElement('canvas');
    c.width = LW;
    c.height = LH;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;

    const poly = (pts: [number, number][], fill: string, stroke?: string, lw = 1) => {
      g.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = lw;
        g.stroke();
      }
    };

    // 1. Fiery diagonal blaze spears shooting out behind the crest
    poly([[2, 34], [54, 24], [48, 36], [10, 44]], '#d81c18', '#080812', 2);
    poly([[8, 46], [56, 38], [52, 48], [16, 54]], '#ff6414', '#080812', 2);
    poly([[16, 56], [60, 50], [56, 58], [24, 62]], '#ffd830', '#080812', 1.5);

    poly([[238, 34], [186, 24], [192, 36], [230, 44]], '#d81c18', '#080812', 2);
    poly([[232, 46], [184, 38], [188, 48], [224, 54]], '#ff6414', '#080812', 2);
    poly([[224, 56], [180, 50], [184, 58], [216, 62]], '#ffd830', '#080812', 1.5);

    // 2. Swept chrome aerodynamic racing wings flanking the emblem
    poly([[4, 68], [40, 58], [44, 70], [12, 78]], '#dce8fa', '#080a16', 2);
    poly([[14, 78], [44, 71], [46, 80], [22, 86]], '#7a8eb0', '#080a16', 2);
    poly([[236, 68], [200, 58], [196, 70], [228, 78]], '#dce8fa', '#080a16', 2);
    poly([[226, 78], [196, 71], [194, 80], [218, 86]], '#7a8eb0', '#080a16', 2);

    // 3. Main angled carbon-steel racing crest shield (italicized dynamic silhouette)
    const shieldOuter: [number, number][] = [
      [28, 12],
      [226, 12],
      [212, 98],
      [120, 114],
      [14, 98],
    ];
    poly(shieldOuter, '#060812');

    const shieldChrome: [number, number][] = [
      [31, 15],
      [222, 15],
      [209, 95],
      [120, 110],
      [18, 95],
    ];
    poly(shieldChrome, '#96a8c8');
    // Top-left bright chrome chamfer highlight
    poly([[31, 15], [222, 15], [219, 19], [34, 19], [22, 92], [18, 95]], '#f0f6ff');
    // Bottom-right steel bevel
    poly([[222, 15], [209, 95], [120, 110], [120, 106], [205, 92], [218, 19]], '#465470');

    // Carbon dark core plate
    const shieldInner: [number, number][] = [
      [35, 20],
      [216, 20],
      [204, 91],
      [120, 105],
      [23, 91],
    ];
    poly(shieldInner, '#0d1328');

    // Clip interior accents cleanly inside the carbon shield
    g.save();
    g.beginPath();
    shieldInner.forEach(([px, py], idx) => (idx === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.closePath();
    g.clip();

    // Subtle diagonal carbon racing stripes
    g.fillStyle = 'rgba(42,58,104,0.34)';
    for (let sx = -10; sx < LW + 40; sx += 16) {
      poly([[sx, 20], [sx + 7, 20], [sx - 13, 108], [sx - 20, 108]], 'rgba(42,58,104,0.34)');
    }
    // Upper dark sheen band
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(14, 20, 210, 26);

    // Razor-sharp fiery blaze horizon bar splitting STREET and BLAZE
    g.fillStyle = '#c81c18';
    g.fillRect(14, 57, 212, 4);
    g.fillStyle = '#ff7018';
    g.fillRect(24, 60, 192, 2);
    g.fillStyle = '#ffe040';
    g.fillRect(46, 61, 148, 1);
    g.restore();

    // 4. Bottom center checkered racing ribbon emblem
    poly([[84, 106], [156, 106], [148, 118], [92, 118]], '#080a16');
    poly([[87, 108], [153, 108], [147, 116], [93, 116]], '#d82018');
    for (let k = 0; k < 12; k++) {
      g.fillStyle = k % 2 === 0 ? '#ffffff' : '#101424';
      g.fillRect(96 + k * 4, 110, 4, 4);
    }

    // 5. Slanted 3D Chrome Wordmark: STREET
    const streetWord = this.renderStyledWord('STREET', 3, [
      [0.24, '#ffffff'],
      [0.44, '#e4f0ff'],
      [0.54, '#6ea4e8'],
      [0.74, '#d8e8ff'],
      [1.0, '#7892b8'],
    ]);
    const streetOut = this.renderStyledWord('STREET', 3, [[1.0, '#060812']]);
    const streetExtrude = this.renderStyledWord('STREET', 3, [[1.0, '#243458']]);

    g.save();
    g.setTransform(1, 0, -0.15, 1, 0, 0);
    const sx = Math.round(LW / 2 - streetWord.width / 2 + 8);
    const sy = 21;
    // 3D deep extrusion
    for (let d = 4; d >= 1; d--) {
      g.drawImage(d >= 3 ? streetOut : streetExtrude, sx + d, sy + d);
    }
    // Crisp dark outline
    g.drawImage(streetOut, sx - 1, sy);
    g.drawImage(streetOut, sx + 1, sy);
    g.drawImage(streetOut, sx, sy - 1);
    g.drawImage(streetOut, sx, sy + 1);
    g.drawImage(streetWord, sx, sy);
    g.restore();

    // 6. Slanted 3D Molten-Fire Wordmark: BLAZE
    const blazeWord = this.renderStyledWord('BLAZE', 3, [
      [0.24, '#fff8b8'],
      [0.46, '#ffe038'],
      [0.64, '#ff9418'],
      [0.82, '#ff3810'],
      [1.0, '#b81410'],
    ]);
    const blazeOut = this.renderStyledWord('BLAZE', 3, [[1.0, '#08040a']]);
    const blazeExtrude = this.renderStyledWord('BLAZE', 3, [[1.0, '#6e0e08']]);

    g.save();
    g.setTransform(1, 0, -0.15, 1, 0, 0);
    const bx = Math.round(LW / 2 - blazeWord.width / 2 + 11);
    const by = 58;
    // 3D fiery crimson extrusion
    for (let d = 4; d >= 1; d--) {
      g.drawImage(d >= 3 ? blazeOut : blazeExtrude, bx + d, by + d);
    }
    // Crisp dark outline
    g.drawImage(blazeOut, bx - 1, by);
    g.drawImage(blazeOut, bx + 1, by);
    g.drawImage(blazeOut, bx, by - 1);
    g.drawImage(blazeOut, bx, by + 1);
    g.drawImage(blazeWord, bx, by);
    g.restore();

    // 7. Flanking speed chevrons inside shield beside BLAZE
    // Left >>
    poly([[32, 68], [40, 68], [45, 75], [37, 83], [29, 83], [37, 75]], '#ff3818', '#080812', 1);
    poly([[42, 68], [49, 68], [54, 75], [46, 83], [39, 83], [47, 75]], '#ffe040', '#080812', 1);
    // Right <<
    poly([[204, 68], [196, 68], [188, 75], [193, 83], [201, 83], [196, 75]], '#ff3818', '#080812', 1);
    poly([[194, 68], [187, 68], [179, 75], [184, 83], [191, 83], [186, 75]], '#ffe040', '#080812', 1);

    this.titleLogoCanvas = c;
    return c;
  }

  private text(
    s: string | number,
    x: number,
    y: number,
    sc = 1,
    col = '#fff',
    al = 0,
    sh: string | null = '#000',
    nc = 0,
  ): void {
    const str = String(s).toUpperCase();
    const w = this.textW(str, sc);
    if (al) x -= al === 1 ? w / 2 : w;
    x = Math.round(x);
    y = Math.round(y);
    if (nc) {
      if (sh) this.drawStr(this.ctx, str, x + sc, y + sc, sc, sh);
      this.drawStr(this.ctx, str, x, y, sc, col);
      return;
    }
    const k = `${str}|${sc}|${col}|${sh || ''}`;
    let c = this.tcache.get(k);
    if (!c) {
      if (this.tcache.size > 240) this.tcache.clear();
      c = document.createElement('canvas');
      c.width = Math.max(1, w + sc + 1);
      c.height = Math.max(1, 12 * sc);
      const g = c.getContext('2d')!;
      if (sh) this.drawStr(g, str, sc, 2 * sc + sc, sc, sh);
      this.drawStr(g, str, 0, 2 * sc, sc, col);
      this.tcache.set(k, c);
    }
    this.ctx.drawImage(c, x, y - 2 * sc);
  }

  /* ---------------- tracks ---------------- */
  private buildTrack(i: number): BuiltTrack {
    const existing = this.tracks[i];
    if (existing) return existing;
    const d = TRK_DATA[i];
    const r = mulberry(d.seed);
    const L = d.len;
    const cr = new Float32Array(L);
    let p = 60;
    let sg = r() < 0.5 ? -1 : 1;
    while (p < L - 220) {
      const len = 110 + ((r() * 170) | 0);
      const amp = (0.35 + r() * 0.65) * sg;
      for (let k = 0; k < len && p + k < L - 120; k++) {
        cr[p + k] = amp * Math.sin((Math.PI * k) / len);
      }
      p += len + 50 + ((r() * 130) | 0);
      if (r() < 0.72) sg = -sg;
    }
    const objects: { p: number; x: number; t: string }[] = [];
    for (let x = 12; x < L; x += 9 + r() * 14) {
      const t = d.objs[(r() * d.objs.length) | 0];
      const s = r() < 0.5 ? -1 : 1;
      objects.push({ p: x, x: s * (1.5 + r() * 1.2), t });
      if (r() < 0.3) {
        objects.push({ p: x + 2, x: -s * (1.5 + r() * 1.2), t: d.objs[(r() * d.objs.length) | 0] });
      }
    }

    const mkCols = (night: boolean, rain: boolean): RowCols[] => {
      const cols = new Array<RowCols>(H);
      const fogCol = night ? '#0b0e1e' : rain ? mix(d.fog, '#3e4a58', 0.45) : d.fog;
      const gnd0 = night ? mix(d.gnd[0], '#0a0d1c', 0.68) : rain ? mix(d.gnd[0], '#2c3844', 0.35) : d.gnd[0];
      const gnd1 = night ? mix(d.gnd[1], '#080a16', 0.68) : rain ? mix(d.gnd[1], '#24303c', 0.35) : d.gnd[1];
      const rd0 = night ? mix(d.road[0], '#0c1020', 0.58) : rain ? mix(d.road[0], '#1e2838', 0.38) : d.road[0];
      const rd1 = night ? mix(d.road[1], '#080c18', 0.58) : rain ? mix(d.road[1], '#182230', 0.38) : d.road[1];
      const ru0 = night ? mix(d.rum[0], '#303850', 0.45) : d.rum[0];
      const ru1 = night ? mix(d.rum[1], '#301424', 0.3) : d.rum[1];
      const lnBase = night ? '#b8c4e0' : rain ? '#a8b8c8' : '#e8e8e0';
      for (let y = HOR + 1; y < H; y++) {
        const z = ZK / (y - HOR);
        const f = clamp((z - (night ? 12 : 25)) / (night ? 68 : 110), 0, 1);
        cols[y] = {
          g: [mix(gnd0, fogCol, f), mix(gnd1, fogCol, f)],
          rd: [mix(rd0, fogCol, f), mix(rd1, fogCol, f)],
          ru: [mix(ru0, fogCol, f), mix(ru1, fogCol, f)],
          ln: mix(lnBase, fogCol, f),
        };
      }
      return cols;
    };

    const bg = this.IMG.bg[d.bg];
    const [, tg] = mk(bg.width, 1);
    tg.drawImage(bg, 0, 0, bg.width, 1, 0, 0, bg.width, 1);
    const px = tg.getImageData(0, 0, bg.width, 1).data;
    let rr = 0;
    let gg = 0;
    let bb = 0;
    let n = 0;
    for (let k = 0; k < px.length; k += 4) {
      rr += px[k];
      gg += px[k + 1];
      bb += px[k + 2];
      n++;
    }
    const skyC = `rgb(${(rr / n) | 0},${(gg / n) | 0},${(bb / n) | 0})`;
    const skyNight = '#090c1c';

    const built: BuiltTrack = {
      ...d,
      curve: cr,
      objects,
      colsDay: mkCols(false, false),
      colsNight: mkCols(true, false),
      colsRainDay: mkCols(false, true),
      colsRainNight: mkCols(true, true),
      skyC,
      skyNight,
    };
    this.tracks[i] = built;
    return built;
  }

  private curveAt(T: BuiltTrack, p: number): number {
    const L = T.len;
    p = ((p % L) + L) % L;
    const i = p | 0;
    const f = p - i;
    return lerp(T.curve[i], T.curve[(i + 1) % L], f);
  }

  /* ---------------- world rendering ---------------- */
  private drawWorld(
    T: BuiltTrack,
    pos: number,
    px: number,
    bgX: number,
    dyn: (TrafficCar | RivalCar)[] | null,
    isNight: boolean,
    weather: WeatherId,
    extra?: { ghost?: { pos: number; x: number; img: MippedCanvas }; checkpointPos?: number },
  ): void {
    const ctx = this.ctx;
    const bg = this.IMG.bg[T.bg];
    const range = bg.width - W;
    const step = this.QSTEP;

    ctx.fillStyle = isNight ? T.skyNight : weather === 'rain' ? '#4a5a6c' : T.skyC;
    ctx.fillRect(0, 0, W, HOR + 1);
    if (isNight) {
      for (const st of this.STARS) {
        const a = 0.4 + 0.55 * Math.sin(this.S.t * 3 + st.b * 12);
        ctx.fillStyle = `rgba(220,235,255,${a.toFixed(2)})`;
        ctx.fillRect(st.x | 0, st.y | 0, 1, 1);
      }
    }
    ctx.drawImage(bg, -Math.round(range / 2 + bgX), HOR - bg.height + 5);
    if (isNight) {
      ctx.fillStyle = 'rgba(6, 10, 28, 0.62)';
      ctx.fillRect(0, 0, W, HOR + 1);
    } else if (weather === 'rain') {
      ctx.fillStyle = 'rgba(30, 44, 62, 0.34)';
      ctx.fillRect(0, 0, W, HOR + 1);
    }

    const cols = isNight
      ? weather === 'rain'
        ? T.colsRainNight
        : T.colsNight
      : weather === 'rain'
        ? T.colsRainDay
        : T.colsDay;

    const base = pos - ZP;
    const L = T.len;
    const cr = T.curve;
    let dxA = 0;
    let xA = 0;

    for (let y = H - 1; y > HOR; y -= step) {
      const t = y - HOR;
      const z = ZK / t;
      const dz = z - ZK / (t + step);
      const hw = HWB / z;
      const wp = base + z;
      const c = cols[y];
      let q = wp % L;
      if (q < 0) q += L;
      const qi = q | 0;
      const cvv = cr[qi] + (cr[qi + 1 === L ? 0 : qi + 1] - cr[qi]) * (q - qi);
      dxA += cvv * dz * CK;
      xA += dxA * dz;
      const off = xA * hw;
      const cx = W / 2 - px * hw + off;
      const st = Math.floor(wp / STRIPE) & 1;
      const far = z > 95;
      const y0 = y - step + 1 > HOR + 1 ? y - step + 1 : HOR + 1;
      const hh = y - y0 + 1;
      for (let k = y0; k <= y; k++) this.xs[k] = off;
      ctx.fillStyle = c.g[st];
      ctx.fillRect(0, y0, W, hh);
      const rw = hw * 0.14;
      ctx.fillStyle = c.ru[far ? 0 : st];
      ctx.fillRect(cx - hw - rw, y0, rw, hh);
      ctx.fillRect(cx + hw, y0, rw, hh);
      ctx.fillStyle = c.rd[far ? 0 : st];
      ctx.fillRect(cx - hw, y0, hw * 2, hh);
      if (q < 2.4 + step * 0.3) {
        const cw = hw / 4;
        for (let k = 0; k < 8; k++) {
          ctx.fillStyle = (k + ((wp * 2) | 0)) & 1 ? '#f4f4f4' : '#181818';
          ctx.fillRect(cx - hw + k * cw, y0, cw + 1, hh);
        }
      } else {
        ctx.fillStyle = c.ln;
        const ew = Math.max(1, hw * 0.04);
        ctx.fillRect(cx - hw * 0.94, y0, ew, hh);
        ctx.fillRect(cx + hw * 0.94 - ew, y0, ew, hh);
        if (st && z < 110) {
          const lw = Math.max(2, hw * 0.04);
          ctx.fillRect(cx - hw * 0.5 - lw / 2, y0, lw, hh);
          ctx.fillRect(cx - lw / 2, y0, lw, hh);
          ctx.fillRect(cx + hw * 0.5 - lw / 2, y0, lw, hh);
        }
        // Wet asphalt specular reflection bands in rain
        if (weather === 'rain' && !far && ((Math.floor(wp / 6) & 1) === 1)) {
          ctx.fillStyle = isNight ? 'rgba(90, 180, 255, 0.12)' : 'rgba(200, 228, 255, 0.13)';
          ctx.fillRect(cx - hw * 0.72, y0, hw * 0.24, hh);
          ctx.fillRect(cx + hw * 0.48, y0, hw * 0.24, hh);
        }
      }
    }

    this.SP.length = 0;
    const objs = T.objects;
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      let rel = o.p - pos;
      rel = ((((rel % L) + L + L / 2) % L) - L / 2);
      const z = ZP + rel;
      if (z > 1.02 && z < ZMAX) this.SP.push({ z, x: o.x, t: o.t });
    }
    // Start/finish gate
    {
      let rel = -pos;
      rel = ((((rel % L) + L + L / 2) % L) - L / 2);
      const z = ZP + rel;
      if (z > 1.02 && z < ZMAX) this.SP.push({ z, x: 0, t: 'gate' });
    }
    // Checkpoint arch
    if (extra?.checkpointPos !== undefined) {
      const rel = extra.checkpointPos - pos;
      const z = ZP + rel;
      if (z > 1.02 && z < ZMAX) this.SP.push({ z, x: 0, t: 'cp' });
    }
    // Ghost car
    if (extra?.ghost) {
      const rel = extra.ghost.pos - pos;
      const z = ZP + rel;
      if (z > 1.02 && z < ZMAX) {
        this.SP.push({
          z,
          x: extra.ghost.x,
          t: 'car',
          ghost: true,
          o: {
            pos: extra.ghost.pos,
            x: extra.ghost.x,
            tx: extra.ghost.x,
            v: 0,
            name: 'GHOST',
            img: extra.ghost.img,
            bc: '#40f0ff',
            fin: 0,
            rp: 0,
            nm: 0,
            col: '#40f0ff',
          },
        });
      }
    }
    if (dyn) {
      for (let i = 0; i < dyn.length; i++) {
        const o = dyn[i];
        const rel =
          'tr' in o
            ? ((((o.pos - pos) % L) + L + L / 2) % L) - L / 2
            : o.pos - pos;
        const z = ZP + rel;
        if (z > 1.02 && z < ZMAX) this.SP.push({ z, x: o.x, t: 'car', o });
      }
    }
    this.SP.sort((a, b) => b.z - a.z);
    for (let i = 0; i < this.SP.length; i++) {
      this.drawSprite(this.SP[i], px, isNight);
    }

    // Night ambient darkness vignette around upper road / far horizon
    if (isNight) {
      const vg = ctx.createLinearGradient(0, HOR, 0, PY - 25);
      vg.addColorStop(0, 'rgba(4, 6, 20, 0.62)');
      vg.addColorStop(0.55, 'rgba(4, 6, 18, 0.24)');
      vg.addColorStop(1, 'rgba(4, 6, 18, 0.0)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, HOR, W, PY - HOR - 25);
    }
  }

  private blit(img: MippedCanvas, x: number, y: number, w: number, h: number): void {
    if (w >= 48) {
      this.ctx.drawImage(img, x, y, w, h);
      return;
    }
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(mip(img, w), x, y, w, h);
    this.ctx.imageSmoothingEnabled = false;
  }

  private drawSprite(
    s: { z: number; x: number; t: string; o?: TrafficCar | RivalCar; ghost?: boolean },
    px: number,
    isNight: boolean,
  ): void {
    const ctx = this.ctx;
    const t = HOR + ZK / s.z;
    const ry = Math.min(H + 60, t);
    const hw = HWB / s.z;
    const row = clamp(Math.round(t), HOR + 1, H - 1);
    const sx = W / 2 + this.xs[row] + (s.x - px) * hw;

    if (s.t === 'gate') {
      const lx = sx - hw * 1.32;
      const rx = sx + hw * 1.32;
      const ht = hw * 1.5;
      const pw = Math.max(2, hw * 0.1);
      ctx.fillStyle = '#c8ccd4';
      ctx.fillRect(lx - pw / 2, ry - ht, pw, ht);
      ctx.fillRect(rx - pw / 2, ry - ht, pw, ht);
      const bh = Math.max(3, hw * 0.32);
      const n = 12;
      const cw = (rx - lx) / n;
      for (let k = 0; k < n; k++) {
        for (let j = 0; j < 2; j++) {
          ctx.fillStyle = (k + j) & 1 ? '#f4f4f4' : '#181818';
          ctx.fillRect(lx + k * cw, ry - ht + (j * bh) / 2, cw + 0.5, bh / 2 + 0.5);
        }
      }
      return;
    }

    if (s.t === 'cp') {
      const lx = sx - hw * 1.28;
      const rx = sx + hw * 1.28;
      const ht = hw * 1.4;
      const pw = Math.max(2, hw * 0.09);
      ctx.fillStyle = '#ffe040';
      ctx.fillRect(lx - pw / 2, ry - ht, pw, ht);
      ctx.fillRect(rx - pw / 2, ry - ht, pw, ht);
      const bh = Math.max(4, hw * 0.28);
      ctx.fillStyle = '#101828';
      ctx.fillRect(lx, ry - ht, rx - lx, bh);
      ctx.fillStyle = '#40f0ff';
      ctx.fillRect(lx, ry - ht, rx - lx, Math.max(1, bh * 0.18));
      ctx.fillRect(lx, ry - ht + bh - Math.max(1, bh * 0.18), rx - lx, Math.max(1, bh * 0.18));
      if (rx - lx > 44) {
        this.text('CHECKPOINT', (lx + rx) / 2, ry - ht + bh * 0.2, 1, '#ffe040', 1);
      }
      return;
    }

    if (s.t === 'car' && s.o) {
      const o = s.o;
      const w0 = CARW * hw * VS;
      if (sx < -60 || sx > W + 60) return;

      if (s.ghost) {
        ctx.save();
        ctx.globalAlpha = 0.45;
      }

      if (w0 < 18) {
        const w = Math.max(10, w0 * 1.25);
        const img = o.img;
        const h = (w * img.height) / img.width;
        const x0 = Math.round(sx - w / 2);
        const y0 = Math.round(ry - h);
        const wi = Math.round(w);
        const hi = Math.round(h);
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(x0, Math.round(ry - 1), wi, 2);
        ctx.drawImage(mip(img, wi), x0, y0, wi, hi);
        const lw = wi > 14 ? 2 : 1;
        ctx.fillStyle = s.ghost ? '#40f0ff' : isNight ? '#ff6060' : '#ff4040';
        ctx.fillRect(x0 + ((wi * 0.14) | 0), y0 + ((hi * 0.5) | 0), lw, lw);
        ctx.fillRect(x0 + wi - ((wi * 0.14) | 0) - lw, y0 + ((hi * 0.5) | 0), lw, lw);
        if (s.ghost) ctx.restore();
        return;
      }

      const w = w0;
      const img = o.img;
      const h = (w * img.height) / img.width;
      this.blit(img, sx - w / 2, ry - h, w, h);

      // Animated flashing lightbars for Police & Ambulance!
      if ('tr' in o && (o.kind === 'police' || o.kind === 'ambulance')) {
        const flash = ((performance.now() / 120) | 0) & 1;
        const lw = Math.max(3, w * 0.22);
        const lh = Math.max(2, h * 0.12);
        if (o.kind === 'police') {
          ctx.fillStyle = flash ? '#20a0ff' : '#ff2020';
          ctx.fillRect(sx - w * 0.24, ry - h - lh * 0.4, lw, lh);
          ctx.fillStyle = flash ? '#ff2020' : '#20a0ff';
          ctx.fillRect(sx + w * 0.04, ry - h - lh * 0.4, lw, lh);
          if (o.chasing && w > 22) {
            this.text('POLICE', sx, ry - h - 10, 1, flash ? '#40b8ff' : '#ff5050', 1);
          }
        } else {
          ctx.fillStyle = flash ? '#ff2020' : '#ffffff';
          ctx.fillRect(sx - w * 0.34, ry - h - lh * 0.4, lw, lh);
          ctx.fillStyle = flash ? '#ffffff' : '#ff2020';
          ctx.fillRect(sx + w * 0.12, ry - h - lh * 0.4, lw, lh);
          if (w > 22) {
            this.text('AMBULANCE', sx, ry - h - 10, 1, flash ? '#ff4040' : '#ffffff', 1);
          }
        }
      }

      // Glowing tail-lights at night for visibility
      if (isNight && !s.ghost) {
        ctx.fillStyle = 'rgba(255, 48, 48, 0.72)';
        ctx.fillRect(sx - w * 0.38, ry - h * 0.46, Math.max(2, w * 0.16), Math.max(2, h * 0.1));
        ctx.fillRect(sx + w * 0.22, ry - h * 0.46, Math.max(2, w * 0.16), Math.max(2, h * 0.1));
      }

      if (s.ghost) {
        ctx.restore();
        if (w > 16) this.text('GHOST', sx, ry - h - 10, 1, '#40f0ff', 1);
        return;
      }

      if ('remote' in o && o.remote && w > 16) {
        this.text(o.name, sx, ry - h - 10, 1, o.col, 1);
        if (o.slot === 0) this.star(sx - this.textW(o.name, 1) / 2 - 6, ry - h - 6, 4);
      }
      return;
    }

    const img = this.SPR[s.t];
    if (!img) return;
    const w = OBJW[s.t] * hw;
    const h = (w * img.height) / img.width;
    if (sx + w < -10 || sx - w > W + 10 || w < 1) return;
    ctx.drawImage(img, sx - w / 2, ry - h, w, h);
  }

  /* ---------------- particles & HUD messages ---------------- */
  private msg(t: string, col = '#ffe040'): void {
    this.MSGS.length = 0;
    this.MSGS.push({ t, col, life: 1.4 });
  }

  private spark(x: number, y: number, n: number, cols: string[], spd = 40): void {
    const cap = this.QSTEP > 2 ? 20 : 45;
    for (let i = 0; i < n && this.PT.length < cap; i++) {
      this.PT.push({
        x,
        y,
        vx: rnd(-spd, spd),
        vy: rnd(-spd * 1.4, spd * 0.2),
        life: rnd(0.25, 0.6),
        col: cols[(Math.random() * cols.length) | 0],
      });
    }
  }

  /* ---------------- race lifecycle ---------------- */
  private startMpRace(pkt: RaceStartPacket): void {
    this.startRace({
      seed: pkt.seed,
      track: pkt.track,
      laps: pkt.laps,
      mp: { slots: pkt.slots, inf: pkt.inf, spectate: !!pkt.spectate },
    });
  }

  public startRace(o?: {
    seed?: number;
    track?: number;
    laps?: number;
    mode?: RaceModeId;
    weather?: WeatherId;
    timeOfDay?: TimeOfDayId;
    diff?: number;
    careerEventIdx?: number;
    mp?: { slots: number[]; inf: (PlayerNetInfo | null)[]; spectate?: boolean };
  }): void {
    const opts = o || {};
    const mp = opts.mp || null;
    const isCareer = !mp && typeof opts.careerEventIdx === 'number' && opts.careerEventIdx >= 0;
    const careerEv = isCareer ? CAREER_EVENTS[opts.careerEventIdx!] : null;

    const tk = mp
      ? opts.track! | 0
      : careerEv
        ? careerEv.track
        : typeof opts.track === 'number'
          ? opts.track
          : this.save.track;
    const mode: RaceModeId = mp
      ? 'classic'
      : careerEv
        ? careerEv.mode
        : opts.mode || this.save.opt.mode;
    const laps = mp
      ? clamp(opts.laps! | 0, 1, 3)
      : mode === 'knockout'
        ? 3
        : careerEv
          ? careerEv.laps
          : typeof opts.laps === 'number'
            ? opts.laps
            : this.save.opt.laps;
    const weather: WeatherId = mp
      ? 'clear'
      : careerEv
        ? careerEv.weather
        : opts.weather || this.save.opt.weather;
    const tod: TimeOfDayId = mp
      ? 'auto'
      : careerEv
        ? careerEv.timeOfDay
        : opts.timeOfDay || this.save.opt.timeOfDay;
    const T = this.buildTrack(tk);
    const isNight = tod === 'night' || (tod === 'auto' && !!T.defaultNight);

    const me = mp ? this.NET.slot : 0;
    const inf = mp ? opts.mp!.inf || [] : [];
    const mi = mp && me >= 0 ? inf[me] || { n: 'PLAYER', c: Math.max(0, me), k: 0 } : null;
    const carIdx = mp ? (mi ? mi.k : 0) : this.save.car;
    const car = this.effCar(carIdx);
    const cos = mp
      ? {
          paint: mi ? mi.c : 0,
          spoiler: mi?.sp || 0,
          taillight: mi?.tl || 0,
          stripe: mi?.st || 0,
        }
      : getCarCosmetics(this.save, carIdx);
    const myCol = mp ? PCOL[mi ? mi.c : 0] : getCarBodyColor(this.save, carIdx);
    const tlSpec = TAILLIGHTS[cos.taillight] || TAILLIGHTS[0];

    const r = mulberry(mp ? (opts.seed! | 0) + 1 : ((Date.now() & 0xffff) + 1));
    const g = mp && me >= 0 && me < 4 ? GRID[me] : { x: 0.25, p: 3 };

    const ghostData =
      !mp && mode === 'timetrial' && Array.isArray(this.save.ghosts[String(tk)])
        ? this.save.ghosts[String(tk)]
        : null;

    const R: RaceState = {
      T,
      trackIdx: tk,
      myName: mp ? (mi ? mi.n : this.save.name) : this.save.name,
      myC: mp ? (mi ? mi.c : this.save.col) : this.save.col,
      L: T.len,
      laps,
      total: T.len * laps,
      state: mp && mp.spectate ? 'go' : 'count',
      cd: mp && mp.spectate ? 0 : 3.4,
      t: 0,
      tm: 0,
      gt: 0,
      bgH: 0,
      bgX: 0,
      mp: !!mp,
      ns: 0,
      qt: 0,
      maxV: car.top / 4.6,
      car,
      carIdx,
      rank_live: mode === 'timetrial' || mode === 'checkpoint' ? 1 : 4,
      rank: 4,
      near: 0,
      crashes: 0,
      drift: 0,
      escapedPolice: 0,
      yieldedAmbulance: 0,
      finishT: 0,
      shake: 0,
      flash: 0,
      lastCd: 4,
      p: {
        pos: g.p,
        x: g.x,
        v: 0,
        st: 0,
        nit: 35,
        nOn: 0,
        hit: 0,
        drift: false,
        lapDone: 0,
        img: carSprite(myCol, car.acc2, car.model, {
          spoiler: cos.spoiler,
          taillight: cos.taillight,
          stripe: cos.stripe,
        }),
        tlColor: tlSpec.color || '#ff6060',
      },
      traffic: [],
      rivals: [],
      obs: [],
      dyn: [],
      mode,
      weather,
      isNight,
      isCareer,
      careerEventIdx: isCareer ? opts.careerEventIdx! : -1,
      dnf: false,
      dnfReason: '',
      lapStartTm: 0,
      bestLap: null,
      lastLapTm: null,
      ghostPlayback: ghostData,
      ghostRec: [],
      ghostImg:
        ghostData && ghostData.length > 1
          ? carSprite('#30e8ff', '#ffffff', car.model, { spoiler: cos.spoiler, stripe: cos.stripe })
          : null,
      ghostPos: 3,
      ghostX: 0.25,
      ghostActive: !!(ghostData && ghostData.length > 1),
      cpTimer: 24.0,
      nextCpPos: 480,
      cpInterval: 480,
      checkpointsHit: 0,
      koLapChecked: 0,
      ambCooldown: 14 + r() * 8,
      ambWarnT: 0,
      ambWarnLane: 0,
      policeActive: false,
      noBrakeWarnT: 0,
      spectating: !!(mp && mp.spectate),
      specTargetIdx: 0,
      time: 0,
      cash: 0,
      modeBonus: 0,
      starBonus: 0,
      earnedStars: 0,
      newBest: false,
      newBestLap: false,
    };

    // Populate traffic (Time Trial has clean track without traffic)
    if (mode !== 'timetrial') {
      const cols = ['#c8c8d0', '#3a8a4a', '#d8a030', '#4a5a9a', '#9a3a3a', '#e0e0e8', '#30a0a8'];
      let policeCount = 0;
      for (let p = 50; p < T.len; p += 40 + r() * 22) {
        const ln = (r() * LANES.length) | 0;
        const k = r();
        const col = cols[(r() * cols.length) | 0];
        if (!mp && k > 0.88 && policeCount < 3) {
          policeCount++;
          R.traffic.push(this.mkTraffic(p, ln, '#181b22', 6, r, 'police'));
        } else {
          const style = k < 0.3 ? 0 : k < 0.5 ? 1 : k < 0.65 ? 2 : k < 0.77 ? 3 : k < 0.84 ? 4 : 5;
          R.traffic.push(this.mkTraffic(p, ln, col, style, r, 'civilian'));
        }
        if (r() < 0.2) {
          R.traffic.push(
            this.mkTraffic(
              p + r() * 8,
              (ln + 1 + ((r() * 3) | 0)) % LANES.length,
              cols[(r() * cols.length) | 0],
              r() < 0.3 ? 2 : 0,
              r,
              'civilian',
            ),
          );
        }
      }
      // Ensure at least 2 police cars on road in SP
      if (!mp && policeCount < 2) {
        R.traffic.push(this.mkTraffic(260, 0, '#181b22', 6, r, 'police'));
        R.traffic.push(this.mkTraffic(960, 3, '#181b22', 6, r, 'police'));
      }
    }

    if (mp) {
      R.rivals = mp.slots
        .filter((sl) => sl !== me && sl >= 0 && sl < 4)
        .map((sl) => {
          const gg = GRID[sl];
          const f = inf[sl] || { n: 'P' + (sl + 1), c: sl, k: 0 };
          const cr = CARS[f.k];
          return {
            remote: 1,
            slot: sl,
            pos: gg.p,
            tp: gg.p,
            x: gg.x,
            tx: gg.x,
            v: 0,
            name: f.n,
            img: carSprite(PCOL[f.c], cr.acc2, cr.model, {
              spoiler: f.sp || 0,
              taillight: f.tl || 0,
              stripe: f.st || 0,
            }),
            bc: PCOL[f.c],
            fin: 0,
            ft: 0,
            rp: 0,
            nm: 0,
            col: PCOL[f.c],
          };
        });
    } else if (mode !== 'timetrial' && mode !== 'checkpoint') {
      const rc = ['#18a858', '#e8e8f0', '#e06820'];
      const names = ['SPEEDER', 'DRIFTER', 'RACER X'];
      const diffBase = careerEv ? careerEv.diff : typeof opts.diff === 'number' ? opts.diff : this.save.opt.diff;
      const skillScale = DIFFK[clamp(diffBase, 0, 2)] || 0.95;
      R.rivals = [0, 1, 2].map((i) => ({
        pos: 6 + i * 3.2,
        x: LANES[[0, 3, 1][i]],
        tx: LANES[[0, 3, 1][i]],
        v: 0,
        skill: (0.97 + i * 0.02) * (skillScale / (DIFFK[this.save.opt.diff] || 0.95)),
        name: names[i],
        bc: rc[i],
        img: carSprite(rc[i], '#f4f4f4', [3, 0, 5][i]),
        fin: 0,
        rp: 0,
        nm: 0,
        col: rc[i],
        eliminated: false,
      }));
    }

    this.R = R;
    this.rebuildObs();
    this.PT.length = 0;
    this.MSGS.length = 0;
    this.S.mode = 'race';
    this.sound.setMusic('race');
    this.ptrs.clear();
    this.recomputeTouch();
    this.syncBodyState();
  }

  private mkTraffic(
    p: number,
    ln: number,
    col: string,
    style: number,
    r: () => number,
    kind: 'civilian' | 'police' | 'ambulance',
  ): TrafficCar {
    const model = kind === 'police' ? 16 : kind === 'ambulance' ? 17 : 10 + style;
    const bc = kind === 'police' ? '#181b22' : kind === 'ambulance' ? '#ffffff' : style === 4 ? '#f0c020' : col;
    return {
      pos: p,
      p0: p,
      x: LANES[ln],
      tx: LANES[ln],
      v: kind === 'police' ? 18 : kind === 'ambulance' ? 42 : 10 + r() * 9,
      img: carSprite(bc, '#f4f4f4', model),
      bc,
      rp: 0,
      nm: 0,
      tr: 1,
      kind,
      chasing: false,
      chaseTime: 0,
      escaped: false,
      sirenT: 0,
    };
  }

  private rebuildObs(): void {
    const R = this.R;
    if (!R) return;
    R.obs = [
      ...R.traffic,
      ...R.rivals.filter((q) => !((q.remote && q.fin) || q.eliminated)),
    ];
    R.dyn = [...R.obs, R.p];
  }

  private cycleSpectateTarget(dir: number): void {
    const R = this.R;
    if (!R || !R.rivals.length) return;
    const active = R.rivals.filter((q) => !q.fin);
    const pool = active.length ? active : R.rivals;
    R.specTargetIdx = (R.specTargetIdx + dir + pool.length) % pool.length;
    this.sound.sfx('sel');
  }

  public pauseRace(): void {
    const R = this.R;
    if (this.S.mode !== 'race' || !R || R.state === 'done') return;
    if (R.mp) {
      if (R.qt > 0) {
        this.NET.leave();
      } else {
        R.qt = 2.2;
        this.msg('PRESS AGAIN TO QUIT', '#ff7070');
      }
      return;
    }
    this.S.mode = 'pause';
    this.S.sel = 0;
    for (const k in this.held) this.held[k] = 0;
    this.ptrs.clear();
    this.recomputeTouch();
    this.sound.silenceEngine();
    this.syncBodyState();
  }

  private updateRace(dt: number): void {
    const R = this.R;
    if (!R) return;
    const P = R.p;
    const T = R.T;
    const L = R.L;
    const car = R.car;
    const maxV = R.maxV;

    R.t += dt;
    if (R.qt > 0) R.qt -= dt;
    if (R.noBrakeWarnT > 0) R.noBrakeWarnT -= dt;
    if (R.ambWarnT > 0) R.ambWarnT -= dt;

    // Update rain streaks
    if (R.weather === 'rain') {
      for (const d of this.RAIN) {
        d.y += d.s * dt;
        d.x -= d.s * 0.22 * dt;
        if (d.y > H) {
          d.y = -d.l;
          d.x = Math.random() * (W + 40);
        }
        if (d.x < -20) d.x += W + 40;
      }
    }

    // Spectator mode for late joiners
    if (R.spectating && R.state !== 'finish') {
      this.updateDyn(dt);
      const active = R.rivals.filter((q) => !q.fin);
      const pool = active.length ? active : R.rivals;
      if (pool.length) {
        const tgt = pool[R.specTargetIdx % pool.length];
        R.bgH += this.curveAt(T, tgt.pos) * tgt.v * dt * 0.004;
        R.bgH *= 1 - dt * 0.35;
        R.bgX = clamp(R.bgH * 40 - tgt.x * 4, -40, 40);
      }
      this.sound.engineSound(0.25, 0, false, R.t);
      return;
    }

    const key = (k: string) => this.held[k] || this.tHeld[k];

    if (R.state === 'count') {
      R.cd -= dt;
      const n = Math.ceil(R.cd - 0.4);
      if (n !== R.lastCd) {
        R.lastCd = n;
        if (n >= 1 && n <= 3) this.sound.sfx('beep');
        else if (n <= 0) {
          this.sound.sfx('go');
          this.sound.vibrate(30);
          R.state = 'go';
          this.msg(
            R.mode === 'nobrakes'
              ? 'GO! NO BRAKES!'
              : R.mode === 'knockout'
                ? 'GO! DONT BE LAST!'
                : R.mode === 'checkpoint'
                  ? 'GO! HIT CHECKPTS!'
                  : 'GO!',
            '#40ff60',
          );
        }
      }
      if (R.state === 'count') {
        this.sound.engineSound(key('n') ? 0.6 : 0.12, 0, false, R.t);
        this.updateDyn(dt);
        return;
      }
    }

    const finished = R.state === 'finish';
    let steer = (key('r') ? 1 : 0) - (key('l') ? 1 : 0);
    if (!steer && this.save.opt.tilt && Math.abs(this.tiltSteer) > 0.01) {
      steer = this.tiltSteer;
    }
    const rawBrake = !!key('b');
    const mods = computeDrivingModifiers({
      weather: R.weather,
      mode: R.mode,
      brakeInput: rawBrake,
    });
    if (mods.blockedBrake && !finished && R.noBrakeWarnT <= 0) {
      R.noBrakeWarnT = 1.1;
      this.msg('NO BRAKES MODE!', '#ff6050');
      this.sound.sfx('no');
    }
    let brake = mods.effectiveBrake;
    if (finished) {
      steer = 0;
      brake = false;
    }

    P.st += (steer - P.st) * Math.min(1, dt * mods.steerInertia);
    const ratio = P.v / maxV;

    // Nitro
    const wantN = !finished && !!key('n') && P.nit > 0;
    if (wantN && !P.nOn && P.nit > 5) {
      P.nOn = 1;
      this.sound.sfx('nitro');
      this.sound.vibrate([35, 20, 55]);
    }
    if (!wantN) P.nOn = 0;
    if (P.nOn) {
      P.nit -= 36 * dt;
      if (P.nit <= 0) {
        P.nit = 0;
        P.nOn = 0;
      }
    }

    const drift = !finished && brake && Math.abs(P.st) > 0.3 && ratio > 0.45;
    P.drift = drift;

    // Speed
    const off = Math.abs(P.x) > 1.1;
    let cap = maxV * (P.nOn ? 1.22 : 1) * (off ? 0.5 : 1) * (R.weather === 'rain' ? 0.96 : 1);
    if (finished) cap = 0;
    if (brake || finished) {
      P.v -= maxV * (finished ? 0.35 : 0.95 * mods.brakeMult) * dt;
    } else if (P.v < cap) {
      P.v +=
        maxV *
        car.acc *
        (P.nOn ? 2.2 : 1) *
        (1.12 - (0.62 * P.v) / Math.max(1, cap)) *
        dt;
    } else {
      P.v -= maxV * (off ? 0.6 : 0.3) * dt;
    }
    if (drift) {
      P.v -= maxV * 0.12 * dt;
      P.nit = Math.min(100, P.nit + 16 * dt);
      R.drift += dt;
    }
    P.v = Math.max(0, P.v);

    // Lateral movement (with Rain grip multiplier!)
    const rt = P.v / maxV;
    P.x +=
      P.st *
      car.hand *
      mods.gripMult *
      1.7 *
      clamp(P.v / 10, 0, 1) *
      (drift ? 1.4 : 1) *
      dt;
    P.x -=
      this.curveAt(T, P.pos) *
      rt *
      rt *
      1.3 *
      mods.curvePushMult *
      (drift ? 0.35 : 1) *
      dt;

    if (P.x > 1.5 || P.x < -1.5) {
      const sgn = P.x > 0 ? 1 : -1;
      P.x = sgn * 1.5;
      P.v = Math.max(0, P.v - maxV * 0.7 * dt);
      R.shake = Math.max(R.shake, 0.15);
      this.spark(W / 2 + sgn * 24, PY - 4, 2, ['#ffe080', '#fff', '#ff9030']);
      if (P.hit <= 0) {
        P.hit = 0.4;
        this.sound.sfx('scrape');
        this.sound.vibrate(40);
      }
    }
    if (off) {
      R.shake = Math.max(R.shake, 0.08 * rt);
      if (Math.random() < 0.5) {
        this.spark(W / 2 + rnd(-22, 22), PY, 1, ['#8a6a3a', '#a08050'], 20);
      }
    }
    if (R.weather === 'rain' && rt > 0.35 && Math.random() < 0.55) {
      this.spark(W / 2 + rnd(-20, 20), PY - 1, 1, ['#9ad4ff', '#dceeff'], 16);
    }

    P.pos += P.v * dt;
    R.tm += dt;

    // Record & replay Ghost Car in Time Trial
    if (!finished && R.mode === 'timetrial') {
      recordGhostSample(R.ghostRec, R.tm, P.pos, P.x, P.st);
      if (R.ghostPlayback) {
        const gf = sampleGhostFrame(R.ghostPlayback, R.tm);
        if (gf) {
          R.ghostPos = gf.pos;
          R.ghostX = gf.x;
          R.ghostActive = !gf.done;
        }
      }
    }

    // Checkpoint Timer mode
    if (!finished && R.mode === 'checkpoint') {
      R.cpTimer -= dt;
      if (P.pos >= R.nextCpPos && P.pos < R.total) {
        R.checkpointsHit++;
        R.nextCpPos += R.cpInterval;
        const add = 12.5;
        R.cpTimer = Math.min(35, R.cpTimer + add);
        this.sound.sfx('checkpoint');
        this.sound.vibrate(25);
        this.msg('CHECKPOINT! +12.5S', '#40f0ff');
      }
      if (R.cpTimer <= 0) {
        R.cpTimer = 0;
        R.dnf = true;
        R.dnfReason = 'TIME UP!';
        R.state = 'finish';
        R.finishT = 0;
        R.time = R.tm;
        R.rank = 4;
        P.nOn = 0;
        this.sound.sfx('knockout');
        this.msg('TIME UP!', '#ff5040');
      }
    }

    // Lap tracking + Best Lap + Knockout evaluation
    const lapNow = Math.floor(P.pos / L);
    if (!finished && lapNow > P.lapDone) {
      const lapDuration = R.tm - R.lapStartTm;
      R.lapStartTm = R.tm;
      R.lastLapTm = lapDuration;
      if (R.bestLap === null || lapDuration < R.bestLap) {
        R.bestLap = lapDuration;
      }
      P.lapDone = lapNow;

      // Knockout check at end of each lap before final finish
      if (R.mode === 'knockout' && lapNow < R.laps && lapNow > R.koLapChecked) {
        R.koLapChecked = lapNow;
        const elim = evaluateKnockoutLap([
          { id: 'player', name: 'YOU', pos: P.pos, eliminated: false, isPlayer: true },
          ...R.rivals.map((rv, idx) => ({
            id: `r${idx}`,
            name: rv.name,
            pos: rv.pos,
            eliminated: !!rv.eliminated,
            isPlayer: false,
          })),
        ]);
        if (elim) {
          this.sound.sfx('knockout');
          if (elim.isPlayer) {
            R.dnf = true;
            R.dnfReason = 'KNOCKED OUT!';
            R.state = 'finish';
            R.finishT = 0;
            R.time = R.tm;
            R.rank = 1 + R.rivals.filter((rv) => !rv.eliminated && rv.pos > P.pos).length;
            P.nOn = 0;
            this.msg('KNOCKED OUT!', '#ff4040');
          } else {
            const rv = R.rivals.find((q) => q.name === elim.name && !q.eliminated);
            if (rv) {
              rv.eliminated = true;
              this.rebuildObs();
              this.msg(rv.name + ' OUT!', '#ff8040');
            }
          }
        }
      } else if (P.pos < R.total) {
        this.msg(lapNow + 1 === R.laps ? 'FINAL LAP!' : 'LAP ' + (lapNow + 1), '#40e0ff');
        this.sound.sfx('near');
      }
    }

    R.bgH += this.curveAt(T, P.pos) * P.v * dt * 0.004;
    R.bgH *= 1 - dt * 0.35;
    R.bgX = clamp(R.bgH * 40 - P.x * 4, -40, 40);
    P.hit = Math.max(0, P.hit - dt);

    // Spawn occasional approaching Ambulance from behind in non-MP, non-TT races
    if (!R.mp && R.mode !== 'timetrial' && !finished) {
      R.ambCooldown -= dt;
      if (R.ambCooldown <= 0) {
        R.ambCooldown = 22 + Math.random() * 14;
        // Pick the player's current nearest lane so the player must change lane!
        let closestLn = 0;
        let bestD = 99;
        LANES.forEach((ln, idx) => {
          const dd = Math.abs(ln - P.x);
          if (dd < bestD) {
            bestD = dd;
            closestLn = idx;
          }
        });
        const amb = this.mkTraffic(
          P.pos - 38,
          closestLn,
          '#ffffff',
          7,
          Math.random,
          'ambulance',
        );
        amb.v = Math.max(maxV * 1.16, P.v + 16);
        amb.ambActive = true;
        R.traffic.push(amb);
        this.rebuildObs();
        R.ambWarnT = 3.2;
        R.ambWarnLane = closestLn;
        this.sound.sfx('siren');
        this.msg('AMBULANCE! MOVE!', '#ff5050');
      }
    }

    this.updateDyn(dt);

    if (R.mp && ++R.ns % 3 === 0) {
      this.NET.send({
        t: 'S',
        i: this.NET.slot,
        p: +P.pos.toFixed(2),
        x: +P.x.toFixed(3),
        v: +P.v.toFixed(1),
      });
    }

    // Collisions & near misses vs traffic and rivals
    const obs = R.dyn;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (o === P) continue;
      const oc = o as TrafficCar | RivalCar;
      const rel = 'tr' in oc ? wrapRel(oc.pos, P.pos, L) : oc.pos - P.pos;
      const rp = oc.rp;
      const dx = Math.abs(P.x - oc.x);

      // Ambulance yield bonus when it passes cleanly in another lane
      if ('tr' in oc && oc.kind === 'ambulance' && oc.ambActive && !oc.ambYielded) {
        if (rp < 0 && rel >= 1.2 && dx >= 0.35 && !finished) {
          oc.ambYielded = true;
          R.yieldedAmbulance++;
          P.nit = Math.min(100, P.nit + 18);
          this.sound.sfx('near');
          this.msg('YIELDED! +NITRO', '#40ff90');
        }
      }

      if (Math.abs(rel) < 6 && Math.abs(rel - rp) < 5) {
        const cross = (rp > 0.4 && rel < -0.25) || (rp < -0.25 && rel > 0.4);
        if (dx < 0.3 && ((rel > -0.2 && rel < 0.35) || cross) && P.hit <= 0 && !finished) {
          P.hit = 1.2;
          const rear = rp >= 0;
          R.crashes++;
          P.v = rear ? Math.min(P.v, oc.v * 0.85) : P.v * 0.7;
          if (!rear && !('tr' in oc) && !oc.remote) oc.v = Math.min(oc.v + 4, maxV);
          const dir = P.x === oc.x ? (Math.random() < 0.5 ? -1 : 1) : P.x > oc.x ? 1 : -1;
          P.x += dir * 0.22;
          R.shake = 0.5;
          R.flash = 0.25;
          P.nOn = 0;
          this.spark(W / 2, PY - 10, 14, ['#ffe080', '#fff', '#ff9030', '#ff5020'], 80);
          this.sound.sfx('crash');
          this.sound.vibrate([90, 35, 130]);
          this.msg(
            'tr' in oc && oc.kind === 'police'
              ? 'BUSTED HIT!'
              : 'tr' in oc && oc.kind === 'ambulance'
                ? 'BLOCKED AMB!'
                : 'CRASH!',
            '#ff5040',
          );
        } else if (
          rp > 0 &&
          rel <= 0 &&
          !oc.nm &&
          dx >= 0.3 &&
          dx < 0.62 &&
          P.v > maxV * 0.45 &&
          P.hit <= 0 &&
          !finished
        ) {
          oc.nm = 1;
          R.near++;
          P.nit = Math.min(100, P.nit + 12);
          this.sound.sfx('near');
          this.msg('NEAR MISS! +NITRO', '#40ff90');
        }
        if (Math.abs(rel) > 3) oc.nm = 0;
      } else if (Math.abs(rel) > 8) {
        oc.nm = 0;
      }
      oc.rp = rel;
    }

    // Finish handling
    const activeRivals = R.rivals.filter((rv) => !rv.eliminated);
    const liveRank = () => 1 + activeRivals.filter((rv) => rv.pos > P.pos).length;
    if (!finished && P.pos >= R.total) {
      R.state = 'finish';
      R.finishT = 0;
      R.time = R.tm - (P.pos - R.total) / Math.max(1, P.v);
      const finalLap = R.time - R.lapStartTm;
      if (finalLap > 1 && (R.bestLap === null || finalLap < R.bestLap)) {
        R.bestLap = finalLap;
      }
      if (R.mode === 'timetrial') {
        recordGhostSample(R.ghostRec, R.time, R.total, P.x, P.st, 0);
        R.rank = 1;
      } else if (R.mode === 'checkpoint') {
        R.rank = 1;
      } else {
        R.rank =
          1 +
          activeRivals.filter((rv) => rv.fin && (!R.mp || (rv.ft || 0) <= R.time)).length;
      }
      if (R.mp) {
        this.NET.send({ t: 'F', i: this.NET.slot, tm: +R.time.toFixed(2) });
        // If other MP racers are still racing, allow spectating!
        if (R.rivals.some((rv) => !rv.fin)) {
          R.spectating = true;
          R.specTargetIdx = 0;
          this.msg('FINISHED! SPECTATING', '#40f0ff');
        } else {
          this.msg(R.rank === 1 ? 'YOU WIN!' : 'FINISH!', '#ffe040');
        }
      } else {
        this.msg(R.rank === 1 ? 'YOU WIN!' : 'FINISH!', '#ffe040');
      }
      this.sound.jingle();
      P.nOn = 0;
    }

    R.rank_live = liveRank();
    if (R.state === 'finish') {
      R.finishT += dt;
      // In MP, if spectating remaining racers, wait until all finish or user clicks Results
      const mpStillRacing = R.mp && R.spectating && R.rivals.some((rv) => !rv.fin);
      if (!mpStillRacing && R.finishT > 2.4) {
        this.endRace();
      }
    }

    // Particles (drift smoke + hot drift sparks + rain wheel spray + nitro plasma)
    if (drift && Math.random() < 0.85) {
      this.spark(W / 2 + rnd(-26, 26), PY - 2, 1, ['#e4e8f0', '#b4bcc8'], 16);
      if (Math.random() < 0.45) {
        this.spark(W / 2 + (P.st < 0 ? 22 : -22), PY - 3, 1, ['#ffe040', '#ff8020', '#ffffff'], 28);
      }
    }
    if (R.weather === 'rain' && P.v > maxV * 0.35 && Math.random() < 0.65) {
      this.spark(W / 2 + (Math.random() < 0.5 ? -22 : 22), PY - 2, 1, ['#b8e4ff', '#78b8e8', '#e8f6ff'], 22);
    }
    if (P.nOn) {
      this.spark(W / 2 + (Math.random() < 0.5 ? -15 : 15), PY - 2, 2, ['#40e0ff', '#ffffff', '#ffe040'], 24);
    }
    R.shake = Math.max(0, R.shake - dt * 1.2);
    R.flash = Math.max(0, R.flash - dt);
    this.sound.engineSound(rt, P.nOn ? 1 : 0, drift || off, R.t);
  }

  private updateDyn(dt: number): void {
    const R = this.R;
    if (!R) return;
    const L = R.L;
    const P = R.p;
    const maxV = R.maxV;
    const go = R.state !== 'count';
    if (go) R.gt += dt;

    let anyChase = false;
    const toRemove: TrafficCar[] = [];

    for (const tr of R.traffic) {
      if (tr.kind === 'police') {
        const rel = wrapRel(tr.pos, P.pos, L);
        if (go && !R.mp && !tr.chasing && !tr.escaped && Math.abs(rel) < 16 && P.v > maxV * 0.55) {
          tr.chasing = true;
          tr.chaseTime = 0;
          this.sound.sfx('siren');
          this.msg('POLICE PURSUIT!', '#40a8ff');
        }
        if (tr.chasing) {
          anyChase = true;
          tr.chaseTime = (tr.chaseTime || 0) + dt;
          tr.sirenT = (tr.sirenT || 0) + dt;
          if (tr.sirenT > 1.8) {
            tr.sirenT = 0;
            this.sound.sfx('siren');
          }
          // Police matches player speed + tries to pull alongside / intercept
          const targetV = clamp(P.v + (rel < 4 ? 7 : -3), 18, maxV * 1.07);
          tr.v += clamp(targetV - tr.v, -20 * dt, 22 * dt);
          tr.tx = clamp(P.x, -0.85, 0.85);
          tr.x += clamp(tr.tx - tr.x, -1.05 * dt, 1.05 * dt);
          tr.pos += tr.v * dt;
          // Escape condition: outrun police by 55 units or survive 12s
          if (rel < -52 || tr.chaseTime > 12) {
            tr.chasing = false;
            tr.escaped = true;
            tr.v = 15;
            if (R.state === 'go') {
              R.escapedPolice++;
              P.nit = Math.min(100, P.nit + 20);
              this.sound.sfx('near');
              this.msg('ESCAPED! +$150', '#60ff80');
            }
          }
        } else {
          tr.pos += tr.v * dt;
        }
      } else if (tr.kind === 'ambulance') {
        tr.pos += tr.v * dt;
        const rel = tr.pos - P.pos;
        if (rel > 90 || rel < -90) {
          toRemove.push(tr);
        }
      } else {
        tr.pos = tr.p0 + tr.v * R.gt;
      }
    }
    R.policeActive = anyChase;
    if (toRemove.length) {
      R.traffic = R.traffic.filter((t) => !toRemove.includes(t));
      this.rebuildObs();
    }

    const go2 = go ? 1 : 0;
    const obsAll = R.obs;
    for (const r of R.rivals) {
      if (r.eliminated) continue;
      if (r.remote) {
        if (!r.fin) {
          r.tp = (r.tp ?? r.pos) + r.v * dt;
          if (Math.abs(r.tp - r.pos) > 25) r.pos = r.tp;
          r.pos += (r.tp - r.pos) * Math.min(1, dt * 10);
          r.x += (r.tx - r.x) * Math.min(1, dt * 10);
        }
        continue;
      }
      const lead = r.pos - P.pos;
      const rub = lead < -45 ? 1.08 : lead > 80 ? 0.88 : 1;
      let cap = maxV * DIFFK[this.save.opt.diff] * (r.skill || 1) * rub * go2;
      let blk: { d: number; v: number } | null = null;
      for (const o of obsAll) {
        if (o === r) continue;
        const d = wrapRel(o.pos, r.pos, L);
        if (d > 0 && d < 13 && Math.abs(o.x - r.tx) < 0.4) {
          if (!blk || d < blk.d) blk = { d, v: o.v };
        }
      }
      if (blk) {
        let best: number | null = null;
        let bd = 9;
        for (const ln of LANES) {
          if (Math.abs(ln - r.tx) < 0.1) continue;
          let free = true;
          for (const o of obsAll) {
            if (o === r) continue;
            const d = wrapRel(o.pos, r.pos, L);
            if (d > -5 && d < 16 && Math.abs(o.x - ln) < 0.4) {
              free = false;
              break;
            }
          }
          if (free && Math.abs(ln - r.tx) < bd) {
            bd = Math.abs(ln - r.tx);
            best = ln;
          }
        }
        if (best !== null && bd < 0.8) r.tx = best;
        else cap = Math.min(cap, blk.v * 1.02);
      }
      if (r.fin) cap = Math.min(cap, maxV * 0.3);
      r.v += clamp(cap - r.v, -24 * dt, maxV * 0.24 * dt);
      r.x += clamp(r.tx - r.x, -1.3 * dt, 1.3 * dt);
      r.pos += r.v * dt;
      if (!r.fin && r.pos >= R.total) r.fin = 1;
    }
  }

  private endRace(): void {
    const R = this.R;
    if (!R) return;
    R.state = 'done';
    if (R.mp) {
      R.cash = 0;
      R.newBest = false;
      this.S.mode = 'result';
      this.S.sel = 0;
      this.sound.setMusic('menu');
      this.sound.silenceEngine();
      this.syncBodyState();
      return;
    }

    // Career star update
    let newStars = 0;
    if (R.isCareer && R.careerEventIdx >= 0) {
      const earned = starsForRank(R.rank, R.dnf);
      R.earnedStars = earned;
      const prev = this.save.careerStars[R.careerEventIdx] || 0;
      if (earned > prev) {
        newStars = earned - prev;
        this.save.careerStars[R.careerEventIdx] = earned;
      }
    }

    const pay = computeRaceRewards({
      rank: R.rank,
      diff: R.isCareer ? CAREER_EVENTS[R.careerEventIdx].diff : this.save.opt.diff,
      near: R.near,
      drift: R.drift,
      escapedPolice: R.escapedPolice,
      yieldedAmbulance: R.yieldedAmbulance,
      mode: R.mode,
      dnf: R.dnf,
      isCareer: R.isCareer,
      careerEventIdx: R.careerEventIdx,
      newCareerStars: newStars,
    });
    R.cash = pay.cash;
    R.modeBonus = pay.modeBonus;
    R.starBonus = pay.starBonus;
    this.save.cash += R.cash;

    if (!R.dnf) {
      const rec = updateBestRecords(this.save, R.trackIdx, R.laps, R.time, R.bestLap);
      R.newBest = rec.newBestTime;
      R.newBestLap = rec.newBestLap;

      // Save Time Trial ghost if it's a new best or first ghost on this track
      if (
        R.mode === 'timetrial' &&
        R.ghostRec.length > 2 &&
        (R.newBest || !this.save.ghosts[String(R.trackIdx)])
      ) {
        this.save.ghosts[String(R.trackIdx)] = R.ghostRec;
      }
    }

    this.persist();
    this.S.mode = 'result';
    this.S.sel = 0;
    this.sound.setMusic('menu');
    this.sound.silenceEngine();
    this.syncBodyState();
  }

  /* ---------------- HUD & Drawing Helpers ---------------- */
  private starPath(cx: number, cy: number, r: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  private star(cx: number, cy: number, r: number, col = '#ffd21a'): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#000';
    this.starPath(cx + 1, cy + 1, r);
    ctx.fill();
    ctx.fillStyle = col;
    this.starPath(cx, cy, r);
    ctx.fill();
  }

  private panel(x: number, y: number, w: number, h: number, a = 0.6): void {
    const ctx = this.ctx;
    // Fast layered pixel panel (zero per-frame gradient allocations for 240x360 keypad phones)
    ctx.fillStyle = `rgba(10,14,34,${Math.min(0.95, a + 0.06)})`;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = `rgba(22,34,68,${Math.min(0.45, a * 0.45)})`;
    ctx.fillRect(x + 1, y + 1, w - 2, Math.min(12, Math.max(2, h >> 2)));
    ctx.fillStyle = 'rgba(130,200,255,0.30)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillStyle = 'rgba(120,180,255,0.14)';
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
  }

  private drawCheckeredBar(x: number, y: number, w: number, h = 4): void {
    const ctx = this.ctx;
    const sz = Math.max(2, h >> 1);
    const cols = Math.ceil(w / sz);
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < 2; r++) {
        ctx.fillStyle = (c + r) & 1 ? 'rgba(255,224,64,0.85)' : 'rgba(18,22,40,0.9)';
        ctx.fillRect(x + c * sz, y + r * sz, Math.min(sz, x + w - (x + c * sz)), sz);
      }
    }
  }

  private drawShowroomStage(
    x: number,
    y: number,
    w: number,
    h: number,
    img: MippedCanvas,
    cw: number,
    ch: number,
  ): void {
    const ctx = this.ctx;
    this.panel(x, y, w, h, 0.78);
    // Clean showroom floor pad (zero glow, zero per-frame gradient allocations)
    const cx = x + w / 2;
    const fy = y + h - 10;
    ctx.fillStyle = 'rgba(120,210,255,0.18)';
    ctx.fillRect(x + 18, fy, w - 36, 1);
    ctx.fillStyle = 'rgba(255,224,64,0.28)';
    ctx.fillRect(cx - cw * 0.44, fy + 2, cw * 0.88, 2);

    const carX = Math.round(cx - cw / 2);
    const carY = Math.round(y + (h - ch) / 2 - 1);
    this.blit(img, carX, carY, cw, ch);
  }

  private drawConfetti(seed = 13): void {
    const ctx = this.ctx;
    const cols = ['#ffe040', '#40f0ff', '#60ff80', '#ff60b8', '#ffffff'];
    const count = this.QSTEP > 2 ? 10 : 18;
    for (let i = 0; i < count; i++) {
      const x = ((i * 37 + seed * 19 + Math.sin(this.S.t * 2.4 + i) * 14) % W + W) % W;
      const y = ((i * 29 + this.S.t * (38 + (i % 4) * 14)) % (H + 16)) - 8;
      ctx.fillStyle = cols[i % cols.length];
      const sz = i % 3 === 0 ? 3 : 2;
      ctx.fillRect(x | 0, y | 0, sz, sz);
    }
  }

  private onlineTag(x: number, y: number, sc: number): void {
    this.text(this.netUp ? 'ONLINE' : 'OFFLINE', x, y, sc, this.netUp ? '#40ff60' : '#ff5050', 2);
  }

  private drawCar(
    P: { img: MippedCanvas; tlColor?: string },
    bx: number,
    by: number,
    tilt: number,
    braking: boolean,
    nOn: number,
  ): void {
    const ctx = this.ctx;
    const img = P.img;
    const w = (CARW * HWB) / ZP * VS;
    const h = (w * img.height) / img.width;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tilt);

    // Crisp ground shadow (no underglow)
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(-w * 0.46, -2, w * 0.92, 4);

    // Nitro exhaust flames
    if (nOn) {
      const f = 9 + Math.random() * 10;
      for (const side of [-1, 1]) {
        const ex = side * w * 0.28;
        ctx.fillStyle = '#40e8ff';
        ctx.fillRect(ex - 3.5, -4, 7, f);
        ctx.fillStyle = '#ffe040';
        ctx.fillRect(ex - 2, -4, 4, f * 0.72);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ex - 1, -4, 2, f * 0.45);
      }
    }

    const iw = Math.round(w);
    const ih = Math.round(h);
    if (!img._p || img._p.width !== iw) {
      const n = mk(iw, ih);
      n[1].imageSmoothingEnabled = iw < 48;
      n[1].drawImage(iw < 48 ? mip(img, iw) : img, 0, 0, iw, ih);
      img._p = n[0];
    }
    ctx.drawImage(img._p, -iw / 2, -ih, iw, ih);

    // Crisp solid brake lamps only when braking (no glowing halo)
    if (braking) {
      ctx.fillStyle = P.tlColor || '#ff3030';
      ctx.fillRect(-w * 0.45, -h * 0.49, w * 0.2, 3);
      ctx.fillRect(w * 0.25, -h * 0.49, w * 0.2, 3);
    }
    ctx.restore();
  }

  private drawHUD(): void {
    const R = this.R!;
    const ctx = this.ctx;
    const P = R.p;
    const activeCount = R.rivals.filter((rv) => !rv.eliminated).length + 1;
    const lap = Math.min(R.laps, Math.floor(P.pos / R.L) + 1);

    this.panel(0, 0, W, 38, 0.72);

    if (R.spectating) {
      const active = R.rivals.filter((q) => !q.fin);
      const pool = active.length ? active : R.rivals;
      const tgt = pool.length ? pool[R.specTargetIdx % pool.length] : null;
      this.text('WATCHING', 6, 5, 2, '#40f0ff');
      this.text(tgt ? tgt.name : 'RACE', 6, 22, 2, tgt ? tgt.col : '#fff');
      this.onlineTag(W - 6, 5, 1);
      if (R.state === 'finish') {
        this.button(142, 18, 92, 18, 'RESULTS', '#ffe040', () => this.endRace(), 1);
      } else {
        this.text('< > CAM', W - 6, 22, 1, '#bcd', 2);
      }
      this.addHit(0, 120, 60, 120, () => this.cycleSpectateTarget(-1));
      this.addHit(W - 60, 120, 60, 120, () => this.cycleSpectateTarget(1));
    } else {
      if (R.mode === 'checkpoint') {
        this.text(
          'TIME ' + R.cpTimer.toFixed(1),
          6,
          5,
          2,
          R.cpTimer < 6 ? '#ff4040' : '#ffe040',
          0,
          '#000',
          1,
        );
      } else if (R.mode === 'timetrial') {
        this.text('TRIAL', 6, 5, 2, '#40f0ff');
      } else if (R.mode === 'knockout') {
        this.text('KO ' + R.rank_live + '/' + activeCount, 6, 5, 2, R.rank_live === activeCount ? '#ff5050' : '#ffe040');
      } else {
        this.text('POS ' + R.rank_live + '/' + activeCount, 6, 5, 2, '#ffe040');
      }
      this.text('LAP ' + lap + '/' + R.laps, W - 6, 5, 2, '#fff', 2);
      this.text(fmt(R.tm), 6, 22, 2, '#fff', 0, '#000', 1);
      if (R.mp) {
        this.onlineTag(W - 6, 22, 2);
      } else {
        ctx.fillStyle = '#fff';
        ctx.fillRect(W - 22, 22, 6, 13);
        ctx.fillRect(W - 12, 22, 6, 13);
      }
    }

    // Progress bar with finish flag pip
    ctx.fillStyle = 'rgba(4,8,20,.78)';
    ctx.fillRect(6, 41, W - 12, 8);
    ctx.fillStyle = 'rgba(130,190,255,.32)';
    ctx.fillRect(7, 43, W - 14, 4);
    for (const r of R.rivals) {
      if (r.eliminated) continue;
      ctx.fillStyle = r.col;
      ctx.fillRect(6 + clamp(r.pos / R.total, 0, 1) * (W - 18), 40, 5, 10);
    }
    if (R.mode === 'timetrial' && R.ghostActive) {
      ctx.fillStyle = '#40f0ff';
      ctx.fillRect(6 + clamp(R.ghostPos / R.total, 0, 1) * (W - 18), 40, 5, 10);
    }
    if (!R.spectating || R.state === 'finish') {
      ctx.fillStyle = '#ffe040';
      ctx.fillRect(6 + clamp(P.pos / R.total, 0, 1) * (W - 18) - 1, 39, 7, 12);
    }

    // Mode / Siren / Ghost alerts below progress bar (bold sc=2 for emergency sirens!)
    if (R.policeActive) {
      const fl = ((performance.now() / 150) | 0) & 1;
      this.text('POLICE CHASE!', W / 2, 54, 2, fl ? '#40b8ff' : '#ff4848', 1);
    } else if (R.ambWarnT > 0) {
      const fl = ((performance.now() / 120) | 0) & 1;
      this.text('AMBULANCE!', W / 2, 54, 2, fl ? '#ff4040' : '#ffffff', 1);
    } else if (R.mode === 'nobrakes' && R.t < 10) {
      this.text('NO BRAKES', W / 2, 54, 2, '#ff8050', 1);
    } else if (R.mode === 'timetrial' && !R.ghostPlayback && R.t < 8) {
      this.text('SET GHOST RUN', W / 2, 54, 2, '#40f0ff', 1);
    }

    // Tilt steering level indicator
    if (this.save.opt.tilt && !R.spectating) {
      const ty = R.policeActive || R.ambWarnT > 0 ? 72 : 53;
      ctx.fillStyle = 'rgba(0,0,0,.66)';
      ctx.fillRect(68, ty, 104, 9);
      this.text('TILT', 72, ty + 1, 1, '#9bc');
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fillRect(104, ty + 3, 64, 3);
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.fillRect(135, ty + 1, 2, 7);
      ctx.fillStyle = '#40e0ff';
      ctx.fillRect(134 + this.tiltSteer * 28, ty + 1, 4, 7);
    }

    // Bottom cockpit HUD: crisp sc=3 KMH + Gear + Segmented RPM + Animated Nitro bar
    const kmh = Math.round(P.v * 4.6);
    const speedRatio = clamp(P.v / Math.max(1, R.maxV), 0, 1.25);
    const gear = clamp(Math.floor(speedRatio * 5.2) + 1, 1, 6);
    const rpmFrac = clamp((speedRatio * 5.2) % 1 || (speedRatio > 0.1 ? 0.95 : 0), 0.08, 1);

    this.panel(0, 288, W, 32, 0.8);
    // Segmented micro RPM strip along the very top of bottom HUD (left half)
    for (let s = 0; s < 12; s++) {
      const lit = s / 12 < rpmFrac || (P.nOn && s < 12);
      ctx.fillStyle = !lit
        ? '#141a2c'
        : s >= 10
          ? '#ff4040'
          : s >= 7
            ? '#ffe040'
            : '#40e8ff';
      ctx.fillRect(6 + s * 10, 290, 8, 3);
    }

    this.text(kmh, 76, 295, 3, P.nOn ? '#80f4ff' : '#fff', 2, '#000', 1);
    this.text('KMH', 80, 296, 2, '#9bc');
    this.text('G' + gear, 80, 311, 1, gear >= 5 ? '#ffe040' : '#40e0ff');

    this.text(P.nit >= 100 ? 'NITRO MAX' : 'NITRO', 132, 291, 1, P.nOn ? '#ffffff' : P.nit >= 100 ? '#ffe040' : '#40c8ff');
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(132, 302, 102, 14);
    const nw = (98 * P.nit) / 100;
    ctx.fillStyle = P.nOn ? '#70f4ff' : P.nit >= 100 ? '#ffe040' : '#30b8ff';
    ctx.fillRect(134, 304, nw, 10);
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.fillRect(134, 304, nw, 2);
    for (let i = 1; i < 10; i++) {
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(134 + i * 9.8, 304, 1, 10);
    }

    // Transient center messages
    for (const m of this.MSGS) {
      m.life -= this.FDT;
      if (m.life > 0) this.text(m.t, W / 2, 74 - (1.4 - m.life) * 8, 2, m.col, 1);
    }
    if (this.MSGS.length && this.MSGS[0].life <= 0) this.MSGS.length = 0;

    if (R.state === 'count') {
      const n = Math.ceil(R.cd - 0.4);
      if (n >= 1 && n <= 3) {
        const f = (R.cd - 0.4) % 1;
        this.text(n, W / 2, 96 + (1 - f) * 6, 8, f > 0.15 ? '#ffe040' : '#fff', 1);
      } else if (n >= 4) {
        this.text('GET READY', W / 2, 100, 2, '#ffe040', 1);
      }
    }
    if (R.t < 8 && R.state === 'go' && this.S.mode === 'race' && !R.spectating) {
      this.text('NITRO: 5/SPACE', W / 2, 214, 2, '#aef', 1);
    }
    if (R.mp && R.state === 'count') {
      this.text(R.myName, W / 2, 150, 2, PCOL[R.myC], 1);
    }
    if (this.touchSeen && !this.padVis && !R.spectating) this.drawTouch();
  }

  private drawTouch(): void {
    const ctx = this.ctx;
    const BTN = this.getCanvasTouchBtns();
    ctx.globalAlpha = 0.5;
    for (const k in BTN) {
      const b = BTN[k];
      ctx.fillStyle = this.tHeld[k] ? '#ffe040' : '#0a0e1e';
      ctx.fillRect(b[0], b[1], b[2], b[3]);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.strokeRect(b[0] + 0.5, b[1] + 0.5, b[2] - 1, b[3] - 1);
    }
    ctx.globalAlpha = 0.95;
    const lbl: Record<string, string> = { l: '<', r: '>', b: 'BRK', n: 'NOS' };
    for (const k in BTN) {
      const b = BTN[k];
      const big = k === 'l' || k === 'r';
      this.text(
        lbl[k],
        b[0] + b[2] / 2,
        b[1] + b[3] / 2 - (big ? 10 : 7),
        big ? 4 : 2,
        this.tHeld[k] ? '#000' : '#fff',
        1,
        null,
      );
    }
    ctx.globalAlpha = 1;
  }

  private drawRainOverlay(): void {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(180, 220, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of this.RAIN) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.l * 0.22, d.y + d.l);
    }
    ctx.stroke();
  }

  private drawRace(): void {
    const R = this.R!;
    const ctx = this.ctx;
    const P = R.p;
    const shx = R.shake ? rnd(-1, 1) * R.shake * 5 : 0;
    const shy = R.shake ? rnd(-1, 1) * R.shake * 4 : 0;
    this.hits = [];

    // Choose camera target (player or spectated racer)
    let camPos = P.pos;
    let camX = P.x;
    let drawSelf = true;
    let specRival: RivalCar | null = null;
    if (R.spectating && R.rivals.length) {
      const active = R.rivals.filter((q) => !q.fin);
      const pool = active.length ? active : R.rivals;
      specRival = pool[R.specTargetIdx % pool.length];
      camPos = specRival.pos;
      camX = specRival.x;
      drawSelf = false;
    }

    const dynList = specRival ? R.obs.filter((o) => o !== specRival) : R.obs;

    ctx.save();
    ctx.translate(shx | 0, shy | 0);
    this.drawWorld(R.T, camPos, camX, R.bgX || 0, dynList, R.isNight, R.weather, {
      ghost:
        R.mode === 'timetrial' && R.ghostActive && R.ghostImg
          ? { pos: R.ghostPos, x: R.ghostX, img: R.ghostImg }
          : undefined,
      checkpointPos: R.mode === 'checkpoint' ? R.nextCpPos : undefined,
    });

    if (drawSelf) {
      const tilt = P.st * 0.06 + (P.drift ? Math.sign(P.st) * 0.16 : 0);
      this.drawCar(
        P,
        W / 2 + (P.drift ? Math.sign(P.st) * 3 : 0),
        PY,
        tilt,
        !!(this.held.b || this.tHeld.b) && R.mode !== 'nobrakes',
        P.nOn,
      );
    } else if (specRival) {
      this.drawCar({ img: specRival.img }, W / 2, PY, 0, false, 0);
    }
    ctx.restore();

    if (R.weather === 'rain') {
      this.drawRainOverlay();
    }

    // Particles
    for (let i = this.PT.length - 1; i >= 0; i--) {
      const p = this.PT[i];
      p.life -= this.FDT;
      if (p.life <= 0) {
        this.PT.splice(i, 1);
        continue;
      }
      p.x += p.vx * this.FDT;
      p.y += p.vy * this.FDT;
      p.vy += 120 * this.FDT;
      ctx.fillStyle = p.col;
      ctx.fillRect(p.x | 0, p.y | 0, 2, 2);
    }

    // Crisp dynamic speed lines (cyan + pure white streaks)
    if (P.nOn && this.QSTEP < 3 && !R.spectating) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.283 + ((R.t * 8) % 1) * 0.45;
        const r0 = 62 + ((R.t * 460 + i * 47) % 92);
        const r1 = r0 + 46;
        ctx.fillStyle = i & 1 ? 'rgba(90,230,255,.42)' : 'rgba(255,255,255,.38)';
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r0 * 1.2, 150 + Math.sin(a) * r0);
        ctx.lineTo(W / 2 + Math.cos(a) * r1 * 1.2, 150 + Math.sin(a) * r1);
        ctx.lineTo(W / 2 + Math.cos(a + 0.045) * r1 * 1.2, 150 + Math.sin(a + 0.045) * r1);
        ctx.fill();
      }
    }
    if (R.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${R.flash * 1.4})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (P.nOn && !R.spectating) {
      ctx.fillStyle = 'rgba(32,175,255,.12)';
      ctx.fillRect(0, 0, W, H);
    }
    this.drawHUD();
  }

  private drawRaceFrozen(): void {
    const R = this.R!;
    const P = R.p;
    this.drawWorld(R.T, P.pos, P.x, R.bgX || 0, R.obs, R.isNight, R.weather);
    this.drawCar(P, W / 2, PY, 0, false, 0);
    this.drawHUD();
  }

  /* ---------------- menus ---------------- */
  private bgWorld(
    trackIdx: number,
    dt: number,
    weather: WeatherId = 'clear',
    timeOfDay: TimeOfDayId = 'auto',
  ): BuiltTrack {
    const T = this.buildTrack(trackIdx);
    this.demo.pos += 34 * dt;
    const wob = Math.sin(this.S.t * 0.7) * 0.25;
    const isNight = timeOfDay === 'night' || (timeOfDay === 'auto' && !!T.defaultNight);
    this.drawWorld(T, this.demo.pos, wob, Math.sin(this.S.t * 0.25) * 25, null, isNight, weather);
    if (weather === 'rain') {
      for (const d of this.RAIN) {
        d.y += d.s * dt;
        d.x -= d.s * 0.22 * dt;
        if (d.y > H) {
          d.y = -d.l;
          d.x = Math.random() * (W + 40);
        }
        if (d.x < -20) d.x += W + 40;
      }
      this.drawRainOverlay();
    }
    return T;
  }

  private dim(a: number): void {
    this.ctx.fillStyle = `rgba(6,8,22,${a})`;
    this.ctx.fillRect(0, 0, W, H);
  }

  private addHit(x: number, y: number, w: number, h: number, fn: (x: number, y: number) => void): void {
    this.hits.push({ x, y, w, h, fn });
  }

  private button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    col: string,
    fn: () => void,
    sc = 2,
    active = true,
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = active ? 'rgba(184,124,20,0.44)' : 'rgba(18,30,62,0.86)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = active ? 'rgba(255,214,64,0.20)' : 'rgba(54,88,150,0.28)';
    ctx.fillRect(x + 4, y + 1, w - 4, Math.max(2, h >> 1));
    ctx.fillStyle = active ? '#ffe040' : '#40b8ff';
    ctx.fillRect(x, y, 4, h);
    ctx.fillStyle = active ? 'rgba(255,244,168,0.44)' : 'rgba(130,205,255,0.34)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = active ? 'rgba(255,200,40,0.28)' : 'rgba(100,170,255,0.2)';
    ctx.fillRect(x, y + h - 1, w, 1);
    this.text(label, x + w / 2, y + (h - sc * 7) / 2, sc, col, 1);
    this.addHit(x, y, w, h, fn);
  }

  private bar(x: number, y: number, w: number, v: number, col: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(x, y, w, 9);
    ctx.fillStyle = col;
    ctx.fillRect(x + 1, y + 1, (w - 2) * v, 7);
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.fillRect(x + 1, y + 1, (w - 2) * v, 2);
    for (let i = 1; i < 6; i++) {
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(x + 1 + ((w - 2) * i) / 6, y + 1, 1, 7);
    }
  }

  private listMenu(items: MenuItem[], y0: number, rowH: number, title?: string, maxVis = 8): void {
    const ctx = this.ctx;
    const total = items.length;
    let start = 0;
    let count = total;
    if (total > maxVis) {
      count = maxVis;
      if (this.S.sel < this.S.optScroll) this.S.optScroll = this.S.sel;
      if (this.S.sel >= this.S.optScroll + maxVis) this.S.optScroll = this.S.sel - maxVis + 1;
      this.S.optScroll = clamp(this.S.optScroll, 0, total - maxVis);
      start = this.S.optScroll;
    }

    this.panel(8, y0 - 8, W - 16, count * rowH + 6, 0.72);
    if (title) this.text(title, W / 2, y0 - 30, 2, '#ffe040', 1);

    for (let slot = 0; slot < count; slot++) {
      const i = start + slot;
      const it = items[i];
      const y = y0 + slot * rowH;
      const sel = i === this.S.sel;
      const lab = typeof it.t === 'function' ? it.t() : it.t;
      this.addHit(8, y - 5, W - 16, rowH - 2, () => {
        if (this.S.sel === i) {
          this.sound.sfx('ok');
          it.a(0);
        } else {
          this.S.sel = i;
          this.sound.sfx('sel');
          if (!it.v) it.a(0);
        }
      });
      if (sel) {
        ctx.fillStyle = 'rgba(210,152,32,0.42)';
        ctx.fillRect(10, y - 5, W - 20, rowH - 2);
        ctx.fillStyle = 'rgba(255,220,80,0.16)';
        ctx.fillRect(14, y - 4, W - 24, Math.max(2, (rowH - 2) >> 1));
        ctx.fillStyle = '#ffe040';
        ctx.fillRect(10, y - 5, 4, rowH - 2);
        ctx.fillStyle = 'rgba(255,244,180,0.42)';
        ctx.fillRect(10, y - 5, W - 20, 1);
      }
      this.text(lab, W / 2, y - 5 + (rowH - 14) / 2, 2, sel ? '#ffe040' : '#fff', 1);
      if (it.v && sel) {
        this.text('<', 18, y - 5 + (rowH - 14) / 2, 2, '#ffe040');
        this.text('>', W - 18, y - 5 + (rowH - 14) / 2, 2, '#ffe040', 2);
        this.addHit(8, y - 5, 40, rowH - 2, () => {
          this.S.sel = i;
          this.sound.sfx('sel');
          it.a(-1);
        });
        this.addHit(W - 48, y - 5, 40, rowH - 2, () => {
          this.S.sel = i;
          this.sound.sfx('sel');
          it.a(1);
        });
      }
    }

    if (total > maxVis) {
      if (start > 0) this.text('^ MORE ^', W / 2, y0 - 15, 1, '#9bc', 1);
      if (start + count < total) this.text('V MORE V', W / 2, y0 + count * rowH + 1, 1, '#9bc', 1);
    }
  }

  private requestTiltPermission(): void {
    const doe = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (doe && typeof doe.requestPermission === 'function') {
      doe.requestPermission().catch(() => {});
    }
  }

  private menuItems(): MenuItem[] {
    switch (this.S.mode) {
      case 'main':
        return [
          { t: 'RACE', a: () => this.go('track') },
          { t: 'CAREER', a: () => this.go('career') },
          { t: 'MULTIPLAYER', a: () => this.go('mp') },
          { t: 'GARAGE', a: () => this.go('garage') },
          {
            t: 'BEST TIMES',
            a: () => {
              this.S.boardFrom = 'main';
              this.go('board');
            },
          },
          { t: 'OPTIONS', a: () => this.go('opts') },
          { t: 'HELP', a: () => this.go('help') },
        ];
      case 'opts':
        return [
          {
            t: () => 'SFX: ' + (this.save.opt.sfx ? 'ON' : 'OFF'),
            v: 1,
            a: () => {
              this.save.opt.sfx ^= 1;
              this.sound.sfxEnabled = !!this.save.opt.sfx;
              this.sound.applyVol();
              this.persist();
              this.sound.sfx('ok');
            },
          },
          {
            t: () => 'MUSIC: ' + (this.save.opt.mus ? 'ON' : 'OFF'),
            v: 1,
            a: () => {
              this.save.opt.mus ^= 1;
              this.sound.musEnabled = !!this.save.opt.mus;
              this.sound.applyVol();
              this.persist();
            },
          },
          {
            t: () => 'LEVEL: ' + DIFFS[this.save.opt.diff],
            v: 1,
            a: (d) => {
              this.save.opt.diff = (this.save.opt.diff + (d || 1) + 3) % 3;
              this.persist();
            },
          },
          {
            t: () => 'LAPS: ' + this.save.opt.laps,
            v: 1,
            a: (d) => {
              this.save.opt.laps = ((this.save.opt.laps - 1 + (d || 1) + 3) % 3) + 1;
              this.persist();
            },
          },
          {
            t: () => 'GFX: ' + GFXN[this.save.opt.gfx],
            v: 1,
            a: (d) => {
              this.save.opt.gfx = (this.save.opt.gfx + (d || 1) + 4) % 4;
              if (!this.save.opt.gfx) this.QSTEP = 2;
              this.applyGfx();
              this.persist();
            },
          },
          {
            t: () => 'PAD: ' + ['AUTO', 'ON', 'OFF'][this.save.opt.pad | 0],
            v: 1,
            a: (d) => {
              this.save.opt.pad = ((this.save.opt.pad | 0) + (d || 1) + 3) % 3;
              this.persist();
              this.resize();
            },
          },
          {
            t: () => 'HAND: ' + (this.save.opt.leftHand ? 'LEFT' : 'RIGHT'),
            v: 1,
            a: () => {
              this.save.opt.leftHand ^= 1;
              this.persist();
              this.resize();
            },
          },
          {
            t: () => 'VIBRATE: ' + (this.save.opt.vib ? 'ON' : 'OFF'),
            v: 1,
            a: () => {
              this.save.opt.vib ^= 1;
              this.sound.vibEnabled = !!this.save.opt.vib;
              if (this.save.opt.vib) this.sound.vibrate(35);
              this.persist();
            },
          },
          {
            t: () => 'TILT: ' + (this.save.opt.tilt ? 'ON' : 'OFF'),
            v: 1,
            a: () => {
              this.save.opt.tilt ^= 1;
              if (this.save.opt.tilt) this.requestTiltPermission();
              this.persist();
              this.syncBodyState();
            },
          },
          {
            t: () => (this.S.confirm ? 'SURE? PRESS' : 'RESET DATA'),
            a: () => {
              if (this.S.confirm) {
                const o = this.save.opt;
                this.save = createDefaultSave();
                this.save.opt = o;
                this.persist();
                this.S.confirm = 0;
                this.S.gi = 0;
              } else {
                this.S.confirm = 1;
              }
            },
          },
          { t: 'BACK', a: () => this.go('main') },
        ];
      case 'pause':
        return [
          {
            t: 'RESUME',
            a: () => {
              this.S.mode = 'race';
              this.sound.resume();
              this.syncBodyState();
            },
          },
          {
            t: 'RESTART',
            a: () =>
              this.startRace(
                this.R?.isCareer ? { careerEventIdx: this.R.careerEventIdx } : undefined,
              ),
          },
          {
            t: () => 'SFX: ' + (this.save.opt.sfx ? 'ON' : 'OFF'),
            v: 1,
            a: () => {
              this.save.opt.sfx ^= 1;
              this.sound.sfxEnabled = !!this.save.opt.sfx;
              this.sound.applyVol();
              this.persist();
            },
          },
          {
            t: 'QUIT',
            a: () => {
              this.go('main');
              this.sound.setMusic('menu');
            },
          },
        ];
      case 'mp':
        return [
          { t: 'HOST GAME', a: () => this.NET.hostGame() },
          {
            t: 'JOIN GAME',
            a: () => {
              this.S.jc = this.S.jc || ['A', 'A', 'A', 'A'];
              this.go('join');
            },
          },
          { t: 'PROFILE', a: () => this.go('prof') },
          { t: 'BACK', a: () => this.go('main') },
        ];
      case 'prof':
        return [
          {
            t: () => 'NAME: ' + this.save.name,
            a: () => {
              this.S.nm = this.save.name.padEnd(8).split('');
              this.go('name');
            },
          },
          {
            t: () => 'CAR: ' + CARS[this.save.mcar].name,
            v: 1,
            a: (d) => {
              this.save.mcar = (this.save.mcar + (d || 1) + CARS.length) % CARS.length;
              this.persist();
            },
          },
          {
            t: 'STYLE',
            a: () => {
              this.S.gi = this.save.mcar;
              this.S.cosFrom = 'prof';
              this.openCosShop(this.save.mcar);
            },
          },
          { t: 'BACK', a: () => this.go('mp') },
        ];
      case 'result':
        if (this.R?.mp) {
          const mpItems: MenuItem[] = [];
          if (this.NET.host) {
            mpItems.push({ t: 'REMATCH', a: () => this.NET.hostStart(true) });
          }
          mpItems.push({ t: 'LOBBY', a: () => this.NET.toLobby() });
          mpItems.push({ t: 'QUIT', a: () => this.NET.leave() });
          return mpItems;
        }
        return [
          {
            t: this.R?.isCareer ? 'RETRY EVENT' : 'RACE AGAIN',
            a: () =>
              this.startRace(
                this.R?.isCareer ? { careerEventIdx: this.R.careerEventIdx } : undefined,
              ),
          },
          {
            t: this.R?.isCareer ? 'CAREER' : 'GARAGE',
            a: () => this.go(this.R?.isCareer ? 'career' : 'garage'),
          },
          { t: 'MAIN MENU', a: () => this.go('main') },
        ];
    }
    return [];
  }

  public go(m: string): void {
    this.S.mode = m;
    this.S.sel = 0;
    this.S.confirm = 0;
    this.S.hp = 0;
    this.S.optScroll = 0;
    this.S.trackFocus = 0;
    this.S.jp = m === 'name' || m === 'join' ? 0 : this.S.jp || 0;
    if (m === 'join') {
      this.S.jc = this.S.jc || ['A', 'A', 'A', 'A'];
      this.S.jp = 0;
    }
    this.hits = [];
    if (m !== 'race') this.sound.setMusic('menu');
    this.syncBodyState();
  }

  private syncBodyState(): void {
    const m = this.S.mode;
    const state =
      m === 'title'
        ? 'title'
        : m === 'race'
          ? 'playing'
          : m === 'pause'
            ? 'paused'
            : m === 'result'
              ? 'gameover'
              : 'menu';
    document.body.dataset.state = state;
    document.body.dataset.screen = m;

    const inMp =
      m === 'lobby' ||
      (m === 'race' && !!this.R?.mp) ||
      (m === 'result' && !!this.R?.mp);
    const uiKey = `${m}|${inMp}|${this.save.opt.leftHand}|${this.padVis}|${this.save.opt.tilt}`;
    if (uiKey !== this.lastSyncedUiKey) {
      this.lastSyncedUiKey = uiKey;
      this.onUiSync?.({
        mode: m,
        inMp,
        leftHand: !!this.save.opt.leftHand,
        padVis: this.padVis,
        tiltOn: !!this.save.opt.tilt,
      });
    }
  }

  public menuKey(k: string): void {
    const items = this.menuItems();
    const mode = this.S.mode;

    if (mode === 'title') {
      this.sound.sfx('ok');
      const dr = getDailyRewardStatus(this.save);
      if (dr.available) {
        this.go('daily');
      } else {
        this.go('main');
      }
      return;
    }

    if (mode === 'daily') {
      if (k === 'ok') {
        const res = claimDailyReward(this.save);
        if (res.available) {
          this.persist();
          this.sound.sfx('daily');
          this.sound.vibrate([30, 20, 40]);
        }
        this.go('main');
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('main');
      }
      return;
    }

    if (mode === 'career') {
      const status = getCareerUnlockStatus(this.save.careerStars);
      if (k === 'left' || k === 'right') {
        this.S.careerIdx =
          (this.S.careerIdx + (k === 'left' ? -1 : 1) + CAREER_EVENTS.length) %
          CAREER_EVENTS.length;
        this.sound.sfx('sel');
      } else if (k === 'ok') {
        const ev = status.events[this.S.careerIdx];
        if (ev.unlocked) {
          this.sound.sfx('ok');
          this.startRace({ careerEventIdx: this.S.careerIdx });
        } else {
          this.sound.sfx('no');
        }
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('main');
      }
      return;
    }

    if (mode === 'track') {
      // trackFocus: 0 = track, 1 = mode, 2 = condition (Default / Rain / Night / Night Rain)
      if (k === 'up') {
        this.S.trackFocus = (this.S.trackFocus + 2) % 3;
        this.sound.sfx('sel');
      } else if (k === 'down') {
        this.S.trackFocus = (this.S.trackFocus + 1) % 3;
        this.sound.sfx('sel');
      } else if (k === 'left' || k === 'right') {
        const dir = k === 'left' ? -1 : 1;
        if (this.S.trackFocus === 0) {
          this.save.track = (this.save.track + dir + TRK_DATA.length) % TRK_DATA.length;
        } else if (this.S.trackFocus === 1) {
          const idx = RACE_MODES.findIndex((m) => m.id === this.save.opt.mode);
          this.save.opt.mode = RACE_MODES[(idx + dir + RACE_MODES.length) % RACE_MODES.length].id;
        } else if (this.S.trackFocus === 2) {
          const curIdx = getRaceConditionIndex(this.save.opt.weather, this.save.opt.timeOfDay);
          const next = getRaceConditionByIndex(curIdx + dir);
          this.save.opt.weather = next.weather;
          this.save.opt.timeOfDay = next.timeOfDay;
        }
        this.sound.sfx('sel');
        this.persist();
      } else if (k === 'ok') {
        this.sound.sfx('ok');
        this.startRace();
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('main');
      }
      return;
    }

    if (mode === 'board') {
      if (k === 'left' || k === 'right') {
        this.save.opt.laps = ((this.save.opt.laps - 1 + (k === 'left' ? 2 : 1)) % 3) + 1;
        this.sound.sfx('sel');
        this.persist();
      } else if (k === 'back' || k === 'ok') {
        this.sound.sfx('back');
        this.go(this.S.boardFrom || 'main');
      }
      return;
    }

    if (mode === 'garage') {
      const gi = this.S.gi === undefined ? this.save.car : this.S.gi;
      if (k === 'left' || k === 'right') {
        this.S.gi = (gi + (k === 'left' ? -1 : 1) + CARS.length) % CARS.length;
        this.sound.sfx('sel');
      } else if (k === 'up' || k === 'down') {
        if (this.save.owned[gi]) {
          this.S.gf = (this.S.gf + (k === 'down' ? 1 : 2)) % 3;
          this.sound.sfx('sel');
        }
      } else if (k === 'ok') {
        if (this.save.owned[gi] && this.S.gf === 1) {
          this.sound.sfx('ok');
          this.S.us = 0;
          this.go('upg');
        } else if (this.save.owned[gi] && this.S.gf === 2) {
          this.sound.sfx('ok');
          this.S.cosFrom = 'garage';
          this.openCosShop(gi);
        } else {
          this.garageAct();
        }
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('main');
      }
      return;
    }

    if (mode === 'cos') {
      const gi = this.S.cosFrom === 'prof' ? this.save.mcar : this.S.gi === undefined ? this.save.car : this.S.gi;
      const count = this.cosOptionCount(this.S.cosTab);
      if (k === 'left' || k === 'right') {
        const nextTab = (this.S.cosTab + (k === 'left' ? 3 : 1)) % 4;
        this.selectCosTab(gi, nextTab);
        this.sound.sfx('sel');
      } else if (k === 'up' || k === 'down') {
        const dir = k === 'up' ? -1 : 1;
        this.S.cosIdx = (this.S.cosIdx + dir + count) % count;
        this.syncCosPreview(gi);
        this.sound.sfx('sel');
      } else if (k === 'ok') {
        this.activateCosOption(gi, this.S.cosTab, this.S.cosIdx);
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go(this.S.cosFrom === 'prof' ? 'prof' : 'garage');
      }
      return;
    }

    if (mode === 'upg') {
      const gi = this.S.gi === undefined ? this.save.car : this.S.gi;
      if (k === 'up') {
        this.S.us = (this.S.us + 2) % 3;
        this.sound.sfx('sel');
      } else if (k === 'down') {
        this.S.us = (this.S.us + 1) % 3;
        this.sound.sfx('sel');
      } else if (k === 'ok') {
        this.buyUp(gi, this.S.us);
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('garage');
      }
      return;
    }

    if (mode === 'name') {
      if (k === 'up' || k === 'down') {
        const cur = NAME_AL.indexOf(this.S.nm[this.S.jp]);
        this.S.nm[this.S.jp] =
          NAME_AL[(cur + (k === 'up' ? 1 : NAME_AL.length - 1)) % NAME_AL.length];
        this.sound.sfx('sel');
      } else if (k === 'left') this.S.jp = Math.max(0, this.S.jp - 1);
      else if (k === 'right') this.S.jp = Math.min(7, this.S.jp + 1);
      else if (k === 'ok') {
        this.sound.sfx('ok');
        this.save.name = this.S.nm.join('').trim() || 'PLAYER';
        this.persist();
        this.go('prof');
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('prof');
      }
      return;
    }

    if (mode === 'join') {
      if (k === 'up' || k === 'down') {
        const cur = CODE_AL.indexOf(this.S.jc[this.S.jp]);
        this.S.jc[this.S.jp] =
          CODE_AL[(cur + (k === 'up' ? 1 : CODE_AL.length - 1)) % CODE_AL.length];
        this.sound.sfx('sel');
      } else if (k === 'left') this.S.jp = Math.max(0, this.S.jp - 1);
      else if (k === 'right') this.S.jp = Math.min(3, this.S.jp + 1);
      else if (k === 'ok') {
        this.sound.sfx('ok');
        this.NET.joinGame(this.S.jc.join(''));
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('mp');
      }
      return;
    }

    if (mode === 'lobby') {
      if (k === 'back') {
        this.sound.sfx('back');
        this.NET.leave();
        return;
      }
      if (!this.NET.host) return;
      if (k === 'left' || k === 'right') {
        this.NET.lob.track =
          (this.NET.lob.track + (k === 'left' ? -1 : 1) + TRK_DATA.length) % TRK_DATA.length;
        this.sound.sfx('sel');
        this.NET.lobbyCast();
      } else if (k === 'up' || k === 'down') {
        this.NET.lob.laps = ((this.NET.lob.laps - 1 + (k === 'up' ? 1 : 2)) % 3) + 1;
        this.sound.sfx('sel');
        this.NET.lobbyCast();
      } else if (k === 'ok') {
        this.NET.hostStart(false);
      }
      return;
    }

    if (mode === 'help') {
      if (k === 'ok' || k === 'right') {
        this.sound.sfx('ok');
        if (++this.S.hp >= HELP_PAGES.length) this.go('main');
      } else if (k === 'back') {
        this.sound.sfx('back');
        this.go('main');
      } else if (k === 'left' && this.S.hp > 0) {
        this.sound.sfx('sel');
        this.S.hp--;
      }
      return;
    }

    if (!items.length) return;
    if (k === 'up') {
      this.S.sel = (this.S.sel + items.length - 1) % items.length;
      this.sound.sfx('sel');
      this.S.confirm = 0;
    } else if (k === 'down') {
      this.S.sel = (this.S.sel + 1) % items.length;
      this.sound.sfx('sel');
      this.S.confirm = 0;
    } else if (k === 'ok') {
      this.sound.sfx('ok');
      items[this.S.sel].a(0);
    } else if (k === 'left' && items[this.S.sel].v) {
      this.sound.sfx('sel');
      items[this.S.sel].a(-1);
    } else if (k === 'right' && items[this.S.sel].v) {
      this.sound.sfx('sel');
      items[this.S.sel].a(1);
    } else if (k === 'back') {
      if (mode === 'pause') {
        this.S.mode = 'race';
        this.syncBodyState();
      } else if (mode === 'result') {
        if (this.R?.mp) this.NET.leave();
        else this.go('main');
      } else {
        this.sound.sfx('back');
        this.go(mode === 'prof' ? 'mp' : 'main');
      }
    }
  }

  private garageAct(): void {
    const i = this.S.gi === undefined ? this.save.car : this.S.gi;
    const c = CARS[i];
    if (this.save.owned[i]) {
      this.save.car = i;
      this.persist();
      this.sound.sfx('ok');
    } else if (this.save.cash >= c.price) {
      this.save.cash -= c.price;
      this.save.owned[i] = 1;
      this.save.car = i;
      this.persist();
      this.sound.sfx('buy');
    } else {
      this.sound.sfx('no');
    }
  }

  private cosPreview: { paint: number; spoiler: number; taillight: number; stripe: number } | null = null;

  private cosOptionCount(tab: number): number {
    const fromMp = this.S.cosFrom === 'prof';
    if (tab === 0) return fromMp ? PCOL.length : PCOL.length + 1;
    if (tab === 1) return SPOILERS.length;
    if (tab === 2) return TAILLIGHTS.length;
    return STRIPES.length;
  }

  private getEquippedCosIdx(carIdx: number, tab: number): number {
    const fromMp = this.S.cosFrom === 'prof';
    const cur = fromMp ? getMpCarCosmetics(this.save, carIdx) : getCarCosmetics(this.save, carIdx);
    if (tab === 0) return fromMp ? this.save.col : cur.paint + 1; // SP: 0=STOCK, 1..8=PCOL
    if (tab === 1) return cur.spoiler;
    if (tab === 2) return cur.taillight;
    return cur.stripe;
  }

  private openCosShop(carIdx: number): void {
    this.S.cosTab = 0;
    this.S.cosIdx = this.getEquippedCosIdx(carIdx, 0);
    this.go('cos');
    this.syncCosPreview(carIdx);
  }

  private selectCosTab(carIdx: number, tab: number): void {
    this.S.cosTab = tab;
    this.S.cosIdx = this.getEquippedCosIdx(carIdx, tab);
    this.syncCosPreview(carIdx);
  }

  private syncCosPreview(carIdx: number): { paint: number; spoiler: number; taillight: number; stripe: number } {
    const fromMp = this.S.cosFrom === 'prof';
    const base = fromMp ? { ...getMpCarCosmetics(this.save, carIdx) } : { ...getCarCosmetics(this.save, carIdx) };
    if (fromMp) base.paint = this.save.col;
    const tab = this.S.cosTab;
    const idx = this.S.cosIdx;
    if (tab === 0) base.paint = fromMp ? idx : idx - 1;
    else if (tab === 1) base.spoiler = idx;
    else if (tab === 2) base.taillight = idx;
    else if (tab === 3) base.stripe = idx;
    this.cosPreview = base;
    return base;
  }

  private ensureCosPreview(carIdx: number) {
    if (!this.cosPreview || this.S.mode !== 'cos') {
      return this.syncCosPreview(carIdx);
    }
    return this.cosPreview;
  }

  private isCosOwned(tab: number, idx: number): boolean {
    if (this.S.cosFrom === 'prof' || tab === 0) return true;
    if (tab === 1) return !!this.save.ownedSpoilers[idx];
    if (tab === 2) return !!this.save.ownedTaillights[idx];
    return !!this.save.ownedStripes[idx];
  }

  private getCosPrice(tab: number, idx: number): number {
    if (this.S.cosFrom === 'prof' || tab === 0) return 0;
    if (tab === 1) return SPOILERS[idx]?.price || 0;
    if (tab === 2) return TAILLIGHTS[idx]?.price || 0;
    return STRIPES[idx]?.price || 0;
  }

  private activateCosOption(carIdx: number, tab: number, idx: number): void {
    const fromMp = this.S.cosFrom === 'prof';
    const cur = fromMp ? getMpCarCosmetics(this.save, carIdx) : getCarCosmetics(this.save, carIdx);

    if (tab === 0) {
      if (fromMp) {
        this.save.col = idx;
        this.save.mpCos[String(carIdx)] = { ...cur, paint: idx };
      } else {
        this.save.cos[String(carIdx)] = { ...cur, paint: idx - 1 };
      }
      this.persist();
      this.syncCosPreview(carIdx);
      this.sound.sfx('ok');
      return;
    }

    if (fromMp) {
      const next = { ...cur };
      if (tab === 1) next.spoiler = idx;
      else if (tab === 2) next.taillight = idx;
      else next.stripe = idx;
      this.save.mpCos[String(carIdx)] = next;
      this.persist();
      this.syncCosPreview(carIdx);
      this.sound.sfx('ok');
      return;
    }

    const owned = this.isCosOwned(tab, idx);
    const price = this.getCosPrice(tab, idx);
    if (owned) {
      const next = { ...cur };
      if (tab === 1) next.spoiler = idx;
      else if (tab === 2) next.taillight = idx;
      else next.stripe = idx;
      this.save.cos[String(carIdx)] = next;
      this.persist();
      this.syncCosPreview(carIdx);
      this.sound.sfx('ok');
    } else if (this.save.cash >= price) {
      this.save.cash -= price;
      if (tab === 1) {
        this.save.ownedSpoilers[idx] = 1;
        this.save.cos[String(carIdx)] = { ...cur, spoiler: idx };
      } else if (tab === 2) {
        this.save.ownedTaillights[idx] = 1;
        this.save.cos[String(carIdx)] = { ...cur, taillight: idx };
      } else {
        this.save.ownedStripes[idx] = 1;
        this.save.cos[String(carIdx)] = { ...cur, stripe: idx };
      }
      this.persist();
      this.syncCosPreview(carIdx);
      this.sound.sfx('buy');
    } else {
      this.sound.sfx('no');
    }
  }

  /* ---------------- menu rendering ---------------- */
  private drawMenus(dt: number): void {
    const ctx = this.ctx;
    this.S.t += dt;
    this.hits = [];
    const m = this.S.mode;
    if (m !== 'cos') this.cosPreview = null;

    if (m === 'title') {
      this.bgWorld(3, dt);
      this.dim(0.22);
      const carIdx = ((this.S.t / 3) | 0) % CARS.length;
      const car = CARS[carIdx];
      this.drawCar(
        {
          img: carSprite(car.body, car.acc2, car.model, {
            spoiler: 2,
            stripe: (carIdx % 3) + 1,
          }),
          tlColor: '#ff4040',
        },
        W / 2 + Math.sin(this.S.t * 0.8) * 40,
        PY,
        Math.cos(this.S.t * 0.8) * 0.05,
        false,
        1,
      );
      // Pro winged arcade racing crest logo (pre-rendered & cached once for 60fps on keypad phones)
      if (this.IMG.font) {
        ctx.drawImage(this.getTitleLogo(), 0, 14);
      }
      if (this.S.t < 0.1) this.sound.setMusic('menu');
      return;
    }

    if (
      m === 'main' ||
      m === 'daily' ||
      m === 'opts' ||
      m === 'pause' ||
      m === 'result' ||
      m === 'mp' ||
      m === 'join' ||
      m === 'lobby' ||
      m === 'prof' ||
      m === 'name' ||
      m === 'board'
    ) {
      if (m === 'pause') {
        this.drawRaceFrozen();
        this.dim(0.6);
      } else {
        const bgIdx =
          m === 'result' && this.R
            ? this.R.trackIdx
            : m === 'lobby' && this.NET.lob
              ? this.NET.lob.track
              : this.save.track;
        this.bgWorld(bgIdx, dt);
        this.dim(0.58);
      }
    }

    if (
      m === 'mp' ||
      m === 'prof' ||
      m === 'name' ||
      m === 'join' ||
      m === 'lobby' ||
      (m === 'result' && this.R?.mp)
    ) {
      this.onlineTag(W - 6, 4, 1);
    }

    if (m === 'daily') {
      const dr = getDailyRewardStatus(this.save);
      this.drawConfetti(7);
      this.panel(12, 54, W - 24, 214, 0.92);
      this.drawCheckeredBar(12, 54, W - 24, 4);
      this.text('DAILY REWARD', W / 2, 68, 2, '#ffe040', 1);
      this.text('+$' + dr.amount, W / 2, 102, 3, '#60ff80', 1);
      this.text('DAY ' + dr.nextStreak + ' STREAK', W / 2, 144, 2, '#ffffff', 1);
      this.text('COME BACK TOMORROW', W / 2, 168, 1, '#9bc', 1);

      // 7 sleek streak bars
      for (let i = 0; i < 7; i++) {
        const bx = 30 + i * 26;
        const isToday = i === dr.dayIndex;
        const done = i < dr.dayIndex;
        ctx.fillStyle = isToday ? '#ffe040' : done ? '#60ff80' : '#1e2840';
        ctx.fillRect(bx, 186, 20, 10);
        if (isToday) {
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(bx, 186, 20, 3);
        }
      }

      this.button(30, 216, 180, 30, 'CLAIM!', '#ffe040', () => this.menuKey('ok'), 2);
      this.addHit(0, 0, W, H, () => this.menuKey('ok'));
      return;
    }

    if (m === 'main') {
      if (this.IMG.icon) ctx.drawImage(this.IMG.icon, 8, 4, 32, 32);
      this.text('STREET BLAZE', 48, 12, 2, '#ffe040');

      const cs = getCareerUnlockStatus(this.save.careerStars);
      this.panel(8, 40, 224, 44, 0.78);
      this.text('CASH $' + this.save.cash, 14, 46, 2, '#60ff80');
      this.star(168, 53, 6);
      this.text(cs.totalStars + '/' + cs.maxStars, 226, 46, 2, '#ffe040', 2);
      this.text(CARS[this.save.car].name, 14, 65, 2, '#fff');

      const dr = getDailyRewardStatus(this.save);
      if (dr.available) {
        this.button(146, 62, 82, 18, 'DAILY!', '#60ff80', () => this.go('daily'), 1);
      }
      this.listMenu(this.menuItems(), 100, 29);
      return;
    }

    if (m === 'career') {
      const status = getCareerUnlockStatus(this.save.careerStars);
      const item = status.events[this.S.careerIdx];
      const ev = item.event;
      const T = this.bgWorld(ev.track, dt, ev.weather, ev.timeOfDay);
      this.dim(item.unlocked ? 0.24 : 0.62);

      this.panel(0, 0, W, 66, 0.84);
      this.text('CAREER', 8, 6, 2, '#ffe040');
      this.star(168, 12, 6);
      this.text(status.totalStars + '/' + status.maxStars, W - 8, 6, 2, '#ffe040', 2);
      this.text(T.name, W / 2, 25, 2, '#fff', 1);
      this.text(ev.title, W / 2, 45, 2, item.unlocked ? '#40f0ff' : '#ff7070', 1);
      // Clean LV X/20 badge (no level progress bars)
      this.panel(70, 74, 100, 22, 0.78);
      this.text('LV ' + (this.S.careerIdx + 1) + '/' + CAREER_EVENTS.length, W / 2, 78, 2, '#ffe040', 1);
      // Clean left/right arrows in open track preview area
      this.panel(4, 104, 26, 30, 0.72);
      this.text('<', 17, 109, 3, '#ffe040', 1);
      this.panel(W - 30, 104, 26, 30, 0.72);
      this.text('>', W - 17, 109, 3, '#ffe040', 1);
      this.addHit(0, 0, 70, 166, () => this.menuKey('left'));
      this.addHit(W - 70, 0, 70, 166, () => this.menuKey('right'));

      // Event details panel (all sc=2!)
      this.panel(0, 170, W, 150, 0.86);
      for (let j = 0; j < 3; j++) {
        this.star(92 + j * 28, 190, 10, j < item.stars ? '#ffd21a' : '#2c3244');
      }
      const modeLabel = RACE_MODES.find((rm) => rm.id === ev.mode)?.short || 'CLASSIC';
      const wxTag = ev.weather === 'rain' ? 'RAIN' : 'DRY';
      const tmTag = ev.timeOfDay === 'night' ? 'NIGHT' : 'DAY';
      this.text(modeLabel, W / 2, 208, 2, '#fff', 1);
      this.text(`${ev.laps}L ${wxTag} ${tmTag}`, W / 2, 228, 2, '#9bc', 1);

      if (item.unlocked) {
        this.button(24, 252, 192, 28, 'START EVENT', '#ffe040', () => this.menuKey('ok'), 2);
      } else {
        this.panel(14, 252, 212, 28, 0.92);
        this.text('NEED ' + ev.reqStars + ' STARS', W / 2, 259, 2, '#ff6060', 1);
      }
      this.text('BACK', W / 2, 294, 2, '#bcd', 1);
      this.addHit(60, 286, 120, 30, () => this.menuKey('back'));
      return;
    }

    if (m === 'track') {
      const T = this.bgWorld(this.save.track, dt, this.save.opt.weather, this.save.opt.timeOfDay);
      this.dim(0.16);
      const f = this.S.trackFocus;

      // Top Track Banner (bold sc=2 matching reference!)
      this.panel(0, 0, W, 62, 0.84);
      this.text('SELECT TRACK', W / 2, 5, 1, '#9bc', 1);
      this.text(T.name, W / 2, 18, 2, '#ffe040', 1);
      this.text('<  ' + (this.save.track + 1) + '/' + TRK_DATA.length + '  >', W / 2, 40, 2, f === 0 ? '#ffe040' : '#fff', 1);
      this.addHit(0, 0, 80, 134, () => {
        this.S.trackFocus = 0;
        this.menuKey('left');
      });
      this.addHit(W - 80, 0, 80, 134, () => {
        this.S.trackFocus = 0;
        this.menuKey('right');
      });

      // Bottom Race Setup panel — Mode + unified Condition (Default / Rain / Night / Night Rain)
      this.panel(0, 134, W, 186, 0.86);
      const modeObj = RACE_MODES.find((rm) => rm.id === this.save.opt.mode) || RACE_MODES[0];
      const condIdx = getRaceConditionIndex(this.save.opt.weather, this.save.opt.timeOfDay);
      const condLabel = RACE_CONDITIONS[condIdx]?.label || 'DEFAULT';

      const rows = [
        { idx: 1, label: modeObj.label },
        { idx: 2, label: condLabel },
      ];
      rows.forEach((row, rIdx) => {
        const y = 142 + rIdx * 28;
        const active = f === row.idx;
        if (active) {
          ctx.fillStyle = 'rgba(255,200,40,.35)';
          ctx.fillRect(6, y - 2, W - 12, 24);
          ctx.fillStyle = '#ffe040';
          ctx.fillRect(6, y - 2, 4, 24);
        }
        this.text('<', 16, y + 3, 2, active ? '#ffe040' : '#8a96b0');
        this.text(row.label, W / 2, y + 3, 2, active ? '#ffe040' : '#fff', 1);
        this.text('>', W - 16, y + 3, 2, active ? '#ffe040' : '#8a96b0', 2);
        this.addHit(6, y - 2, 110, 25, () => {
          this.S.trackFocus = row.idx;
          this.menuKey('left');
        });
        this.addHit(124, y - 2, 110, 25, () => {
          this.S.trackFocus = row.idx;
          this.menuKey('right');
        });
      });

      const bt = this.save.best[`${this.save.track}_${this.save.opt.laps}`];
      const bl = this.save.bestLap[String(this.save.track)];
      const hasGhost = !!(this.save.ghosts[String(this.save.track)]?.length);
      this.text('BEST ' + (bt ? fmt(bt) : '--:--.--'), W / 2, 202, 2, '#40e0ff', 1);
      this.text(
        this.save.opt.mode === 'timetrial' && hasGhost
          ? 'GHOST READY!'
          : 'LAP ' + (bl ? fmt(bl) : '--:--.--'),
        W / 2,
        222,
        2,
        this.save.opt.mode === 'timetrial' && hasGhost ? '#40f0ff' : '#60ff80',
        1,
      );
      this.addHit(20, 198, 200, 42, () => {
        this.S.boardFrom = 'track';
        this.sound.sfx('ok');
        this.go('board');
      });

      this.button(30, 248, 180, 28, 'START', '#ffe040', () => this.menuKey('ok'), 2);
      this.text('BACK', W / 2, 294, 2, '#bcd', 1);
      this.addHit(60, 286, 120, 30, () => this.menuKey('back'));
      return;
    }

    if (m === 'board') {
      this.text('BEST TIMES', W / 2, 6, 2, '#ffe040', 1);
      this.text(
        '<  ' + this.save.opt.laps + (this.save.opt.laps > 1 ? ' LAPS' : ' LAP') + '  >',
        W / 2,
        24,
        2,
        '#fff',
        1,
      );
      this.addHit(0, 0, 100, 46, () => this.menuKey('left'));
      this.addHit(140, 0, 100, 46, () => this.menuKey('right'));
      for (let i = 0; i < TRK_DATA.length; i++) {
        const y = 46 + i * 40;
        const bt = this.save.best[`${i}_${this.save.opt.laps}`];
        const bl = this.save.bestLap[String(i)];
        let st = 0;
        let maxSt = 0;
        for (let e = 0; e < CAREER_EVENTS.length; e++) {
          if (CAREER_EVENTS[e].track === i) {
            st += this.save.careerStars[e] || 0;
            maxSt += 3;
          }
        }
        this.panel(6, y, 228, 37, 0.72);
        this.text(TRK_DATA[i].name, 12, y + 3, 1, '#9bc');
        this.star(194, y + 6, 4, st > 0 ? '#ffd21a' : '#4a5570');
        this.text(st + '/' + maxSt, 228, y + 3, 1, st > 0 ? '#ffd21a' : '#7b8aa6', 2);
        this.text('R', 12, y + 17, 2, '#40e0ff');
        this.text(bt ? fmtS(bt) : '-:--.--', 28, y + 17, 2, bt ? '#fff' : '#8fa8c8');
        this.text('L ' + (bl ? fmtS(bl) : '-:--.--'), 228, y + 17, 2, bl ? '#60ff80' : '#8fa8c8', 2);
      }
      this.text('R RACE   L BEST LAP', W / 2, 292, 1, '#9bc', 1);
      this.addHit(0, 282, W, 38, () => this.menuKey('back'));
      return;
    }

    if (m === 'opts') {
      this.listMenu(this.menuItems(), 46, 24, 'OPTIONS', 11);
      return;
    }

    if (m === 'pause') {
      this.listMenu(this.menuItems(), 116, 34, 'PAUSED');
      return;
    }

    if (m === 'result' && this.R?.mp) {
      const R = this.R;
      this.panel(8, 20, 224, 174, 0.84);
      this.text('RESULTS', W / 2, 28, 2, '#ffe040', 1);
      const ent: { n: string; me?: number; host: boolean; c: string; ft: number; pos: number }[] = [];
      if (!this.NET.isSpectator) {
        ent.push({
          n: R.myName,
          me: 1,
          host: this.NET.slot === 0,
          c: PCOL[R.myC],
          ft: R.time,
          pos: R.p.pos,
        });
      }
      for (const q of R.rivals) {
        ent.push({
          n: q.name,
          c: q.col,
          ft: q.fin ? q.ft || 0 : 0,
          pos: q.pos,
          host: q.slot === 0,
        });
      }
      ent.sort((a, b) => (a.ft && b.ft ? a.ft - b.ft : a.ft ? -1 : b.ft ? 1 : b.pos - a.pos));
      ent.forEach((e, i) => {
        const y = 56 + i * 28;
        ctx.fillStyle = e.c;
        ctx.fillRect(14, y - 1, 16, 16);
        this.text(String(i + 1), 22, y + 3, 1, '#000', 1, null);
        this.text(e.n, 36, y, 2, e.me ? '#ffe040' : '#fff');
        if (e.host) this.star(36 + this.textW(e.n, 2) + 10, y + 7, 6);
        this.text(e.ft ? fmtS(e.ft) : 'RACING', 226, y, 2, e.ft ? '#fff' : '#9bc', 2);
      });
      this.listMenu(this.menuItems(), 214, 28);
      return;
    }

    if (m === 'result' && this.R) {
      const R = this.R;
      if (!R.dnf && (R.rank === 1 || R.newBest)) {
        this.drawConfetti(21);
      }
      this.panel(8, 16, 224, 186, 0.86);
      this.drawCheckeredBar(8, 16, 224, 4);
      const title = R.dnf ? R.dnfReason || 'RACE OVER' : R.rank === 1 ? 'VICTORY!' : 'FINISH!';
      this.text(title, W / 2, 26, 2, R.dnf ? '#ff5050' : R.rank === 1 ? '#ffe040' : '#fff', 1);

      const ord = R.dnf ? 'DNF' : ['1ST', '2ND', '3RD', '4TH'][clamp(R.rank - 1, 0, 3)];
      const row = (lab: string, v: string | number, col: string, y: number) => {
        this.text(lab, 16, y, 2, '#9bc');
        this.text(String(v), 224, y, 2, col, 2);
      };
      row('PLACE', R.mode === 'timetrial' ? 'TRIAL' : ord, '#ffe040', 54);
      row('TIME', fmtS(R.time), '#fff', 76);
      row('LAP', R.bestLap ? fmtS(R.bestLap) : '-:--.--', R.newBestLap ? '#60ff80' : '#fff', 98);
      row('NEAR/HIT', `${R.near}/${R.crashes}`, '#fff', 120);
      row('CASH', '+$' + R.cash, '#60ff80', 142);

      if (R.isCareer) {
        for (let j = 0; j < 3; j++) {
          this.star(92 + j * 28, 180, 10, j < R.earnedStars ? '#ffd21a' : '#2c3244');
        }
      } else if (R.newBest) {
        this.text(R.mode === 'timetrial' ? 'NEW GHOST!' : 'NEW BEST!', W / 2, 172, 2, '#40f0ff', 1);
      } else if (R.modeBonus > 0) {
        this.text('BONUS +$' + R.modeBonus, W / 2, 172, 2, '#ff9040', 1);
      } else {
        const b = this.save.best[`${R.trackIdx}_${R.laps}`];
        this.text('BEST ' + (b ? fmtS(b) : '-:--.--'), W / 2, 172, 2, '#9bc', 1);
      }
      this.listMenu(this.menuItems(), 218, 28);
      return;
    }

    if (m === 'mp') {
      this.listMenu(this.menuItems(), 100, 34, 'MULTIPLAYER');
      if (this.NET.err) this.text(this.NET.err, W / 2, 280, 2, '#ff7070', 1);
      return;
    }

    if (m === 'prof') {
      this.listMenu(this.menuItems(), 54, 28, 'PROFILE');
      const cr = CARS[this.save.mcar];
      const cos = getMpCarCosmetics(this.save, this.save.mcar);
      this.drawShowroomStage(
        16,
        180,
        208,
        120,
        carSprite(PCOL[this.save.col], cr.acc2, cr.model, {
          spoiler: cos.spoiler,
          taillight: cos.taillight,
          stripe: cos.stripe,
        }),
        140,
        88,
      );
      return;
    }

    if (m === 'name') {
      this.text('YOUR NAME', W / 2, 32, 2, '#ffe040', 1);
      for (let i = 0; i < 8; i++) {
        const x = 25 + i * 24;
        const y = 96;
        const sel = i === this.S.jp;
        this.panel(x, y, 22, 36, 0.75);
        if (sel) {
          ctx.fillStyle = 'rgba(255,200,40,.35)';
          ctx.fillRect(x, y, 22, 36);
          ctx.fillStyle = '#ffe040';
          ctx.beginPath();
          ctx.moveTo(x + 11, y - 12);
          ctx.lineTo(x + 3, y - 4);
          ctx.lineTo(x + 19, y - 4);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x + 11, y + 48);
          ctx.lineTo(x + 3, y + 40);
          ctx.lineTo(x + 19, y + 40);
          ctx.fill();
        }
        if (this.S.nm[i] !== ' ') this.text(this.S.nm[i], x + 11, y + 11, 2, sel ? '#ffe040' : '#fff', 1);
        this.addHit(x, y - 14, 22, 66, (_hx, hy) => {
          this.S.jp = i;
          if (sel) this.menuKey(hy < y + 18 ? 'up' : 'down');
        });
      }
      this.text('TYPE OR ARROWS', W / 2, 176, 2, '#bcd', 1);
      this.button(30, 216, 180, 28, 'DONE', '#ffe040', () => this.menuKey('ok'));
      this.text('BACK', W / 2, 262, 2, '#bcd', 1);
      this.addHit(60, 254, 120, 30, () => this.menuKey('back'));
      return;
    }

    if (m === 'join') {
      this.text('ENTER ROOM CODE', W / 2, 36, 2, '#ffe040', 1);
      for (let i = 0; i < 4; i++) {
        const x = 22 + i * 52;
        const y = 96;
        const sel = i === this.S.jp;
        this.panel(x, y, 40, 56, 0.75);
        if (sel) {
          ctx.fillStyle = 'rgba(255,200,40,.35)';
          ctx.fillRect(x, y, 40, 56);
          ctx.fillStyle = '#ffe040';
          ctx.beginPath();
          ctx.moveTo(x + 20, y - 14);
          ctx.lineTo(x + 10, y - 4);
          ctx.lineTo(x + 30, y - 4);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x + 20, y + 70);
          ctx.lineTo(x + 10, y + 60);
          ctx.lineTo(x + 30, y + 60);
          ctx.fill();
        }
        this.text(this.S.jc[i], x + 20, y + 14, 4, sel ? '#ffe040' : '#fff', 1);
        this.addHit(x, y - 16, 40, 90, (_hx, hy) => {
          this.S.jp = i;
          if (sel) this.menuKey(hy < y + 28 ? 'up' : 'down');
        });
      }
      this.text('TYPE OR ARROWS', W / 2, 188, 2, '#bcd', 1);
      this.button(30, 216, 180, 28, 'JOIN', '#ffe040', () => this.menuKey('ok'));
      this.text('BACK', W / 2, 262, 2, '#bcd', 1);
      this.addHit(60, 254, 120, 30, () => this.menuKey('back'));
      return;
    }

    if (m === 'lobby') {
      this.text('LOBBY', W / 2, 6, 2, '#ffe040', 1);
      this.text('ROOM', W / 2, 28, 1, '#9bc', 1);
      this.text(this.NET.code || '....', W / 2, 40, 4, '#fff', 1);
      const lob = this.NET.lob;
      for (let i = 0; i < 4; i++) {
        const y = 84 + i * 24;
        const on = lob.pl[i];
        const f = (lob.inf && lob.inf[i]) || { n: 'P' + (i + 1), c: i, k: 0 };
        this.panel(12, y - 3, 216, 22, on ? 0.7 : 0.4);
        ctx.fillStyle = on ? PCOL[f.c] : '#333';
        ctx.fillRect(18, y, 14, 14);
        this.text(on ? f.n : 'WAITING...', 40, y, 2, on ? '#fff' : '#678');
        if (on && i === this.NET.slot) this.text('YOU', 222, y, 2, '#ffe040', 2);
        if (on && i === 0) this.star(40 + this.textW(f.n, 2) + 10, y + 6, 6);
      }
      if (lob.specs && lob.specs > 0) {
        this.text('SPECTATORS: ' + lob.specs, W / 2, 181, 1, '#40f0ff', 1);
      }

      const tn = TRK_DATA[lob.track | 0] ? TRK_DATA[lob.track | 0].name : '';
      this.text(tn, W / 2, 198, 2, '#ffe040', 1);
      this.text('LAPS ' + (lob.laps || 2), W / 2, 218, 2, '#fff', 1);
      if (this.NET.host) {
        ctx.fillStyle = '#ffe040';
        ctx.beginPath();
        ctx.moveTo(9, 198);
        ctx.lineTo(3, 205);
        ctx.lineTo(9, 212);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(W - 9, 198);
        ctx.lineTo(W - 3, 205);
        ctx.lineTo(W - 9, 212);
        ctx.fill();
        this.addHit(0, 192, 60, 26, () => this.menuKey('left'));
        this.addHit(W - 60, 192, 60, 26, () => this.menuKey('right'));
        this.addHit(70, 214, 100, 22, () => this.menuKey('down'));
        const n = lob.pl.filter(Boolean).length;
        if (!this.NET.code) {
          this.text(this.NET.st, W / 2, 254, 2, '#bcd', 1);
        } else if (n > 1) {
          this.button(30, 246, 180, 28, 'START', '#ffe040', () => this.menuKey('ok'));
        } else {
          this.panel(30, 246, 180, 28, 0.8);
          ctx.fillStyle = '#ffe040';
          ctx.fillRect(30, 246, 4, 28);
          const tw = this.textW('WAITING', 2);
          const x0 = Math.round(120 - (tw + 32) / 2);
          const ph = ((performance.now() / 380) | 0) % 3;
          this.text('WAITING', x0, 253, 2, '#ffe040', 0);
          for (let i = 0; i < 3; i++) {
            ctx.fillStyle = i === ph ? '#ffe040' : 'rgba(255,224,64,.3)';
            ctx.fillRect(x0 + tw + 7 + i * 9, 263, 5, 5);
          }
        }
      } else {
        this.text(this.NET.ready ? 'WAITING FOR HOST' : this.NET.st, W / 2, 254, 2, '#bcd', 1);
      }
      this.text('BACK', W / 2, 294, 2, '#bcd', 1);
      this.addHit(60, 284, 120, 30, () => this.menuKey('back'));
      return;
    }

    if (m === 'garage') {
      if (this.S.gi === undefined) this.S.gi = this.save.car;
      this.bgWorld(1, dt);
      this.dim(0.68);
      const i = this.S.gi;
      const c = CARS[i];
      const cos = getCarCosmetics(this.save, i);
      const bodyCol = getCarBodyColor(this.save, i);
      this.text('GARAGE', 8, 8, 2, '#ffe040');
      this.text('$' + this.save.cash, W - 8, 8, 2, '#60ff80', 2);
      this.drawShowroomStage(
        8,
        30,
        224,
        100,
        carSprite(bodyCol, c.acc2, c.model, {
          spoiler: cos.spoiler,
          taillight: cos.taillight,
          stripe: cos.stripe,
        }),
        128,
        80,
      );
      this.text('<', 16, 70, 3, '#ffe040');
      this.text('>', 224, 70, 3, '#ffe040', 2);
      this.addHit(0, 30, 50, 100, () => this.menuKey('left'));
      this.addHit(W - 50, 30, 50, 100, () => this.menuKey('right'));
      this.text(c.name, W / 2, 136, 2, '#fff', 1);
      const e = this.effCar(i);
      const st: [string, number][] = [
        ['SPEED', (e.top - 175) / 100],
        ['ACCEL', (e.acc - 0.12) / 0.13],
        ['HANDLE', (e.hand - 0.78) / 0.45],
      ];
      st.forEach((s2, k) => {
        this.text(s2[0], 10, 160 + k * 21, 2, '#9bc');
        this.bar(110, 160 + k * 21 + 2, 118, clamp(s2[1], 0.1, 1), ['#ff6040', '#40c0ff', '#60e070'][k]);
      });
      this.text(e.top + ' KMH', W / 2, 224, 2, '#fff', 1);
      const owned = this.save.owned[i];
      const cur = this.save.car === i;
      const can = owned || this.save.cash >= c.price;
      if (owned) {
        this.button(8, 244, 102, 24, cur ? 'IN USE' : 'SELECT', this.S.gf === 0 ? '#ffe040' : '#ffffff', () => {
          this.S.gf = 0;
          this.menuKey('ok');
        }, 2, this.S.gf === 0);
        this.button(116, 244, 116, 24, 'UPGRADE', this.S.gf === 1 ? '#ffe040' : '#ffffff', () => {
          this.S.gf = 1;
          this.menuKey('ok');
        }, 2, this.S.gf === 1);
        this.button(8, 272, 224, 24, 'STYLE', this.S.gf === 2 ? '#ffe040' : '#40f0ff', () => {
          this.S.gf = 2;
          this.menuKey('ok');
        }, 2, this.S.gf === 2);
        ctx.strokeStyle = '#fff';
        if (this.S.gf === 2) ctx.strokeRect(8.5, 272.5, 223, 23);
        else if (this.S.gf === 1) ctx.strokeRect(116.5, 244.5, 115, 23);
        else ctx.strokeRect(8.5, 244.5, 101, 23);
      } else {
        this.S.gf = 0;
        this.button(
          20,
          252,
          200,
          28,
          this.save.cash >= c.price ? 'BUY $' + c.price : 'NEED $' + c.price,
          can ? '#ffe040' : '#ff7070',
          () => this.menuKey('ok'),
          2,
        );
      }
      this.text('BACK', W / 2, 301, 2, '#bcd', 1);
      this.addHit(60, 297, 120, 23, () => this.menuKey('back'));
      return;
    }

    if (m === 'cos') {
      const fromMp = this.S.cosFrom === 'prof';
      const i = fromMp ? this.save.mcar : this.S.gi === undefined ? this.save.car : this.S.gi;
      const c = CARS[i];
      const pr = this.ensureCosPreview(i);
      const tab = this.S.cosTab;
      const selIdx = this.S.cosIdx;
      const eqIdx = this.getEquippedCosIdx(i, tab);
      const bodyCol = fromMp ? PCOL[pr.paint >= 0 ? pr.paint : this.save.col] : pr.paint >= 0 ? PCOL[pr.paint] : c.body;

      this.bgWorld(1, dt);
      this.dim(0.76);

      // Header
      this.text(fromMp ? 'MP STYLE' : 'STYLE', 8, 6, 2, '#ffe040');
      if (!fromMp) {
        this.text('$' + this.save.cash, W - 8, 6, 2, '#60ff80', 2);
      }

      // Live Car Showroom Stage showing highlighted item immediately
      this.drawShowroomStage(
        8,
        24,
        224,
        60,
        carSprite(bodyCol, c.acc2, c.model, {
          spoiler: pr.spoiler,
          taillight: pr.taillight,
          stripe: pr.stripe,
        }),
        92,
        54,
      );

      // Full-width large sc=2 Category Switcher Bar (readable on 240x360 keypad phones!)
      const tabLabels = ['COLOR', 'SPOILER', 'LIGHTS', 'STRIPES'];
      this.panel(8, 86, 224, 27, 0.92);
      ctx.fillStyle = '#ffe040';
      ctx.fillRect(8, 86, 4, 27);
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(8.5, 86.5, 223, 26);
      this.text('<', 18, 90, 2, '#ffe040');
      this.text(tabLabels[tab], W / 2, 90, 2, '#ffe040', 1);
      this.text('>', 222, 90, 2, '#ffe040', 2);
      // 4 crisp category indicator bars
      for (let t = 0; t < 4; t++) {
        ctx.fillStyle = t === tab ? '#ffe040' : '#2a3650';
        ctx.fillRect(74 + t * 24, 108, 18, 3);
      }
      this.addHit(8, 86, 112, 27, () => {
        this.selectCosTab(i, (tab + 3) % 4);
        this.sound.sfx('sel');
      });
      this.addHit(120, 86, 112, 27, () => {
        this.selectCosTab(i, (tab + 1) % 4);
        this.sound.sfx('sel');
      });

      // Full visible list of EVERY option in the active tab
      if (tab === 0) {
        // Pure color swatches only — NO color name text!
        const colors = fromMp ? PCOL : [c.body, ...PCOL];
        const cols = fromMp ? 4 : 3;
        const bw = fromMp ? 52 : 70;
        const bh = fromMp ? 66 : 47;
        const gapX = fromMp ? 5 : 7;
        const gapY = fromMp ? 12 : 7;
        const startY = fromMp ? 126 : 119;

        colors.forEach((col, idx) => {
          const colIdx = idx % cols;
          const rowIdx = (idx / cols) | 0;
          const bx = 8 + colIdx * (bw + gapX);
          const by = startY + rowIdx * (bh + gapY);
          const isSel = selIdx === idx;
          const isEq = eqIdx === idx;

          // Outer frame
          ctx.fillStyle = isSel ? '#ffe040' : '#10182a';
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = isSel ? '#ffffff' : '#4a5a78';
          ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

          // Pure vibrant color fill + subtle glossy pixel highlight strip
          const pad = isSel ? 4 : 3;
          ctx.fillStyle = col;
          ctx.fillRect(bx + pad, by + pad, bw - pad * 2, bh - pad * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(bx + pad, by + pad, bw - pad * 2, 5);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(bx + pad, by + bh - pad - 5, bw - pad * 2, 5);

          if (isEq) {
            // Crisp dark badge with large sc=2 ON marker
            const badgeW = 38;
            const badgeH = 20;
            const bkx = Math.round(bx + (bw - badgeW) / 2);
            const bky = Math.round(by + (bh - badgeH) / 2);
            ctx.fillStyle = 'rgba(8,12,24,0.86)';
            ctx.fillRect(bkx, bky, badgeW, badgeH);
            ctx.strokeStyle = '#ffe040';
            ctx.strokeRect(bkx + 0.5, bky + 0.5, badgeW - 1, badgeH - 1);
            this.text('ON', bx + bw / 2, bky + 3, 2, '#ffe040', 1);
          }

          this.addHit(bx, by, bw, bh, () => {
            this.S.cosIdx = idx;
            this.activateCosOption(i, 0, idx);
          });
        });
      } else if (tab === 1 || tab === 3) {
        const list = tab === 1 ? SPOILERS : STRIPES;
        const names = tab === 1 ? CAR_SPOILER_NAMES[c.model] : CAR_STRIPE_NAMES[c.model];
        list.forEach((item, idx) => {
          const by = 118 + idx * 40;
          const bh = 36;
          const isSel = selIdx === idx;
          const isEq = eqIdx === idx;
          const owned = this.isCosOwned(tab, idx);
          const name = names?.[idx] || item.name;
          const status = isEq
            ? 'ON'
            : fromMp
              ? ''
              : owned
                ? 'OWN'
                : '$' + item.price;
          const statusCol = isEq
            ? '#ffe040'
            : owned
              ? '#40f0ff'
              : this.save.cash >= item.price
                ? '#60ff80'
                : '#ff7070';

          this.panel(8, by, 224, bh, isSel ? 0.92 : 0.72);
          if (isSel) {
            ctx.fillStyle = '#ffe040';
            ctx.fillRect(8, by, 4, bh);
            ctx.strokeStyle = '#ffffff';
            ctx.strokeRect(8.5, by + 0.5, 223, bh - 1);
          }
          this.text(name, 15, by + 11, 2, isSel ? '#ffffff' : '#d8e4f4');
          if (status) {
            this.text(status, 226, by + 11, 2, statusCol, 2);
          }

          this.addHit(8, by, 224, bh, () => {
            const wasSel = this.S.cosIdx === idx;
            this.S.cosIdx = idx;
            this.syncCosPreview(i);
            if (owned || fromMp || wasSel) {
              this.activateCosOption(i, tab, idx);
            } else {
              this.sound.sfx('sel');
            }
          });
        });
      } else {
        // Tab 2: All 5 Tail Lights with live LED color swatches (uniform sc=2!)
        TAILLIGHTS.forEach((tl, idx) => {
          const by = 118 + idx * 32;
          const bh = 28;
          const isSel = selIdx === idx;
          const isEq = eqIdx === idx;
          const owned = this.isCosOwned(2, idx);
          const status = isEq
            ? 'ON'
            : fromMp
              ? ''
              : owned
                ? 'OWN'
                : '$' + tl.price;
          const statusCol = isEq
            ? '#ffe040'
            : owned
              ? '#40f0ff'
              : this.save.cash >= tl.price
                ? '#60ff80'
                : '#ff7070';

          this.panel(8, by, 224, bh, isSel ? 0.92 : 0.72);
          if (isSel) {
            ctx.fillStyle = '#ffe040';
            ctx.fillRect(8, by, 4, bh);
            ctx.strokeStyle = '#ffffff';
            ctx.strokeRect(8.5, by + 0.5, 223, bh - 1);
          }
          // LED bar swatch
          ctx.fillStyle = '#0c1018';
          ctx.fillRect(15, by + 5, 16, 17);
          ctx.fillStyle = tl.color || '#ff2828';
          ctx.fillRect(17, by + 7, 12, 13);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(20, by + 10, 6, 7);

          this.text(tl.name, 37, by + 7, 2, isSel ? '#ffffff' : '#d8e4f4');
          if (status) {
            this.text(status, 226, by + 7, 2, statusCol, 2);
          }

          this.addHit(8, by, 224, bh, () => {
            const wasSel = this.S.cosIdx === idx;
            this.S.cosIdx = idx;
            this.syncCosPreview(i);
            if (owned || fromMp || wasSel) {
              this.activateCosOption(i, 2, idx);
            } else {
              this.sound.sfx('sel');
            }
          });
        });
      }

      // Bottom Action Bar: BACK + contextual BUY / EQUIP / EQUIPPED
      const selOwned = this.isCosOwned(tab, selIdx);
      const selPrice = this.getCosPrice(tab, selIdx);
      const selEq = eqIdx === selIdx;
      const actLabel = selEq
        ? 'EQUIPPED'
        : fromMp || selOwned
          ? 'EQUIP'
          : this.save.cash >= selPrice
            ? 'BUY $' + selPrice
            : 'NEED $' + selPrice;
      const actCol = selEq
        ? '#ffe040'
        : fromMp || selOwned
          ? '#40f0ff'
          : this.save.cash >= selPrice
            ? '#60ff80'
            : '#ff7070';

      const canAct = !selEq && (fromMp || selOwned || this.save.cash >= selPrice);
      this.button(8, 286, 78, 28, 'BACK', '#bcd', () => this.menuKey('back'), 2, false);
      this.button(92, 286, 140, 28, actLabel, actCol, () => this.activateCosOption(i, tab, selIdx), 2, canAct);
      return;
    }

    if (m === 'upg') {
      const i = this.S.gi === undefined ? this.save.car : this.S.gi;
      const c = CARS[i];
      const u = this.upLv(i);
      const cos = getCarCosmetics(this.save, i);
      this.bgWorld(1, dt);
      this.dim(0.68);
      this.text('UPGRADE', 8, 8, 2, '#ffe040');
      this.text('$' + this.save.cash, W - 8, 8, 2, '#60ff80', 2);
      this.drawShowroomStage(
        8,
        28,
        224,
        66,
        carSprite(getCarBodyColor(this.save, i), c.acc2, c.model, {
          spoiler: cos.spoiler,
          taillight: cos.taillight,
          stripe: cos.stripe,
        }),
        96,
        60,
      );
      this.text(c.name, W / 2, 98, 2, '#fff', 1);
      for (let k = 0; k < 3; k++) {
        const y = 118 + k * 50;
        const lv = u[k];
        const cost = lv < UPMAX ? this.upCost(i, lv) : 0;
        this.panel(8, y, 224, 44, 0.6);
        this.text(UPN[k], 14, y + 5, 2, '#9bc');
        for (let j = 0; j < UPMAX; j++) {
          ctx.fillStyle = j < lv ? ['#ff6040', '#40c0ff', '#60e070'][k] : '#222c3a';
          ctx.fillRect(14 + j * 17, y + 27, 14, 9);
        }
        this.addHit(8, y, 96, 44, () => {
          this.S.us = k;
        });
        this.button(
          104,
          y + 6,
          124,
          32,
          lv >= UPMAX ? 'MAX' : 'UP $' + cost,
          lv >= UPMAX ? '#60e070' : this.save.cash >= cost ? '#ffe040' : '#ff7070',
          () => {
            this.S.us = k;
            this.menuKey('ok');
          },
        );
        if (this.S.us === k) {
          ctx.strokeStyle = '#fff';
          ctx.strokeRect(8.5, y + 0.5, 223, 43);
        }
      }
      this.text('BACK', W / 2, 294, 2, '#bcd', 1);
      this.addHit(60, 288, 120, 30, () => this.menuKey('back'));
      return;
    }

    if (m === 'help') {
      this.bgWorld(0, dt);
      this.dim(0.78);
      const pgIdx = Math.min(this.S.hp, HELP_PAGES.length - 1);
      const pg = HELP_PAGES[pgIdx];

      // Styled Header banner with checkered racing bar
      this.panel(0, 0, W, 38, 0.88);
      this.drawCheckeredBar(0, 34, W, 4);
      this.text('HELP', 10, 10, 2, '#9bc');
      this.text(pg.heading, W - 10, 10, 2, '#ffe040', 2);

      // 4 crisp info cards with accent bar, compact tag box, bold sc=2 title & detail line
      pg.rows.forEach((row, idx) => {
        const y = 46 + idx * 58;
        this.panel(8, y, W - 16, 52, 0.84);
        // Left color accent strip
        ctx.fillStyle = row.col;
        ctx.fillRect(8, y, 4, 52);
        // Crisp compact tag box (sc=1 centered inside 72x18 box, plenty of padding)
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(16, y + 7, 74, 18);
        ctx.strokeStyle = row.col;
        ctx.lineWidth = 1;
        ctx.strokeRect(16.5, y + 7.5, 73, 17);
        this.text(row.badge, 53, y + 12, 1, row.col, 1);
        // Right bold sc=2 title with generous 130px column
        this.text(row.title, 224, y + 9, 2, '#ffffff', 2);
        // Subtle divider + bottom readable detail line
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(16, y + 30, W - 32, 1);
        this.text(row.sub, W / 2, y + 36, 1, '#c4d6ec', 1);
      });

      // Clean footer navigation bar with page pips
      this.panel(0, 282, W, 38, 0.88);
      this.text(pgIdx > 0 ? '< PREV' : 'BACK', 8, 294, 2, pgIdx > 0 ? '#ffe040' : '#9bc');
      for (let p = 0; p < HELP_PAGES.length; p++) {
        ctx.fillStyle = p === pgIdx ? '#ffe040' : '#3a4864';
        ctx.fillRect(W / 2 - 16 + p * 12, 298, 8, 6);
      }
      this.text(
        pgIdx < HELP_PAGES.length - 1 ? 'NEXT >' : 'DONE',
        W - 8,
        294,
        2,
        '#ffe040',
        2,
      );
      this.addHit(0, 280, W / 2, 40, () => {
        if (pgIdx > 0) this.menuKey('left');
        else this.menuKey('back');
      });
      this.addHit(W / 2, 280, W / 2, 40, () => this.menuKey('ok'));
      this.addHit(0, 38, W, 242, () => this.menuKey('ok'));
    }
  }

  private frame(now: number): void {
    let dt = (now - this.lastTs) / 1000 || STEP;
    this.lastTs = now;
    if (dt > 0.3) dt = STEP;
    if (this.S.mode === 'race' && this.R && this.R.state !== 'count') {
      this.pSum += dt;
      if (++this.pN >= 45) {
        if (!this.save.opt.gfx && this.pSum / this.pN > 0.026 && this.QSTEP < 3) this.QSTEP++;
        this.pSum = 0;
        this.pN = 0;
      }
    }
    dt = Math.min(dt, 0.05);
    this.FDT = dt;
    if (this.S.mode === 'race') this.updateRace(dt);
    this.sound.musicTick();
    if (this.S.mode === 'race') this.drawRace();
    else this.drawMenus(dt);
  }
}
