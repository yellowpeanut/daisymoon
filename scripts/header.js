/* ==========================================
   header.js — <site-header> web component
   ========================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'daisymoon.accent';
  const DEFAULT_ACCENT = '#D7746A';
  const HEADER_H = '48px';

  const template = document.createElement('template');
  template.innerHTML = `
    <style>
      :host {
        display: block;
        position: sticky;
        top: 0;
        z-index: 100;
        height: ${HEADER_H};
        background: var(--bg, #151515);
        border-bottom: 1px solid var(--fg, #d0d0d0);
        font-family: var(--font, monospace);
      }
      .wrap {
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 0 16px;
      }
      .brand {
        font-size: 16px;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: var(--accent, #D7746A);
        text-decoration: none;
        transition: color 0.15s ease;
      }
      .brand:hover,
      .brand:focus-visible {
        color: var(--fg, #d0d0d0);
        outline: none;
      }
      .controls {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .color {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        padding: 2px;
        border: 1px solid var(--fg, #d0d0d0);
        border-radius: 6px;
        cursor: pointer;
        transition: border-color 0.15s ease;
        box-sizing: border-box;
      }
      .color:hover,
      .color:focus-within {
        border-color: var(--accent, #D7746A);
      }
      .color input[type="color"] {
        appearance: none;
        -webkit-appearance: none;
        width: 100%;
        height: 100%;
        border: none;
        background: none;
        padding: 0;
        cursor: pointer;
      }
      .color input[type="color"]::-webkit-color-swatch-wrapper {
        padding: 0;
      }
      .color input[type="color"]::-webkit-color-swatch {
        border: none;
        border-radius: 4px;
      }
      .color input[type="color"]::-moz-color-swatch {
        border: none;
        border-radius: 4px;
      }
      .reset {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        padding: 0;
        background: var(--bg, #151515);
        color: var(--fg, #d0d0d0);
        border: 1px solid var(--fg, #d0d0d0);
        border-radius: 6px;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
        box-sizing: border-box;
      }
      .reset:hover:not(:disabled),
      .reset:focus-visible:not(:disabled) {
        border-color: var(--accent, #D7746A);
        color: var(--accent, #D7746A);
        outline: none;
      }
      .reset:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
    </style>
    <div class="wrap">
      <a class="brand" href="index.html">daisymoon</a>
      <div class="controls">
        <label class="color" title="Change accent colour">
          <input type="color" aria-label="Accent colour">
        </label>
        <button class="reset" type="button" title="Reset accent colour" aria-label="Reset accent colour" disabled>↺</button>
      </div>
    </div>
  `;

  const FIX_STYLE = `
    :root { --header-h: ${HEADER_H}; }
    .page, .wip, .colors-page {
      min-height: calc(100dvh - var(--header-h)) !important;
    }
  `;

  function normalize(hex) {
    let s = String(hex).trim().replace(/^#/, '');
    if (s.length === 3) s = s.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return '#' + s.toLowerCase();
  }

  class SiteHeader extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;

      const root = this.attachShadow({ mode: 'open' });
      root.appendChild(template.content.cloneNode(true));

      // Brand link: from /pages/* go up one level, otherwise index.html
      const brand = root.querySelector('.brand');
      if (/\/pages\//.test(location.pathname)) {
        brand.href = '../index.html';
      }

      // Inject a tiny light-DOM style so vertically-centered pages
      // still center inside the space below the sticky header.
      if (!document.getElementById('site-header-fix')) {
        const style = document.createElement('style');
        style.id = 'site-header-fix';
        style.textContent = FIX_STYLE;
        document.head.appendChild(style);
      }

      const picker = root.querySelector('input[type="color"]');
      const reset = root.querySelector('.reset');

      const getStored = () => {
        try { return normalize(localStorage.getItem(STORAGE_KEY)); }
        catch { return null; }
      };
      const save = hex => { try { localStorage.setItem(STORAGE_KEY, hex); } catch {} };
      const clearStored = () => { try { localStorage.removeItem(STORAGE_KEY); } catch {} };

      const currentCssAccent = () => {
        const v = getComputedStyle(document.documentElement)
          .getPropertyValue('--accent').trim();
        return normalize(v) || DEFAULT_ACCENT;
      };

      const syncReset = () => {
        reset.disabled = !getStored();
      };

      const applyAccent = hex => {
        document.documentElement.style.setProperty('--accent', hex);
        picker.value = hex;
        syncReset();
      };

      const saved = getStored();
      if (saved) {
        applyAccent(saved);
      } else {
        picker.value = currentCssAccent();
        syncReset();
      }

      picker.addEventListener('input', () => {
        const hex = normalize(picker.value);
        if (!hex) return;
        document.documentElement.style.setProperty('--accent', hex);
        save(hex);
        syncReset();
      });

      reset.addEventListener('click', () => {
        clearStored();
        document.documentElement.style.removeProperty('--accent');
        picker.value = currentCssAccent();
        syncReset();
      });
    }
  }

  if (!customElements.get('site-header')) {
    customElements.define('site-header', SiteHeader);
  }
})();