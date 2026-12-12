/**
 * Squirrely 11-level difficulty calibration table.
 *
 * Anchored at `grade-10` (Grade 10 / Normal), which preserves Squirrely's
 * exact shipped default balance (speedScale = 1.0, densityScale = 1.0,
 * timeScale = 1.0, lives = 3, maxLives = 5, grace = 0.35s, etc.).
 *
 * Scales downward to `grade-3` (ages 8–9: gentler highway speeds, wider gaps,
 * generous crossing timer, extra lives, forgiving landing grace & stamina)
 * and upward to `insane` (fast, dense highway, tight clock, single-life margin,
 * stricter stamina & cooldowns — while keeping every lane fair and crossable).
 */

import { describeDifficulty, interpolateDifficulty } from './difficultySync.js';

const round3 = (n) => Math.round(n * 1000) / 1000;

const LIVES_TABLE = Object.freeze({
  'grade-3': { lives: 5, maxLives: 7 },
  'grade-4': { lives: 5, maxLives: 7 },
  'grade-5': { lives: 4, maxLives: 6 },
  'grade-6': { lives: 4, maxLives: 6 },
  'grade-7': { lives: 4, maxLives: 6 },
  'grade-8': { lives: 3, maxLives: 5 },
  'grade-9': { lives: 3, maxLives: 5 },
  'grade-10': { lives: 3, maxLives: 5 },
  hard: { lives: 3, maxLives: 4 },
  'very-hard': { lives: 2, maxLives: 3 },
  insane: { lives: 1, maxLives: 2 },
});

/**
 * Return calibrated Squirrely parameters for any canonical difficulty ID or alias.
 * @param {string | number | object} [levelOrId='grade-10']
 */
export function getDifficultyConfig(levelOrId = 'grade-10') {
  const info = describeDifficulty(levelOrId);
  const id = info.id;
  const lifeTier = LIVES_TABLE[id] || LIVES_TABLE['grade-10'];

  return Object.freeze({
    id,
    label: info.label,
    shortLabel: info.shortLabel,
    rank: info.rank,
    tier: info.tier,
    /** Traffic lane speed-limit multiplier (0.58 at Grade 3 -> 1.0 Normal -> 1.42 Insane). */
    speedScale: round3(interpolateDifficulty(0.58, 1.0, 1.42, id)),
    /** Traffic spawn density multiplier (0.62 at Grade 3 -> 1.0 Normal -> 1.38 Insane). */
    densityScale: round3(interpolateDifficulty(0.62, 1.0, 1.38, id)),
    /** Crossing timer multiplier (1.80 at Grade 3 -> 1.0 Normal -> 0.72 Insane). */
    timeScale: round3(interpolateDifficulty(1.8, 1.0, 0.72, id)),
    /** Starting lives for a new run (5 at Grade 3 -> 3 Normal -> 1 Insane). */
    lives: lifeTier.lives,
    /** Maximum lives cap (7 at Grade 3 -> 5 Normal -> 2 Insane). */
    maxLives: lifeTier.maxLives,
    /** Landing grace / forgiveness window multiplier (1.65 at Grade 3 -> 1.0 Normal -> 0.60 Insane). */
    graceScale: round3(interpolateDifficulty(1.65, 1.0, 0.6, id)),
    /** Stamina exertion cost multiplier (0.50 at Grade 3 -> 1.0 Normal -> 1.35 Insane). */
    staminaDrainScale: round3(interpolateDifficulty(0.5, 1.0, 1.35, id)),
    /** Stamina passive recovery multiplier (1.60 at Grade 3 -> 1.0 Normal -> 0.75 Insane). */
    staminaRegenScale: round3(interpolateDifficulty(1.6, 1.0, 0.75, id)),
    /** Dash cooldown multiplier (0.65 at Grade 3 -> 1.0 Normal -> 1.35 Insane). */
    dashCooldownScale: round3(interpolateDifficulty(0.65, 1.0, 1.35, id)),
    /** Acorn / smoke-bomb spawn interval multiplier (0.70 at Grade 3 -> 1.0 Normal -> 1.35 Insane). */
    itemSpawnIntervalScale: round3(interpolateDifficulty(0.7, 1.0, 1.35, id)),
    /** Scales platoon probability & aggressive driver share (red/green) where already present. */
    aggressionScale: round3(interpolateDifficulty(0.55, 1.0, 1.45, id)),
  });
}

/**
 * Apply difficulty calibration to a cloned tuning object without clobbering
 * explicit user overrides from the Settings menu.
 *
 * At `grade-10`, every factor is 1.0 and lives/maxLives match defaults, so the
 * returned tuning is identical to the shipped Normal baseline.
 */
export function applyDifficultyToTuning(tuning, cfg, isOverridden = () => false) {
  if (!cfg || cfg.id === 'grade-10') return tuning;

  const setIfDefault = (key, value) => {
    if (!isOverridden(`tuning.${key}`)) {
      tuning[key] = value;
    }
  };

  setIfDefault('lives', cfg.lives);
  setIfDefault('maxLives', cfg.maxLives);
  setIfDefault('grace', round3(tuning.grace * cfg.graceScale));
  setIfDefault('staminaHop', round3(tuning.staminaHop * cfg.staminaDrainScale));
  setIfDefault('staminaLateral', round3(tuning.staminaLateral * cfg.staminaDrainScale));
  setIfDefault('staminaDash', round3(tuning.staminaDash * cfg.staminaDrainScale));
  setIfDefault('staminaTaunt', round3(tuning.staminaTaunt * cfg.staminaDrainScale));
  setIfDefault('staminaRegen', round3(tuning.staminaRegen * cfg.staminaRegenScale));
  setIfDefault('dashCooldown', round3(tuning.dashCooldown * cfg.dashCooldownScale));
  setIfDefault('itemSpawnMin', round3(tuning.itemSpawnMin * cfg.itemSpawnIntervalScale));
  setIfDefault('itemSpawnMax', round3(tuning.itemSpawnMax * cfg.itemSpawnIntervalScale));
  return tuning;
}

/**
 * Return a calibrated copy of a level definition for the given difficulty config.
 * At `grade-10`, returns the level unmodified.
 */
export function applyDifficultyToLevel(level, cfg) {
  if (!cfg || cfg.id === 'grade-10') return level;

  const rows = level.rows.map((r) => {
    if (r.type !== 'lane') return { ...r };
    return {
      ...r,
      speedLimit: Math.max(4, round3(r.speedLimit * cfg.speedScale)),
      density: Math.max(4, Math.round(r.density * cfg.densityScale)),
    };
  });

  const mix = { ...level.mix };
  if (!level.classic) {
    if (typeof mix.red === 'number' && mix.red > 0) {
      mix.red = round3(mix.red * cfg.aggressionScale);
    }
    if (typeof mix.green === 'number' && mix.green > 0) {
      mix.green = round3(mix.green * cfg.aggressionScale);
    }
  }

  const baseTime = level.timeLimit ?? 45;
  const timeLimit = Math.max(15, Math.round(baseTime * cfg.timeScale));
  const basePlatoon = level.platoonChance ?? 0.2;
  const platoonChance = level.classic
    ? 0
    : Math.min(0.85, Math.max(0, round3(basePlatoon * cfg.aggressionScale)));

  return {
    ...level,
    timeLimit,
    platoonChance,
    rows,
    mix,
  };
}
