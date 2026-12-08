import {
  check,
  compile,
  locator,
  rat,
  eq,
  sub,
  toNumber,
  AudioEngine,
} from '../../vendor/tartlet-player.mjs';

/**
 * Zero-asset procedural Tartlet SFX Engine for Squirrely with per-category cooldowns
 * and sliding-window polyphony budgeting.
 *
 * Harmonizes with `audio/soundtrack.tartlet` in G major.
 */

const OPTS = { documentId: 'squirrely-sfx', blobIndex: '0' };
// G major pentatonic MIDI notes
const SCALE_NOTES = [55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86];

const CATEGORY_COOLDOWNS_MS = {
  hop: 35,
  dash: 60,
  horn: 110,
  bump: 55,
  crash: 75,
  nearmiss: 90,
  taunt: 140,
  nudge: 80,
  pickup: 45,
  smoke: 120,
  ui: 45,
};

const VOICE_WINDOW_MS = 250;
const MAX_VOICES_PER_WINDOW = 10;

function clampPan(pan01) {
  return Math.max(0.08, Math.min(0.92, pan01));
}

export class SfxEngine {
  constructor(player = null) {
    this.player = player;
    this.engine = null;
    this.muted = false;
    this.volume = 0.85;
    this._cache = new Map();
    this._lastCategoryMs = new Map();
    this._voiceTimestamps = [];
    this._sustainedVoices = new Set();
  }

  /**
   * Must be invoked inside a user gesture (click / pointerdown / keydown).
   */
  async unlock() {
    if (!this.engine) {
      this.engine = await AudioEngine.create();
    }
    if (this.engine?.ctx && this.engine.ctx.state === 'suspended') {
      await this.engine.ctx.resume();
    }
    return this.engine;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAllSustainedVoices();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  _nowMs() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  _pruneVoiceWindow(nowMs) {
    const cutoff = nowMs - VOICE_WINDOW_MS;
    while (this._voiceTimestamps.length > 0 && this._voiceTimestamps[0] < cutoff) {
      this._voiceTimestamps.shift();
    }
  }

  _canPlayCategory(category, priority = false) {
    const nowMs = this._nowMs();
    const cooldown = CATEGORY_COOLDOWNS_MS[category] ?? 0;
    if (cooldown > 0) {
      const prev = this._lastCategoryMs.get(category) ?? -Infinity;
      if (nowMs - prev < cooldown) return false;
    }

    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) {
      return false;
    }

    if (cooldown > 0) {
      this._lastCategoryMs.set(category, nowMs);
    }
    return true;
  }

  /**
   * Trigger a single synthesized voice directly through Tartlet's AudioEngine.
   * Normalizes numeric MIDI notes to `{ kind: 'midi', value }`.
   */
  _triggerVoice(controls, dur = 0.16, delayOffset = 0, priority = false) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    const nowMs = this._nowMs();
    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) return;

    this._voiceTimestamps.push(nowMs);
    const now = this.engine.ctx.currentTime + 0.006 + delayOffset;
    const gain = Math.min(0.65, (controls.gain ?? 0.25) * this.volume);
    const normalized = { ...controls, gain };
    if (typeof normalized.note === 'number') {
      normalized.note = { kind: 'midi', value: normalized.note };
    }
    this.engine.play(normalized, now, dur);
  }

  /**
   * Compile once, cache, and play a short Tartlet pattern stinger over cycle [0, 1].
   */
  _playPattern(source, gainScale = 1) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    let compiled = this._cache.get(source);
    if (!compiled) {
      const r = check(source, OPTS);
      if (!r.program) return;
      const program = compile(r.program, { locate: locator(source), ...OPTS });
      const cps = toNumber(r.program.settings.cps);
      compiled = { program, cps };
      this._cache.set(source, compiled);
    }

    const now = this.engine.ctx.currentTime + 0.01;
    const { program, cps } = compiled;
    const events = program.query({ begin: rat(0), end: rat(1) }, { provenance: false }).events;
    for (const ev of events) {
      if (!ev.whole || !eq(ev.whole.begin, ev.part.begin)) continue;
      const at = now + toNumber(ev.whole.begin) / cps;
      const dur = toNumber(sub(ev.whole.end, ev.whole.begin)) / cps;
      const val = {
        ...ev.value,
        gain: Math.min(0.65, (ev.value.gain ?? 0.28) * this.volume * gainScale),
      };
      this.engine.play(val, at, dur);
    }
  }

  // --- Gameplay & UI Procedural SFX ---

  playHop(xNorm = 0.5) {
    if (!this._canPlayCategory('hop')) return;
    const pan = clampPan(0.2 + xNorm * 0.6);
    this._triggerVoice(
      {
        note: 69, // A4
        s: 'triangle',
        penv: -7,
        pdecay: 0.06,
        peak: 5,
        peakfreq: 980,
        peakq: 2.2,
        attack: 0.002,
        decay: 0.065,
        sustain: 0.0,
        release: 0.04,
        pan,
        gain: 0.22,
      },
      0.08
    );
  }

  playDash(xNorm = 0.5) {
    if (!this._canPlayCategory('dash')) return;
    const pan = clampPan(0.2 + xNorm * 0.6);
    this._triggerVoice(
      {
        note: 62, // D4 -> sweeps up
        s: 'triangle',
        fm: 0.8,
        fmh: 3,
        penv: -14,
        pdecay: 0.14,
        lpf: 2800,
        attack: 0.003,
        decay: 0.14,
        sustain: 0.02,
        release: 0.08,
        pan,
        room: 0.18,
        gain: 0.28,
      },
      0.16
    );
  }

  playHorn({ driverId = 'white', pan = 0.5 } = {}) {
    if (!this._canPlayCategory('horn')) return;
    const p = clampPan(pan);
    if (driverId === 'red') {
      // Deep aggressive hunter blare
      this._triggerVoice(
        {
          note: 45, // A2
          s: 'sawtooth',
          lpf: 920,
          shape: 0.22,
          attack: 0.015,
          decay: 0.25,
          sustain: 0.4,
          release: 0.16,
          pan: p,
          gain: 0.22,
        },
        0.48
      );
      this._triggerVoice(
        {
          note: 50, // D3
          s: 'sawtooth',
          lpf: 1100,
          attack: 0.015,
          decay: 0.25,
          sustain: 0.35,
          release: 0.16,
          pan: p,
          gain: 0.16,
        },
        0.48
      );
      return;
    }
    if (driverId === 'green') {
      // Impatient double-honk road rage
      for (let i = 0; i < 2; i++) {
        this._triggerVoice(
          {
            note: 55, // G3
            s: 'sawtooth',
            lpf: 1350,
            attack: 0.008,
            decay: 0.12,
            sustain: 0.35,
            release: 0.06,
            pan: p,
            gain: 0.19,
          },
          0.16,
          i * 0.22
        );
      }
      return;
    }
    if (driverId === 'yellow') {
      // Panicked high quick toot
      this._triggerVoice(
        {
          note: 67, // G4
          s: 'square',
          pw: 0.35,
          lpf: 1800,
          attack: 0.005,
          decay: 0.1,
          sustain: 0.2,
          release: 0.05,
          pan: p,
          gain: 0.17,
        },
        0.14
      );
      return;
    }
    // Standard highway horn
    this._triggerVoice(
      {
        note: 57, // A3
        s: 'sawtooth',
        lpf: 1200,
        attack: 0.01,
        decay: 0.14,
        sustain: 0.3,
        release: 0.08,
        pan: p,
        gain: 0.18,
      },
      0.22
    );
  }

  playBump({ pan = 0.5 } = {}) {
    if (!this._canPlayCategory('bump')) return;
    const p = clampPan(pan);
    this._triggerVoice(
      {
        s: 'brown',
        lpf: 680,
        peak: 5,
        peakfreq: 420,
        peakq: 2.0,
        attack: 0.002,
        decay: 0.1,
        sustain: 0,
        release: 0.05,
        pan: p,
        gain: 0.28,
      },
      0.12
    );
  }

  playCrash({ severity = 'crash', pan = 0.5 } = {}) {
    if (!this._canPlayCategory('crash', true)) return;
    const p = clampPan(pan);
    const wreck = severity === 'wreck';
    // Filtered noise crunch
    this._triggerVoice(
      {
        s: 'white',
        crush: wreck ? 5 : 7,
        lpf: wreck ? 1400 : 1050,
        attack: 0.003,
        decay: wreck ? 0.45 : 0.28,
        sustain: 0,
        release: 0.2,
        pan: p,
        room: 0.35,
        gain: wreck ? 0.38 : 0.28,
      },
      wreck ? 0.55 : 0.35,
      0,
      true
    );
    // Low sub thump
    this._triggerVoice(
      {
        note: 38, // D2
        s: 'sine',
        penv: 18,
        pdecay: 0.16,
        attack: 0.002,
        decay: 0.26,
        sustain: 0,
        release: 0.1,
        pan: p,
        gain: wreck ? 0.42 : 0.32,
      },
      0.32,
      0,
      true
    );
  }

  playNearMiss({ multiplier = 1, pan = 0.5 } = {}) {
    if (!this._canPlayCategory('nearmiss')) return;
    const idx = Math.min(SCALE_NOTES.length - 1, Math.max(4, Math.floor((multiplier - 1) * 2) + 5));
    const midi = SCALE_NOTES[idx];
    const p = clampPan(pan);
    this._triggerVoice(
      {
        note: midi,
        s: 'triangle',
        timbre: 'glass',
        fm: 1.4,
        fmh: 3.5,
        penv: 5,
        pdecay: 0.12,
        lpf: 3600,
        attack: 0.003,
        decay: 0.16,
        sustain: 0.04,
        release: 0.16,
        pan: p,
        room: 0.36,
        gain: 0.28,
      },
      0.22
    );
  }

  playTaunt() {
    if (!this._canPlayCategory('taunt')) return;
    // Cheeky 4-chirp squirrel chittering in G major
    const notes = [79, 83, 79, 86];
    for (let i = 0; i < notes.length; i++) {
      this._triggerVoice(
        {
          note: notes[i],
          s: 'square',
          pw: 0.25,
          lpf: 3200,
          penv: -4,
          pdecay: 0.03,
          attack: 0.002,
          decay: 0.038,
          sustain: 0,
          release: 0.02,
          gain: 0.16,
        },
        0.045,
        i * 0.055
      );
    }
  }

  playNudge() {
    if (!this._canPlayCategory('nudge')) return;
    this._triggerVoice(
      {
        note: 50,
        s: 'triangle',
        penv: 6,
        pdecay: 0.1,
        lpf: 900,
        attack: 0.004,
        decay: 0.12,
        sustain: 0,
        release: 0.06,
        gain: 0.28,
      },
      0.15
    );
  }

  playPickup({ kind = 'acorn' } = {}) {
    if (!this._canPlayCategory('pickup')) return;
    if (kind === 'smoke') {
      // Weighty hollow canister thunk
      this._triggerVoice(
        {
          note: 57,
          s: 'sine',
          fm: 1.2,
          fmh: 2.76,
          penv: 7,
          pdecay: 0.09,
          peak: 6,
          peakfreq: 760,
          peakq: 2.6,
          attack: 0.002,
          decay: 0.11,
          sustain: 0,
          release: 0.06,
          gain: 0.28,
        },
        0.13
      );
      return;
    }
    // Acorn: crisp woody G-major double chime
    this._triggerVoice(
      {
        note: 79, // G5
        s: 'sine',
        fm: 0.8,
        fmh: 4,
        peak: 5,
        peakfreq: 1300,
        peakq: 2.4,
        attack: 0.002,
        decay: 0.09,
        sustain: 0,
        release: 0.08,
        gain: 0.26,
      },
      0.11,
      0
    );
    this._triggerVoice(
      {
        note: 86, // D6
        s: 'sine',
        fm: 0.8,
        fmh: 4,
        peak: 5,
        peakfreq: 1600,
        peakq: 2.4,
        attack: 0.002,
        decay: 0.12,
        sustain: 0,
        release: 0.1,
        room: 0.24,
        gain: 0.24,
      },
      0.14,
      0.06
    );
  }

  playSmokeLit() {
    if (!this._canPlayCategory('smoke', true)) return;
    // Pressurized hiss + soft canister pop
    this._triggerVoice(
      {
        s: 'pink',
        lpf: 1900,
        hpf: 360,
        attack: 0.02,
        decay: 0.55,
        sustain: 0.05,
        release: 0.25,
        room: 0.35,
        gain: 0.32,
      },
      0.7,
      0,
      true
    );
    this._triggerVoice(
      {
        note: 69,
        s: 'sine',
        penv: 16,
        pdecay: 0.2,
        attack: 0.003,
        decay: 0.22,
        sustain: 0,
        release: 0.1,
        gain: 0.18,
      },
      0.24,
      0,
      true
    );
  }

  playHollow({ remaining = 1 } = {}) {
    if (remaining <= 0) {
      // Level complete fanfare handles the final hollow
      return;
    }
    this._playPattern(
      'setcpm(200/4); $: note("g5 b5 d6 g6").s("triangle").timbre("bright").attack(0.002).decay(0.16).sustain(0).release(0.2).room(0.38).gain(0.28);'
    );
  }

  playLevelClear() {
    this._playPattern(
      'setcpm(184/4); $: note("g4 b4 d5 g5 b5 d6 g6").s("sine").timbre("hollow").vib(5).vibdepth(0.1).lpf(3600).attack(0.01).decay(0.18).sustain(0.15).release(0.3).room(0.45).gain(0.3);'
    );
  }

  playPlayerDeath({ cause = 'hit' } = {}) {
    if (cause === 'timer') {
      this._playPattern(
        'setcpm(150/4); $: note("d4 c4 b3 g3").s("square").pw(0.4).lpf(1100).decay(0.14).sustain(0.1).release(0.12).room(0.35).gain(0.24);'
      );
      return;
    }
    // Impact thud + descending synth groan
    this._triggerVoice(
      {
        s: 'brown',
        lpf: 520,
        attack: 0.002,
        decay: 0.22,
        sustain: 0,
        release: 0.12,
        gain: 0.42,
      },
      0.26,
      0,
      true
    );
    this._triggerVoice(
      {
        note: 50, // D3 -> drops down
        s: 'sawtooth',
        penv: 14,
        pdecay: 0.34,
        lpf: 820,
        attack: 0.004,
        decay: 0.32,
        sustain: 0.05,
        release: 0.18,
        room: 0.32,
        gain: 0.28,
      },
      0.42,
      0,
      true
    );
  }

  playGameOver() {
    this._playPattern(
      'setcpm(112/4); $: note("d4 b3 g3 d3").s("sawtooth").timbre("reed").lpf(920).attack(0.01).decay(0.24).sustain(0.15).release(0.35).room(0.5).gain(0.3);'
    );
  }

  playUiClick() {
    if (!this._canPlayCategory('ui')) return;
    this._triggerVoice(
      {
        s: 'click',
        hpf: 2400,
        decay: 0.03,
        sustain: 0,
        gain: 0.26,
      },
      0.04
    );
  }

  // --- Sustained Continuous Voices ---

  updateSustainedVoice(id, controls, glideSec = 0.1) {
    if (this.muted || !this.player || this.volume <= 0.01) {
      this.stopSustainedVoice(id);
      return;
    }
    const scaled = {
      ...controls,
      gain: Math.min(0.4, (controls.gain ?? 0.2) * this.volume),
    };
    if (!this._sustainedVoices.has(id)) {
      if (typeof this.player.noteOn === 'function') {
        this._sustainedVoices.add(id);
        this.player.noteOn(id, scaled).catch(() => {
          this._sustainedVoices.delete(id);
        });
      }
    } else if (typeof this.player.updateVoice === 'function') {
      this.player.updateVoice(id, scaled, glideSec);
    }
  }

  stopSustainedVoice(id) {
    if (this._sustainedVoices.has(id) && this.player && typeof this.player.noteOff === 'function') {
      this.player.noteOff(id);
    }
    this._sustainedVoices.delete(id);
  }

  stopAllSustainedVoices() {
    for (const id of Array.from(this._sustainedVoices)) {
      this.stopSustainedVoice(id);
    }
  }
}
