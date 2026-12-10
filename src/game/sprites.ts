import { TAILLIGHTS } from './constants';
import { clamp, lerp } from './rules';

export interface SpriteCosmeticOpts {
  spoiler?: number;
  taillight?: number;
  stripe?: number;
}

export function mk(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

export function hex2rgb(h: string): [number, number, number] {
  if (h.startsWith('rgb')) {
    const m = h.match(/\d+/g);
    if (m && m.length >= 3) {
      return [Number(m[0]) & 255, Number(m[1]) & 255, Number(m[2]) & 255];
    }
  }
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shade(h: string, d: number): string {
  const c = hex2rgb(h).map((v) => clamp(v + d, 0, 255));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function mix(a: string, b: string, t: number): string {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}

export interface MippedCanvas extends HTMLCanvasElement {
  _m?: HTMLCanvasElement[];
  _p?: HTMLCanvasElement;
}

const carCache: Record<string, MippedCanvas> = {};

function novaClassic(body: string, acc: string, cos?: SpriteCosmeticOpts): MippedCanvas {
  const [c, g] = mk(48, 30);
  const R = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const P = (pts: [number, number][], col: string) => {
    g.fillStyle = col;
    g.beginPath();
    pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
    g.fill();
  };
  const C = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const lt = shade(body, 45);
  const md = shade(body, 12);
  const GL = '#1e3350';
  const tl = TAILLIGHTS[cos?.taillight || 0] || TAILLIGHTS[0];
  const tlMain = tl.color || '#ff3030';
  const tlDark = cos?.taillight ? shade(tlMain, -90) : '#7a0a0a';

  const wheels = (x: number, y: number, w: number, h: number) => {
    R(x, y, w, h, '#101014');
    R(x + 1, y + 1, 2, h - 3, '#2a2a30');
    R(48 - x - w, y, w, h, '#101014');
    R(45 - x, y + 1, 2, h - 3, '#2a2a30');
  };
  R(3, 26, 42, 3, 'rgba(0,0,0,.4)');
  wheels(1, 17, 9, 12);
  R(2, 15, 44, 11, body);
  R(2, 15, 44, 2, lt);
  P(
    [
      [10, 15],
      [15, 8],
      [33, 8],
      [38, 15],
    ],
    md,
  );
  R(15, 9, 18, 5, GL);
  R(16, 10, 6, 1, '#5b86b4');

  // NOVA X (model 6) unique retro pixel stripes
  if (cos?.stripe === 1) {
    // RETRO BEAM: bold center stripe + bright core
    R(20, 8, 8, 14, acc);
    R(23, 8, 2, 14, '#ffffff');
  } else if (cos?.stripe === 2) {
    // TWIN TURBO: twin offset bars + side fender flashes
    R(15, 8, 4, 14, acc);
    R(29, 8, 4, 14, acc);
    R(3, 15, 5, 2, acc);
    R(40, 15, 5, 2, acc);
  } else if (cos?.stripe === 3) {
    // OUTRUN: checkered band + dual retro horizon bars
    for (let sx = 12; sx < 36; sx += 4) {
      R(sx, 14, 2, 2, '#fff');
      R(sx + 2, 14, 2, 2, '#111');
      R(sx, 16, 2, 2, '#111');
      R(sx + 2, 16, 2, 2, '#fff');
    }
    R(6, 12, 36, 1, '#18e0e8');
    R(6, 19, 36, 1, '#ffe040');
  }

  R(13, 16, 22, 2, '#14141a');
  R(13, 19, 22, 1, acc);
  R(4, 17, 40, 2, tlDark);
  R(5, 17, 38, 1, tlMain);
  R(8, 22, 32, 5, '#14141a');
  for (let x = 11; x < 38; x += 4) R(x, 22, 1, 5, '#555');
  R(2, 20, 3, 5, acc);
  R(43, 20, 3, 5, acc);
  C(19, 21, 2, '#aaa');
  C(29, 21, 2, '#aaa');

  // NOVA X (model 6) unique retro pixel spoilers
  if (cos?.spoiler === 1) {
    // WEDGE LIP
    R(4, 13, 40, 2, '#181a22');
    R(5, 12, 38, 2, body);
    R(6, 12, 36, 1, lt);
  } else if (cos?.spoiler === 2) {
    // TURBO BOX (iconic 80s F40/Countach box-arch wing)
    R(3, 8, 4, 8, body);
    R(41, 8, 4, 8, body);
    R(4, 9, 2, 6, '#14161c');
    R(42, 9, 2, 6, '#14161c');
    R(3, 7, 42, 3, body);
    R(3, 7, 42, 1, lt);
    R(7, 10, 34, 1, '#14161c');
  } else if (cos?.spoiler === 3) {
    // HYPER TRI (stepped double-deck retro carbon wing)
    R(11, 6, 2, 9, '#14161c');
    R(35, 6, 2, 9, '#14161c');
    R(3, 9, 42, 2, '#222630');
    R(1, 5, 46, 3, '#1a1e28');
    R(2, 5, 44, 1, '#687488');
    R(1, 4, 3, 7, '#18e0e8');
    R(44, 4, 3, 7, '#18e0e8');
  }

  const [o, og] = mk(64, 40);
  og.drawImage(c, 0, 0, 64, 40);
  return o as MippedCanvas;
}

export function carSprite(
  body: string,
  acc: string,
  model: number,
  cos?: SpriteCosmeticOpts,
): MippedCanvas {
  const sp = cos?.spoiler || 0;
  const tlIdx = cos?.taillight || 0;
  const st = cos?.stripe || 0;
  const key = `${body}|${acc}|${model}|${sp}|${tlIdx}|${st}`;
  if (carCache[key]) return carCache[key];
  if (model === 6) return (carCache[key] = novaClassic(body, acc, cos));

  const [c, g] = mk(144, 90);
  g.imageSmoothingEnabled = true;
  g.scale(3, 3);

  const dk = shade(body, -75);
  const dk2 = shade(body, -38);
  const lt = shade(body, 70);
  const md = shade(body, 18);
  const tlSpec = TAILLIGHTS[tlIdx] || TAILLIGHTS[0];
  const tlHi = tlSpec.glow || '#ff9a9a';
  const tlMid = tlSpec.color || '#f01818';
  const tlLo = shade(tlMid, -95);

  const VG = (y0: number, y1: number, stops: [number, string][]) => {
    const q = g.createLinearGradient(0, y0, 0, y1);
    for (const s of stops) q.addColorStop(s[0], s[1]);
    return q;
  };
  const HG = (x0: number, x1: number, stops: [number, string][]) => {
    const q = g.createLinearGradient(x0, 0, x1, 0);
    for (const s of stops) q.addColorStop(s[0], s[1]);
    return q;
  };
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  };
  const F = (f: string | CanvasGradient) => {
    g.fillStyle = f;
    g.fill();
  };
  const BODY: [number, string][] = [
    [0, lt],
    [0.22, body],
    [0.7, dk2],
    [1, dk],
  ];
  const tub = (x: number, y: number, w: number, h: number, r: number, stops?: [number, string][]) => {
    rr(x, y, w, h, r);
    F(VG(y, y + h, stops || BODY));
  };
  const cabP = (b0: number, b1: number, yb: number, t0: number, t1: number, yt: number) => {
    g.beginPath();
    g.moveTo(b0, yb);
    g.quadraticCurveTo(t0 - 1.5, yt + (yb - yt) * 0.22, t0 + 2.5, yt);
    g.lineTo(t1 - 2.5, yt);
    g.quadraticCurveTo(t1 + 1.5, yt + (yb - yt) * 0.22, b1, yb);
    g.closePath();
  };
  const cab = (b0: number, b1: number, yb: number, t0: number, t1: number, yt: number, stops?: [number, string][]) => {
    cabP(b0, b1, yb, t0, t1, yt);
    F(
      VG(
        yt,
        yb,
        stops || [
          [0, lt],
          [0.3, body],
          [1, dk2],
        ],
      ),
    );
  };
  const glass = (b0: number, b1: number, yb: number, t0: number, t1: number, yt: number) => {
    cabP(b0 + 2.6, b1 - 2.6, yb - 0.8, t0 + 2.2, t1 - 2.2, yt + 1.5);
    F(
      VG(yt, yb, [
        [0, '#9cbbd8'],
        [0.4, '#2c4768'],
        [1, '#0d1829'],
      ]),
    );
    g.save();
    cabP(b0 + 2.6, b1 - 2.6, yb - 0.8, t0 + 2.2, t1 - 2.2, yt + 1.5);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,.3)';
    g.beginPath();
    g.moveTo(t0 - 2, yt);
    g.lineTo(t0 + 7, yt);
    g.lineTo(t0 - 1, yb);
    g.lineTo(t0 - 8, yb);
    g.fill();
    g.restore();
  };
  const wheels = (x: number, y: number, w: number, h: number) => {
    for (const xx of [x, 48 - x - w]) {
      rr(xx, y, w, h, 2);
      F(
        HG(xx, xx + w, [
          [0, '#060608'],
          [0.45, '#34343c'],
          [1, '#060608'],
        ]),
      );
    }
  };
  const tlr = (x: number, y: number, w: number, h: number) => {
    rr(x, y, w, h, Math.min(1.4, h / 2.4));
    F(
      VG(y, y + h, [
        [0, tlHi],
        [0.35, tlMid],
        [1, tlLo],
      ]),
    );
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.fillRect(x + 0.8, y + 0.5, Math.max(1, w - 1.6), 0.6);
  };
  const tlc = (x: number, y: number, r: number) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    F(tlLo);
    const q = g.createRadialGradient(x - r * 0.25, y - r * 0.3, 0, x, y, r * 0.85);
    q.addColorStop(0, tlHi);
    q.addColorStop(0.35, tlMid);
    q.addColorStop(1, tlLo);
    g.beginPath();
    g.arc(x, y, r * 0.82, 0, 7);
    F(q);
  };
  const exh = (x: number, y: number, r = 1.6) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    const q = g.createRadialGradient(x - 0.4, y - 0.4, 0, x, y, r);
    q.addColorStop(0, '#fff');
    q.addColorStop(1, '#6a6e76');
    F(q);
    g.beginPath();
    g.arc(x, y + 0.15, r * 0.6, 0, 7);
    F('#0a0a0c');
  };
  const plate = (x: number, y: number) => {
    rr(x, y, 10, 4, 1);
    F(
      VG(y, y + 4, [
        [0, '#fff'],
        [1, '#c4c8cc'],
      ]),
    );
    g.fillStyle = '#4a5a78';
    g.fillRect(x + 1.5, y + 1.4, 7, 1.2);
  };
  const bump = (x: number, y: number, w: number, h: number, col?: string) => {
    rr(x, y, w, h, h / 2);
    F(
      col ||
        VG(y, y + h, [
          [0, '#7a7e88'],
          [0.5, '#2a2c32'],
          [1, '#101114'],
        ]),
    );
  };
  const chrome = (x: number, y: number, w: number, h: number) => {
    rr(x, y, w, h, h / 2);
    F(
      VG(y, y + h, [
        [0, '#fff'],
        [0.5, '#aeb4be'],
        [1, '#5c616c'],
      ]),
    );
  };
  const gloss = (x: number, y: number, w: number) => {
    g.fillStyle = 'rgba(255,255,255,.28)';
    rr(x, y, w, 0.9, 0.45);
    g.fill();
  };

  const drawStripes = (yTop: number, yBot: number) => {
    if (!st) return;
    const sc = acc === body ? '#ffffff' : acc;
    const h = yBot - yTop;
    switch (model) {
      case 0: // ROSSA GT — Italian Tricolore / Scuderia / Italia V
        if (st === 1) {
          g.fillStyle = '#20a848';
          g.fillRect(20.4, yTop, 2.4, h);
          g.fillStyle = '#f8f8f8';
          g.fillRect(22.8, yTop, 2.4, h);
          g.fillStyle = '#e02828';
          g.fillRect(25.2, yTop, 2.4, h);
        } else if (st === 2) {
          g.fillStyle = '#f8f8f8';
          g.fillRect(18, yTop, 3.6, h);
          g.fillRect(26.4, yTop, 3.6, h);
          g.fillStyle = '#ffe040';
          g.fillRect(23.2, yTop, 1.6, h);
        } else {
          // Tapered Italia V stripes
          g.fillStyle = sc;
          g.beginPath();
          g.moveTo(21, yTop);
          g.lineTo(23, yTop);
          g.lineTo(15, yBot);
          g.lineTo(11, yBot);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(25, yTop);
          g.lineTo(27, yTop);
          g.lineTo(37, yBot);
          g.lineTo(33, yBot);
          g.closePath();
          g.fill();
        }
        break;
      case 1: // COMET — Motorsport M-Slash / Twin Dart / Apex Band
        if (st === 1) {
          const cols = ['#20c8ff', '#1858d8', '#e82838'];
          for (let i = 0; i < 3; i++) {
            g.fillStyle = cols[i];
            g.beginPath();
            g.moveTo(15 + i * 3.2, yTop);
            g.lineTo(17.8 + i * 3.2, yTop);
            g.lineTo(24 + i * 3.2, yBot);
            g.lineTo(21.2 + i * 3.2, yBot);
            g.closePath();
            g.fill();
          }
        } else if (st === 2) {
          g.fillStyle = sc;
          g.beginPath();
          g.moveTo(19, yTop);
          g.lineTo(21.5, yTop);
          g.lineTo(18.5, yBot);
          g.lineTo(14.5, yBot);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(26.5, yTop);
          g.lineTo(29, yTop);
          g.lineTo(33.5, yBot);
          g.lineTo(29.5, yBot);
          g.closePath();
          g.fill();
        } else {
          g.fillStyle = sc;
          g.fillRect(4, yBot - 7.5, 40, 3.2);
          g.fillStyle = '#141820';
          g.fillRect(19, yBot - 7.5, 10, 3.2);
          g.fillStyle = '#20c8ff';
          g.fillRect(4, yBot - 4.3, 40, 1.1);
        }
        break;
      case 2: // FALCON RS — Falcon V / Le Mans / Checker
        if (st === 1) {
          g.fillStyle = '#ffd21a';
          g.beginPath();
          g.moveTo(24, yBot - 1);
          g.lineTo(10, yTop + 2);
          g.lineTo(14.5, yTop + 2);
          g.lineTo(24, yBot - 5.5);
          g.lineTo(33.5, yTop + 2);
          g.lineTo(38, yTop + 2);
          g.closePath();
          g.fill();
        } else if (st === 2) {
          g.fillStyle = sc;
          g.fillRect(20.5, yTop, 7, h);
          g.fillRect(17.8, yTop, 1.4, h);
          g.fillRect(28.8, yTop, 1.4, h);
        } else {
          const bandY = yBot - 5;
          for (let i = 0; i < 12; i++) {
            g.fillStyle = i & 1 ? '#ffffff' : '#14141a';
            g.fillRect(6 + i * 3, bandY, 3, 2.2);
            g.fillStyle = i & 1 ? '#14141a' : '#ffffff';
            g.fillRect(6 + i * 3, bandY + 2.2, 3, 2.2);
          }
        }
        break;
      case 3: // STORM — Muscle Tailband / Hemi Twin / Lightning
        if (st === 1) {
          g.fillStyle = '#f4f4f4';
          g.fillRect(3, yBot - 7, 42, 4.4);
          g.fillStyle = '#14141a';
          g.fillRect(3, yBot - 8.2, 42, 1.1);
          g.fillRect(3, yBot - 2.6, 42, 1.1);
        } else if (st === 2) {
          g.fillStyle = '#14141a';
          g.fillRect(15.5, yTop, 6.2, h);
          g.fillRect(26.3, yTop, 6.2, h);
          g.fillStyle = '#f8f8f8';
          g.fillRect(14.3, yTop, 1, h);
          g.fillRect(32.7, yTop, 1, h);
        } else {
          g.fillStyle = '#ffe040';
          for (const sx of [16, 30]) {
            g.beginPath();
            g.moveTo(sx, yTop);
            g.lineTo(sx + 3.5, yTop);
            g.lineTo(sx + 0.5, yTop + h * 0.45);
            g.lineTo(sx + 4, yTop + h * 0.45);
            g.lineTo(sx - 0.5, yBot);
            g.lineTo(sx - 3, yBot);
            g.lineTo(sx + 0.5, yTop + h * 0.55);
            g.lineTo(sx - 2.5, yTop + h * 0.55);
            g.closePath();
            g.fill();
          }
        }
        break;
      case 4: // TITAN SUV — Exped / Armor Twin / Hazard
        if (st === 1) {
          g.fillStyle = '#181c22';
          g.fillRect(19, yTop, 10, h);
          g.fillStyle = sc;
          g.fillRect(20.5, yTop, 7, h);
        } else if (st === 2) {
          g.fillStyle = sc;
          g.fillRect(7.5, yTop, 4.2, h);
          g.fillRect(36.3, yTop, 4.2, h);
          g.fillStyle = '#181c22';
          g.fillRect(11.7, yTop, 1.3, h);
          g.fillRect(35, yTop, 1.3, h);
        } else {
          const hy = yBot - 6.5;
          g.fillStyle = '#ffd21a';
          g.fillRect(4, hy, 40, 4.5);
          g.fillStyle = '#14141a';
          for (let x = 5; x < 43; x += 6) {
            g.beginPath();
            g.moveTo(x, hy + 4.5);
            g.lineTo(x + 2.8, hy);
            g.lineTo(x + 5.6, hy);
            g.lineTo(x + 2.8, hy + 4.5);
            g.closePath();
            g.fill();
          }
        }
        break;
      case 5: // RAPTOR Pickup — Claw Mark / Baja Twin / Rally Box
        if (st === 1) {
          g.fillStyle = '#ffe040';
          for (let i = 0; i < 3; i++) {
            const cx = 13 + i * 7.5;
            g.beginPath();
            g.moveTo(cx, yTop + 1);
            g.lineTo(cx + 3.2, yTop + 1);
            g.lineTo(cx + 6.5, yBot - 1);
            g.lineTo(cx + 3.8, yBot - 1);
            g.closePath();
            g.fill();
          }
        } else if (st === 2) {
          g.fillStyle = sc;
          g.fillRect(14, yTop, 5, h);
          g.fillRect(29, yTop, 5, h);
          g.fillStyle = '#181a22';
          g.fillRect(21.5, yTop, 5, h);
        } else {
          const bandY = yTop + 3.2;
          for (let i = 0; i < 10; i++) {
            g.fillStyle = i & 1 ? '#ffe040' : '#14141a';
            g.fillRect(9 + i * 3, bandY, 3, 2.6);
            g.fillStyle = i & 1 ? '#14141a' : '#ffe040';
            g.fillRect(9 + i * 3, bandY + 2.6, 3, 2.6);
          }
        }
        break;
      case 7: // PHANTOM Stealth — Cyber Line / Stealth V / Circuit
      default:
        if (st === 1) {
          g.fillStyle = '#18e0e8';
          g.fillRect(21, yTop, 6, h);
          g.fillStyle = '#0e1420';
          g.fillRect(22.4, yTop, 3.2, h);
        } else if (st === 2) {
          g.fillStyle = '#18e0e8';
          for (const oy of [yTop + 2, yTop + 8]) {
            g.beginPath();
            g.moveTo(24, oy);
            g.lineTo(35, oy + 5);
            g.lineTo(32, oy + 6.8);
            g.lineTo(24, oy + 2.8);
            g.lineTo(16, oy + 6.8);
            g.lineTo(13, oy + 5);
            g.closePath();
            g.fill();
          }
        } else {
          g.fillStyle = '#18e0e8';
          g.fillRect(11, yTop + 5, 2, h - 7);
          g.fillRect(35, yTop + 5, 2, h - 7);
          g.fillRect(11, yTop + 8, 8, 1.5);
          g.fillRect(29, yTop + 8, 8, 1.5);
          g.fillRect(22.5, yTop + 1, 3, 4);
          g.fillStyle = '#ffe040';
          g.fillRect(11, yTop + 4, 2, 2);
          g.fillRect(35, yTop + 4, 2, 2);
        }
        break;
    }
  };

  const drawSpoiler = (yBase: number) => {
    if (!sp) return;
    switch (model) {
      case 0: // ROSSA GT — Ducktail / Scuderia / Le Mans
        if (sp === 1) {
          // Sculpted Italian ducktail kick-up
          g.beginPath();
          g.moveTo(4, yBase + 0.5);
          g.lineTo(7, yBase - 3.2);
          g.lineTo(41, yBase - 3.2);
          g.lineTo(44, yBase + 0.5);
          g.closePath();
          F(VG(yBase - 3.2, yBase + 0.5, [[0, lt], [0.6, body], [1, dk]]));
          g.fillStyle = '#14161e';
          g.fillRect(7, yBase - 3.4, 34, 0.9);
        } else if (sp === 2) {
          // Low swept Scuderia wing with central pylon + tricolor fins
          g.fillStyle = '#181a22';
          g.fillRect(22.2, yBase - 5, 3.6, 5.4);
          g.beginPath();
          g.moveTo(2, yBase - 4.4);
          g.quadraticCurveTo(24, yBase - 7.8, 46, yBase - 4.4);
          g.lineTo(46, yBase - 2.6);
          g.quadraticCurveTo(24, yBase - 5.4, 2, yBase - 2.6);
          g.closePath();
          F(VG(yBase - 7.5, yBase - 2.6, [[0, lt], [0.5, body], [1, dk]]));
          g.fillStyle = '#20a848';
          g.fillRect(1.5, yBase - 6, 2, 4.2);
          g.fillStyle = '#e02828';
          g.fillRect(44.5, yBase - 6, 2, 4.2);
        } else {
          // Tall Le Mans Endurance Carbon Wing
          g.fillStyle = '#101218';
          g.fillRect(12, yBase - 7.2, 2.2, 7.6);
          g.fillRect(33.8, yBase - 7.2, 2.2, 7.6);
          rr(0.5, yBase - 9.2, 47, 2.8, 0.9);
          F(VG(yBase - 9.2, yBase - 6.4, [[0, '#626c80'], [0.5, '#20242e'], [1, '#0c0e14']]));
          g.fillStyle = '#ffe040';
          g.fillRect(4, yBase - 9.6, 40, 0.8);
          rr(0.2, yBase - 10.6, 2.6, 6.2, 0.7);
          F('#e02828');
          rr(45.2, yBase - 10.6, 2.6, 6.2, 0.7);
          F('#e02828');
        }
        break;
      case 1: // COMET — M-Lip / Clubsport / DTM Pro
        if (sp === 1) {
          // Notched black-carbon M-lip
          rr(5, yBase - 2.2, 17, 2.4, 0.8);
          F('#181c24');
          rr(26, yBase - 2.2, 17, 2.4, 0.8);
          F('#181c24');
          g.fillStyle = '#607088';
          g.fillRect(6, yBase - 2.1, 15, 0.7);
          g.fillRect(27, yBase - 2.1, 15, 0.7);
        } else if (sp === 2) {
          // Angled Clubsport wing
          g.fillStyle = '#181c24';
          g.beginPath();
          g.moveTo(13, yBase);
          g.lineTo(15, yBase - 5.4);
          g.lineTo(17, yBase - 5.4);
          g.lineTo(15.5, yBase);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(35, yBase);
          g.lineTo(33, yBase - 5.4);
          g.lineTo(31, yBase - 5.4);
          g.lineTo(32.5, yBase);
          g.closePath();
          g.fill();
          rr(3, yBase - 7, 42, 2.6, 0.9);
          F(VG(yBase - 7, yBase - 4.4, [[0, lt], [0.5, body], [1, dk]]));
          g.fillStyle = '#20c8ff';
          g.fillRect(2.5, yBase - 7.4, 2.4, 3.8);
          g.fillRect(43.1, yBase - 7.4, 2.4, 3.8);
        } else {
          // High swan-neck DTM Pro Wing
          g.fillStyle = '#141820';
          g.fillRect(16, yBase - 7.8, 2, 8.2);
          g.fillRect(30, yBase - 7.8, 2, 8.2);
          rr(1, yBase - 9.2, 46, 3, 0.8);
          F(VG(yBase - 9.2, yBase - 6.2, [[0, '#5a687c'], [0.5, '#1e2430'], [1, '#0b0e14']]));
          // Huge aggressive DTM notched endplates
          g.fillStyle = '#20c8ff';
          g.fillRect(0.4, yBase - 11, 2.6, 7.2);
          g.fillRect(45, yBase - 11, 2.6, 7.2);
          g.fillStyle = '#141820';
          g.fillRect(1, yBase - 9.8, 1.4, 4.6);
          g.fillRect(45.6, yBase - 9.8, 1.4, 4.6);
        }
        break;
      case 2: // FALCON RS — Aero Wedge / GT Arch / Time Attack Bi-Plane
        if (sp === 1) {
          // Split twin fender winglets
          g.fillStyle = '#181a22';
          g.beginPath();
          g.moveTo(3, yBase);
          g.lineTo(4.5, yBase - 3.6);
          g.lineTo(14.5, yBase - 1.2);
          g.lineTo(14.5, yBase);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(45, yBase);
          g.lineTo(43.5, yBase - 3.6);
          g.lineTo(33.5, yBase - 1.2);
          g.lineTo(33.5, yBase);
          g.closePath();
          g.fill();
          g.fillStyle = '#ffd21a';
          g.fillRect(3.6, yBase - 3.6, 1.4, 3.6);
          g.fillRect(43, yBase - 3.6, 1.4, 3.6);
        } else if (sp === 2) {
          // Arched GT gullwing bridge
          g.fillStyle = '#181a22';
          g.fillRect(8, yBase - 5.2, 2.2, 5.4);
          g.fillRect(23, yBase - 6.4, 2, 6.6);
          g.fillRect(37.8, yBase - 5.2, 2.2, 5.4);
          g.beginPath();
          g.moveTo(2, yBase - 4.4);
          g.quadraticCurveTo(24, yBase - 9.2, 46, yBase - 4.4);
          g.lineTo(45, yBase - 2.4);
          g.quadraticCurveTo(24, yBase - 6.8, 3, yBase - 2.4);
          g.closePath();
          F(VG(yBase - 8.5, yBase - 2.4, [[0, lt], [0.5, body], [1, dk]]));
        } else {
          // Time Attack Bi-Plane double-deck carbon wing!
          g.fillStyle = '#101218';
          g.fillRect(10, yBase - 8.5, 2.4, 8.8);
          g.fillRect(35.6, yBase - 8.5, 2.4, 8.8);
          // Lower deck
          rr(3, yBase - 5.6, 42, 2, 0.7);
          F('#222834');
          // Upper deck
          rr(0.5, yBase - 9.4, 47, 2.6, 0.8);
          F(VG(yBase - 9.4, yBase - 6.8, [[0, '#646e82'], [0.5, '#20242e'], [1, '#0c0e14']]));
          g.fillStyle = '#ffd21a';
          g.fillRect(0.4, yBase - 10.6, 2.6, 7.6);
          g.fillRect(45, yBase - 10.6, 2.6, 7.6);
        }
        break;
      case 3: // STORM Muscle — Drag Bill / Superbird / Outlaw
        if (sp === 1) {
          // Flat matte-black Drag Wickerbill with metallic rivets
          rr(4, yBase - 3.4, 40, 3.6, 0.6);
          F('#141418');
          g.fillStyle = '#3a3e48';
          g.fillRect(5, yBase - 3.2, 38, 0.9);
          g.fillStyle = '#d0d6e0';
          for (let rx = 8; rx <= 40; rx += 6.4) {
            g.fillRect(rx, yBase - 1.6, 1.2, 1.2);
          }
        } else if (sp === 2) {
          // Iconic tall Plymouth Superbird trapezoid pedestal wing!
          g.fillStyle = body;
          g.beginPath();
          g.moveTo(4, yBase);
          g.lineTo(7.5, yBase - 8.2);
          g.lineTo(10.5, yBase - 8.2);
          g.lineTo(8, yBase);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(44, yBase);
          g.lineTo(40.5, yBase - 8.2);
          g.lineTo(37.5, yBase - 8.2);
          g.lineTo(40, yBase);
          g.closePath();
          g.fill();
          rr(5.5, yBase - 9.6, 37, 2.8, 0.9);
          F(VG(yBase - 9.6, yBase - 6.8, [[0, lt], [0.5, body], [1, dk]]));
        } else {
          // Outlaw wide dual-blade carbon wing with orange/accent flares
          g.fillStyle = '#121218';
          g.fillRect(10, yBase - 7.8, 3, 8.2);
          g.fillRect(35, yBase - 7.8, 3, 8.2);
          rr(1, yBase - 8.8, 46, 3.2, 0.8);
          F(VG(yBase - 8.8, yBase - 5.6, [[0, '#5a5e68'], [0.5, '#202228'], [1, '#0e0e12']]));
          g.fillStyle = '#ff7820';
          g.fillRect(0.4, yBase - 10, 3, 6.2);
          g.fillRect(44.6, yBase - 10, 3, 6.2);
          g.fillStyle = '#ffe040';
          g.fillRect(6, yBase - 9.2, 36, 0.9);
        }
        break;
      case 4: // TITAN SUV — Roof Visor / Rally Bar (4 lamps!) / Baja Wing
        if (sp === 1) {
          // Rugged armored roof deflector visor
          rr(5, yBase - 4.4, 38, 2.6, 0.9);
          F('#181c22');
          g.fillStyle = '#4e5662';
          g.fillRect(6, yBase - 4.2, 36, 0.9);
        } else if (sp === 2) {
          // Heavy roof rally rack with 4 offroad lamp pods!
          g.fillStyle = '#1c2028';
          g.fillRect(7, yBase - 5.6, 2.2, 3.2);
          g.fillRect(38.8, yBase - 5.6, 2.2, 3.2);
          rr(5, yBase - 6.8, 38, 2.2, 0.8);
          F('#2a303a');
          for (const lx of [12, 19.5, 28.5, 36]) {
            g.fillStyle = '#14161c';
            g.fillRect(lx - 2.4, yBase - 9.2, 4.8, 3);
            g.fillStyle = '#ffe040';
            g.fillRect(lx - 1.6, yBase - 8.5, 3.2, 1.8);
          }
        } else {
          // Armored Baja dual-bracket roof wing
          g.fillStyle = '#181c22';
          g.fillRect(9, yBase - 7.8, 3, 5.6);
          g.fillRect(36, yBase - 7.8, 3, 5.6);
          rr(2, yBase - 9.2, 44, 3.2, 0.9);
          F(VG(yBase - 9.2, yBase - 6, [[0, '#5a6470'], [0.5, '#262c34'], [1, '#10141a']]));
          g.fillStyle = '#ffd21a';
          g.fillRect(1.5, yBase - 10, 2.8, 5.2);
          g.fillRect(43.7, yBase - 10, 2.8, 5.2);
        }
        break;
      case 5: // RAPTOR Pickup — Tail Lip / Chrome Roll Bar / Trophy Truck Wing
        if (sp === 1) {
          // Sleek matte black tailgate aero lip
          rr(4, yBase - 2, 40, 2.4, 0.8);
          F('#161820');
          g.fillStyle = '#606878';
          g.fillRect(5, yBase - 1.8, 38, 0.7);
        } else if (sp === 2) {
          // Iconic pickup tubular sport roll-bar arch behind cab!
          g.strokeStyle = '#d0d6e0';
          g.lineWidth = 2.4;
          g.beginPath();
          g.moveTo(7, yBase);
          g.lineTo(11, yBase - 9.5);
          g.lineTo(37, yBase - 9.5);
          g.lineTo(41, yBase);
          g.stroke();
          g.strokeStyle = '#20242c';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(11, yBase - 6.5);
          g.lineTo(37, yBase - 6.5);
          g.stroke();
          // Two rally lamps on the rollbar
          g.fillStyle = '#ffe040';
          g.fillRect(17, yBase - 11.4, 4, 2.2);
          g.fillRect(27, yBase - 11.4, 4, 2.2);
        } else {
          // Desert Trophy-Truck twin-spar high aero wing
          g.fillStyle = '#14161c';
          g.fillRect(10, yBase - 9.2, 2.6, 9.5);
          g.fillRect(35.4, yBase - 9.2, 2.6, 9.5);
          rr(1.5, yBase - 10.6, 45, 2.8, 0.8);
          F(VG(yBase - 10.6, yBase - 7.8, [[0, lt], [0.5, body], [1, dk]]));
          g.fillStyle = '#ffe040';
          g.fillRect(1, yBase - 11.6, 2.6, 5.4);
          g.fillRect(44.4, yBase - 11.6, 2.6, 5.4);
        }
        break;
      case 7: // PHANTOM Stealth — Active Flaps / Stealth X Batwing / Hyper Fin
      default:
        if (sp === 1) {
          // Split twin hydraulic pop-up stealth flaps
          g.fillStyle = '#8898b0';
          g.fillRect(12, yBase - 3.6, 1.4, 3.8);
          g.fillRect(34.6, yBase - 3.6, 1.4, 3.8);
          rr(4, yBase - 4.8, 16, 2.2, 0.6);
          F('#18202e');
          rr(28, yBase - 4.8, 16, 2.2, 0.6);
          F('#18202e');
          g.fillStyle = '#18e0e8';
          g.fillRect(5, yBase - 4.8, 14, 0.8);
          g.fillRect(29, yBase - 4.8, 14, 0.8);
        } else if (sp === 2) {
          // Angular Stealth X Batwing spoiler
          g.fillStyle = '#101622';
          g.fillRect(14, yBase - 5.2, 2.2, 5.5);
          g.fillRect(31.8, yBase - 5.2, 2.2, 5.5);
          g.beginPath();
          g.moveTo(1, yBase - 8.2);
          g.lineTo(15, yBase - 6);
          g.lineTo(24, yBase - 7.2);
          g.lineTo(33, yBase - 6);
          g.lineTo(47, yBase - 8.2);
          g.lineTo(45, yBase - 4.8);
          g.lineTo(24, yBase - 4.2);
          g.lineTo(3, yBase - 4.8);
          g.closePath();
          F('#1a2232');
          g.fillStyle = '#18e0e8';
          g.fillRect(2, yBase - 7.6, 12, 1);
          g.fillRect(34, yBase - 7.6, 12, 1);
        } else {
          // LMP1 Central Dorsal Shark Fin + Massive Twin-Tier Active Hyper-Wing!
          g.fillStyle = '#121824';
          g.beginPath();
          g.moveTo(22.6, yBase);
          g.lineTo(23.2, yBase - 10.5);
          g.lineTo(24.8, yBase - 10.5);
          g.lineTo(25.4, yBase);
          g.closePath();
          g.fill();
          g.fillStyle = '#18e0e8';
          g.fillRect(23.5, yBase - 10.2, 1, 9.2);
          // Side struts + double wing
          g.fillStyle = '#0e1420';
          g.fillRect(10, yBase - 8.2, 2.2, 8.4);
          g.fillRect(35.8, yBase - 8.2, 2.2, 8.4);
          rr(3, yBase - 5.8, 42, 1.8, 0.6);
          F('#202838');
          rr(0.4, yBase - 9.4, 47.2, 2.6, 0.8);
          F(VG(yBase - 9.4, yBase - 6.8, [[0, '#4a607a'], [0.5, '#182230'], [1, '#080c14']]));
          g.fillStyle = '#18e0e8';
          g.fillRect(0.4, yBase - 10.8, 2.4, 7.6);
          g.fillRect(45.2, yBase - 10.8, 2.4, 7.6);
        }
        break;
    }
  };

  switch (model) {
    case 0: // ROSSA GT
      wheels(1, 17, 9, 12);
      tub(1, 14, 46, 12.5, 4);
      cab(9, 39, 14.5, 14, 34, 4.5);
      drawStripes(4.8, 16);
      glass(9, 39, 14.5, 14, 34, 4.5);
      rr(3, 16, 42, 7, 1.6);
      F('#0c0c10');
      g.fillStyle = '#50525a';
      for (let y = 17.2; y < 23; y += 1.6) g.fillRect(4, y, 40, 0.5);
      for (const lx of [8.5, 14.5, 33.5, 39.5]) {
        g.beginPath();
        g.arc(lx, 19.5, 2.7, 0, 7);
        F('#c8ccd4');
        tlc(lx, 19.5, 2.3);
      }
      rr(21.5, 17.6, 5, 3.8, 1);
      F('#f0c030');
      g.fillStyle = '#1a1a1a';
      g.fillRect(23.6, 18.4, 0.9, 2.2);
      bump(3, 24, 42, 2.6);
      exh(19, 27, 1.5);
      exh(29, 27, 1.5);
      gloss(4, 14.6, 40);
      drawSpoiler(14.5);
      break;
    case 1: // COMET
      wheels(2, 18, 8, 11);
      tub(3, 14, 42, 12, 3.5);
      cab(8, 40, 14.5, 13, 35, 5);
      drawStripes(5.2, 24);
      glass(8, 40, 14.5, 13, 35, 5);
      rr(4, 14.2, 40, 1.4, 0.7);
      F(lt);
      tlr(4, 15.8, 11, 3.2);
      tlr(4, 15.8, 3.4, 8);
      tlr(33, 15.8, 11, 3.2);
      tlr(40.6, 15.8, 3.4, 8);
      g.beginPath();
      g.arc(24, 17.6, 2.4, 0, 7);
      F('#f4f4f4');
      g.fillStyle = '#1c63c8';
      g.beginPath();
      g.moveTo(24, 17.6);
      g.arc(24, 17.6, 2.4, Math.PI, 1.5 * Math.PI);
      g.fill();
      g.beginPath();
      g.moveTo(24, 17.6);
      g.arc(24, 17.6, 2.4, 0, 0.5 * Math.PI);
      g.fill();
      plate(19, 20.4);
      bump(4, 24.4, 40, 2.4);
      for (const ex of [9, 13, 35, 39]) exh(ex, 26.9, 1.3);
      drawSpoiler(14.3);
      break;
    case 2: // FALCON RS
      wheels(1, 17, 9, 12);
      tub(1, 14.5, 46, 11.5, 4.5);
      cab(11, 37, 15, 16, 32, 7);
      drawStripes(7.2, 21.5);
      glass(11, 37, 15, 16, 32, 7);
      for (const lx of [8, 13.6, 34.4, 40]) {
        g.beginPath();
        g.arc(lx, 19, 2.9, 0, 7);
        F('#c8ccd4');
        tlc(lx, 19, 2.4);
      }
      g.beginPath();
      g.arc(24, 17.5, 1.7, 0, 7);
      F('#f0c030');
      rr(13, 21.5, 22, 5, 1.2);
      F('#0e0e12');
      g.fillStyle = '#5a5c64';
      for (let x = 15; x < 34; x += 2.6) g.fillRect(x, 22, 0.5, 4);
      g.fillRect(14, 24, 20, 0.5);
      exh(20, 24.2, 1.5);
      exh(28, 24.2, 1.5);
      gloss(4, 15, 40);
      drawSpoiler(14.5);
      break;
    case 3: // STORM
      wheels(2, 18, 8, 11);
      tub(2, 14, 44, 12, 3);
      cab(9, 39, 14.5, 14, 34, 6, [
        [0, shade(acc, 40)],
        [0.5, acc],
        [1, shade(acc, -40)],
      ]);
      drawStripes(6.2, 24);
      glass(9, 39, 14.5, 14, 34, 6);
      tub(2, 11.2, 44, 4.2, 2.1, [
        [0, lt],
        [1, body],
      ]);
      rr(4, 16, 40, 6.5, 2);
      F('#101015');
      tlr(5, 16.6, 15, 5);
      tlr(28, 16.6, 15, 5);
      chrome(21, 17.3, 6, 3);
      bump(3, 24.2, 42, 2.4);
      exh(12, 26.8, 1.7);
      exh(36, 26.8, 1.7);
      drawSpoiler(12.2);
      break;
    case 4: // TITAN SUV
      wheels(1, 17, 9, 12);
      tub(3, 3, 42, 23, 4);
      drawStripes(3.5, 24);
      rr(7, 5.5, 34, 9.5, 2.5);
      F(
        VG(5.5, 15, [
          [0, '#9cbbd8'],
          [0.4, '#2c4768'],
          [1, '#0d1829'],
        ]),
      );
      g.save();
      rr(7, 5.5, 34, 9.5, 2.5);
      g.clip();
      g.fillStyle = 'rgba(255,255,255,.28)';
      g.beginPath();
      g.moveTo(8, 5);
      g.lineTo(18, 5);
      g.lineTo(10, 16);
      g.lineTo(5, 16);
      g.fill();
      g.restore();
      chrome(5, 0.9, 38, 1.8);
      rr(8, 0, 2, 4, 0.8);
      F('#8a9098');
      rr(38, 0, 2, 4, 0.8);
      F('#8a9098');
      g.beginPath();
      g.arc(24, 20, 5.2, 0, 7);
      F('#121216');
      {
        const sq = g.createRadialGradient(23, 19, 0, 24, 20, 3);
        sq.addColorStop(0, '#d0d4da');
        sq.addColorStop(1, '#5a5e66');
        g.beginPath();
        g.arc(24, 20, 2.6, 0, 7);
        F(sq);
      }
      tlr(3.5, 9.5, 3.5, 11);
      tlr(41, 9.5, 3.5, 11);
      bump(3, 24, 42, 3);
      gloss(5, 3.3, 38);
      if (sp) drawSpoiler(5.5);
      break;
    case 5: // RAPTOR pickup
      wheels(1, 18, 9, 11);
      tub(10, 1, 28, 13.5, 3.5);
      rr(13, 3, 22, 8, 2);
      F(
        VG(3, 11, [
          [0, '#9cbbd8'],
          [0.4, '#2c4768'],
          [1, '#0d1829'],
        ]),
      );
      tub(4, 13, 40, 13, 3);
      drawStripes(13.5, 24);
      rr(6, 16, 36, 8, 1.6);
      F(
        VG(16, 24, [
          [0, shade(body, -20)],
          [1, shade(body, -55)],
        ]),
      );
      g.fillStyle = acc;
      g.fillRect(6.5, 15.3, 35, 0.8);
      rr(14, 19, 20, 1.8, 0.9);
      F('#0c0c0f');
      tlr(4.8, 14, 5, 4.2);
      tlr(38.2, 14, 5, 4.2);
      chrome(6, 24.2, 36, 2.8);
      bump(22, 26.3, 4, 2.4);
      gloss(5, 13.5, 38);
      drawSpoiler(13.2);
      break;
    case 7: // PHANTOM stealth
      wheels(2, 18, 8, 11);
      g.beginPath();
      g.moveTo(3, 25.5);
      g.lineTo(7, 13.5);
      g.quadraticCurveTo(10.5, 7.5, 16, 5);
      g.lineTo(32, 5);
      g.quadraticCurveTo(37.5, 7.5, 41, 13.5);
      g.lineTo(45, 25.5);
      g.closePath();
      F(
        VG(5, 25.5, [
          [0, lt],
          [0.25, body],
          [0.75, dk2],
          [1, dk],
        ]),
      );
      drawStripes(5.5, 23);
      g.beginPath();
      g.moveTo(13.5, 11.5);
      g.quadraticCurveTo(15, 7.4, 18, 6.4);
      g.lineTo(30, 6.4);
      g.quadraticCurveTo(33, 7.4, 34.5, 11.5);
      g.closePath();
      F(
        VG(6, 11.5, [
          [0, '#6d8aa8'],
          [1, '#070d18'],
        ]),
      );
      rr(7, 15, 34, 2.2, 1.1);
      F(tlIdx ? tlMid : acc);
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.fillRect(8.5, 15.8, 31, 0.6);
      rr(6, 19, 7, 2.4, 1);
      F(dk);
      rr(35, 19, 7, 2.4, 1);
      F(dk);
      rr(4, 23.6, 40, 2.6, 1.2);
      F(dk);
      exh(17, 23, 1.9);
      exh(31, 23, 1.9);
      rr(21, 19, 6, 3.2, 1);
      F(
        VG(19, 22.2, [
          [0, '#fff'],
          [1, '#aaa'],
        ]),
      );
      drawSpoiler(13.8);
      break;
    case 11: // small hatch
      wheels(3, 19, 8, 10);
      tub(6, 11, 36, 15, 4.5);
      cab(8, 40, 11.5, 12, 36, 3.5);
      glass(8, 40, 11.5, 12, 36, 3.5);
      tlr(7, 15, 4, 6.5);
      tlr(37, 15, 4, 6.5);
      plate(19, 20);
      bump(7, 24.2, 34, 2.4);
      gloss(8, 11.6, 32);
      break;
    case 12: // delivery van
      wheels(2, 19, 8, 10);
      tub(4, 1, 40, 22.5, 4.5);
      rr(8, 4.5, 12, 8.5, 2);
      F(
        VG(4.5, 13, [
          [0, '#9cbbd8'],
          [1, '#14233a'],
        ]),
      );
      rr(28, 4.5, 12, 8.5, 2);
      F(
        VG(4.5, 13, [
          [0, '#9cbbd8'],
          [1, '#14233a'],
        ]),
      );
      g.fillStyle = dk;
      g.fillRect(23.2, 1.5, 1.6, 21);
      rr(6, 15, 14, 2, 1);
      F(md);
      rr(28, 15, 14, 2, 1);
      F(md);
      tlr(5, 18, 5, 4);
      tlr(38, 18, 5, 4);
      plate(19, 21.5);
      bump(4, 23.6, 40, 3);
      break;
    case 13: // lorry trailer
      wheels(1, 19, 9, 10);
      tub(3, 0, 42, 24, 2.5, [
        [0, '#fff'],
        [0.3, '#dde1e5'],
        [1, '#9aa0a8'],
      ]);
      g.fillStyle = 'rgba(0,0,0,.14)';
      for (let x = 7; x < 44; x += 4) g.fillRect(x, 2, 0.8, 21);
      rr(3, 9, 42, 5, 1);
      F(
        VG(9, 14, [
          [0, lt],
          [1, dk2],
        ]),
      );
      g.fillStyle = '#d03030';
      g.fillRect(3, 20, 42, 2);
      bump(3, 22, 42, 3, '#2a2a30');
      tlr(5, 16.4, 4, 3);
      tlr(39, 16.4, 4, 3);
      rr(10, 24.2, 6, 4, 1.2);
      F('#111');
      rr(32, 24.2, 6, 4, 1.2);
      F('#111');
      break;
    case 14: // taxi
      wheels(2, 18, 8, 11);
      tub(4, 14, 40, 12, 3.5);
      cab(8, 40, 14.5, 12, 36, 4);
      glass(8, 40, 14.5, 12, 36, 4);
      rr(17, 0, 14, 4.2, 1.4);
      F(
        VG(0, 4.2, [
          [0, '#fff'],
          [1, '#c8c8c0'],
        ]),
      );
      g.fillStyle = '#d03030';
      g.fillRect(19, 1.4, 10, 1.2);
      for (let i = 0; i < 10; i++) {
        g.fillStyle = i & 1 ? '#f4f4f4' : '#181818';
        g.fillRect(4 + i * 4, 21, 2, 2);
      }
      tlr(5, 16, 9, 4);
      tlr(34, 16, 9, 4);
      plate(19, 20);
      gloss(6, 14.6, 36);
      break;
    case 15: // bus
      wheels(2, 19, 8, 10);
      tub(3, 0, 42, 25.5, 3);
      rr(5, 3, 38, 10, 2);
      F(
        VG(3, 13, [
          [0, '#9cbbd8'],
          [1, '#14233a'],
        ]),
      );
      g.fillStyle = '#0c1826';
      g.fillRect(23, 3, 1, 10);
      rr(14, 14.4, 20, 4, 1);
      F('#201808');
      g.fillStyle = '#ffb030';
      g.fillRect(15, 15.4, 18, 2);
      tlr(4, 19, 5, 4.2);
      tlr(39, 19, 5, 4.2);
      bump(3, 23.4, 42, 3);
      break;
    case 16: // POLICE INTERCEPTOR
      wheels(2, 18, 8, 11);
      tub(3, 14, 42, 12, 3.2, [
        [0, '#323640'],
        [0.4, '#181b22'],
        [1, '#08090c'],
      ]);
      // White rear trunk panel
      rr(11, 14.5, 26, 8, 1.5);
      F(
        VG(14.5, 22.5, [
          [0, '#ffffff'],
          [1, '#cfd4dc'],
        ]),
      );
      cab(8, 40, 14.5, 12, 36, 4.2, [
        [0, '#f4f6fa'],
        [0.5, '#d8dde6'],
        [1, '#9ca4b0'],
      ]);
      glass(8, 40, 14.5, 12, 36, 4.2);
      // Roof lightbar (blue left, white center, red right)
      rr(13, 0.5, 22, 3.6, 1.2);
      F('#181a20');
      rr(14, 1, 8, 2.6, 0.8);
      F('#1890ff');
      rr(22, 1, 4, 2.6, 0.5);
      F('#ffffff');
      rr(26, 1, 8, 2.6, 0.8);
      F('#ff2020');
      // Police badge & blue/gold stripe
      g.fillStyle = '#1850b8';
      g.fillRect(4, 20.5, 40, 1.8);
      g.fillStyle = '#ffd020';
      g.fillRect(21.5, 16, 5, 3.5);
      tlr(4.5, 15.6, 7.5, 4);
      tlr(36, 15.6, 7.5, 4);
      bump(3, 24.2, 42, 2.6);
      exh(12, 26.8, 1.5);
      exh(36, 26.8, 1.5);
      break;
    case 17: // AMBULANCE
      wheels(2, 19, 8, 10);
      tub(4, 2.2, 40, 22, 3.2, [
        [0, '#ffffff'],
        [0.45, '#f0f2f6'],
        [1, '#c8ced8'],
      ]);
      // Red beacons on roof corners
      rr(7, 0, 8, 2.5, 0.8);
      F('#ff2424');
      rr(33, 0, 8, 2.5, 0.8);
      F('#ff2424');
      rr(18, 0.4, 12, 2, 0.6);
      F('#ffd020');
      // Rear windows
      rr(8, 5, 12, 6.5, 1.5);
      F(
        VG(5, 11.5, [
          [0, '#88b0d4'],
          [1, '#14243a'],
        ]),
      );
      rr(28, 5, 12, 6.5, 1.5);
      F(
        VG(5, 11.5, [
          [0, '#88b0d4'],
          [1, '#14243a'],
        ]),
      );
      // Red horizontal stripe + bold Red Cross
      g.fillStyle = '#e02020';
      g.fillRect(4, 14.5, 40, 3.5);
      g.fillStyle = '#ffffff';
      g.fillRect(19, 12, 10, 9.5);
      g.fillStyle = '#e01818';
      g.fillRect(22.5, 13, 3, 7.5);
      g.fillRect(20.2, 15.2, 7.6, 3);
      tlr(5, 19, 5.5, 3.8);
      tlr(37.5, 19, 5.5, 3.8);
      bump(4, 23.6, 40, 3);
      break;
    default: // 10 sedan
      wheels(2, 18, 8, 11);
      tub(4, 14, 40, 12, 3.5);
      cab(8, 40, 14.5, 12, 36, 3.5);
      glass(8, 40, 14.5, 12, 36, 3.5);
      tlr(5, 16, 9, 4);
      tlr(34, 16, 9, 4);
      plate(19, 20);
      gloss(6, 14.6, 36);
      bump(5, 24.2, 38, 2.4);
      exh(13, 26.8);
      exh(35, 26.8);
  }

  const [o, og] = mk(64, 40);
  og.imageSmoothingEnabled = true;
  og.drawImage(c, 0, 0, 64, 40);
  const id = og.getImageData(0, 0, 64, 40);
  const d = id.data;
  const A = new Uint8Array(2560);
  for (let i = 0; i < 2560; i++) A[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 64; x++) {
      const i = y * 64 + x;
      const k = i * 4;
      if (!A[i]) {
        d[k + 3] = 0;
        continue;
      }
      let f = 1;
      if (
        x === 0 ||
        !A[i - 1] ||
        x === 63 ||
        !A[i + 1] ||
        y === 0 ||
        !A[i - 64] ||
        y === 39 ||
        !A[i + 64]
      ) {
        f = 0.5;
      }
      for (let q = 0; q < 3; q++) d[k + q] = Math.min(255, Math.round((d[k + q] * f) / 36) * 36);
      d[k + 3] = 255;
    }
  }
  og.putImageData(id, 0, 0);
  og.globalCompositeOperation = 'destination-over';
  og.fillStyle = 'rgba(0,0,0,.42)';
  og.fillRect(5, 38, 54, 2);
  return (carCache[key] = o as MippedCanvas);
}

export function mip(img: MippedCanvas, w: number): HTMLCanvasElement {
  if (!img._m) {
    const a: HTMLCanvasElement[] = [img];
    let c: HTMLCanvasElement = img;
    for (let k = 0; k < 4; k++) {
      const n = mk(Math.max(2, c.width >> 1), Math.max(2, c.height >> 1));
      n[1].imageSmoothingEnabled = true;
      n[1].drawImage(c, 0, 0, n[0].width, n[0].height);
      a.push(n[0]);
      c = n[0];
    }
    img._m = a;
  }
  let m = img._m[0];
  for (let k = img._m.length - 1; k >= 0; k--) {
    if (img._m[k].width >= w) {
      m = img._m[k];
      break;
    }
  }
  return m;
}

export const OBJW: Record<string, number> = {
  tree: 0.9,
  pine: 0.85,
  palm: 1.1,
  pole: 0.22,
  neon: 0.28,
  bill: 1.5,
  bld: 2.2,
  bush: 0.7,
};

export function buildWorldSprites(): Record<string, HTMLCanvasElement> {
  const SPR: Record<string, HTMLCanvasElement> = {};
  let [c, g] = mk(26, 48);
  g.fillStyle = '#5a3a1c';
  g.fillRect(11, 30, 4, 18);
  g.fillStyle = '#2a7a30';
  g.beginPath();
  g.arc(13, 18, 12, 0, 7);
  g.fill();
  g.fillStyle = '#3a9a40';
  g.beginPath();
  g.arc(10, 14, 7, 0, 7);
  g.fill();
  SPR.tree = c;

  [c, g] = mk(26, 52);
  g.fillStyle = '#4a3018';
  g.fillRect(11, 44, 4, 8);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#e8f0f4' : '#2c6a3c';
    g.beginPath();
    g.moveTo(13, 2 + i * 10);
    g.lineTo(24 - i, 20 + i * 10);
    g.lineTo(2 + i, 20 + i * 10);
    g.fill();
  }
  SPR.pine = c;

  [c, g] = mk(34, 56);
  g.strokeStyle = '#7a5a30';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(16, 56);
  g.quadraticCurveTo(20, 30, 15, 14);
  g.stroke();
  g.fillStyle = '#2a8a3a';
  for (const [x, y] of [
    [2, 14],
    [6, 6],
    [14, 3],
    [24, 6],
    [31, 14],
    [26, 20],
    [6, 20],
  ]) {
    g.beginPath();
    g.moveTo(15, 14);
    g.lineTo(x, y);
    g.lineTo(x + 5, y + 6);
    g.fill();
  }
  SPR.palm = c;

  [c, g] = mk(10, 56);
  g.fillStyle = '#9aa0a8';
  g.fillRect(4, 8, 2, 48);
  g.fillRect(1, 4, 8, 4);
  g.fillStyle = '#ffe890';
  g.fillRect(1, 8, 4, 2);
  SPR.pole = c;

  [c, g] = mk(10, 56);
  g.fillStyle = '#3a3050';
  g.fillRect(4, 8, 2, 48);
  g.fillStyle = '#ff40c0';
  g.fillRect(1, 2, 8, 6);
  g.fillStyle = '#ffd0f0';
  g.fillRect(2, 3, 6, 2);
  SPR.neon = c;

  [c, g] = mk(48, 44);
  g.fillStyle = '#555a62';
  g.fillRect(8, 26, 3, 18);
  g.fillRect(37, 26, 3, 18);
  g.fillStyle = '#f4f4f4';
  g.fillRect(0, 0, 48, 28);
  g.fillStyle = '#e03030';
  g.fillRect(2, 2, 44, 24);
  g.fillStyle = '#fff';
  g.fillRect(6, 7, 20, 4);
  g.fillRect(6, 15, 36, 3);
  g.fillStyle = '#ffd020';
  g.fillRect(32, 5, 10, 7);
  SPR.bill = c;

  [c, g] = mk(56, 64);
  g.fillStyle = '#7a8aa0';
  g.fillRect(2, 2, 52, 62);
  g.fillStyle = '#5a6a80';
  g.fillRect(2, 2, 52, 4);
  for (let y = 10; y < 60; y += 8) {
    for (let x = 6; x < 50; x += 9) {
      g.fillStyle = (x * y) % 3 ? '#cfe6ff' : '#f0e090';
      g.fillRect(x, y, 5, 5);
    }
  }
  SPR.bld = c;

  [c, g] = mk(26, 20);
  g.fillStyle = '#8a7a3a';
  g.beginPath();
  g.arc(8, 12, 8, 0, 7);
  g.arc(18, 12, 7, 0, 7);
  g.fill();
  g.fillStyle = '#a89448';
  g.beginPath();
  g.arc(11, 9, 5, 0, 7);
  g.fill();
  SPR.bush = c;

  return SPR;
}
