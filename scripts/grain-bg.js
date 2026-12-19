(() => {
  'use strict';

  const canvas = document.getElementById('preview');
  const outW = document.getElementById('outW');
  const outH = document.getElementById('outH');
  const outFormat = document.getElementById('outFormat');
  const PREVIEW_MAX = 1280;

  const colors = {
    base: { h: 0, s: 0, v: 21 / 255 },
    grain: { h: 0, s: 0, v: 208 / 255 },
  };
  let activeTarget = 'base';

  const state = {
    method: 'uniform',
    size: 2,
    volume: 0.5,
    opacity: 0.5,
    seed: (Math.random() * 1e9) | 0,
    previewScale: 1,
  };

  /* ---------- colour helpers ---------- */
  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r, g, b;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join('');
  }

  function colorToHex(c) {
    return rgbToHex(...hsvToRgb(c.h, c.s, c.v));
  }

  function hexToRgb(hex) {
    let h = String(hex).trim().replace(/^#/, '');
    if (h.length === 3) h = h.split('').map(ch => ch + ch).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  /* ---------- prng ---------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, seed) {
    let h = seed ^ (x * 374761393) ^ (y * 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* ---------- value noise ---------- */
  function makeValueNoise(seed) {
    const rand = mulberry32(seed);
    const N = 256;
    const grid = new Float32Array(N * N);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();

    const smooth = t => t * t * (3 - 2 * t);

    return function noise2D(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const x0 = ((xi % N) + N) % N;
      const y0 = ((yi % N) + N) % N;
      const x1 = (x0 + 1) % N;
      const y1 = (y0 + 1) % N;
      const v00 = grid[y0 * N + x0];
      const v10 = grid[y0 * N + x1];
      const v01 = grid[y1 * N + x0];
      const v11 = grid[y1 * N + x1];
      const sx = smooth(xf);
      const sy = smooth(yf);
      const a = v00 + (v10 - v00) * sx;
      const b = v01 + (v11 - v01) * sx;
      return a + (b - a) * sy;
    };
  }

  /* ---------- grain layer ---------- */
  function makeGrainLayer(w, h, { method, size, volume, seed, grainRGB }) {
    const layer = new ImageData(w, h);
    const data = layer.data;
    const vol = Math.max(0, Math.min(1, volume));
    const [gr, gg, gb] = grainRGB;
    const safeSize = Math.max(0, size);

    if (method === 'uniform') {
      const sizeF = Math.max(0.01, safeSize);
      for (let y = 0; y < h; y++) {
        const cy = Math.floor(y / sizeF);
        for (let x = 0; x < w; x++) {
          const cx = Math.floor(x / sizeF);
          const r = hash2(cx, cy, seed);
          const alpha = Math.round(r * 255 * vol);
          const i = (y * w + x) * 4;
          data[i] = gr;
          data[i + 1] = gg;
          data[i + 2] = gb;
          data[i + 3] = alpha;
        }
      }
    } else if (method === 'fractal') {
      const noise = makeValueNoise(seed);
      const baseScale = Math.max(0.01, safeSize) * 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let v = 0;
          let amp = 0.5;
          let freq = baseScale;
          for (let o = 0; o < 4; o++) {
            v += noise(x / freq, y / freq) * amp;
            freq *= 0.5;
            amp *= 0.5;
          }
          const centered = v - 0.47;
          const alpha = Math.round(
            Math.min(255, Math.abs(centered) * 2 * 255 * vol)
          );
          const i = (y * w + x) * 4;
          data[i] = gr;
          data[i + 1] = gg;
          data[i + 2] = gb;
          data[i + 3] = alpha;
        }
      }
    } else if (method === 'speckle') {
      for (let i = 3; i < data.length; i += 4) data[i] = 0;

      const cell = Math.max(0.5, safeSize);
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const rand = mulberry32(seed);
      const probability = vol * 0.5;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if (rand() >= probability) continue;
          const x0 = Math.floor(col * cell);
          const y0 = Math.floor(row * cell);
          const x1 = Math.min(w, Math.ceil((col + 1) * cell));
          const y1 = Math.min(h, Math.ceil((row + 1) * cell));
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * w + x) * 4;
              data[i] = gr;
              data[i + 1] = gg;
              data[i + 2] = gb;
              data[i + 3] = 255;
            }
          }
        }
      }
    }

    return layer;
  }

  /* ---------- render ---------- */
  function renderTo(target, w, h, grainSize) {
    const c = target.getContext('2d');
    const baseRGB = hsvToRgb(colors.base.h, colors.base.s, colors.base.v);
    const grainRGB = hsvToRgb(colors.grain.h, colors.grain.s, colors.grain.v);

    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.fillStyle = `rgb(${baseRGB[0]}, ${baseRGB[1]}, ${baseRGB[2]})`;
    c.fillRect(0, 0, w, h);

    const layer = makeGrainLayer(w, h, {
      method: state.method,
      size: grainSize,
      volume: state.volume,
      seed: state.seed,
      grainRGB,
    });

    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    tmp.getContext('2d').putImageData(layer, 0, 0);

    c.globalAlpha = state.opacity;
    c.drawImage(tmp, 0, 0);
    c.globalAlpha = 1;
  }

  let rafId = null;

  function scheduleRender() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      render();
    });
  }

  function render() {
    renderTo(
      canvas,
      canvas.width,
      canvas.height,
      state.size * state.previewScale
    );
  }

  /* ---------- export size ---------- */
  function clampSize(v, fallback) {
    let n = parseInt(v, 10);
    if (!Number.isFinite(n)) n = fallback;
    return Math.max(16, Math.min(4096, n));
  }

  function getExportSize() {
    return {
      w: clampSize(outW.value, 1920),
      h: clampSize(outH.value, 1080),
    };
  }

  function updatePreviewCanvas() {
    const { w, h } = getExportSize();
    const scale = Math.min(1, PREVIEW_MAX / Math.max(w, h));
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    state.previewScale = scale;
    scheduleRender();
  }

  /* ---------- picker elements ---------- */
  const svEl = document.getElementById('sv');
  const svCursor = document.getElementById('svCursor');
  const hueEl = document.getElementById('hue');
  const hueCursor = document.getElementById('hueCursor');
  const satSlider = document.getElementById('satSlider');
  const satCursor = document.getElementById('satCursor');
  const valSlider = document.getElementById('valSlider');
  const valCursor = document.getElementById('valCursor');
  const colorSwatch = document.getElementById('colorPreview');
  const colorHexEl = document.getElementById('colorHex');
  const hsvH = document.getElementById('hsvH');
  const hsvS = document.getElementById('hsvS');
  const hsvV = document.getElementById('hsvV');
  const baseSwatch = document.getElementById('baseSwatch');
  const grainSwatch = document.getElementById('grainSwatch');

  function activeColor() {
    return colors[activeTarget];
  }

  /* ---------- sync UI ---------- */
  function syncUI() {
    const c = activeColor();

    // SV square
    svEl.style.backgroundImage =
      `linear-gradient(to top, #000, transparent), ` +
      `linear-gradient(to right, #fff, hsl(${c.h} 100% 50%))`;
    svCursor.style.left = c.s * 100 + '%';
    svCursor.style.top = (1 - c.v) * 100 + '%';

    // Hue slider cursor
    hueCursor.style.left = (c.h / 360) * 100 + '%';

    // Saturation slider
    const s0 = hsvToRgb(c.h, 0, c.v);
    const s1 = hsvToRgb(c.h, 1, c.v);
    satSlider.style.background =
      `linear-gradient(to right, rgb(${s0.join(',')}), rgb(${s1.join(',')}))`;
    satCursor.style.left = c.s * 100 + '%';

    // Value slider
    const v1 = hsvToRgb(c.h, c.s, 1);
    valSlider.style.background =
      `linear-gradient(to right, rgb(0,0,0), rgb(${v1.join(',')}))`;
    valCursor.style.left = c.v * 100 + '%';

    // Swatches
    const hex = colorToHex(c);
    colorSwatch.style.background = hex;
    baseSwatch.style.background = colorToHex(colors.base);
    grainSwatch.style.background = colorToHex(colors.grain);

    // Inputs (don't clobber the one being typed in)
    if (document.activeElement !== hsvH) hsvH.value = Math.round(c.h);
    if (document.activeElement !== hsvS) hsvS.value = Math.round(c.s * 100);
    if (document.activeElement !== hsvV) hsvV.value = Math.round(c.v * 100);
    if (document.activeElement !== colorHexEl) colorHexEl.value = hex;

    scheduleRender();
  }

  /* ---------- slider drag helper ---------- */
  function bindSlider(trackEl, apply) {
    let dragging = false;

    function pointer(e) {
      const rect = trackEl.getBoundingClientRect();
      let x = (e.clientX - rect.left) / rect.width;
      x = Math.max(0, Math.min(1, x));
      apply(x);
      syncUI();
    }

    trackEl.addEventListener('pointerdown', e => {
      dragging = true;
      trackEl.setPointerCapture(e.pointerId);
      pointer(e);
    });
    trackEl.addEventListener('pointermove', e => {
      if (dragging) pointer(e);
    });
    trackEl.addEventListener('pointerup', e => {
      dragging = false;
      if (trackEl.hasPointerCapture(e.pointerId)) {
        trackEl.releasePointerCapture(e.pointerId);
      }
    });
    trackEl.addEventListener('pointercancel', () => {
      dragging = false;
    });
  }

  bindSlider(hueEl, x => (activeColor().h = x * 360));
  bindSlider(satSlider, x => (activeColor().s = x));
  bindSlider(valSlider, x => (activeColor().v = x));

  /* ---------- SV drag ---------- */
  let svDragging = false;

  function svPointer(e) {
    const rect = svEl.getBoundingClientRect();
    let x = (e.clientX - rect.left) / rect.width;
    let y = (e.clientY - rect.top) / rect.height;
    x = Math.max(0, Math.min(1, x));
    y = Math.max(0, Math.min(1, y));
    const c = activeColor();
    c.s = x;
    c.v = 1 - y;
    syncUI();
  }

  svEl.addEventListener('pointerdown', e => {
    svDragging = true;
    svEl.setPointerCapture(e.pointerId);
    svPointer(e);
  });
  svEl.addEventListener('pointermove', e => {
    if (svDragging) svPointer(e);
  });
  svEl.addEventListener('pointerup', e => {
    svDragging = false;
    if (svEl.hasPointerCapture(e.pointerId)) svEl.releasePointerCapture(e.pointerId);
  });
  svEl.addEventListener('pointercancel', () => {
    svDragging = false;
  });

  /* ---------- target switch ---------- */
  document.querySelectorAll('.picker__target').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTarget = btn.dataset.target;
      document.querySelectorAll('.picker__target').forEach(b => {
        b.classList.toggle('is-active', b === btn);
      });
      syncUI();
    });
  });

  /* ---------- HSV number inputs ---------- */
  function bindHsv(el, field, max, scale) {
    el.addEventListener('input', () => {
      const raw = parseFloat(el.value);
      if (!Number.isFinite(raw)) return;
      const clamped = Math.max(0, Math.min(max, raw));
      activeColor()[field] = clamped * scale;
      syncUI();
    });
    el.addEventListener('blur', () => {
      el.value = Math.round(activeColor()[field] / scale);
    });
  }

  bindHsv(hsvH, 'h', 360, 1);
  bindHsv(hsvS, 's', 100, 0.01);
  bindHsv(hsvV, 'v', 100, 0.01);

  /* ---------- hex input ---------- */
  colorHexEl.addEventListener('input', () => {
    const rgb = hexToRgb(colorHexEl.value);
    if (!rgb) return;
    const hsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
    Object.assign(activeColor(), hsv);
    syncUI();
  });

  colorHexEl.addEventListener('blur', () => {
    colorHexEl.value = colorToHex(activeColor());
  });

  colorHexEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      colorHexEl.blur();
    }
  });

  /* ---------- controls ---------- */
  document.getElementById('method').addEventListener('change', e => {
    state.method = e.target.value;
    scheduleRender();
  });

  bindRange('size', 'sizeVal', v => (state.size = v), v => v.toFixed(2));
  bindRange('volume', 'volumeVal', v => (state.volume = v), v => v.toFixed(2));
  bindRange('opacity', 'opacityVal', v => (state.opacity = v), v => v.toFixed(2));

  function bindRange(id, outId, setter, format) {
    const el = document.getElementById(id);
    const out = document.getElementById(outId);
    const update = () => {
      const v = parseFloat(el.value);
      setter(v);
      out.textContent = format(v);
    };
    el.addEventListener('input', () => {
      update();
      scheduleRender();
    });
    update();
  }

  /* ---------- export size inputs ---------- */
  let resizeTimer = null;

  function queuePreviewResize() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      updatePreviewCanvas();
    }, 120);
  }

  outW.addEventListener('input', queuePreviewResize);
  outH.addEventListener('input', queuePreviewResize);
  outW.addEventListener('change', () => {
    outW.value = getExportSize().w;
    updatePreviewCanvas();
  });
  outH.addEventListener('change', () => {
    outH.value = getExportSize().h;
    updatePreviewCanvas();
  });

  /* ---------- save ---------- */
  document.getElementById('save').addEventListener('click', () => {
    const { w, h } = getExportSize();
    const mime = outFormat.value === 'image/webp' ? 'image/webp' : 'image/png';
    const ext = mime === 'image/webp' ? 'webp' : 'png';
    const quality = mime === 'image/webp' ? 0.95 : undefined;

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    renderTo(off, w, h, state.size);

    off.toBlob(
      blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `grain-${w}x${h}-${Date.now()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      mime,
      quality
    );
  });

  /* ---------- init ---------- */
  updatePreviewCanvas();
  syncUI();
})();