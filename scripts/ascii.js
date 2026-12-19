/* ==========================================
   ascii.js — image to ASCII art converter
   ========================================== */

(() => {
  'use strict';

  /* ---------- charset presets ---------- */
  const CHARSETS = {
    classic: ' .:-=+*#%@',
    detailed: ' .\'`^",:;Il!i><~+_-?][}{1)(|\\\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
    blocks: ' ░▒▓█',
    binary: ' .#',
    minimal: ' .oO@',
  };

  /* ---------- state ---------- */
  let sourceImage = null;
  let sourceFile = null;
  let currentResult = null;
  let renderTimer = null;

  /* ---------- elements ---------- */
  const drop = document.getElementById('drop');
  const fileInput = document.getElementById('fileInput');
  const browseBtn = document.getElementById('browseBtn');
  const changeBtn = document.getElementById('changeBtn');
  const uploadEmpty = document.getElementById('uploadEmpty');
  const uploadLoaded = document.getElementById('uploadLoaded');
  const thumb = document.getElementById('thumb');
  const fileName = document.getElementById('fileName');

  const charsetPreset = document.getElementById('charsetPreset');
  const charsetCustom = document.getElementById('charsetCustom');
  const widthInput = document.getElementById('width');
  const widthVal = document.getElementById('widthVal');
  const contrastInput = document.getElementById('contrast');
  const contrastVal = document.getElementById('contrastVal');
  const brightnessInput = document.getElementById('brightness');
  const brightnessVal = document.getElementById('brightnessVal');
  const invertInput = document.getElementById('invert');
  const coloredInput = document.getElementById('colored');

  const outputEl = document.getElementById('output');
  const copyBtn = document.getElementById('copyBtn');
  const downloadBtn = document.getElementById('downloadBtn');

  /* ---------- file loading ---------- */
  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) return;

    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url);
        alert('Image has no intrinsic size and cannot be converted.');
        return;
      }

      if (sourceImage && sourceImage.src.startsWith('blob:')) {
        URL.revokeObjectURL(sourceImage.src);
      }

      sourceImage = img;
      sourceFile = file;

      thumb.src = url;
      fileName.textContent = file.name;
      uploadEmpty.hidden = true;
      uploadLoaded.hidden = false;

      copyBtn.disabled = false;
      downloadBtn.disabled = false;

      updateOutput();
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      alert('Failed to load image.');
    };

    img.src = url;
  }

  /* ---------- options ---------- */
  function readOptions() {
    let charset = charsetCustom.value || ' .#';
    if (charset.length < 2) charset = ' .';

    return {
      charset,
      width: parseInt(widthInput.value, 10),
      contrast: parseInt(contrastInput.value, 10),
      brightness: parseInt(brightnessInput.value, 10),
      invert: invertInput.checked,
      colored: coloredInput.checked,
    };
  }

  /* ---------- conversion ---------- */
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function toHex(v) {
    return Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function imageToAscii(img, opts) {
    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;
    if (!imgW || !imgH) return { text: '', html: '' };

    const charCols = Math.max(1, opts.width);
    const aspect = imgH / imgW;
    const charRows = Math.min(
      1000,
      Math.max(1, Math.round(charCols * aspect * 0.5))
    );

    const canvas = document.createElement('canvas');
    canvas.width = charCols;
    canvas.height = charRows;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, charCols, charRows);
    const data = ctx.getImageData(0, 0, charCols, charRows).data;

    const chars = opts.charset.split('');
    const ramp = opts.invert ? chars.slice().reverse() : chars;
    const n = ramp.length - 1;

    const contrastFactor =
      opts.contrast === 0
        ? null
        : (259 * (opts.contrast + 255)) / (255 * (259 - opts.contrast));
    const brightnessAdd = opts.brightness * 2.55;

    let text = '';
    let html = '';

    for (let y = 0; y < charRows; y++) {
      for (let x = 0; x < charCols; x++) {
        const i = (y * charCols + x) * 4;
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];

        if (brightnessAdd !== 0) {
          r = clamp(r + brightnessAdd, 0, 255);
          g = clamp(g + brightnessAdd, 0, 255);
          b = clamp(b + brightnessAdd, 0, 255);
        }

        if (contrastFactor !== null) {
          r = clamp(contrastFactor * (r - 128) + 128, 0, 255);
          g = clamp(contrastFactor * (g - 128) + 128, 0, 255);
          b = clamp(contrastFactor * (b - 128) + 128, 0, 255);
        }

        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const idx = Math.min(n, Math.max(0, Math.floor(lum * n)));
        const ch = ramp[idx];

        text += ch;
        html += `<span style="color:#${toHex(r)}${toHex(g)}${toHex(b)}">${escapeHtml(ch)}</span>`;
      }
      text += '\n';
      html += '\n';
    }

    return { text, html };
  }

  /* ---------- output ---------- */
  function updateOutput() {
    if (!sourceImage) return;

    const opts = readOptions();
    const result = imageToAscii(sourceImage, opts);
    currentResult = result;

    if (opts.colored) {
      outputEl.innerHTML = result.html;
    } else {
      outputEl.textContent = result.text;
    }
  }

  function scheduleUpdate() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderTimer = null;
      updateOutput();
    }, 60);
  }

  /* ---------- copy ---------- */
  async function copyResult() {
    if (!currentResult) return;
    try {
      await navigator.clipboard.writeText(currentResult.text);
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = currentResult.text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      ta.remove();
    }
    copyBtn.textContent = 'Copied!';
    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
  }

  /* ---------- download ---------- */
  function downloadResult() {
    if (!currentResult) return;
    const opts = readOptions();

    let blob;
    let name;

    if (opts.colored) {
      const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>ASCII art</title>
<style>
body { background: #151515; margin: 0; padding: 16px; }
pre { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10px; line-height: 1; margin: 0; white-space: pre; }
</style>
</head>
<body>
<pre>${currentResult.html}</pre>
</body>
</html>`;
      blob = new Blob([fullHtml], { type: 'text/html' });
      name = `ascii-${Date.now()}.html`;
    } else {
      blob = new Blob([currentResult.text], { type: 'text/plain' });
      name = `ascii-${Date.now()}.txt`;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* ---------- events ---------- */
  browseBtn.addEventListener('click', e => {
    e.stopPropagation();
    fileInput.click();
  });

  changeBtn.addEventListener('click', e => {
    e.stopPropagation();
    fileInput.click();
  });

  drop.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    fileInput.click();
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) loadFile(fileInput.files[0]);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach(ev => {
    drop.addEventListener(ev, e => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.add('is-drag');
    });
  });

  ['dragleave', 'drop'].forEach(ev => {
    drop.addEventListener(ev, e => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.remove('is-drag');
    });
  });

  drop.addEventListener('drop', e => {
    const files = e.dataTransfer.files;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (f.type.startsWith('image/')) {
        loadFile(f);
        break;
      }
    }
  });

  document.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          loadFile(file);
          e.preventDefault();
          break;
        }
      }
    }
  });

  /* ---------- control events ---------- */
  charsetPreset.addEventListener('change', () => {
    const preset = charsetPreset.value;
    if (preset === 'custom') {
      charsetCustom.focus();
    } else if (CHARSETS[preset]) {
      charsetCustom.value = CHARSETS[preset];
    }
    scheduleUpdate();
  });

  charsetCustom.addEventListener('input', () => {
    const v = charsetCustom.value;
    let matched = 'custom';
    for (const [key, val] of Object.entries(CHARSETS)) {
      if (val === v) { matched = key; break; }
    }
    charsetPreset.value = matched;
    scheduleUpdate();
  });

  widthInput.addEventListener('input', () => {
    widthVal.textContent = widthInput.value;
    scheduleUpdate();
  });

  contrastInput.addEventListener('input', () => {
    contrastVal.textContent = contrastInput.value;
    scheduleUpdate();
  });

  brightnessInput.addEventListener('input', () => {
    brightnessVal.textContent = brightnessInput.value;
    scheduleUpdate();
  });

  invertInput.addEventListener('change', scheduleUpdate);
  coloredInput.addEventListener('change', scheduleUpdate);

  copyBtn.addEventListener('click', copyResult);
  downloadBtn.addEventListener('click', downloadResult);

  /* ---------- init ---------- */
  widthVal.textContent = widthInput.value;
  contrastVal.textContent = contrastInput.value;
  brightnessVal.textContent = brightnessInput.value;
})();