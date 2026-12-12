const $ = (id) => document.getElementById(id);
const driverColorVar = (id) =>
  id === 'white' ? 'var(--color-driver-white)' : `var(--color-driver-${id})`;

/** DOM HUD: score, multiplier, lives, timer, hollows, driver legend, dossier / cause-of-death cards (SPEC §17.1). */
export class Hud {
  constructor(profiles, rules, tuning) {
    this.profiles = profiles;
    this.rules = rules;
    this.tuning = tuning;
    this.el = {
      score: $('score'),
      mult: $('mult'),
      lives: $('lives'),
      timer: $('timer'),
      level: $('level'),
      hollows: $('hollows'),
      legend: $('legend'),
      card: $('card'),
      mouth: $('mouth'),
      hint: $('hint'),
      stamina: $('stamina'),
      staminaFill: $('stamina-fill'),
      classicBadge: $('classic-badge'),
      difficultyBadge: $('difficulty-badge'),
    };
    this.el.hint.innerHTML =
      '💣 Carrying a smoke bomb — press <kbd>E</kbd> (long‑press on touch) to drop and light it. Traffic stops short of the plume.';
    this.chips = {};
    for (const id in profiles) {
      const p = profiles[id];
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.style.setProperty('--c', driverColorVar(id));
      chip.innerHTML = `<span class="swatch">${p.icon}</span><span>${id.toUpperCase()} — ${p.rule}</span>`;
      this.el.legend.appendChild(chip);
      this.chips[id] = chip;
    }
    this.hollowEls = tuning.hollowXs.map(() => {
      const d = document.createElement('div');
      d.className = 'hollow';
      this.el.hollows.appendChild(d);
      return d;
    });
    this.cardTimer = 0;
    this.multHot = 0;
    this.debug = false;
    this.label = '';
    this.onScreen = new Set();
    try {
      this.seen = new Set(JSON.parse(localStorage.getItem('squirrely.seen') || '[]'));
    } catch {
      this.seen = new Set();
    }
  }

  setClassicBadge(on) {
    if (this.el.classicBadge) this.el.classicBadge.hidden = !on;
  }

  setDifficultyBadge(info) {
    const el = this.el.difficultyBadge;
    if (!el || !info) return;
    const isDefault = info.id === 'grade-10';
    el.hidden = isDefault;
    el.textContent = info.shortLabel;
    el.title = `Difficulty: ${info.label}`;
    el.setAttribute('aria-label', `Difficulty: ${info.label}`);
  }

  bind(world, events, label) {
    this.world = world;
    this.label = label;
    const isClassic = Boolean(world.classic);
    this.setClassicBadge(isClassic);
    if (this.el.legend) this.el.legend.style.display = isClassic ? 'none' : '';
    if (this.el.mouth) this.el.mouth.style.display = isClassic ? 'none' : '';
    for (const id in this.chips) this.chips[id].classList.toggle('locked', !world.level.mix[id]);
    this.el.card.classList.add('hidden');
    this.cardTimer = 0;
    events.on('player:death', ({ driverId, cause }) => {
      if (cause === 'timer')
        this.card(
          'Out of time.',
          'The clock is a driver too. Keep moving.',
          'var(--color-warning)',
          2.5
        );
      else if (isClassic)
        this.card(
          'Squashed!',
          'Time your hops with the constant-speed lane rhythm.',
          'var(--color-brand)',
          2.5
        );
      else if (driverId) {
        const p = this.profiles[driverId];
        this.card(
          `${p.icon} ${p.label} got you.`,
          this.rules[driverId],
          driverColorVar(driverId),
          3
        );
      }
    });
    events.on('nearmiss', () => {
      this.multHot = 0.35;
    });
    events.on('item:pickup', ({ kind, points }) => {
      if (kind === 'smoke' && this.markSeen('tip:smoke')) {
        this.card(
          'Smoke bomb!',
          'Press E to drop it — it lights itself. Traffic stops short of the plume, gawkers slow down and Red loses sight of you.',
          'var(--color-smoke)',
          4
        );
      } else if (kind === 'acorn' && this.markSeen('tip:acorn')) {
        this.card(
          'Acorn!',
          `+${points} and a full belly — acorns restore stamina, and stamina is how fast you may hop.`,
          'var(--color-hollow-filled)',
          3.5
        );
      }
    });
    events.on('hollow', ({ remaining }) => {
      if (remaining > 0)
        this.card(
          'Hollow filled!',
          `${remaining} to go — back to the start.`,
          'var(--color-hollow-filled)',
          1.5
        );
    });
  }
  /** Records a first-time tip; returns true if it had not been seen before. */
  markSeen(key) {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    try {
      localStorage.setItem('squirrely.seen', JSON.stringify([...this.seen]));
    } catch {
      /* ignore */
    }
    return true;
  }

  card(title, sub, colorCss, seconds) {
    const c = this.el.card;
    c.innerHTML = `${title}<small>${sub}</small>`;
    c.style.setProperty('--c', colorCss);
    c.classList.remove('hidden');
    this.cardTimer = seconds;
  }

  update(world, dt) {
    const s = world.scoring,
      p = world.player,
      el = this.el;
    el.score.textContent = String(s.score);
    el.mult.textContent = `×${s.multiplier.toFixed(1)}`;
    this.multHot = Math.max(0, this.multHot - dt);
    el.mult.classList.toggle('hot', this.multHot > 0);
    el.lives.textContent = '🐿️'.repeat(Math.max(0, world.lives));
    const cap = this.tuning.mouthCapacity;
    el.mouth.textContent =
      '💣'.repeat(p.mouth.length) + '◌'.repeat(Math.max(0, cap - p.mouth.length));
    el.hint.classList.toggle('hidden', !(p.alive && p.mouth.length > 0)); // how to use the smoke bomb
    el.staminaFill.style.width = `${Math.round(p.stamina * 100)}%`; // stamina bar (§11.8)
    el.stamina.classList.toggle('low', p.stamina < 0.25);
    el.timer.textContent = String(Math.ceil(world.timer));
    el.timer.classList.toggle('low', world.timer < 10);
    el.level.textContent = this.debug
      ? `${this.label} · ${world.vehicles.length} veh · crashes ${world.stats.crashes} · swerves ${world.stats.swerves} · locks ${world.stats.locks} · seed ${world.seed}`
      : this.label;
    for (let i = 0; i < this.hollowEls.length; i++)
      this.hollowEls[i].classList.toggle('filled', !!world.hollows[i]?.filled);

    const on = this.onScreen;
    on.clear();
    let pulse = null;
    const hw = this.tuning.visibleHalfWidth;
    for (const v of world.vehicles) {
      if (Math.abs(v.x - p.x) > hw) continue;
      on.add(v.driverId);
      if (v.driverId === 'red' && (v.mode === 'LOCKED' || v.mode === 'COMMIT')) pulse = 'red';
    }
    for (const id in this.chips) {
      const c = this.chips[id];
      c.classList.toggle('active', on.has(id));
      c.classList.toggle('pulse', pulse === id);
    }

    // dossier card on a driver type's first on-screen appearance (§13.3)
    if (!world.classic && world.status === 'playing' && p.alive && this.cardTimer <= 0) {
      for (const id of on) {
        if (!this.markSeen(id)) continue;
        const pr = this.profiles[id];
        this.card(`${pr.icon} ${pr.label} — ${pr.rule}`, this.rules[id], driverColorVar(id), 3.5);
        break;
      }
    }
    if (this.cardTimer > 0) {
      this.cardTimer -= dt;
      if (this.cardTimer <= 0) el.card.classList.add('hidden');
    }
  }
}
