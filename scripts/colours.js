/* ==========================================
   colors.js — palette visualizer
   ========================================== */

(() => {
  'use strict';

  const frame = document.getElementById('preview');
  const slotsEl = document.getElementById('slots');
  const presetsEl = document.getElementById('presets');

  const SLOT_NAMES = ['Background', 'Surface', 'Text', 'Accent', 'Muted'];

  const DEFAULT = ['#151515', '#1f1f1f', '#d0d0d0', '#D7746A', '#7d7d7d'];
  const colors = [...DEFAULT];

  const PRESETS = [
    { name: 'Site',   colors: ['#151515', '#1f1f1f', '#d0d0d0', '#D7746A', '#7d7d7d'] },
    { name: 'Nord',   colors: ['#2E3440', '#3B4252', '#ECEFF4', '#88C0D0', '#4C566A'] },
    { name: 'Mocha',  colors: ['#1E1E2E', '#313244', '#CDD6F4', '#F5C2E7', '#A6ADC8'] },
    { name: 'Sunset', colors: ['#1A1A2E', '#16213E', '#F2F2F2', '#E94560', '#A0A0B0'] },
    { name: 'Forest', colors: ['#1B2A1F', '#243B2A', '#F0F5F1', '#7ECB8F', '#8BA89A'] },
    { name: 'Cream',  colors: ['#FAF3E0', '#F5E6C8', '#2B2118', '#C45B3C', '#7A6A5A'] },
    { name: 'Slate',  colors: ['#0F172A', '#1E293B', '#E2E8F0', '#38BDF8', '#94A3B8'] },
  ];

  /* ---------- colour utils ---------- */
  function normalizeHex(v) {
    let s = String(v).trim().replace(/^#/, '');
    if (s.length === 3) s = s.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return '#' + s.toLowerCase();
  }

  function hexToRgb(hex) {
    const s = normalizeHex(hex);
    if (!s) return null;
    return [
      parseInt(s.slice(1, 3), 16),
      parseInt(s.slice(3, 5), 16),
      parseInt(s.slice(5, 7), 16),
    ];
  }

  function luminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    const f = c => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  }

  function contrastRatio(a, b) {
    const la = luminance(a);
    const lb = luminance(b);
    const max = Math.max(la, lb);
    const min = Math.min(la, lb);
    return (max + 0.05) / (min + 0.05);
  }

  function pickTextColor(bg, options) {
    let best = options[0];
    let bestRatio = contrastRatio(bg, best);
    for (let i = 1; i < options.length; i++) {
      const r = contrastRatio(bg, options[i]);
      if (r > bestRatio) {
        bestRatio = r;
        best = options[i];
      }
    }
    return best;
  }

  /* ---------- render slots ---------- */
  function renderSlots() {
    slotsEl.innerHTML = SLOT_NAMES.map((name, i) => `
      <div class="slot" data-slot="${i}">
        <span class="slot__label">${name}</span>
        <div class="slot__row">
          <input class="slot__picker" type="color" value="${colors[i]}" aria-label="${name} colour">
          <input class="slot__hex" type="text" value="${colors[i].toUpperCase()}" spellcheck="false" autocomplete="off" aria-label="${name} hex">
        </div>
      </div>
    `).join('');
  }

  /* ---------- render presets ---------- */
  function renderPresets() {
    presetsEl.innerHTML = PRESETS.map(p => `
      <button class="preset" type="button" data-preset="${p.name}">
        <span class="preset__dots" aria-hidden="true">
          ${p.colors.map(c => `<span class="preset__dot" style="background:${c}"></span>`).join('')}
        </span>
        ${p.name}
      </button>
    `).join('');
  }

  /* ---------- apply palette to preview ---------- */
  function apply() {
    frame.style.setProperty('--c-bg', colors[0]);
    frame.style.setProperty('--c-surface', colors[1]);
    frame.style.setProperty('--c-text', colors[2]);
    frame.style.setProperty('--c-accent', colors[3]);
    frame.style.setProperty('--c-muted', colors[4]);

    const onAccent = pickTextColor(colors[3], [
      colors[0],
      colors[2],
      '#000000',
      '#ffffff',
    ]);
    frame.style.setProperty('--c-on-accent', onAccent);
  }

  /* ---------- preset matching ---------- */
  function markActivePreset(name) {
    presetsEl.querySelectorAll('.preset').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.preset === name);
    });
  }

  function detectPreset() {
    const match = PRESETS.find(p =>
      p.colors.every((c, i) => c.toLowerCase() === colors[i].toLowerCase())
    );
    markActivePreset(match ? match.name : null);
  }

  function update() {
    apply();
    detectPreset();
  }

  /* ---------- bind slots ---------- */
  function bindSlots() {
    slotsEl.querySelectorAll('.slot').forEach((slot, i) => {
      const picker = slot.querySelector('.slot__picker');
      const hex = slot.querySelector('.slot__hex');

      picker.addEventListener('input', () => {
        colors[i] = picker.value.toLowerCase();
        hex.value = colors[i].toUpperCase();
        update();
      });

      hex.addEventListener('input', () => {
        const norm = normalizeHex(hex.value);
        if (!norm) return;
        colors[i] = norm;
        picker.value = norm;
        update();
      });

      hex.addEventListener('blur', () => {
        hex.value = colors[i].toUpperCase();
      });
    });
  }

  /* ---------- bind presets ---------- */
  function bindPresets() {
    presetsEl.querySelectorAll('.preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = PRESETS.find(p => p.name === btn.dataset.preset);
        if (!preset) return;
        preset.colors.forEach((c, i) => {
          colors[i] = c.toLowerCase();
          const slot = slotsEl.querySelector(`.slot[data-slot="${i}"]`);
          if (!slot) return;
          slot.querySelector('.slot__picker').value = colors[i];
          slot.querySelector('.slot__hex').value = colors[i].toUpperCase();
        });
        update();
      });
    });
  }

  /* ---------- prevent mock links from navigating ---------- */
  frame.addEventListener('click', e => {
    if (e.target.closest('a')) e.preventDefault();
  });

  /* ---------- init ---------- */
  renderPresets();
  renderSlots();
  bindSlots();
  bindPresets();
  update();
})();