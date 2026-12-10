import {
  CAREER_EVENTS,
  CARS,
  DAILY_REWARDS,
  DIFFK,
  PCOL,
  RACE_CONDITIONS,
  RACE_MODES,
  SPOILERS,
  STRIPES,
  TAILLIGHTS,
  TRK_DATA,
  type RaceModeId,
  type TimeOfDayId,
  type WeatherId,
} from './constants';

export interface CarCosmetics {
  paint: number; // -1 = stock, 0..7 = PCOL index
  spoiler: number; // 0..3
  taillight: number; // 0..4
  stripe: number; // 0..3
}

export interface GhostSample {
  t: number; // time in seconds
  p: number; // road pos
  x: number; // lateral x
  s: number; // steer
}

export interface SaveOptions {
  sfx: number;
  mus: number;
  diff: number;
  laps: number;
  pad: number;
  gfx: number;
  vib: number; // 1 = vibration on
  leftHand: number; // 1 = left-handed pad layout
  tilt: number; // 1 = tilt steering on
  weather: WeatherId;
  timeOfDay: TimeOfDayId;
  mode: RaceModeId;
}

export interface SaveData {
  ver: number;
  cash: number;
  owned: number[];
  car: number;
  track: number;
  best: Record<string, number>;
  bestLap: Record<string, number>;
  up: Record<string, number[]>;
  opt: SaveOptions;
  name: string;
  col: number;
  mcar: number;
  // New features
  lastDaily: string; // YYYY-MM-DD
  dailyStreak: number;
  careerStars: number[]; // 20 career levels, 0..3 stars each
  ghosts: Record<string, GhostSample[]>; // keyed by trackIdx
  cos: Record<string, CarCosmetics>; // per car equipped cosmetics (single player)
  mpCos: Record<string, CarCosmetics>; // per car equipped cosmetics (free in multiplayer)
  ownedSpoilers: number[]; // 0..3
  ownedTaillights: number[]; // 0..4
  ownedStripes: number[]; // 0..3
}

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createDefaultSave(): SaveData {
  return {
    ver: 3,
    cash: 0,
    owned: [1, 0, 0, 0, 0, 0, 0, 0],
    car: 0,
    track: 0,
    best: {},
    bestLap: {},
    up: {},
    opt: {
      sfx: 1,
      mus: 1,
      diff: 1,
      laps: 2,
      pad: 0,
      gfx: 0,
      vib: 1,
      leftHand: 0,
      tilt: 0,
      weather: 'clear',
      timeOfDay: 'auto',
      mode: 'classic',
    },
    name: 'PLAYER',
    col: 0,
    mcar: 0,
    lastDaily: '',
    dailyStreak: 0,
    careerStars: CAREER_EVENTS.map(() => 0),
    ghosts: {},
    cos: {},
    mpCos: {},
    ownedSpoilers: [1, 0, 0, 0],
    ownedTaillights: [1, 0, 0, 0, 0],
    ownedStripes: [1, 0, 0, 0],
  };
}

export function normalizeSave(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const s = raw as Record<string, unknown>;
  const out: SaveData = {
    ...base,
    ...(s as Partial<SaveData>),
    opt: { ...base.opt, ...((s.opt as Partial<SaveOptions>) || {}) },
  };
  // Migrate v1 4-car saves if needed
  if (!s.ver) {
    const mapOld = [0, 2, 6, 7];
    const no = [1, 0, 0, 0, 0, 0, 0, 0];
    if (Array.isArray(s.owned)) {
      s.owned.forEach((v, i) => {
        if (v && mapOld[i] !== undefined) no[mapOld[i]] = 1;
      });
    }
    out.owned = no;
    out.car = mapOld[Number(s.car) | 0] || 0;
    out.mcar = mapOld[Number(s.mcar) | 0] || 0;
  }
  out.ver = 3;
  out.cash = Math.max(0, Number(out.cash) | 0);
  if (!Array.isArray(out.owned)) out.owned = base.owned.slice();
  while (out.owned.length < CARS.length) out.owned.push(0);
  out.owned[0] = 1;
  out.car = clamp(Number(out.car) | 0, 0, CARS.length - 1);
  out.mcar = clamp(Number(out.mcar) | 0, 0, CARS.length - 1);
  out.track = clamp(Number(out.track) | 0, 0, TRK_DATA.length - 1);
  out.col = clamp(Number(out.col) | 0, 0, PCOL.length - 1);
  out.name =
    String(out.name || '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .trim()
      .slice(0, 8) || 'PLAYER';
  if (!out.up || typeof out.up !== 'object') out.up = {};
  for (const k of Object.keys(out.up)) {
    const u = out.up[k];
    out.up[k] = Array.isArray(u) ? [0, 1, 2].map((j) => clamp(Number(u[j]) | 0, 0, 5)) : [0, 0, 0];
  }
  if (!out.best || typeof out.best !== 'object') out.best = {};
  if (!out.bestLap || typeof out.bestLap !== 'object') out.bestLap = {};
  const prevStars = Array.isArray(out.careerStars) ? out.careerStars : [];
  out.careerStars = CAREER_EVENTS.map((_, idx) => clamp(Number(prevStars[idx]) | 0, 0, 3));
  if (!out.ghosts || typeof out.ghosts !== 'object') out.ghosts = {};
  if (!out.cos || typeof out.cos !== 'object') out.cos = {};
  if (!out.mpCos || typeof out.mpCos !== 'object') out.mpCos = {};
  if (!Array.isArray(out.ownedSpoilers) || out.ownedSpoilers.length < SPOILERS.length) {
    out.ownedSpoilers = [1, 0, 0, 0];
  }
  out.ownedSpoilers[0] = 1;
  if (!Array.isArray(out.ownedTaillights) || out.ownedTaillights.length < TAILLIGHTS.length) {
    out.ownedTaillights = [1, 0, 0, 0, 0];
  }
  out.ownedTaillights[0] = 1;
  if (!Array.isArray(out.ownedStripes) || out.ownedStripes.length < STRIPES.length) {
    out.ownedStripes = [1, 0, 0, 0];
  }
  out.ownedStripes[0] = 1;
  out.lastDaily = typeof out.lastDaily === 'string' ? out.lastDaily : '';
  out.dailyStreak = clamp(Number(out.dailyStreak) | 0, 0, 999);
  if (!RACE_MODES.some((m) => m.id === out.opt.mode)) out.opt.mode = 'classic';
  if (out.opt.weather !== 'clear' && out.opt.weather !== 'rain') out.opt.weather = 'clear';
  if (out.opt.timeOfDay !== 'auto' && out.opt.timeOfDay !== 'day' && out.opt.timeOfDay !== 'night') {
    out.opt.timeOfDay = 'auto';
  }
  return out;
}

export function getCarCosmetics(save: SaveData, carIdx: number): CarCosmetics {
  const c = save.cos[String(carIdx)];
  return {
    paint: c && typeof c.paint === 'number' ? clamp(c.paint | 0, -1, PCOL.length - 1) : -1,
    spoiler: c && typeof c.spoiler === 'number' ? clamp(c.spoiler | 0, 0, SPOILERS.length - 1) : 0,
    taillight: c && typeof c.taillight === 'number' ? clamp(c.taillight | 0, 0, TAILLIGHTS.length - 1) : 0,
    stripe: c && typeof c.stripe === 'number' ? clamp(c.stripe | 0, 0, STRIPES.length - 1) : 0,
  };
}

export function getMpCarCosmetics(save: SaveData, carIdx: number): CarCosmetics {
  const c = save.mpCos?.[String(carIdx)];
  return {
    paint: clamp(save.col | 0, 0, PCOL.length - 1),
    spoiler: c && typeof c.spoiler === 'number' ? clamp(c.spoiler | 0, 0, SPOILERS.length - 1) : 0,
    taillight: c && typeof c.taillight === 'number' ? clamp(c.taillight | 0, 0, TAILLIGHTS.length - 1) : 0,
    stripe: c && typeof c.stripe === 'number' ? clamp(c.stripe | 0, 0, STRIPES.length - 1) : 0,
  };
}

export function getRaceConditionIndex(weather: WeatherId, timeOfDay: TimeOfDayId): number {
  if (timeOfDay === 'night' && weather === 'rain') return 3;
  if (timeOfDay === 'night') return 2;
  if (weather === 'rain') return 1;
  return 0;
}

export function getRaceConditionByIndex(idx: number) {
  const n = RACE_CONDITIONS.length;
  return RACE_CONDITIONS[((idx % n) + n) % n];
}

export function getCarBodyColor(save: SaveData, carIdx: number): string {
  const cos = getCarCosmetics(save, carIdx);
  if (cos.paint >= 0 && cos.paint < PCOL.length) return PCOL[cos.paint];
  return CARS[carIdx]?.body || '#d42b2b';
}

/* ---------------- Daily Reward ---------------- */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function dayDiff(fromYmd: string, toYmd: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(toYmd)) return 999;
  const [y1, m1, d1] = fromYmd.split('-').map(Number);
  const [y2, m2, d2] = toYmd.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export interface DailyRewardStatus {
  available: boolean;
  nextStreak: number; // 1..7+
  dayIndex: number; // 0..6
  amount: number;
}

export function getDailyRewardStatus(save: SaveData, todayKey: string = getLocalDateKey()): DailyRewardStatus {
  if (save.lastDaily === todayKey) {
    const idx = clamp((save.dailyStreak || 1) - 1, 0, DAILY_REWARDS.length - 1);
    return {
      available: false,
      nextStreak: save.dailyStreak || 1,
      dayIndex: idx,
      amount: DAILY_REWARDS[idx],
    };
  }
  const diff = save.lastDaily ? dayDiff(save.lastDaily, todayKey) : 999;
  const nextStreak = diff === 1 ? (save.dailyStreak || 0) + 1 : 1;
  const dayIndex = clamp(nextStreak - 1, 0, DAILY_REWARDS.length - 1);
  return {
    available: true,
    nextStreak,
    dayIndex,
    amount: DAILY_REWARDS[dayIndex],
  };
}

export function claimDailyReward(save: SaveData, todayKey: string = getLocalDateKey()): DailyRewardStatus {
  const st = getDailyRewardStatus(save, todayKey);
  if (!st.available) return st;
  save.cash += st.amount;
  save.lastDaily = todayKey;
  save.dailyStreak = st.nextStreak;
  return st;
}

/* ---------------- Career Mode ---------------- */
export function getTotalCareerStars(careerStars: number[]): number {
  return careerStars.reduce((acc, s) => acc + clamp(s | 0, 0, 3), 0);
}

export function getCareerUnlockStatus(careerStars: number[]) {
  const totalStars = getTotalCareerStars(careerStars);
  const maxStars = CAREER_EVENTS.length * 3;
  const events = CAREER_EVENTS.map((ev, idx) => ({
    index: idx,
    event: ev,
    stars: clamp(careerStars[idx] | 0, 0, 3),
    unlocked: totalStars >= ev.reqStars,
    starsNeeded: Math.max(0, ev.reqStars - totalStars),
  }));
  return { totalStars, maxStars, events };
}

export function starsForRank(rank: number, dnf: boolean): number {
  if (dnf) return 0;
  if (rank === 1) return 3;
  if (rank === 2) return 2;
  if (rank === 3) return 1;
  return 0;
}

/* ---------------- Best Time & Best Lap ---------------- */
export function updateBestRecords(
  save: SaveData,
  trackIdx: number,
  laps: number,
  totalTime: number,
  bestLap: number | null,
): { newBestTime: boolean; newBestLap: boolean } {
  const key = `${trackIdx}_${laps}`;
  const prevTime = save.best[key];
  const newBestTime = totalTime > 0 && (!prevTime || totalTime < prevTime);
  if (newBestTime) save.best[key] = +totalTime.toFixed(2);

  const lapKey = String(trackIdx);
  const prevLap = save.bestLap[lapKey];
  const newBestLap = bestLap !== null && bestLap > 0 && (!prevLap || bestLap < prevLap);
  if (newBestLap && bestLap !== null) save.bestLap[lapKey] = +bestLap.toFixed(2);

  return { newBestTime, newBestLap };
}

/* ---------------- Race Cash Rewards ---------------- */
export function computeRaceRewards(params: {
  rank: number;
  diff: number;
  near: number;
  drift: number;
  escapedPolice: number;
  yieldedAmbulance: number;
  mode: RaceModeId;
  dnf: boolean;
  isCareer: boolean;
  careerEventIdx: number;
  newCareerStars: number;
}): { cash: number; modeBonus: number; starBonus: number } {
  if (params.dnf) {
    const consolation = Math.round(80 + params.near * 15 + Math.floor(params.drift * 10));
    return { cash: consolation, modeBonus: 0, starBonus: 0 };
  }
  const baseTable =
    params.mode === 'timetrial' || params.mode === 'checkpoint'
      ? [950, 650, 400, 200]
      : [1400, 800, 420, 180];
  const base = baseTable[clamp(params.rank - 1, 0, 3)] || 0;
  const mult = DIFFK[clamp(params.diff, 0, 2)] || 1;
  const trickBonus =
    params.near * 25 +
    Math.floor(params.drift * 18) +
    params.escapedPolice * 80 +
    params.yieldedAmbulance * 50;
  const subtotal = Math.round(base * mult + trickBonus);
  let modeBonus = 0;
  if (params.mode === 'nobrakes') {
    modeBonus = Math.round(subtotal * 0.35);
  }
  let starBonus = 0;
  if (params.isCareer && params.newCareerStars > 0) {
    const ev = CAREER_EVENTS[params.careerEventIdx];
    starBonus = (ev ? ev.starCash : 200) * params.newCareerStars;
  }
  return { cash: subtotal + modeBonus + starBonus, modeBonus, starBonus };
}

/* ---------------- Ghost Car Sampling ---------------- */
export function recordGhostSample(
  frames: GhostSample[],
  t: number,
  pos: number,
  x: number,
  st: number,
  minInterval = 0.15,
): void {
  if (frames.length > 0 && t - frames[frames.length - 1].t < minInterval) return;
  if (frames.length >= 1600) return;
  frames.push({
    t: Math.round(t * 100) / 100,
    p: Math.round(pos * 100) / 100,
    x: Math.round(x * 1000) / 1000,
    s: Math.round(st * 100) / 100,
  });
}

export function sampleGhostFrame(frames: GhostSample[], time: number): { pos: number; x: number; st: number; done: boolean } | null {
  if (!frames || frames.length === 0) return null;
  if (time <= frames[0].t) {
    return { pos: frames[0].p, x: frames[0].x, st: frames[0].s, done: false };
  }
  const last = frames[frames.length - 1];
  if (time >= last.t) {
    return { pos: last.p, x: last.x, st: last.s, done: true };
  }
  // Binary search for bracketing frames
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= time) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const f = clamp((time - a.t) / span, 0, 1);
  return {
    pos: lerp(a.p, b.p, f),
    x: lerp(a.x, b.x, f),
    st: lerp(a.s, b.s, f),
    done: false,
  };
}

/* ---------------- Knockout Mode ---------------- */
export interface KnockoutParticipant {
  id: string;
  name: string;
  pos: number;
  eliminated: boolean;
  isPlayer: boolean;
}

export function evaluateKnockoutLap(
  participants: KnockoutParticipant[],
): KnockoutParticipant | null {
  const active = participants.filter((p) => !p.eliminated);
  if (active.length <= 1) return null;
  active.sort((a, b) => a.pos - b.pos);
  return active[0];
}

/* ---------------- Weather & No-Brakes Physics ---------------- */
export function computeDrivingModifiers(params: {
  weather: WeatherId;
  mode: RaceModeId;
  brakeInput: boolean;
}): {
  effectiveBrake: boolean;
  blockedBrake: boolean;
  gripMult: number;
  curvePushMult: number;
  brakeMult: number;
  steerInertia: number;
} {
  const isRain = params.weather === 'rain';
  const isNoBrakes = params.mode === 'nobrakes';
  return {
    effectiveBrake: isNoBrakes ? false : params.brakeInput,
    blockedBrake: isNoBrakes && params.brakeInput,
    gripMult: isRain ? 0.78 : 1.0,
    curvePushMult: isRain ? 1.32 : 1.0,
    brakeMult: isRain ? 0.68 : 1.0,
    steerInertia: isRain ? 5.2 : 9.0,
  };
}

/* ---------------- Tilt Steering ---------------- */
export function computeTiltSteer(
  gamma: number | null,
  beta: number | null,
  isLandscape: boolean,
  deadzoneDeg = 4,
  maxDeg = 24,
): number {
  const raw = isLandscape ? (beta ?? 0) : (gamma ?? 0);
  if (!Number.isFinite(raw)) return 0;
  const abs = Math.abs(raw);
  if (abs <= deadzoneDeg) return 0;
  const sign = raw > 0 ? 1 : -1;
  return clamp((sign * (abs - deadzoneDeg)) / (maxDeg - deadzoneDeg), -1, 1);
}
