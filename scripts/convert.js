/* ==========================================
   convert.js — client-side file converter
   ========================================== */

(() => {
  'use strict';

  /* ---------- format tables ---------- */
  const DOC_EXTS = ['docx', 'xlsx', 'pptx', 'pdf', 'doc', 'xls', 'ppt'];
  const IMG_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'tiff', 'tif', 'bmp', 'gif'];

  const DOC_TARGETS = ['pdf', 'svg', 'html', 'md', 'docx', 'xlsx'];
  const IMG_TARGETS = ['png', 'jpg', 'webp', 'tiff', 'bmp'];

  const DOC_MIME = {
    pdf: 'application/pdf',
    svg: 'image/svg+xml',
    html: 'text/html',
    md: 'text/markdown',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };

  const IMG_MIME = {
    png: 'image/png',
    jpg: 'image/jpeg',
    webp: 'image/webp',
    tiff: 'image/tiff',
    bmp: 'image/bmp',
  };

  /* ---------- state ---------- */
  let files = []; // { file, kind, status, error }
  let results = []; // { name, blob, size }

  /* ---------- lazy library loaders ---------- */
  let reamPromise = null;
  let jimpPromise = null;
  let zipPromise = null;
  let fflatePromise = null;
  let pdfLibPromise = null;

  function loadReam() {
    if (!reamPromise) {
      reamPromise = import('https://cdn.jsdelivr.net/npm/reamkit@1/+esm')
        .then(m => m.Ream)
        .catch(err => {
          reamPromise = null;
          throw new Error('Failed to load Ream library: ' + err.message);
        });
    }
    return reamPromise;
  }

  function loadJimp() {
    if (!jimpPromise) {
      jimpPromise = Promise.all([
        import('https://cdn.jsdelivr.net/npm/@jimp/core@1/+esm'),
        import('https://cdn.jsdelivr.net/npm/jimp@2/+esm'),
        import('https://cdn.jsdelivr.net/npm/@jimp/wasm-webp@1/+esm'),
      ])
        .then(([corePkg, jimpPkg, webpPkg]) => {
          const { createJimp } = corePkg;
          const { defaultFormats, defaultPlugins } = jimpPkg;
          const webp = webpPkg.default;
          return createJimp({
            formats: [...defaultFormats, webp],
            plugins: defaultPlugins,
          });
        })
        .catch(err => {
          jimpPromise = null;
          throw new Error('Failed to load Jimp library: ' + err.message);
        });
    }
    return jimpPromise;
  }

  function loadClientZip() {
    if (!zipPromise) {
      zipPromise = import('https://cdn.jsdelivr.net/npm/client-zip@2/+esm')
        .then(m => m.downloadZip)
        .catch(err => {
          zipPromise = null;
          throw new Error('Failed to load client-zip library: ' + err.message);
        });
    }
    return zipPromise;
  }

  function loadFflate() {
    if (!fflatePromise) {
      fflatePromise = import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/+esm')
        .catch(err => {
          fflatePromise = null;
          throw new Error('Failed to load fflate library: ' + err.message);
        });
    }
    return fflatePromise;
  }

  function loadPdfLib() {
    if (!pdfLibPromise) {
      pdfLibPromise = import('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm')
        .then(m => m.PDFDocument)
        .catch(err => {
          pdfLibPromise = null;
          throw new Error('Failed to load pdf-lib library: ' + err.message);
        });
    }
    return pdfLibPromise;
  }

  /* ---------- elements ---------- */
  const dropEl = document.getElementById('drop');
  const fileInput = document.getElementById('fileInput');
  const browseBtn = document.getElementById('browseBtn');
  const targetSelect = document.getElementById('targetFormat');
  const compressAfter = document.getElementById('compressAfter');
  const convertBtn = document.getElementById('convertBtn');
  const clearBtn = document.getElementById('clearBtn');
  const fileListEl = document.getElementById('fileList');
  const emptyMsg = document.getElementById('emptyMsg');
  const resultsEl = document.getElementById('results');
  const resultListEl = document.getElementById('resultList');
  const downloadAllBtn = document.getElementById('downloadAllBtn');

  /* ---------- helpers ---------- */
  function extOf(name) {
    const m = name.match(/\.([^.]+)$/);
    return m ? m[1].toLowerCase() : '';
  }

  function kindOf(file) {
    const e = extOf(file.name);
    if (DOC_EXTS.includes(e)) return 'document';
    if (IMG_EXTS.includes(e)) return 'image';
    return 'unknown';
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function iconFor(kind) {
    if (kind === 'document') return '▤';
    if (kind === 'image') return '▧';
    return '□';
  }

  /* ---------- file management ---------- */
  function addFiles(fileList) {
    for (const file of fileList) {
      files.push({
        file,
        kind: kindOf(file),
        status: 'pending',
        error: null,
      });
    }
    renderFiles();
    updateFormatOptions();
    updateControls();
  }

  function removeFile(index) {
    files.splice(index, 1);
    renderFiles();
    updateFormatOptions();
    updateControls();
  }

  function clearAll() {
    files = [];
    results = [];
    renderFiles();
    renderResults();
    updateFormatOptions();
    updateControls();
  }

  /* ---------- render files ---------- */
  function renderFiles() {
    if (files.length === 0) {
      emptyMsg.hidden = false;
      fileListEl.innerHTML = '';
      fileListEl.appendChild(emptyMsg);
      return;
    }
    emptyMsg.hidden = true;
    fileListEl.innerHTML = files.map((f, i) => {
      const ext = extOf(f.file.name);
      const statusClass =
        f.status === 'done' ? 'file-row__status--done'
        : f.status === 'error' ? 'file-row__status--error'
        : '';
      const statusText =
        f.status === 'pending' ? 'ready'
        : f.status === 'converting' ? 'converting…'
        : f.status === 'done' ? 'done'
        : 'error';
      return `
        <div class="file-row" data-index="${i}">
          <span class="file-row__icon">${iconFor(f.kind)}</span>
          <div class="file-row__info">
            <span class="file-row__name" title="${f.file.name}">${f.file.name}</span>
            <span class="file-row__meta">${f.kind} · ${ext || '?'} · ${formatBytes(f.file.size)}</span>
          </div>
          <span class="file-row__status ${statusClass}">${statusText}</span>
          <button class="file-row__remove" type="button" data-remove="${i}" aria-label="Remove ${f.file.name}">✕</button>
        </div>
      `;
    }).join('');

    fileListEl.querySelectorAll('[data-remove]').forEach(btn => {
      btn.addEventListener('click', () => removeFile(Number(btn.dataset.remove)));
    });
  }

  /* ---------- format options ---------- */
  function updateFormatOptions() {
    const kinds = new Set(files.map(f => f.kind).filter(k => k !== 'unknown'));

    let options = [];
    if (kinds.has('document')) options = options.concat(DOC_TARGETS.map(t => ({ value: t, label: t.toUpperCase() })));
    if (kinds.has('image')) options = options.concat(IMG_TARGETS.map(t => ({ value: t, label: t.toUpperCase() })));

    const seen = new Set();
    options = options.filter(o => {
      if (seen.has(o.value)) return false;
      seen.add(o.value);
      return true;
    });

    if (options.length === 0) {
      targetSelect.innerHTML = '<option value="">— select files first —</option>';
      targetSelect.disabled = true;
      return;
    }

    const current = targetSelect.value;
    targetSelect.disabled = false;
    targetSelect.innerHTML = options.map(o =>
      `<option value="${o.value}">${o.label}</option>`
    ).join('');

    if (options.some(o => o.value === current)) {
      targetSelect.value = current;
    }
  }

  /* ---------- controls state ---------- */
  function updateControls() {
    const hasFiles = files.length > 0;
    const hasTarget = targetSelect.value !== '';
    convertBtn.disabled = !hasFiles || !hasTarget || files.some(f => f.status === 'converting');
    downloadAllBtn.disabled = results.length === 0;
  }

  /* ---------- compression ---------- */
  async function compressOOXML(blob) {
    try {
      const fflate = await loadFflate();
      const buf = new Uint8Array(await blob.arrayBuffer());
      const files = fflate.unzipSync(buf);
      const compressed = fflate.zipSync(files, { level: 9 });
      return new Blob([compressed], { type: blob.type });
    } catch (err) {
      console.warn('OOXML compression failed:', err);
      return blob;
    }
  }

  async function compressPDF(blob) {
    try {
      const PDFDocument = await loadPdfLib();
      const buf = await blob.arrayBuffer();
      const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const saved = await pdfDoc.save({ useObjectStreams: true });
      return new Blob([saved], { type: 'application/pdf' });
    } catch (err) {
      console.warn('PDF compression failed:', err);
      return blob;
    }
  }

  async function compressPNG(blob) {
    try {
      const Jimp = await loadJimp();
      const image = await Jimp.fromBuffer(await blob.arrayBuffer());
      const buf = await image.getBuffer('image/png', {
        deflateLevel: 9,
        deflateStrategy: 3,
      });
      return new Blob([buf], { type: 'image/png' });
    } catch (err) {
      console.warn('PNG compression failed:', err);
      return blob;
    }
  }

  async function compressBlob(blob, target) {
    switch (target) {
      case 'docx':
      case 'xlsx':
      case 'pptx':
        return compressOOXML(blob);
      case 'pdf':
        return compressPDF(blob);
      case 'png':
        return compressPNG(blob);
      default:
        // No reliable lossless codec available in the browser for this format.
        return blob;
    }
  }

  /* ---------- conversion ---------- */
  async function convertDocument(file, target) {
    const Ream = await loadReam();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = Ream.parse(bytes);
    const out = await doc.convert(target);
    return new Blob([out], { type: DOC_MIME[target] || 'application/octet-stream' });
  }

  async function convertImage(file, target) {
    const Jimp = await loadJimp();
    const image = await Jimp.fromBuffer(await file.arrayBuffer());
    const mime = IMG_MIME[target];
    const buffer = await image.getBuffer(mime);
    return new Blob([buffer], { type: mime });
  }

  async function convertFile(entry, target) {
    if (entry.kind === 'document') return convertDocument(entry.file, target);
    if (entry.kind === 'image') return convertImage(entry.file, target);
    throw new Error('Unsupported file type');
  }

  async function convertAll() {
    const target = targetSelect.value;
    if (!target) return;

    results = [];
    renderResults();

    const shouldCompress = compressAfter.checked;

    for (let i = 0; i < files.length; i++) {
      const entry = files[i];

      if (entry.kind === 'unknown') {
        entry.status = 'error';
        entry.error = 'Unsupported file type';
        renderFiles();
        continue;
      }

      const validTargets = entry.kind === 'document' ? DOC_TARGETS : IMG_TARGETS;
      if (!validTargets.includes(target)) {
        entry.status = 'error';
        entry.error = `Cannot convert ${entry.kind} to ${target}`;
        renderFiles();
        continue;
      }

      entry.status = 'converting';
      renderFiles();
      updateControls();

      try {
        let blob = await convertFile(entry, target);
        const baseName = entry.file.name.replace(/\.[^.]+$/, '');
        const outName = `${baseName}.${target}`;

        if (shouldCompress) {
          blob = await compressBlob(blob, target);
        }

        results.push({ name: outName, blob, size: blob.size });
        entry.status = 'done';
        entry.error = null;
      } catch (err) {
        console.error(err);
        entry.status = 'error';
        entry.error = err && err.message ? err.message : 'Conversion failed';
      }

      renderFiles();
      renderResults();
      updateControls();
    }
  }

  /* ---------- render results ---------- */
  function renderResults() {
    if (results.length === 0) {
      resultsEl.hidden = true;
      resultListEl.innerHTML = '';
      return;
    }
    resultsEl.hidden = false;
    resultListEl.innerHTML = results.map((r, i) => `
      <div class="result-row">
        <span class="result-row__name" title="${r.name}">${r.name}</span>
        <span class="result-row__size">${formatBytes(r.size)}</span>
        <button class="result-row__dl" type="button" data-dl="${i}">Download</button>
      </div>
    `).join('');

    resultListEl.querySelectorAll('[data-dl]').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = results[Number(btn.dataset.dl)];
        downloadBlob(r.blob, r.name);
      });
    });

    updateControls();
  }

  /* ---------- download ---------- */
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function downloadAll() {
    if (results.length === 0) return;

    try {
      const downloadZip = await loadClientZip();
      const entries = results.map(r => ({ name: r.name, input: r.blob }));
      const zipBlob = await downloadZip(entries).blob();
      downloadBlob(zipBlob, `converted-${Date.now()}.zip`);
    } catch (err) {
      console.error(err);
      for (const r of results) downloadBlob(r.blob, r.name);
    }
  }

  /* ---------- events ---------- */
  browseBtn.addEventListener('click', e => {
    e.stopPropagation();
    fileInput.click();
  });

  dropEl.addEventListener('click', e => {
    if (e.target.closest('.convert__browse')) return;
    fileInput.click();
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) addFiles(fileInput.files);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach(ev => {
    dropEl.addEventListener(ev, e => {
      e.preventDefault();
      e.stopPropagation();
      dropEl.classList.add('is-drag');
    });
  });

  ['dragleave', 'drop'].forEach(ev => {
    dropEl.addEventListener(ev, e => {
      e.preventDefault();
      e.stopPropagation();
      dropEl.classList.remove('is-drag');
    });
  });

  dropEl.addEventListener('drop', e => {
    const dropped = e.dataTransfer.files;
    if (dropped.length) addFiles(dropped);
  });

  targetSelect.addEventListener('change', updateControls);

  convertBtn.addEventListener('click', convertAll);
  clearBtn.addEventListener('click', clearAll);
  downloadAllBtn.addEventListener('click', downloadAll);

  /* ---------- init ---------- */
  updateFormatOptions();
  updateControls();
})();