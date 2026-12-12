/** Title / pause / level-complete / game-over overlay (SPEC §17.2). Reuses the #overlay markup from index.html. */
export class Menus {
  constructor() {
    this.el = document.getElementById('overlay');
    this.h1 = this.el.querySelector('h1');
    this.intro = Array.from(this.el.querySelectorAll('p')).map((p) => p.innerHTML);
    this.difficultySelect = null;
  }

  show({ title, lines = [], buttons = [], modeToggle = null, difficultyControl = null }) {
    this.el.innerHTML = '';
    this.difficultySelect = null;
    this.h1.textContent = title;
    this.el.appendChild(this.h1);
    if (modeToggle) {
      const group = document.createElement('div');
      group.id = 'mode-toggle';
      group.className = 'mode-toggle';
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', 'Game mode');
      for (const opt of [
        { id: 'btn-mode-signature', label: 'Signature', classic: false },
        { id: 'btn-mode-classic', label: 'Classic', classic: true },
      ]) {
        const btn = document.createElement('button');
        btn.id = opt.id;
        btn.type = 'button';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(Boolean(modeToggle.classic) === opt.classic));
        btn.dataset.classic = String(opt.classic);
        btn.textContent = opt.label;
        btn.addEventListener('click', () => {
          btn.blur();
          modeToggle.onChange(opt.classic);
        });
        group.appendChild(btn);
      }
      this.el.appendChild(group);
      if (modeToggle.caption) {
        const cap = document.createElement('div');
        cap.className = 'mode-caption';
        cap.textContent = modeToggle.caption;
        this.el.appendChild(cap);
      }
    }
    if (difficultyControl) {
      const wrap = document.createElement('div');
      wrap.className = 'difficulty-control';
      const label = document.createElement('label');
      label.htmlFor = 'difficulty-select';
      label.textContent = 'Difficulty';
      const select = document.createElement('select');
      select.id = 'difficulty-select';
      select.setAttribute('aria-label', 'Difficulty');
      difficultyControl.populate(select);
      select.addEventListener('change', () => {
        select.blur();
        difficultyControl.onChange(select.value);
      });
      wrap.append(label, select);
      this.el.appendChild(wrap);
      this.difficultySelect = select;
    }
    for (const l of lines) {
      const p = document.createElement('p');
      p.innerHTML = l;
      this.el.appendChild(p);
    }
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '12px';
    row.style.flexWrap = 'wrap';
    row.style.justifyContent = 'center';
    let primaryBtn = null;
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      if (b.id) btn.id = b.id;
      btn.textContent = b.label;
      btn.addEventListener('click', () => {
        btn.blur();
        b.onClick();
      });
      row.appendChild(btn);
      if (!primaryBtn) primaryBtn = btn;
    }
    this.el.appendChild(row);
    this.el.classList.remove('hidden');
    if (primaryBtn) primaryBtn.focus({ preventScroll: true });
  }

  syncDifficulty(id) {
    if (this.difficultySelect && this.difficultySelect.value !== id) {
      this.difficultySelect.value = id;
    }
  }

  hide() {
    this.el.classList.add('hidden');
  }

  get visible() {
    return !this.el.classList.contains('hidden');
  }
}
