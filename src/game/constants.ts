export const VS = 1.32;
export const W = 240;
export const H = 320;
export const HOR = 128;
export const ZK = H - HOR;
export const HWB = 215;
export const CARW = 0.36;
export const PY = 284;
export const ZP = ZK / (PY - HOR);
export const STRIPE = 3;
export const ZMAX = 150;
export const STEP = 1 / 60;
export const CK = 0.0155;
export const LANES = [-0.75, -0.25, 0.25, 0.75];

export interface CarSpec {
  name: string;
  top: number;
  acc: number;
  hand: number;
  price: number;
  body: string;
  acc2: string;
  model: number;
}

export const CARS: CarSpec[] = [
  { name: 'ROSSA GT',  top: 190, acc: 0.17, hand: 1.00, price: 0,     body: '#d42b2b', acc2: '#f4f4f4', model: 0 },
  { name: 'COMET',     top: 198, acc: 0.18, hand: 1.10, price: 3000,  body: '#18a0a0', acc2: '#f0e8c8', model: 1 },
  { name: 'FALCON RS', top: 212, acc: 0.19, hand: 1.08, price: 6000,  body: '#2c6bd8', acc2: '#f0c030', model: 2 },
  { name: 'STORM',     top: 224, acc: 0.20, hand: 1.00, price: 9000,  body: '#e87020', acc2: '#202028', model: 3 },
  { name: 'TITAN',     top: 222, acc: 0.15, hand: 0.90, price: 12000, body: '#3a8a4a', acc2: '#f4f4f4', model: 4 },
  { name: 'RAPTOR',    top: 232, acc: 0.20, hand: 0.95, price: 16000, body: '#6a7078', acc2: '#f0c030', model: 5 },
  { name: 'NOVA X',    top: 240, acc: 0.21, hand: 1.04, price: 22000, body: '#f0b020', acc2: '#202028', model: 6 },
  { name: 'PHANTOM',   top: 262, acc: 0.23, hand: 1.18, price: 32000, body: '#30303c', acc2: '#18e0e8', model: 7 },
];

export const UPN = ['SPEED', 'ACCEL', 'HANDLE'];
export const UPMAX = 5;

export const DIFFS = ['EASY', 'NORMAL', 'HARD'] as const;
export const DIFFK = [0.88, 0.95, 1.01];

export const PCOL = ['#d42b2b', '#2c6bd8', '#2fb050', '#f0b020', '#f07820', '#8a40d8', '#20c8d8', '#e8e8f0'];
export const PCN = ['RED', 'BLUE', 'GREEN', 'YELLOW', 'ORANGE', 'PURPLE', 'CYAN', 'WHITE'];

export interface CosmeticItem {
  name: string;
  price: number;
  color?: string;
  glow?: string;
}

export const SPOILERS: CosmeticItem[] = [
  { name: 'NONE', price: 0 },
  { name: 'LIP', price: 800 },
  { name: 'GT WING', price: 1800 },
  { name: 'CARBON', price: 3200 },
];

export const CAR_SPOILER_NAMES: string[][] = [
  ['NONE', 'DUCKTAIL', 'SCUDERIA', 'LE MANS'],    // 0: ROSSA GT
  ['NONE', 'M-LIP', 'CLUB GT', 'DTM PRO'],         // 1: COMET
  ['NONE', 'AERO LIP', 'GT ARCH', 'TIME ATK'],     // 2: FALCON RS
  ['NONE', 'DRAG BILL', 'SUPERBIRD', 'OUTLAW'],    // 3: STORM
  ['NONE', 'VISOR CAP', 'RALLY BAR', 'BAJA WING'], // 4: TITAN
  ['NONE', 'TAIL LIP', 'ROLL BAR', 'TROPHY'],      // 5: RAPTOR
  ['NONE', 'WEDGE LIP', 'TURBO BOX', 'HYPER TRI'], // 6: NOVA X
  ['NONE', 'ACTIVE FLP', 'STEALTH X', 'HYPER FIN'],// 7: PHANTOM
];

export const TAILLIGHTS: CosmeticItem[] = [
  { name: 'RED', price: 0, color: '#ff2828', glow: '#ff8080' },
  { name: 'ICE BLUE', price: 600, color: '#28c8ff', glow: '#a0ecff' },
  { name: 'TOXIC', price: 900, color: '#38ff58', glow: '#b0ffbe' },
  { name: 'VIOLET', price: 1200, color: '#c840ff', glow: '#ebb0ff' },
  { name: 'GOLD LED', price: 1500, color: '#ffd020', glow: '#fff0a0' },
];

export const STRIPES: CosmeticItem[] = [
  { name: 'NONE', price: 0 },
  { name: 'CENTER', price: 700 },
  { name: 'TWIN', price: 1400 },
  { name: 'CHECKER', price: 2200 },
];

export const CAR_STRIPE_NAMES: string[][] = [
  ['NONE', 'TRICOLORE', 'SCUDERIA', 'ITALIA V'],   // 0: ROSSA GT
  ['NONE', 'M-SLASH', 'TWIN DART', 'APEX BAND'],   // 1: COMET
  ['NONE', 'FALCON V', 'LE MANS', 'CHECKER'],      // 2: FALCON RS
  ['NONE', 'TAILBAND', 'HEMI TWIN', 'LIGHTNING'],  // 3: STORM
  ['NONE', 'EXPED', 'ARMOR BAR', 'HAZARD'],        // 4: TITAN
  ['NONE', 'CLAW CUT', 'BAJA TWIN', 'RALLY BOX'],  // 5: RAPTOR
  ['NONE', 'NEON BEAM', 'TURBO II', 'OUTRUN'],     // 6: NOVA X
  ['NONE', 'CYBER X', 'STEALTH V', 'CIRCUIT'],     // 7: PHANTOM
];

export type RaceModeId = 'classic' | 'timetrial' | 'knockout' | 'checkpoint' | 'nobrakes';

export const RACE_MODES: { id: RaceModeId; label: string; short: string; desc: string }[] = [
  { id: 'classic', label: 'CLASSIC', short: 'CLASSIC', desc: 'BEAT 3 RIVALS' },
  { id: 'timetrial', label: 'TIME TRIAL', short: 'GHOST TT', desc: 'RACE YOUR GHOST' },
  { id: 'knockout', label: 'KNOCKOUT', short: 'KNOCKOUT', desc: 'LAST OUT EACH LAP' },
  { id: 'checkpoint', label: 'CHECKPOINT', short: 'CHKPOINT', desc: 'BEAT THE CLOCK' },
  { id: 'nobrakes', label: 'NO BRAKES', short: 'NO BRAKE', desc: 'NO BRAKES +35% $' },
];

export type WeatherId = 'clear' | 'rain';
export const WEATHERS: { id: WeatherId; label: string }[] = [
  { id: 'clear', label: 'CLEAR' },
  { id: 'rain', label: 'RAIN' },
];

export type TimeOfDayId = 'auto' | 'day' | 'night';
export const TIMES_OF_DAY: { id: TimeOfDayId; label: string }[] = [
  { id: 'auto', label: 'DEFAULT' },
  { id: 'day', label: 'DAY' },
  { id: 'night', label: 'NIGHT' },
];

export type RaceConditionId = 'default' | 'rain' | 'night' | 'night_rain';
export const RACE_CONDITIONS: {
  id: RaceConditionId;
  label: string;
  weather: WeatherId;
  timeOfDay: TimeOfDayId;
}[] = [
  { id: 'default', label: 'DEFAULT', weather: 'clear', timeOfDay: 'auto' },
  { id: 'rain', label: 'RAIN', weather: 'rain', timeOfDay: 'day' },
  { id: 'night', label: 'NIGHT', weather: 'clear', timeOfDay: 'night' },
  { id: 'night_rain', label: 'NIGHT RAIN', weather: 'rain', timeOfDay: 'night' },
];

export interface TrackSpec {
  name: string;
  bg: number;
  len: number;
  seed: number;
  sky: string;
  gnd: [string, string];
  road: [string, string];
  rum: [string, string];
  fog: string;
  objs: string[];
  defaultNight?: boolean;
}

export const TRK_DATA: TrackSpec[] = [
  { name: 'MONACO HARBOUR', bg: 0, len: 1900, seed: 7,  sky: '#9bb2c4', gnd: ['#8c979c', '#848f95'], road: ['#565b66', '#4e535e'], rum: ['#eeeeee', '#c83232'], fog: '#aec2d0', objs: ['palm', 'pole', 'bill', 'bld'] },
  { name: 'METROPOLIS',     bg: 1, len: 2000, seed: 21, sky: '#78b4d8', gnd: ['#b8782f', '#aa6e2a'], road: ['#505560', '#484d58'], rum: ['#f0f0f0', '#2a58c8'], fog: '#a8d0e6', objs: ['bld', 'pole', 'bill', 'tree'] },
  { name: 'PARADISE BAY',   bg: 2, len: 1950, seed: 33, sky: '#78b8dc', gnd: ['#3f9248', '#388840'], road: ['#5c5c62', '#54545a'], rum: ['#ffffff', '#e8a020'], fog: '#b6d8e4', objs: ['palm', 'palm', 'tree', 'pole'] },
  { name: 'TOKYO NIGHTS',   bg: 3, len: 2100, seed: 45, sky: '#40206a', gnd: ['#3a1d5c', '#321850'], road: ['#2c2842', '#262238'], rum: ['#ff4fb0', '#f4f4ff'], fog: '#7a3a9a', objs: ['neon', 'bill', 'neon', 'bld'], defaultNight: true },
  { name: 'ALPINE PEAKS',   bg: 4, len: 2200, seed: 58, sky: '#8cc0e8', gnd: ['#e8f0f4', '#d8e6ee'], road: ['#686e78', '#60666f'], rum: ['#ffffff', '#d03030'], fog: '#cfe2ee', objs: ['pine', 'pine', 'pole', 'bill'] },
  { name: 'CAPE SUNSET',    bg: 5, len: 2250, seed: 71, sky: '#c8685a', gnd: ['#a8523c', '#9c4a36'], road: ['#5c4a54', '#54424c'], rum: ['#ffe8d0', '#c03828'], fog: '#d8907a', objs: ['bush', 'pole', 'bill', 'palm'] },
];

export interface CareerEvent {
  track: number;
  title: string;
  reqStars: number;
  laps: number;
  diff: number;
  mode: RaceModeId;
  weather: WeatherId;
  timeOfDay: TimeOfDayId;
  starCash: number;
}

export const CAREER_EVENTS: CareerEvent[] = [
  { track: 0, title: 'HARBOUR SPRINT',   reqStars: 0,  laps: 2, diff: 0, mode: 'classic',    weather: 'clear', timeOfDay: 'day',   starCash: 180 },
  { track: 1, title: 'METRO RUSH',       reqStars: 1,  laps: 2, diff: 0, mode: 'checkpoint', weather: 'clear', timeOfDay: 'day',   starCash: 210 },
  { track: 2, title: 'BAY TIME RUN',     reqStars: 3,  laps: 2, diff: 0, mode: 'timetrial',  weather: 'clear', timeOfDay: 'day',   starCash: 240 },
  { track: 3, title: 'TOKYO NEON',       reqStars: 5,  laps: 2, diff: 0, mode: 'classic',    weather: 'clear', timeOfDay: 'night', starCash: 280 },
  { track: 4, title: 'ALPINE PASS',      reqStars: 7,  laps: 2, diff: 1, mode: 'checkpoint', weather: 'rain',  timeOfDay: 'day',   starCash: 320 },
  { track: 5, title: 'CAPE KNOCKOUT',    reqStars: 10, laps: 3, diff: 1, mode: 'knockout',   weather: 'clear', timeOfDay: 'day',   starCash: 360 },
  { track: 0, title: 'HARBOUR STORM',    reqStars: 13, laps: 2, diff: 1, mode: 'nobrakes',   weather: 'rain',  timeOfDay: 'day',   starCash: 400 },
  { track: 1, title: 'METRO MIDNIGHT',   reqStars: 16, laps: 3, diff: 1, mode: 'knockout',   weather: 'clear', timeOfDay: 'night', starCash: 450 },
  { track: 2, title: 'BAY MONSOON',      reqStars: 19, laps: 2, diff: 1, mode: 'classic',    weather: 'rain',  timeOfDay: 'night', starCash: 500 },
  { track: 3, title: 'TOKYO NO BRAKE',   reqStars: 22, laps: 2, diff: 1, mode: 'nobrakes',   weather: 'rain',  timeOfDay: 'night', starCash: 550 },
  { track: 4, title: 'ALPINE BLITZ',     reqStars: 25, laps: 3, diff: 2, mode: 'checkpoint', weather: 'rain',  timeOfDay: 'night', starCash: 600 },
  { track: 5, title: 'CAPE TWILIGHT',    reqStars: 28, laps: 3, diff: 2, mode: 'classic',    weather: 'clear', timeOfDay: 'night', starCash: 650 },
  { track: 0, title: 'MONACO NIGHTS',    reqStars: 31, laps: 3, diff: 2, mode: 'knockout',   weather: 'clear', timeOfDay: 'night', starCash: 700 },
  { track: 1, title: 'DOWNTOWN DRIFT',   reqStars: 34, laps: 2, diff: 2, mode: 'nobrakes',   weather: 'rain',  timeOfDay: 'day',   starCash: 760 },
  { track: 2, title: 'PARADISE GHOST',   reqStars: 37, laps: 3, diff: 2, mode: 'timetrial',  weather: 'rain',  timeOfDay: 'night', starCash: 820 },
  { track: 3, title: 'SHIBUYA STORM',    reqStars: 40, laps: 3, diff: 2, mode: 'checkpoint', weather: 'rain',  timeOfDay: 'night', starCash: 880 },
  { track: 4, title: 'FROST KNOCKOUT',   reqStars: 43, laps: 3, diff: 2, mode: 'knockout',   weather: 'rain',  timeOfDay: 'day',   starCash: 950 },
  { track: 5, title: 'SUNSET FURY',      reqStars: 46, laps: 3, diff: 2, mode: 'nobrakes',   weather: 'clear', timeOfDay: 'day',   starCash: 1020 },
  { track: 3, title: 'TOKYO ELITE',      reqStars: 49, laps: 3, diff: 2, mode: 'knockout',   weather: 'rain',  timeOfDay: 'night', starCash: 1100 },
  { track: 5, title: 'CAPE FINALE',      reqStars: 52, laps: 3, diff: 2, mode: 'knockout',   weather: 'rain',  timeOfDay: 'night', starCash: 1250 },
];

export const DAILY_REWARDS = [200, 300, 450, 650, 900, 1200, 1600];

export const CODE_AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const NAME_AL = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const GRID = [
  { x: -0.25, p: 9 },
  { x: 0.25, p: 9 },
  { x: -0.75, p: 9 },
  { x: 0.75, p: 9 },
];
