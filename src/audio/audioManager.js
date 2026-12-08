import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';
import { createAudioSync } from './audioSync.js';

/**
 * Coordinates the adaptive Tartlet soundtrack (`<tartlet-player>`) and procedural SfxEngine
 * for Squirrely. Strictly defers Web Audio startup until the first user gesture.
 *
 * Performance safeguards:
 *  - Batches & debounces `player.setParams()` (~200ms steady-state cadence, 60ms min debounce
 *    floor for discrete state transitions)
 *  - Quantizes and diffs every parameter against the last sent snapshot, transmitting only
 *    changed keys and skipping worker IPC when nothing meaningfully changed
 */

const PARAM_BATCH_INTERVAL = 0.2; // 5 Hz steady-state batching
const PARAM_URGENT_DEBOUNCE = 0.06; // Min debounce floor for discrete state changes

function quantize(val, step) {
  return Math.round(val / step) * step;
}

function panFromWorld(x, playerX) {
  return Math.max(0.08, Math.min(0.92, 0.5 + (x - playerX) / 80));
}

export class AudioManager {
  constructor(playerElement, { onStateChange } = {}) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine(playerElement);
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this._sourceLoaded = false;
    this._onStateChange = onStateChange || null;

    // Batch / debounce state
    this._paramAccum = 0;
    this._urgentDirty = false;
    this._prevDiscreteKey = '';
    this._lastParams = null;
    this._sentParams = {};
    this._paramFlushCount = 0;

    // Smoothed soundtrack parameters
    this._cutoff = 1350;
    this._energy = 0.42;
    this._space = 0.26;
    this._tension = 0.18;

    this.audioSync = createAudioSync({
      onApply: (prefs) => this._applyAudioPrefs(prefs),
    });
  }

  _applyAudioPrefs(prefs) {
    this.muted = Boolean(prefs.muted);
    this.musicEnabled = !prefs.musicMuted;
    this.sfx.setMuted(Boolean(prefs.muted || prefs.sfxMuted));
    this.sfx.setVolume(0.85 * (prefs.volume ?? 1));
    if (this.player) {
      if (this.muted || !this.musicEnabled) {
        if (this.player.playing) this.player.stop();
      } else if (this.unlocked && !this.player.playing) {
        this.player.play().catch(() => {});
      }
    }
    this._onStateChange?.(prefs);
  }

  get paramFlushCount() {
    return this._paramFlushCount;
  }

  getLastParams() {
    return this._lastParams ? { ...this._lastParams } : null;
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
      this._sentParams = {};
    } catch (err) {
      console.warn('Could not load Tartlet soundtrack:', err);
    }
  }

  /**
   * Call inside a user gesture (click, pointerdown, keydown) to unlock Web Audio.
   */
  async unlockAndStartMusic() {
    await this.sfx.unlock();
    this.unlocked = true;
    if (!this._sourceLoaded) {
      await this.loadSoundtrack();
    }
    if (!this.audioSync.isMusicMuted() && this.player && !this.player.playing) {
      try {
        await this.player.play();
      } catch (err) {
        console.warn('Tartlet player play() deferred:', err);
      }
    }
  }

  toggleMute() {
    this.audioSync.toggleMute();
    return this.muted;
  }

  setMuted(muted) {
    this.audioSync.set({ muted: Boolean(muted) });
  }

  setMusicEnabled(enabled) {
    this.audioSync.set({ musicMuted: !enabled });
  }

  /**
   * Subscribe SfxEngine cues to Squirrely's per-level EventBus.
   */
  bindWorld(events, world) {
    const near = (v) => v && Math.abs(v.x - world.player.x) < 60;
    const pan = (v) => panFromWorld(v ? v.x : world.player.x, world.player.x);

    events.on('horn', ({ vehicle: v }) => {
      if (!near(v)) return;
      this.sfx.playHorn({ driverId: v.driverId, pan: pan(v) });
    });
    events.on('bump', ({ a }) => {
      if (near(a)) this.sfx.playBump({ pan: pan(a) });
    });
    events.on('crash', ({ a, severity }) => {
      if (!near(a)) return;
      this.sfx.playCrash({ severity, pan: pan(a) });
    });
    events.on('nearmiss', ({ vehicle: v } = {}) => {
      this.sfx.playNearMiss({
        multiplier: world.scoring?.multiplier ?? 1,
        pan: pan(v),
      });
    });
    events.on('taunt', () => this.sfx.playTaunt());
    events.on('player:nudge', () => this.sfx.playNudge());
    events.on('item:pickup', ({ kind }) => this.sfx.playPickup({ kind }));
    events.on('smoke:lit', () => this.sfx.playSmokeLit());
    events.on('player:death', ({ cause }) => this.sfx.playPlayerDeath({ cause }));
    events.on('hollow', ({ remaining }) => this.sfx.playHollow({ remaining }));
    events.on('level:complete', () => this.sfx.playLevelClear());
    events.on('game:over', () => this.sfx.playGameOver());
  }

  /**
   * Extract live gameplay telemetry from Squirrely's World and steer soundtrack params.
   */
  updateFromWorld(dt, world, paused = false) {
    if (!world) return;
    const p = world.player;
    const mult = world.scoring?.multiplier ?? 1;
    const combo = Math.max(0, (mult - 1) * 1.4 + (world.hollowsFilled || 0) * 1.2);

    let redLocked = false;
    let closeThreat = 0;
    for (const v of world.vehicles) {
      if (v.state === 'wrecked') continue;
      const dx = Math.abs(v.x - p.x);
      if (dx > 45) continue;
      if (v.driverId === 'red' && (v.mode === 'LOCKED' || v.mode === 'COMMIT')) {
        redLocked = true;
      }
      const dz = Math.abs(v.z - p.z);
      if (dz < 4.5 && dx < 18 && v.v > 8) {
        closeThreat = Math.max(closeThreat, (1 - dx / 18) * 0.45);
      }
    }

    const timerUrgency = world.timer < 12 ? Math.max(0, (12 - world.timer) / 12) * 0.5 : 0;
    const staminaUrgency = p.stamina < 0.25 ? (1 - p.stamina / 0.25) * 0.18 : 0;
    const danger = Math.min(1, (redLocked ? 0.55 : 0) + timerUrgency + staminaUrgency + closeThreat);

    const hasSmoke = (world.items?.smokes?.length ?? 0) > 0;
    const mods = world.modifiers || {};
    const weatherBoost = (mods.night ? 0.18 : 0) + (mods.rain ? 0.18 : 0) + (mods.winter ? 0.14 : 0);
    const ambientBoost = Math.min(1, (hasSmoke ? 0.55 : 0) + weatherBoost);

    const slowMo = paused || world.slowMoTimer > 0;
    const discreteStateKey = `${world.status}|${world.hollowsFilled}|${redLocked ? 1 : 0}|${hasSmoke ? 1 : 0}|${paused ? 1 : 0}`;

    this.update(dt, { combo, danger, slowMo, ambientBoost, discreteStateKey });
  }

  /**
   * Continuously steer Tartlet soundtrack `param(...)` values from live gameplay telemetry,
   * with smoothing, debouncing, quantization, and delta-diffing.
   */
  update(
    dt,
    {
      combo = 0,
      danger = 0,
      slowMo = false,
      ambientBoost = 0,
      discreteStateKey = '',
    } = {}
  ) {
    if (!this.unlocked || this.muted) return;

    const discreteKey = `${slowMo ? 1 : 0}|${discreteStateKey}`;
    if (discreteKey !== this._prevDiscreteKey) {
      this._prevDiscreteKey = discreteKey;
      this._urgentDirty = true;
    }

    this._paramAccum += dt;
    const minInterval = this._urgentDirty ? PARAM_URGENT_DEBOUNCE : PARAM_BATCH_INTERVAL;
    if (this._paramAccum < minInterval || !this.player || !this.player.playing) return;
    this._paramAccum = 0;
    this._urgentDirty = false;

    const targetCutoff = slowMo
      ? 680
      : Math.min(4100, 1150 + combo * 220 + danger * 900);
    const targetEnergy = Math.min(0.92, 0.34 + combo * 0.05 + danger * 0.24);
    const targetSpace = slowMo
      ? 0.72
      : Math.min(0.75, 0.24 + ambientBoost * 0.38);
    const targetTension = Math.max(0.1, Math.min(0.9, 0.14 + danger * 0.74));

    const k = 0.45;
    this._cutoff += (targetCutoff - this._cutoff) * k;
    this._energy += (targetEnergy - this._energy) * k;
    this._space += (targetSpace - this._space) * k;
    this._tension += (targetTension - this._tension) * k;

    const nextParams = {
      cutoff: quantize(this._cutoff, 50),
      energy: Number(quantize(this._energy, 0.02).toFixed(2)),
      space: Number(quantize(this._space, 0.02).toFixed(2)),
      tension: Number(quantize(this._tension, 0.02).toFixed(2)),
    };

    const delta = {};
    let changed = false;
    for (const key in nextParams) {
      if (this._sentParams[key] !== nextParams[key]) {
        delta[key] = nextParams[key];
        this._sentParams[key] = nextParams[key];
        changed = true;
      }
    }

    this._lastParams = nextParams;
    if (changed) {
      this._paramFlushCount += 1;
      this.player.setParams(delta);
    }
  }
}
