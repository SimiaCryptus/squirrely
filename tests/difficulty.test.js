import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_LEVELS } from '../src/difficultySync.js';
import {
  getDifficultyConfig,
  applyDifficultyToTuning,
  applyDifficultyToLevel,
} from '../src/difficultyConfig.js';
import { TUNING } from '../src/data/tuning.js';
import { DRIVERS } from '../src/data/drivers.js';
import { LEVELS, toClassicLevel } from '../src/data/levels.js';
import { validateTuning, validateLevel } from '../src/core/config.js';
import { deepClone } from '../src/core/settings.js';
import { createDriverRegistry } from '../src/sim/drivers/index.js';
import { EventBus } from '../src/core/events.js';
import { World } from '../src/sim/world.js';

const NUMERIC_KEYS = [
  'speedScale',
  'densityScale',
  'timeScale',
  'lives',
  'maxLives',
  'graceScale',
  'staminaDrainScale',
  'staminaRegenScale',
  'dashCooldownScale',
  'itemSpawnIntervalScale',
  'aggressionScale',
];

test('all 11 difficulty levels produce valid, finite, monotonic configs', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  const configs = DIFFICULTY_LEVELS.map((lvl) => getDifficultyConfig(lvl.id));

  for (const cfg of configs) {
    for (const k of NUMERIC_KEYS) {
      assert.equal(typeof cfg[k], 'number', `${cfg.id}.${k} must be a number`);
      assert.ok(Number.isFinite(cfg[k]), `${cfg.id}.${k} must be finite`);
    }
    assert.ok(cfg.lives >= 1, `${cfg.id}.lives must be >= 1`);
    assert.ok(cfg.maxLives >= cfg.lives, `${cfg.id}.maxLives must be >= lives`);
  }

  for (let i = 1; i < configs.length; i++) {
    const prev = configs[i - 1];
    const curr = configs[i];
    assert.ok(curr.speedScale > prev.speedScale, `speedScale must increase at ${curr.id}`);
    assert.ok(curr.densityScale > prev.densityScale, `densityScale must increase at ${curr.id}`);
    assert.ok(curr.timeScale < prev.timeScale, `timeScale must decrease at ${curr.id}`);
    assert.ok(curr.lives <= prev.lives, `lives must not increase at ${curr.id}`);
    assert.ok(curr.maxLives <= prev.maxLives, `maxLives must not increase at ${curr.id}`);
    assert.ok(curr.graceScale < prev.graceScale, `graceScale must decrease at ${curr.id}`);
    assert.ok(
      curr.staminaDrainScale > prev.staminaDrainScale,
      `staminaDrainScale must increase at ${curr.id}`
    );
    assert.ok(
      curr.staminaRegenScale < prev.staminaRegenScale,
      `staminaRegenScale must decrease at ${curr.id}`
    );
    assert.ok(
      curr.dashCooldownScale > prev.dashCooldownScale,
      `dashCooldownScale must increase at ${curr.id}`
    );
    assert.ok(
      curr.itemSpawnIntervalScale > prev.itemSpawnIntervalScale,
      `itemSpawnIntervalScale must increase at ${curr.id}`
    );
    assert.ok(
      curr.aggressionScale > prev.aggressionScale,
      `aggressionScale must increase at ${curr.id}`
    );
  }
});

test('grade-10 preserves exact shipped Normal baseline', () => {
  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.speedScale, 1);
  assert.equal(normal.densityScale, 1);
  assert.equal(normal.timeScale, 1);
  assert.equal(normal.lives, TUNING.lives);
  assert.equal(normal.maxLives, TUNING.maxLives);
  assert.equal(normal.graceScale, 1);
  assert.equal(normal.staminaDrainScale, 1);
  assert.equal(normal.staminaRegenScale, 1);
  assert.equal(normal.dashCooldownScale, 1);
  assert.equal(normal.itemSpawnIntervalScale, 1);
  assert.equal(normal.aggressionScale, 1);

  const tuning = deepClone(TUNING);
  applyDifficultyToTuning(tuning, normal);
  assert.deepEqual(tuning, TUNING);

  const level = applyDifficultyToLevel(LEVELS[3], normal);
  assert.equal(level, LEVELS[3]);
});

test('applyDifficultyToTuning respects explicit user overrides', () => {
  const cfg = getDifficultyConfig('grade-3');
  const tuning = deepClone(TUNING);
  tuning.lives = 9;
  applyDifficultyToTuning(tuning, cfg, (path) => path === 'tuning.lives');
  assert.equal(tuning.lives, 9);
  assert.equal(tuning.maxLives, cfg.maxLives);
  assert.ok(tuning.grace > TUNING.grace);
});

test('calibrated levels and tuning validate across all 11 levels and simulate cleanly', () => {
  const sampleLevel = LEVELS[5]; // Red Alert (all 6 driver types)
  for (const lvl of DIFFICULTY_LEVELS) {
    const cfg = getDifficultyConfig(lvl.id);
    const tuning = applyDifficultyToTuning(deepClone(TUNING), cfg);
    validateTuning(tuning);

    const calLevel = applyDifficultyToLevel(sampleLevel, cfg);
    validateLevel(calLevel, DRIVERS, 5);

    const classicCal = applyDifficultyToLevel(toClassicLevel(sampleLevel), cfg);
    validateLevel(classicCal, DRIVERS, 5);
    assert.equal(classicCal.platoonChance, 0);
  }

  // Simulate 3 seconds on grade-3, grade-10, and insane
  for (const id of ['grade-3', 'grade-10', 'insane']) {
    const cfg = getDifficultyConfig(id);
    const tuning = applyDifficultyToTuning(deepClone(TUNING), cfg);
    const level = applyDifficultyToLevel(LEVELS[3], cfg);
    const world = new World({
      level,
      drivers: createDriverRegistry(DRIVERS, level.modifiers),
      tuning,
      seed: 42,
      events: new EventBus(),
    });
    for (let i = 0; i < 360; i++) world.step(tuning.dt);
    assert.ok(Number.isFinite(world.player.x) && Number.isFinite(world.player.z));
    assert.equal(world.lives, cfg.lives);
    for (const v of world.vehicles) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.v), `${id} vehicle finite`);
    }
  }
});
