// Bootstrap: settings → config → sim → render → loop (SPEC §4). This is the only file allowed to be impure and glue everything.
import { TUNING } from './data/tuning.js';
import { DRIVERS, DRIVER_RULES } from './data/drivers.js';
import { LEVELS, endlessLevel, customLevel, toClassicLevel } from './data/levels.js';
import { validateAll, validateLevel } from './core/config.js';
import { Settings, CUSTOM_DEFAULTS, deepClone } from './core/settings.js';
import { createUrlSettings, parsers } from './urlSettings.js';
import { EventBus } from './core/events.js';
import { createLoop } from './core/loop.js';
import { clamp } from './core/math.js';
import { BODY_TYPES } from './sim/vehicle.js';
import { createDriverRegistry } from './sim/drivers/index.js';
import { World } from './sim/world.js';
import { Renderer } from './render/renderer.js';
import { Input } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { SettingsMenu } from './ui/settingsMenu.js';
import { AudioManager } from './audio/audioManager.js';
import { themes as THEME_MANIFEST, applyTheme } from '../themes.js';
import { createThemeSync } from './color/themeSync.js';
import { buildScenePalette } from './color/scenePalette.js';
import { createDifficultySync, DEFAULT_DIFFICULTY, normalizeDifficulty } from './difficultySync.js';
import {
  getDifficultyConfig,
  applyDifficultyToTuning,
  applyDifficultyToLevel,
} from './difficultyConfig.js';

const BODIES = Object.keys(BODY_TYPES);

class Game {
  constructor() {
    validateAll(DRIVERS, LEVELS, TUNING, BODIES); // the shipped data must be sane before anything else
    this.settings = new Settings({
      tuning: TUNING,
      drivers: DRIVERS,
      storage: window.localStorage,
    });
    this.urlSettings = createUrlSettings({
      schema: {
        level: {
          default: 1,
          parse: parsers.int(1, 99, 1),
        },
        seed: {
          default: null,
          parse: (raw) => {
            const n = Number.parseInt(raw, 10);
            return Number.isFinite(n) ? n >>> 0 : null;
          },
          serialize: (v) => (v === null || v === undefined ? null : String(v >>> 0)),
        },
        view: {
          default: 'top',
          parse: parsers.enumOf(['top', 'fp'], 'top'),
        },
        mode: {
          default: 'campaign',
          parse: parsers.enumOf(['campaign', 'custom'], 'campaign'),
        },
        lanes: {
          default: CUSTOM_DEFAULTS.lanesEach,
          parse: parsers.int(1, 6, CUSTOM_DEFAULTS.lanesEach),
        },
        speed: {
          default: CUSTOM_DEFAULTS.baseSpeed,
          parse: parsers.int(6, 40, CUSTOM_DEFAULTS.baseSpeed),
        },
        density: {
          default: CUSTOM_DEFAULTS.density,
          parse: parsers.int(4, 80, CUSTOM_DEFAULTS.density),
        },
        night: {
          default: false,
          parse: parsers.bool,
          serialize: (v) => (v ? '1' : null),
        },
        rain: {
          default: false,
          parse: parsers.bool,
          serialize: (v) => (v ? '1' : null),
        },
        winter: {
          default: false,
          parse: parsers.bool,
          serialize: (v) => (v ? '1' : null),
        },
        rush: {
          default: false,
          parse: parsers.bool,
          serialize: (v) => (v ? '1' : null),
        },
        classic: {
          default: false,
          parse: parsers.bool,
          serialize: (v) => (v ? '1' : null),
        },
        difficulty: {
          default: DEFAULT_DIFFICULTY,
          parse: (raw) => normalizeDifficulty(raw),
          serialize: (v) => (v === DEFAULT_DIFFICULTY ? null : v),
        },
      },
    });
    const rawParams = new URLSearchParams(window.location.search);
    const initialUrl = this.urlSettings.read();
    this.classicMode = Boolean(initialUrl.classic || rawParams.get('mode') === 'classic');
    this.autoStart =
      rawParams.get('autostart') === '1' ||
      rawParams.get('autostart') === 'true' ||
      rawParams.has('room');
    if (rawParams.has('view')) {
      this.settings.set('graphics.firstPerson', initialUrl.view === 'fp');
    }
    if (rawParams.has('lanes')) this.settings.set('custom.lanesEach', initialUrl.lanes);
    if (rawParams.has('speed')) this.settings.set('custom.baseSpeed', initialUrl.speed);
    if (rawParams.has('density')) this.settings.set('custom.density', initialUrl.density);
    if (rawParams.has('night')) this.settings.set('custom.night', initialUrl.night);
    if (rawParams.has('rain')) this.settings.set('custom.rain', initialUrl.rain);
    if (rawParams.has('winter')) this.settings.set('custom.winter', initialUrl.winter);
    if (rawParams.has('rush')) this.settings.set('custom.rushHour', initialUrl.rush);

    // effective config: rebuilt in place from the settings so renderer, HUD and world share one object
    this.tuning = deepClone(TUNING);
    this.profiles = deepClone(DRIVERS);
    this.graphics = this.settings.build('graphics');
    this.custom = null; // custom-game definition while a custom game runs
    this.startLevelIndex = clamp(initialUrl.level - 1, 0, 98);
    this.explicitSeed = initialUrl.seed;
    const canvas = document.getElementById('game');
    this.renderer = new Renderer(canvas, this.tuning);
    this.hud = new Hud(DRIVERS, DRIVER_RULES, this.tuning);
    this.menus = new Menus();
    this.difficultyInfo = null;
    this.difficultyConfig = getDifficultyConfig(DEFAULT_DIFFICULTY);
    this.difficultySync = createDifficultySync({
      onApply: (info, { source }) => this.onDifficultyChange(info, source),
    });
    this.themeChips = new Map();
    this.themeSync = createThemeSync({
      gameId: 'squirrely',
      themes: THEME_MANIFEST,
      onApply: (themeId) => {
        applyTheme(themeId);
        const palette = buildScenePalette(themeId);
        this.renderer.setPalette(palette);
        this._syncThemePicker(themeId);
      },
    });
    this._bindThemeControls();
    this.settingsBack = () => this.showTitle();
    this.settingsMenu = new SettingsMenu(this.settings, {
      onClose: () => {
        this.settingsMenu.hide();
        if (this.applySettings()) this.settingsBack();
      },
      onCustom: () => {
        this.settingsMenu.hide();
        this.startCustom();
      },
    });
    const tartletPlayer = document.getElementById('soundtrack-player');
    this.audio = new AudioManager(tartletPlayer, {
      onStateChange: (prefs) => this._syncMuteButton(prefs.muted),
    });
    this.audio.loadSoundtrack('./audio/soundtrack.tartlet');
    this._bindAudioControls(canvas);
    this.helpPausedGame = false;
    this._bindHelpModal();
    this.input = new Input(canvas, {
      onPause: () => this.togglePause(),
      onEscape: () => this.handleEscape(),
      onHelp: () => this.toggleHelp(),
      onDebug: () => {
        this.hud.debug = !this.hud.debug;
      },
      onView: () => {
        if (!this.classicMode) this.setFirstPerson(!this.graphics.firstPerson);
      },
      isGameplayActive: () =>
        Boolean(
          this.world &&
          this.world.status === 'playing' &&
          !this.paused &&
          !this.menus.visible &&
          !this.settingsMenu.visible &&
          !this._isHelpOpen()
        ),
    });
    this.loop = createLoop({
      dt: TUNING.dt,
      maxSubsteps: TUNING.maxSubsteps,
      step: (dt) => this.step(dt),
      render: (alpha, ft) => this.render(alpha, ft),
      gl: this.renderer.gl,
    });
    this.world = null;
    this.levelIndex = 0;
    this.paused = false;
    this.lastPlayerState = 'idle';
    this.best = Number(localStorage.getItem('squirrely.best')) || 0;
    this.classicBest = Number(localStorage.getItem('squirrely.classic.best')) || 0;
    this.baseSeed =
      this.explicitSeed !== null && this.explicitSeed !== undefined
        ? this.explicitSeed
        : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    this.urlSettings.onNavigate((next) => {
      this.startLevelIndex = clamp(next.level - 1, 0, 98);
      if (next.seed !== null && next.seed !== undefined) {
        this.explicitSeed = next.seed;
        this.baseSeed = next.seed;
      }
      const nextClassic = Boolean(
        next.classic || new URLSearchParams(window.location.search).get('mode') === 'classic'
      );
      if (nextClassic !== this.classicMode) {
        this.setClassicMode(nextClassic, { syncUrl: false });
      }
      const fp = next.view === 'fp';
      if (fp !== this.graphics.firstPerson) {
        this.graphics.firstPerson = fp;
        this.settings.set('graphics.firstPerson', fp);
        this.renderer.setFirstPerson(fp);
      }
      if (next.difficulty && next.difficulty !== this.difficultySync.get()) {
        this.difficultySync.set(next.difficulty);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.world && !this.paused && this.world.status === 'playing')
        this.togglePause();
    });
    this.hud.setClassicBadge(this.classicMode);
    if (this.applySettings()) {
      if (this.autoStart) this.start(this.startLevelIndex, {});
      else this.showTitle();
    }
    window.__game = {
      game: this,
      audio: this.audio,
      themeSync: this.themeSync,
      difficultySync: this.difficultySync,
      urlSettings: this.urlSettings,
    };

    // Standardized read-only playtest observation adapter (visible state only; no cheating)
    const self = this;
    window.__cognotikPlaytest = Object.freeze({
      version: 1,
      gameId: 'squirrely',
      getConfig() {
        const cfg = self.difficultyConfig || getDifficultyConfig(DEFAULT_DIFFICULTY);
        const diffId = cfg.id || DEFAULT_DIFFICULTY;
        const params = new URLSearchParams();
        if (diffId && diffId !== DEFAULT_DIFFICULTY) params.set('difficulty', diffId);
        if (self.classicMode) params.set('classic', '1');
        if (self.levelIndex > 0) params.set('level', String(self.levelIndex + 1));
        const seedParam = new URLSearchParams(window.location.search).get('seed');
        if (seedParam) params.set('seed', seedParam);
        const qs = params.toString();
        return {
          difficultyId: diffId,
          levelOrMode: self.classicMode
            ? `classic-L${self.levelIndex + 1}`
            : `L${self.levelIndex + 1}`,
          seed: seedParam || String(self.baseSeed),
          params: {
            speedScale: cfg.speedScale,
            densityScale: cfg.densityScale,
            timeScale: cfg.timeScale,
            lives: cfg.lives,
            graceScale: cfg.graceScale,
            staminaDrainScale: cfg.staminaDrainScale,
          },
          shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
        };
      },
      getPhase() {
        const w = self.world;
        if (w?.status === 'complete') return 'won';
        if (w?.status === 'gameover') return 'lost';
        if (self.paused) return 'paused';
        if (!w || self.menus.visible) return 'title';
        return 'playing';
      },
      getMetrics() {
        const w = self.world;
        const totalRows = w?.road?.rows?.length ?? 1;
        const hollowsTotal = w?.hollows?.length ?? 5;
        const rowFrac = w ? w.player.row / Math.max(1, totalRows - 1) : 0;
        const progress = w
          ? Math.min(1, (w.hollowsFilled + rowFrac) / Math.max(1, hollowsTotal))
          : 0;
        return {
          score: w?.scoring?.score ?? 0,
          elapsedMs: Math.round((w?.time ?? 0) * 1000),
          lives: w?.lives ?? 0,
          moves: w?.player?.furthestRow ?? 0,
          progress: Math.max(0, Math.min(1, progress)),
          mistakes: w?.stats?.deaths ?? 0,
          custom: {
            row: w?.player?.row ?? 0,
            totalRows,
            hollowsFilled: w?.hollowsFilled ?? 0,
            nearMisses: w?.stats?.nearMisses ?? 0,
            stamina: Number((w?.player?.stamina ?? 1).toFixed(2)),
          },
        };
      },
      getVisibleState() {
        const w = self.world;
        if (!w) {
          return { player: null, rows: [], vehicles: [], hollows: [] };
        }
        const px = w.player.x;
        return {
          player: {
            row: w.player.row,
            x: Number(w.player.x.toFixed(2)),
            z: Number(w.player.z.toFixed(2)),
            state: w.player.state,
            stamina: Number(w.player.stamina.toFixed(2)),
            alive: w.player.alive,
            cooldown: Number(w.player.cooldown.toFixed(3)),
          },
          rows: w.road.rows.map((r, i) => ({
            index: i,
            type: r.type,
            zCenter: Number(r.zCenter.toFixed(2)),
            dir: r.dir ?? 0,
            speedLimit: r.speedLimit ?? 0,
          })),
          vehicles: w.vehicles
            .filter((v) => Math.abs(v.x - px) < 40)
            .map((v) => ({
              row: v.row,
              x: Number(v.x.toFixed(2)),
              v: Number(v.v.toFixed(2)),
              dir: v.dir,
              length: v.length,
              state: v.state,
            })),
          hollows: w.hollows.map((h) => ({ x: h.x, filled: h.filled })),
        };
      },
    });
  }

  _bindThemeControls() {
    const themeBtn = document.getElementById('btn-theme-drawer');
    const themeDrawer = document.getElementById('theme-drawer');
    const audioDrawer = document.getElementById('audio-drawer');
    const audioBtn = document.getElementById('btn-audio-drawer');
    const grid = document.getElementById('theme-grid');

    if (grid) {
      grid.innerHTML = '';
      for (const t of THEME_MANIFEST) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'theme-chip';
        chip.dataset.themeId = t.id;
        chip.setAttribute('aria-pressed', String(this.themeSync.getTheme() === t.id));
        const dots = document.createElement('span');
        dots.className = 'theme-dots';
        for (const key of ['canvas', 'brand', 'accent']) {
          const dot = document.createElement('span');
          dot.className = 'theme-dot';
          dot.style.background = t.swatches[key];
          dots.appendChild(dot);
        }
        const label = document.createElement('span');
        label.textContent = t.label;
        chip.append(dots, label);
        chip.addEventListener('click', () => {
          chip.blur();
          this.themeSync.select(t.id);
        });
        grid.appendChild(chip);
        this.themeChips.set(t.id, chip);
      }
    }

    if (themeBtn && themeDrawer) {
      themeBtn.addEventListener('click', () => {
        themeBtn.blur();
        const isOpen = !themeDrawer.hidden;
        themeDrawer.hidden = isOpen;
        themeBtn.setAttribute('aria-expanded', String(!isOpen));
        if (!isOpen && audioDrawer && !audioDrawer.hidden) {
          audioDrawer.hidden = true;
          audioBtn?.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  _syncThemePicker(activeId) {
    for (const [id, chip] of this.themeChips) {
      chip.setAttribute('aria-pressed', String(id === activeId));
    }
  }

  _syncMuteButton(muted) {
    const muteBtn = document.getElementById('btn-mute');
    if (!muteBtn) return;
    muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
    muteBtn.setAttribute('aria-pressed', String(Boolean(muted)));
  }

  _syncUrl() {
    const c = this.settings.build('custom');
    const isCustom = Boolean(this.custom);
    this.urlSettings.write({
      level: isCustom ? 1 : this.world ? this.levelIndex + 1 : this.startLevelIndex + 1,
      seed: this.explicitSeed,
      view: this.graphics.firstPerson ? 'fp' : 'top',
      mode: isCustom ? 'custom' : 'campaign',
      classic: this.classicMode,
      lanes: c.lanesEach,
      speed: c.baseSpeed,
      density: c.density,
      night: Boolean(c.night),
      rain: Boolean(c.rain),
      winter: Boolean(c.winter),
      rush: Boolean(c.rushHour),
      difficulty: this.difficultySync ? this.difficultySync.get() : DEFAULT_DIFFICULTY,
    });
  }

  onDifficultyChange(info, source) {
    this.difficultyInfo = info;
    this.difficultyConfig = getDifficultyConfig(info.id);
    if (this.hud) this.hud.setDifficultyBadge(info);
    if (this.menus) this.menus.syncDifficulty(info.id);
    if (source === 'boot' || source === 'url') return;
    if (this.applySettings() && this.world && this.world.status === 'playing') {
      this.hud.card(
        `Difficulty: ${info.label}`,
        'Traffic speed & density apply on the next crossing.',
        'var(--color-accent)',
        2.5
      );
    }
  }

  _bindHelpModal() {
    const btn = document.getElementById('btn-help');
    const modal = document.getElementById('help-modal');
    const closeBtn = document.getElementById('btn-help-close');
    if (btn) {
      btn.addEventListener('click', () => {
        btn.blur();
        this.toggleHelp();
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        closeBtn.blur();
        this.closeHelp();
      });
    }
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) this.closeHelp();
      });
    }
  }

  _isHelpOpen() {
    const modal = document.getElementById('help-modal');
    return Boolean(modal && !modal.hidden);
  }

  toggleHelp() {
    if (this._isHelpOpen()) this.closeHelp();
    else this.openHelp();
  }

  openHelp() {
    const modal = document.getElementById('help-modal');
    const btn = document.getElementById('btn-help');
    if (!modal) return;
    this._closeDrawers();
    if (this.world && this.world.status === 'playing' && !this.paused) {
      this.paused = true;
      this.helpPausedGame = true;
    } else {
      this.helpPausedGame = false;
    }
    modal.hidden = false;
    btn?.setAttribute('aria-expanded', 'true');
    document.getElementById('btn-help-close')?.focus({ preventScroll: true });
  }

  closeHelp() {
    const modal = document.getElementById('help-modal');
    const btn = document.getElementById('btn-help');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
    if (this.helpPausedGame && this.world && this.world.status === 'playing') {
      this.paused = false;
    }
    this.helpPausedGame = false;
  }

  _closeDrawers() {
    let closed = false;
    const themeDrawer = document.getElementById('theme-drawer');
    const themeBtn = document.getElementById('btn-theme-drawer');
    const audioDrawer = document.getElementById('audio-drawer');
    const audioBtn = document.getElementById('btn-audio-drawer');
    if (themeDrawer && !themeDrawer.hidden) {
      themeDrawer.hidden = true;
      themeBtn?.setAttribute('aria-expanded', 'false');
      closed = true;
    }
    if (audioDrawer && !audioDrawer.hidden) {
      audioDrawer.hidden = true;
      audioBtn?.setAttribute('aria-expanded', 'false');
      closed = true;
    }
    return closed;
  }

  handleEscape() {
    if (this._isHelpOpen()) {
      this.closeHelp();
      return;
    }
    if (this._closeDrawers()) return;
    if (this.settingsMenu.visible) {
      this.settingsMenu.hide();
      if (this.applySettings()) this.settingsBack();
      return;
    }
    this.togglePause();
  }

  setClassicMode(on, { syncUrl = true } = {}) {
    this.classicMode = Boolean(on);
    this.hud.setClassicBadge(this.classicMode);
    if (syncUrl) this._syncUrl();
    if (!this.world && this.menus.visible) {
      this.showTitle();
    }
  }

  _bindAudioControls(canvas) {
    const muteBtn = document.getElementById('btn-mute');
    const drawerBtn = document.getElementById('btn-audio-drawer');
    const drawer = document.getElementById('audio-drawer');
    const themeDrawer = document.getElementById('theme-drawer');
    const themeBtn = document.getElementById('btn-theme-drawer');

    if (muteBtn) {
      this._syncMuteButton(this.audio.muted);
      muteBtn.addEventListener('click', async () => {
        muteBtn.blur();
        const muted = this.audio.toggleMute();
        this._syncMuteButton(muted);
        if (!muted && !this.audio.unlocked) {
          await this.audio.unlockAndStartMusic();
        }
      });
    }

    if (drawerBtn && drawer) {
      drawerBtn.addEventListener('click', () => {
        drawerBtn.blur();
        const isOpen = !drawer.hidden;
        drawer.hidden = isOpen;
        drawerBtn.setAttribute('aria-expanded', String(!isOpen));
        if (!isOpen && themeDrawer && !themeDrawer.hidden) {
          themeDrawer.hidden = true;
          themeBtn?.setAttribute('aria-expanded', 'false');
        }
        this.audio.sfx.playUiClick();
      });
    }

    if (canvas) {
      canvas.addEventListener('pointerdown', () => {
        if (!this.audio.unlocked) this.audio.unlockAndStartMusic();
      });
    }
  }

  /** Rebuilds tuning / profiles / graphics from the settings. Shows an error menu and returns false if they are unusable. */
  applySettings() {
    const tuning = this.settings.build('tuning'),
      profiles = this.settings.build('drivers');
    applyDifficultyToTuning(tuning, this.difficultyConfig, (path) =>
      this.settings.isOverridden(path)
    );
    try {
      validateAll(profiles, [], tuning, BODIES);
    } catch (e) {
      this.menus.show({
        title: 'Bad settings',
        lines: [e.message],
        buttons: [
          { label: 'Settings', onClick: () => this.showSettings(this.settingsBack) },
          {
            label: 'Reset all',
            onClick: () => {
              this.settings.reset();
              this.settings.save();
              if (this.applySettings()) this.settingsBack();
            },
          },
        ],
      });
      return false;
    }
    for (const k of Object.keys(this.tuning)) delete this.tuning[k];
    Object.assign(this.tuning, tuning);
    for (const k of Object.keys(this.profiles)) delete this.profiles[k];
    Object.assign(this.profiles, profiles);
    this.graphics = this.settings.build('graphics');
    this.renderer.applyGraphics(this.graphics);
    this._syncUrl();
    return true;
  }

  levelFor(index) {
    const base = this.custom
      ? customLevel(this.custom, index + 1)
      : index < LEVELS.length
        ? LEVELS[index]
        : endlessLevel(index - LEVELS.length + 1);
    const shaped = this.classicMode ? toClassicLevel(base) : base;
    return applyDifficultyToLevel(shaped, this.difficultyConfig);
  }

  showTitle() {
    this.custom = null;
    this.paused = false;
    this.world = null;
    const startAt = this.startLevelIndex;
    this.hud.setClassicBadge(this.classicMode);
    this._syncUrl();
    const lines = this.classicMode
      ? [
          'Classic Frogger-Style Crossing: locked top-down 2D lane view with predictable constant-speed traffic and classic safe medians.',
          '<kbd>Arrows</kbd>/<kbd>WASD</kbd> hop · <kbd>Space</kbd> dash (2 rows) · <kbd>Esc</kbd> pause · <kbd>?</kbd> help',
        ]
      : [...this.menus.intro];
    const activeBest = this.classicMode ? this.classicBest : this.best;
    if (activeBest > 0) {
      lines.push(
        this.classicMode
          ? `Best Classic score: <b>${activeBest}</b>`
          : `Best score: <b>${activeBest}</b>`
      );
    }
    if (this.settings.modified) lines.push('<i>Custom settings are active.</i>');
    const buttons = [{ id: 'start', label: 'Start', onClick: () => this.start(startAt, {}) }];
    if (!this.classicMode) {
      buttons.push({
        label: '1st‑Squirrel',
        onClick: () => {
          this.setFirstPerson(true);
          this.start(startAt, {});
        },
      });
    }
    buttons.push(
      { label: 'Custom game', onClick: () => this.startCustom() },
      { label: 'Settings', onClick: () => this.showSettings(() => this.showTitle()) }
    );
    this.menus.show({
      title: 'Squirrely',
      lines,
      modeToggle: {
        classic: this.classicMode,
        caption: this.classicMode
          ? 'Locked top-down 2D lanes · constant-speed traffic · safe medians'
          : 'Reactive 3D highway · 6 AI driver personalities · smoke bombs',
        onChange: (classic) => this.setClassicMode(classic),
      },
      difficultyControl: {
        populate: (selectEl) => this.difficultySync.populateSelect(selectEl),
        onChange: (nextId) => this.difficultySync.set(nextId),
      },
      buttons,
    });
  }

  showSettings(back) {
    this.settingsBack = back;
    this.menus.hide();
    this.settingsMenu.show();
  }

  startCustom() {
    if (!this.applySettings()) return;
    this.custom = this.settings.build('custom');
    this.start(0, {});
  }

  /** 1st-Squirrel view (§16.7); remembered as a setting. */
  setFirstPerson(on) {
    this.graphics.firstPerson = on;
    this.settings.set('graphics.firstPerson', on);
    this.settings.save();
    this.renderer.setFirstPerson(on);
    this._syncUrl();
  }

  start(index, carry) {
    this.audio.unlockAndStartMusic();
    const level = this.levelFor(index);
    try {
      if (level.endless || level.custom) validateLevel(level, this.profiles, index);
    } catch (e) {
      this.menus.show({
        title: 'Bad custom level',
        lines: [e.message],
        buttons: [
          { label: 'Settings', onClick: () => this.showSettings(() => this.showTitle()) },
          { label: 'Title', onClick: () => this.showTitle() },
        ],
      });
      return;
    }
    const events = new EventBus();
    const drivers = createDriverRegistry(this.profiles, level.modifiers);
    const seed = (this.baseSeed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
    this.world = new World({ level, drivers, tuning: this.tuning, seed, events, carry });
    this.levelIndex = index;
    this.startLevelIndex = index;
    this._syncUrl();
    this.renderer.setWorld(this.world);
    this.hud.bind(this.world, events, `${index + 1} · ${level.name}`);
    this.audio.bindWorld(events, this.world);
    events.on('level:complete', () => this.onComplete());
    events.on('game:over', () => this.onGameOver());
    events.on('crash', ({ x, z, severity }) => {
      const p = this.world.player,
        d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      const w = severity === 'wreck' ? 1 : 0.6;
      this.renderer.shake(clamp((w * 60) / (d2 + 40), 0, 0.8));
    });
    events.on('player:death', () => this.renderer.shake(0.5));
    this.menus.hide();
    this.paused = false;
    this.input.reset();
    this.loop.start();
  }

  step(dt) {
    if (!this.world || this.paused) return;
    this.world.step(dt, this.input.sample());
  }

  render(alpha, frameTime) {
    const w = this.world;
    if (!w) return;
    const tn = this.tuning;
    this.loop.setTimeScale(this.paused ? 0 : w.slowMoTimer > 0 ? tn.slowMoScale : 1);
    this.renderer.render(w, alpha, frameTime);
    this.hud.update(w, frameTime);
    this.audio.updateFromWorld(frameTime, w, this.paused);
    const st = w.player.state;
    if (st !== this.lastPlayerState) {
      if (st === 'hopping') {
        const xNorm = clamp((w.player.x + tn.playerXLimit) / (2 * tn.playerXLimit), 0, 1);
        if (w.player.dur === tn.dashTime) this.audio.sfx.playDash(xNorm);
        else this.audio.sfx.playHop(xNorm);
      }
      this.lastPlayerState = st;
    }
  }

  togglePause() {
    const w = this.world;
    if (!w || w.status !== 'playing' || this.settingsMenu.visible) return;
    this.paused = !this.paused;
    if (!this.paused) {
      this.menus.hide();
      return;
    }
    this.showPauseMenu();
  }

  showPauseMenu() {
    const lines = this.classicMode
      ? [
          '<b>Classic Mode</b> — Locked top-down 2D lane view with predictable constant-speed traffic and classic safe medians.',
        ]
      : Object.keys(DRIVERS).map((id) => {
          const p = DRIVERS[id];
          return `<b class="drv-${id}">${p.icon} ${p.label}</b> — ${DRIVER_RULES[id]}`;
        });
    this.menus.show({
      title: 'Paused',
      lines,
      difficultyControl: {
        populate: (selectEl) => this.difficultySync.populateSelect(selectEl),
        onChange: (nextId) => this.difficultySync.set(nextId),
      },
      buttons: [
        { label: 'Resume', onClick: () => this.togglePause() },
        { label: 'Settings', onClick: () => this.showSettings(() => this.showPauseMenu()) },
        { label: 'Quit to title', onClick: () => this.showTitle() },
      ],
    });
  }

  saveBest(score) {
    if (this.classicMode) {
      if (score > this.classicBest) {
        this.classicBest = score;
        localStorage.setItem('squirrely.classic.best', String(score));
      }
      return;
    }
    if (score > this.best) {
      this.best = score;
      localStorage.setItem('squirrely.best', String(score));
    }
  }

  onComplete() {
    const w = this.world,
      next = this.levelIndex + 1,
      score = w.scoring.score;
    let lives = w.lives;
    if (next % 2 === 0) lives = Math.min(this.tuning.maxLives, lives + 1); // +1 life every 2 levels (§13.1)
    this.saveBest(score);
    const nl = this.levelFor(next);
    this.menus.show({
      title: 'Crossing complete!',
      lines: [`Score <b>${score}</b> · Lives ${'🐿️'.repeat(lives)}`, `Next: <b>${nl.name}</b>`],
      buttons: [{ label: 'Next level', onClick: () => this.start(next, { score, lives }) }],
    });
  }

  onGameOver() {
    const score = this.world.scoring.score;
    this.saveBest(score);
    const activeBest = this.classicMode ? this.classicBest : this.best;
    this.menus.show({
      title: 'Squashed.',
      lines: [
        `Score <b>${score}</b> · ${this.classicMode ? 'Best Classic' : 'Best'} <b>${activeBest}</b>`,
        `Reached level ${this.levelIndex + 1}: ${this.world.level.name}`,
      ],
      buttons: [
        { label: 'Retry level', onClick: () => this.start(this.levelIndex, {}) },
        { label: 'Title', onClick: () => this.showTitle() },
      ],
    });
  }
}

const game = new Game();

// ---- WebXR (Lazy-loaded via CognotikXR) ----------------------------------
let xrSession = null;

function pulseKey(code) {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  setTimeout(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  }, 120);
}

async function enterSquirrelyXR(ctx = {}) {
  const { CognotikXR } = await import('cognotik-xr');
  if (game.menus && game.menus.visible) {
    game.start(game.levelIndex || 0, {});
  }
  game.renderer.xrActive = true;
  xrSession = await CognotikXR.start({
    renderer: game.renderer.gl,
    scene: game.renderer.scene,
    camera: game.renderer.camera,
    contentRoot: game.renderer.worldRoot,
    tabletopSizeMeters: 0.96,
    simulator: Boolean(ctx.simulator),
    onSelect: () => pulseKey('ArrowUp'),
    hud: {
      controls: [
        { id: 'left', label: '◀ Left', onClick: () => pulseKey('ArrowLeft') },
        { id: 'hop', label: '▲ Hop', onClick: () => pulseKey('ArrowUp') },
        { id: 'back', label: '▼ Back', onClick: () => pulseKey('ArrowDown') },
        { id: 'right', label: 'Right ▶', onClick: () => pulseKey('ArrowRight') },
        { id: 'retry', label: 'Retry', onClick: () => game.start(game.levelIndex || 0, {}) },
      ],
    },
    onSessionEnd: () => {
      game.renderer.xrActive = false;
      game.renderer.xrUpdater = null;
      xrSession = null;
    },
  });
  game.renderer.xrUpdater = (dt) => {
    if (xrSession) xrSession.update(dt);
  };
  return xrSession;
}

if (window.CognotikGameBar && typeof window.CognotikGameBar.registerXR === 'function') {
  window.CognotikGameBar.registerXR({
    enter: enterSquirrelyXR,
    exit: () => xrSession && xrSession.end(),
  });
}
document.addEventListener('cognotik:xrrequest', (ev) => {
  enterSquirrelyXR((ev && ev.detail) || {}).catch((err) => console.warn('[squirrely XR]', err));
});
