import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimDailyReward,
  computeDrivingModifiers,
  computeRaceRewards,
  computeTiltSteer,
  createDefaultSave,
  evaluateKnockoutLap,
  getCareerUnlockStatus,
  getDailyRewardStatus,
  getMpCarCosmetics,
  getRaceConditionByIndex,
  getRaceConditionIndex,
  normalizeSave,
  recordGhostSample,
  sampleGhostFrame,
  starsForRank,
  updateBestRecords,
} from './rules';

test('daily reward awards Day 1, increments streak on consecutive day, resets on gap', () => {
  const save = createDefaultSave();
  const s1 = getDailyRewardStatus(save, '2026-12-09');
  assert.equal(s1.available, true);
  assert.equal(s1.nextStreak, 1);
  assert.equal(s1.amount, 200);

  claimDailyReward(save, '2026-12-09');
  assert.equal(save.cash, 200);
  assert.equal(save.dailyStreak, 1);

  // Same day is no longer available
  const sSame = getDailyRewardStatus(save, '2026-12-09');
  assert.equal(sSame.available, false);

  // Next day advances streak to Day 2 ($300)
  const s2 = claimDailyReward(save, '2026-12-10');
  assert.equal(s2.available, true);
  assert.equal(s2.nextStreak, 2);
  assert.equal(s2.amount, 300);
  assert.equal(save.cash, 500);

  // Skipping a day resets streak back to Day 1 ($200)
  const sGap = getDailyRewardStatus(save, '2026-12-13');
  assert.equal(sGap.available, true);
  assert.equal(sGap.nextStreak, 1);
  assert.equal(sGap.amount, 200);
});

test('20-level career mode locks later levels until required stars are earned', () => {
  const initial = getCareerUnlockStatus(new Array(20).fill(0));
  assert.equal(initial.events.length, 20);
  assert.equal(initial.maxStars, 60);
  assert.equal(initial.totalStars, 0);
  assert.equal(initial.events[0].unlocked, true);
  assert.equal(initial.events[1].unlocked, false);
  assert.equal(initial.events[1].starsNeeded, 1);
  assert.equal(initial.events[19].unlocked, false);
  assert.equal(initial.events[19].starsNeeded, 52);

  const afterMid = getCareerUnlockStatus([3, 3, 3, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(afterMid.totalStars, 13);
  assert.equal(afterMid.events[6].unlocked, true);
  assert.equal(afterMid.events[7].unlocked, false);

  const nearEnd = getCareerUnlockStatus(new Array(20).fill(0).map((_, i) => (i < 17 ? 3 : i === 17 ? 1 : 0)));
  assert.equal(nearEnd.totalStars, 52);
  assert.equal(nearEnd.events[19].unlocked, true);

  assert.equal(starsForRank(1, false), 3);
  assert.equal(starsForRank(2, false), 2);
  assert.equal(starsForRank(3, false), 1);
  assert.equal(starsForRank(4, false), 0);
  assert.equal(starsForRank(1, true), 0);
});

test('best-time and best-lap board tracks both total and lap records independently', () => {
  const save = createDefaultSave();
  const r1 = updateBestRecords(save, 0, 2, 82.45, 40.12);
  assert.equal(r1.newBestTime, true);
  assert.equal(r1.newBestLap, true);
  assert.equal(save.best['0_2'], 82.45);
  assert.equal(save.bestLap['0'], 40.12);

  // Slower total time, faster single lap
  const r2 = updateBestRecords(save, 0, 2, 85.0, 38.9);
  assert.equal(r2.newBestTime, false);
  assert.equal(r2.newBestLap, true);
  assert.equal(save.best['0_2'], 82.45);
  assert.equal(save.bestLap['0'], 38.9);
});

test('ghost car recording and linear interpolation works accurately', () => {
  const frames: { t: number; p: number; x: number; s: number }[] = [];
  recordGhostSample(frames, 0, 0, 0, 0);
  recordGhostSample(frames, 0.05, 5, 0.1, 0.1); // skipped (< 0.15s)
  recordGhostSample(frames, 0.2, 20, 0.4, 0.5);
  recordGhostSample(frames, 0.4, 40, -0.2, -0.5);

  assert.equal(frames.length, 3);
  const mid = sampleGhostFrame(frames, 0.3);
  assert.ok(mid);
  assert.equal(Math.round(mid.pos), 30);
  assert.ok(Math.abs(mid.x - 0.1) < 0.001);
  assert.equal(mid.done, false);

  const end = sampleGhostFrame(frames, 1.0);
  assert.ok(end);
  assert.equal(end.done, true);
  assert.equal(end.pos, 40);
});

test('knockout mode eliminates the active racer in last place', () => {
  const elim = evaluateKnockoutLap([
    { id: 'p', name: 'PLAYER', pos: 2050, eliminated: false, isPlayer: true },
    { id: 'r1', name: 'SPEEDER', pos: 2100, eliminated: false, isPlayer: false },
    { id: 'r2', name: 'DRIFTER', pos: 1980, eliminated: false, isPlayer: false },
    { id: 'r3', name: 'RACER X', pos: 1500, eliminated: true, isPlayer: false },
  ]);
  assert.ok(elim);
  assert.equal(elim.id, 'r2');
});

test('weather rain reduces grip and tightened economy rewards clean no-brakes runs', () => {
  const dry = computeDrivingModifiers({ weather: 'clear', mode: 'classic', brakeInput: true });
  const rain = computeDrivingModifiers({ weather: 'rain', mode: 'classic', brakeInput: true });
  const nb = computeDrivingModifiers({ weather: 'clear', mode: 'nobrakes', brakeInput: true });

  assert.ok(rain.gripMult < dry.gripMult);
  assert.ok(rain.curvePushMult > dry.curvePushMult);
  assert.ok(rain.brakeMult < dry.brakeMult);
  assert.equal(nb.effectiveBrake, false);
  assert.equal(nb.blockedBrake, true);

  const classicPay = computeRaceRewards({
    rank: 1,
    diff: 1,
    near: 2,
    drift: 0,
    escapedPolice: 0,
    yieldedAmbulance: 0,
    mode: 'classic',
    dnf: false,
    isCareer: false,
    careerEventIdx: 0,
    newCareerStars: 0,
  });
  const nbPay = computeRaceRewards({
    rank: 1,
    diff: 1,
    near: 2,
    drift: 0,
    escapedPolice: 0,
    yieldedAmbulance: 0,
    mode: 'nobrakes',
    dnf: false,
    isCareer: false,
    careerEventIdx: 0,
    newCareerStars: 0,
  });
  assert.ok(classicPay.cash < 1600);
  assert.ok(nbPay.modeBonus > 0);
  assert.ok(nbPay.cash > classicPay.cash);
});

test('tilt steering applies deadzone and clamps properly', () => {
  assert.equal(computeTiltSteer(2, 0, false), 0);
  assert.equal(computeTiltSteer(-3.9, 0, false), 0);
  assert.ok(computeTiltSteer(14, 0, false) > 0.4 && computeTiltSteer(14, 0, false) < 0.6);
  assert.equal(computeTiltSteer(45, 0, false), 1);
  assert.equal(computeTiltSteer(-45, 0, false), -1);
});

test('normalizeSave migrates legacy saves to 20 career levels and preserves MP cosmetics', () => {
  const s = normalizeSave({
    cash: 1200,
    owned: [1, 1, 0, 0],
    car: 1,
    name: 'ace',
    col: 3,
    careerStars: [3, 2, 1, 0, 0, 0],
    mpCos: { '2': { paint: 3, spoiler: 3, taillight: 4, stripe: 2 } },
  });
  assert.equal(s.ver, 3);
  assert.equal(s.cash, 1200);
  assert.equal(s.owned.length, 8);
  assert.equal(s.owned[2], 1);
  assert.equal(s.car, 2);
  assert.equal(s.name, 'ACE');
  assert.equal(s.careerStars.length, 20);
  assert.equal(s.careerStars[0], 3);
  assert.equal(s.careerStars[1], 2);
  assert.equal(s.careerStars[2], 1);
  assert.equal(s.careerStars[19], 0);
  const mp2 = getMpCarCosmetics(s, 2);
  assert.equal(mp2.paint, 3);
  assert.equal(mp2.spoiler, 3);
  assert.equal(mp2.taillight, 4);
  assert.equal(mp2.stripe, 2);
});

test('unified race conditions map cleanly between Default, Rain, Night, and Night Rain', () => {
  assert.equal(getRaceConditionIndex('clear', 'auto'), 0);
  assert.equal(getRaceConditionIndex('rain', 'day'), 1);
  assert.equal(getRaceConditionIndex('clear', 'night'), 2);
  assert.equal(getRaceConditionIndex('rain', 'night'), 3);
  assert.equal(getRaceConditionByIndex(0).label, 'DEFAULT');
  assert.equal(getRaceConditionByIndex(1).label, 'RAIN');
  assert.equal(getRaceConditionByIndex(2).label, 'NIGHT');
  assert.equal(getRaceConditionByIndex(3).label, 'NIGHT RAIN');
});
