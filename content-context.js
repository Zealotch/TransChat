// content-context.js - TransChat v2.3.4 Selection / Context Menu Translation Popover (Shadow DOM, Anti-Flicker)
(() => {
  'use strict';

  if (window.__transchat_context_injected) return;
  window.__transchat_context_injected = true;

  const TARGET_LANG_LIST = [
    { code: 'en', name: 'English' },
    { code: 'id', name: 'Indonesian' },
    { code: 'ja', name: 'Japanese' },
    { code: 'ko', name: 'Korean' },
    { code: 'zh-CN', name: 'Chinese (Simplified)' },
    { code: 'zh-TW', name: 'Chinese (Traditional)' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'ru', name: 'Russian' },
    { code: 'th', name: 'Thai' },
    { code: 'vi', name: 'Vietnamese' },
    { code: 'pt', name: 'Portuguese' },
    { code: 'ar', name: 'Arabic' }
  ];

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVG_SHAPES = {
    arrowRight: [
      { tag: 'path', d: 'M5 12h14' },
      { tag: 'path', d: 'm12 5 7 7-7 7' }
    ],
    chevronDown: [
      { tag: 'polyline', points: '6 9 12 15 18 9' }
    ],
    pin: [
      { tag: 'path', d: 'M12 17v5' },
      { tag: 'path', d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' }
    ],
    x: [
      { tag: 'line', x1: '18', y1: '6', x2: '6', y2: '18' },
      { tag: 'line', x1: '6', y1: '6', x2: '18', y2: '18' }
    ],
    sparkles: [
      { tag: 'path', d: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z' }
    ],
    copy: [
      { tag: 'rect', x: '9', y: '9', width: '13', height: '13', rx: '2' },
      { tag: 'path', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }
    ],
    check: [
      { tag: 'polyline', points: '20 6 9 17 4 12' }
    ],
    refresh: [
      { tag: 'path', d: 'M21 12a9 9 0 1 1-2.64-6.36' },
      { tag: 'polyline', points: '21 3 21 9 15 9' }
    ],
    bookOpen: [
      { tag: 'path', d: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z' },
      { tag: 'path', d: 'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z' }
    ]
  };

  function createSvgEl(name, size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const def of SVG_SHAPES[name] || []) {
      const { tag, ...attrs } = def;
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function setBtnIconLabel(btn, iconName, iconSize, text, useSpinner = false) {
    btn.replaceChildren();
    if (useSpinner) {
      const sp = document.createElement('span');
      sp.className = 'tc-spin';
      btn.appendChild(sp);
    } else if (iconName) {
      btn.appendChild(createSvgEl(iconName, iconSize));
    }
    const labelSpan = document.createElement('span');
    labelSpan.textContent = text;
    btn.appendChild(labelSpan);
  }

  function normalizeGlossaryKey(str) {
    return String(str || '').trim().normalize('NFC').toLowerCase();
  }

  // Live synced user preferences
  let prefs = {
    textColor: '#38bdf8',
    fontSize: '13',
    uiLanguage: 'auto',
    targetLang: 'en',
    sourceLang: 'auto',
    displayContent: 'both',
    romajiMode: 'ja',
    customGlossary: {},
    hasGeminiKey: false
  };

  let lastContextPos = { x: Math.round(window.innerWidth / 2), y: 120 };
  document.addEventListener('contextmenu', (e) => {
    lastContextPos = { x: e.clientX, y: e.clientY };
  }, true);

  function t(key, params = null) {
    const i18n = globalThis.TransChatI18n;
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(key, prefs.uiLanguage || 'auto', params);
    }
    return key;
  }

  function formatErrorText(res) {
    if (!res) return t('ctxTranslateFailed');
    switch (res.errorCode) {
      case 'NO_API_KEY':
        return t('ctxAiNeedKey');
      case 'INVALID_KEY':
        return t('errInvalidKey');
      case 'COOLDOWN':
        return res.retryAfterSec ? t('errCooldownSec', { sec: res.retryAfterSec }) : t('errCooldown');
      case 'RATE_LIMITED':
        return res.retryAfterSec ? t('errRateLimitSec', { sec: res.retryAfterSec }) : t('errRateLimit');
      case 'TIMEOUT':
        return t('errTimeout');
      case 'NETWORK_ERROR':
        return t('errNetworkError');
      default:
        return t('ctxTranslateFailed');
    }
  }

  function needsRomajiForText(text) {
    if (prefs.displayContent === 'trans_only') return false;
    const mode = prefs.romajiMode || 'ja';
    if (mode === 'off') return false;
    if (mode === 'all') return true;
    return /[\u3040-\u30FF\u4E00-\u9FFF]/.test(text);
  }

  function getActiveVideoId() {
    try {
      if (!location.hostname.includes('youtube.com')) return '';
      const v = new URLSearchParams(location.search).get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    } catch {}
    return '';
  }

  function isGlossaryEligible(orig, translated) {
    const clean = String(orig || '').trim();
    const tl = String(translated || '').trim();
    if (!clean || !tl) return false;
    if (clean.toLowerCase() === tl.toLowerCase()) return false;
    if (clean.length < 2 || clean.length > 30) return false;
    if (/[\r\n]/.test(clean)) return false;
    return true;
  }

  function isTermSavedInGlossary(orig) {
    const norm = normalizeGlossaryKey(orig);
    if (!norm || !prefs.customGlossary || typeof prefs.customGlossary !== 'object') return false;
    for (const k of Object.keys(prefs.customGlossary)) {
      if (normalizeGlossaryKey(k) === norm) return true;
    }
    return false;
  }

  async function loadPrefs() {
    try {
      const data = await chrome.storage.local.get([
        'textColor',
        'accentColor',
        'fontSize',
        'uiLanguage',
        'targetLang',
        'sourceLang',
        'displayContent',
        'romajiMode',
        'customGlossary',
        'geminiApiKey'
      ]);
      const rawColor = data.textColor || data.accentColor || '#38bdf8';
      prefs.textColor = /^#[0-9a-fA-F]{6}$/.test(String(rawColor).trim()) ? String(rawColor).trim() : '#38bdf8';
      prefs.fontSize = String(data.fontSize || '13');
      prefs.uiLanguage = data.uiLanguage || 'auto';
      prefs.targetLang = data.targetLang || 'en';
      prefs.sourceLang = data.sourceLang || 'auto';
      prefs.displayContent = data.displayContent || 'both';
      prefs.romajiMode = data.romajiMode !== undefined
        ? data.romajiMode
        : (prefs.displayContent === 'trans_only' ? 'off' : 'ja');
      prefs.customGlossary = (data.customGlossary && typeof data.customGlossary === 'object') ? data.customGlossary : {};
      prefs.hasGeminiKey = Boolean(typeof data.geminiApiKey === 'string' && data.geminiApiKey.trim().length > 0);
      applyHostThemeVars();
    } catch {}
  }

  // Shadow DOM Host & Persistent Card References
  let tooltipHost = null;
  let shadowRoot = null;
  let shellRefs = null;
  let cardReqSeq = 0;
  let copyResetTimer = null;

  let cardState = {
    open: false,
    pinned: false,
    loading: false,
    aiLoading: false,
    originalText: '',
    sourceLang: 'auto',
    sessionTargetLang: 'en',
    detectedLang: 'AUTO',
    translation: '',
    romaji: '',
    engine: 'gtx',
    errorText: '',
    inlineNotice: '',
    videoId: '',
    accordionOpen: false,
    langMenuOpen: false,
    glossaryEditorOpen: false,
    anchorRect: null,
    pos: null // { left, top }
  };

  const SHADOW_STYLES = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    @keyframes tcPopIn {
      from { opacity: 0; transform: translateY(4px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes tcShimmer {
      0% { background-position: -240px 0; }
      100% { background-position: 240px 0; }
    }
    @keyframes tcSpin {
      to { transform: rotate(360deg); }
    }
    .tc-card {
      position: fixed;
      min-width: 300px;
      max-width: 400px;
      width: 356px;
      background: #13161f;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.58);
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.45;
      pointer-events: auto;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      overflow: visible;
      animation: tcPopIn 140ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .tc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px 8px 11px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      cursor: grab;
      user-select: none;
    }
    .tc-header.is-dragging {
      cursor: grabbing;
    }
    .tc-hdr-left {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      position: relative;
    }
    .tc-lang-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 4px 0 8px;
      border-radius: 7px;
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 16%, transparent);
      border: 1px solid color-mix(in srgb, var(--tc-accent, #38bdf8) 32%, transparent);
      color: var(--tc-accent, #38bdf8);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .tc-lang-arrow {
      display: inline-flex;
      align-items: center;
      opacity: 0.75;
    }
    .tc-target-trigger {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 5px;
      border: none;
      border-radius: 5px;
      background: transparent;
      color: inherit;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.03em;
      cursor: pointer;
      transition: background 130ms ease;
    }
    .tc-target-trigger:hover {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 22%, transparent);
    }
    .tc-engine-tag {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 6px;
      border-radius: 5px;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.03em;
      background: rgba(255, 255, 255, 0.05);
      color: #64748b;
    }
    .tc-engine-tag.is-ai {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 14%, transparent);
      color: var(--tc-accent, #38bdf8);
    }
    .tc-hdr-right {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .tc-icon-btn {
      width: 26px;
      height: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: #94a3b8;
      cursor: pointer;
      transition: background 130ms ease, color 130ms ease;
      padding: 0;
    }
    .tc-icon-btn:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #f1f5f9;
    }
    .tc-icon-btn.tc-pinned {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 18%, transparent);
      color: var(--tc-accent, #38bdf8);
    }
    .tc-lang-menu {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      width: 224px;
      max-height: 210px;
      overflow-y: auto;
      padding: 5px;
      background: #13161f;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 10px;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.65);
      z-index: 20;
      display: none;
      flex-direction: column;
      gap: 2px;
    }
    .tc-lang-menu.is-open {
      display: flex;
    }
    .tc-lang-opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      padding: 6px 8px;
      border: 1px solid transparent;
      border-radius: 7px;
      background: transparent;
      color: #e2e8f0;
      font-family: inherit;
      font-size: 12px;
      text-align: left;
      cursor: pointer;
      transition: background 120ms ease, color 120ms ease;
    }
    .tc-lang-opt:hover {
      background: rgba(255, 255, 255, 0.07);
      color: #ffffff;
    }
    .tc-lang-opt.active {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 16%, transparent);
      border-color: color-mix(in srgb, var(--tc-accent, #38bdf8) 32%, transparent);
      color: var(--tc-accent, #38bdf8);
      font-weight: 600;
    }
    .tc-lang-opt-right {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }
    .tc-lang-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      font-weight: 600;
      color: #64748b;
    }
    .tc-lang-opt.active .tc-lang-code {
      color: var(--tc-accent, #38bdf8);
    }
    .tc-lang-check {
      display: none;
      align-items: center;
    }
    .tc-lang-opt.active .tc-lang-check {
      display: inline-flex;
    }

    /* Slim Scrollbar (zero Windows arrows) */
    .tc-body-scroll::-webkit-scrollbar,
    .tc-lang-menu::-webkit-scrollbar {
      width: 5px;
      height: 5px;
    }
    .tc-body-scroll::-webkit-scrollbar-track,
    .tc-lang-menu::-webkit-scrollbar-track {
      background: transparent;
    }
    .tc-body-scroll::-webkit-scrollbar-thumb,
    .tc-lang-menu::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.18);
      border-radius: 99px;
    }
    .tc-body-scroll::-webkit-scrollbar-thumb:hover,
    .tc-lang-menu::-webkit-scrollbar-thumb:hover {
      background: rgba(255, 255, 255, 0.3);
    }
    .tc-body-scroll::-webkit-scrollbar-button,
    .tc-lang-menu::-webkit-scrollbar-button {
      display: none;
      width: 0;
      height: 0;
    }
    @supports (-moz-appearance: none) {
      .tc-body-scroll,
      .tc-lang-menu {
        scrollbar-width: thin;
        scrollbar-color: rgba(148, 163, 184, 0.32) transparent;
      }
    }

    /* Content Zone */
    .tc-body {
      padding: 11px 13px 10px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .tc-body-scroll {
      max-height: 240px;
      overflow-y: auto;
      padding-right: 3px;
    }
    .tc-translation {
      color: #f8fafc;
      font-size: var(--tc-font-size, 13.5px);
      line-height: 1.55;
      font-weight: 450;
      border-left: 2px solid var(--tc-accent, #38bdf8);
      padding-left: 10px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .tc-loading-wrap {
      display: flex;
      flex-direction: column;
      gap: 7px;
      padding: 2px 0;
    }
    .tc-skel {
      height: 11px;
      border-radius: 5px;
      background: linear-gradient(90deg, rgba(255,255,255,0.05) 25%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0.05) 75%);
      background-size: 480px 100%;
      animation: tcShimmer 1.2s infinite linear;
    }
    .tc-skel.w85 { width: 85%; }
    .tc-skel.w60 { width: 60%; }
    .tc-loading-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: #94a3b8;
    }
    .tc-spin {
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 1.75px solid color-mix(in srgb, var(--tc-accent, #38bdf8) 30%, transparent);
      border-top-color: var(--tc-accent, #38bdf8);
      border-radius: 50%;
      animation: tcSpin 0.65s linear infinite;
      flex-shrink: 0;
    }
    .tc-error-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.3);
      color: #fca5a5;
      font-size: 12px;
    }
    .tc-retry-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 8px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .tc-retry-btn:hover {
      background: rgba(255, 255, 255, 0.15);
    }
    .tc-inline-notice {
      font-size: 11px;
      color: #fbbf24;
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.28);
      border-radius: 7px;
      padding: 5px 8px;
    }

    /* Smooth CSS Grid Accordion (Zero DOM re-render, zero flicker) */
    .tc-acc-wrap {
      border-top: 1px solid rgba(255, 255, 255, 0.07);
      padding-top: 6px;
    }
    .tc-acc-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 2px 0;
      border: none;
      background: transparent;
      color: #94a3b8;
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: color 140ms ease;
    }
    .tc-acc-btn:hover,
    .tc-acc-wrap.tc-open .tc-acc-btn {
      color: #cbd5e1;
    }
    .tc-acc-chev {
      display: inline-flex;
      transition: transform 160ms ease;
    }
    .tc-acc-wrap.tc-open .tc-acc-chev {
      transform: rotate(180deg);
    }
    .tc-acc-panel {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      transition: grid-template-rows 160ms ease, opacity 160ms ease;
    }
    .tc-acc-wrap.tc-open .tc-acc-panel {
      grid-template-rows: 1fr;
      opacity: 1;
    }
    .tc-acc-panel-inner {
      overflow: hidden;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .tc-acc-content-pad {
      padding-top: 6px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .tc-orig-text {
      color: #94a3b8;
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .tc-reading-text {
      color: #cbd5e1;
      font-size: 11.5px;
      font-style: italic;
      line-height: 1.4;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    /* Mini Glossary Editor Row */
    .tc-glossary-bar {
      display: none;
      align-items: center;
      gap: 5px;
      padding: 7px 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.025);
    }
    .tc-glossary-bar.is-open {
      display: flex;
    }
    .tc-glossary-input {
      flex: 1;
      min-width: 0;
      height: 27px;
      padding: 0 8px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: #1c202b;
      color: #f1f5f9;
      font-family: inherit;
      font-size: 11.5px;
      outline: none;
    }
    .tc-glossary-input:focus {
      border-color: color-mix(in srgb, var(--tc-accent, #38bdf8) 60%, transparent);
    }
    .tc-glossary-input::placeholder {
      color: #64748b;
    }
    .tc-mini-btn {
      width: 27px;
      height: 27px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(255, 255, 255, 0.06);
      color: #cbd5e1;
      cursor: pointer;
      flex-shrink: 0;
      padding: 0;
    }
    .tc-mini-btn.save {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 18%, transparent);
      border-color: color-mix(in srgb, var(--tc-accent, #38bdf8) 40%, transparent);
      color: var(--tc-accent, #38bdf8);
    }
    .tc-mini-btn:hover {
      filter: brightness(1.15);
    }

    /* Footer Zone (Max 3 Actions) */
    .tc-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.015);
      border-radius: 0 0 12px 12px;
    }
    .tc-footer-left {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .tc-act-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 26px;
      padding: 0 9px;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.09);
      background: rgba(255, 255, 255, 0.05);
      color: #cbd5e1;
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: background 130ms ease, border-color 130ms ease, color 130ms ease;
    }
    .tc-act-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.11);
      color: #ffffff;
    }
    .tc-act-btn:disabled {
      opacity: 0.6;
      cursor: default;
    }
    .tc-act-btn.ai-upgrade {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 15%, transparent);
      border-color: color-mix(in srgb, var(--tc-accent, #38bdf8) 34%, transparent);
      color: var(--tc-accent, #38bdf8);
      font-weight: 600;
    }
    .tc-act-btn.ai-upgrade:hover:not(:disabled) {
      background: color-mix(in srgb, var(--tc-accent, #38bdf8) 24%, transparent);
      border-color: var(--tc-accent, #38bdf8);
    }
    .tc-act-btn.is-saved,
    .tc-act-btn.is-copied {
      background: rgba(34, 197, 94, 0.14);
      border-color: rgba(34, 197, 94, 0.34);
      color: #4ade80;
    }
    .tc-act-btn.copy-ghost {
      border-color: transparent;
      background: rgba(255, 255, 255, 0.06);
    }
    .tc-hidden {
      display: none !important;
    }
  `;

  function ensureHost() {
    if (!tooltipHost || !document.documentElement.contains(tooltipHost)) {
      tooltipHost = document.createElement('div');
      tooltipHost.id = 'transchat-context-host';
      tooltipHost.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
      (document.body || document.documentElement).appendChild(tooltipHost);
      shadowRoot = tooltipHost.attachShadow({ mode: 'open' });
      shellRefs = null;
      applyHostThemeVars();
    }
  }

  function applyHostThemeVars() {
    if (!tooltipHost) return;
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(prefs.textColor || '')) ? prefs.textColor : '#38bdf8';
    const fontPx = Math.min(18, Math.max(11, Number(prefs.fontSize) || 13));
    tooltipHost.style.setProperty('--tc-accent', accent);
    tooltipHost.style.setProperty('--tc-font-size', `${fontPx + 0.5}px`);
  }

  function captureSelectionAnchorRect() {
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0)) {
          return {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height
          };
        }
      }
    } catch {}
    return {
      left: lastContextPos.x,
      top: lastContextPos.y,
      right: lastContextPos.x,
      bottom: lastContextPos.y,
      width: 0,
      height: 0
    };
  }

  function positionCardInitial() {
    if (!shellRefs?.card) return;
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.max(300, Math.min(400, shellRefs.card.offsetWidth || 356));
    const cardH = Math.max(110, shellRefs.card.offsetHeight || 180);

    let left;
    let top;
    if (cardState.pos) {
      left = Math.max(margin, Math.min(cardState.pos.left, vw - cardW - margin));
      top = Math.max(margin, Math.min(cardState.pos.top, vh - cardH - margin));
    } else {
      const r = cardState.anchorRect || captureSelectionAnchorRect();
      left = Math.max(margin, Math.min(r.left + (r.width / 2) - (cardW / 2), vw - cardW - margin));
      top = r.bottom + 8;
      if (top + cardH + margin > vh) {
        const flipped = r.top - cardH - 8;
        top = flipped >= margin ? flipped : Math.max(margin, vh - cardH - margin);
      }
    }
    shellRefs.card.style.left = `${Math.round(left)}px`;
    shellRefs.card.style.top = `${Math.round(top)}px`;
  }

  function clampViewportSoft() {
    if (!shellRefs?.card) return;
    const margin = 12;
    const rect = shellRefs.card.getBoundingClientRect();
    const vh = window.innerHeight;
    if (rect.bottom > vh - margin) {
      const nextTop = Math.max(margin, Math.round(vh - margin - rect.height));
      shellRefs.card.style.top = `${nextTop}px`;
      if (cardState.pos) cardState.pos.top = nextTop;
    }
  }

  function bindDragHandlers(headerEl, cardEl) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    headerEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button, .tc-lang-menu')) return;
      dragging = true;
      headerEl.classList.add('is-dragging');
      startX = e.clientX;
      startY = e.clientY;
      const rect = cardEl.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      try { headerEl.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
    });

    headerEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const margin = 12;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cardW = cardEl.offsetWidth || 356;
      const cardH = cardEl.offsetHeight || 180;
      const nextLeft = Math.max(margin, Math.min(startLeft + (e.clientX - startX), vw - cardW - margin));
      const nextTop = Math.max(margin, Math.min(startTop + (e.clientY - startY), vh - cardH - margin));
      cardState.pos = { left: Math.round(nextLeft), top: Math.round(nextTop) };
      cardEl.style.left = `${cardState.pos.left}px`;
      cardEl.style.top = `${cardState.pos.top}px`;
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      headerEl.classList.remove('is-dragging');
      try { headerEl.releasePointerCapture(e.pointerId); } catch {}
    };
    headerEl.addEventListener('pointerup', endDrag);
    headerEl.addEventListener('pointercancel', endDrag);
  }

  async function saveGlossaryDraft() {
    if (!shellRefs) return;
    const key = String(shellRefs.glossTerm.value || '').trim().normalize('NFC');
    const val = String(shellRefs.glossMeaning.value || '').trim();
    if (!key || !val) return;
    try {
      const data = await chrome.storage.local.get(['customGlossary']);
      const existing = (data.customGlossary && typeof data.customGlossary === 'object') ? data.customGlossary : {};
      const targetNorm = normalizeGlossaryKey(key);
      const next = { [key]: val };
      for (const [k, v] of Object.entries(existing)) {
        if (normalizeGlossaryKey(k) !== targetNorm) next[k] = v;
      }
      await chrome.storage.local.set({ customGlossary: next });
      prefs.customGlossary = next;
      cardState.glossaryEditorOpen = false;
      syncGlossaryEditorUI();
      syncFooterUI();
    } catch {}
  }

  // Mount persistent Shadow DOM shell ONCE per popover open (single entrance animation, zero flicker)
  function ensureCardShell() {
    ensureHost();
    if (shellRefs && shellRefs.card && shadowRoot.contains(shellRefs.card)) {
      return shellRefs;
    }

    shadowRoot.replaceChildren();

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_STYLES;
    shadowRoot.appendChild(styleEl);

    const card = document.createElement('div');
    card.className = 'tc-card';
    card.id = 'tcCard';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'TransChat');

    // Header
    const header = document.createElement('div');
    header.className = 'tc-header';
    header.id = 'tcHeader';

    const hdrLeft = document.createElement('div');
    hdrLeft.className = 'tc-hdr-left';

    const langPill = document.createElement('div');
    langPill.className = 'tc-lang-pill';

    const srcCode = document.createElement('span');
    srcCode.id = 'tcSrcCode';
    srcCode.textContent = 'AUTO';

    const langArrow = document.createElement('span');
    langArrow.className = 'tc-lang-arrow';
    langArrow.appendChild(createSvgEl('arrowRight', 11));

    const targetTrigger = document.createElement('button');
    targetTrigger.type = 'button';
    targetTrigger.className = 'tc-target-trigger';
    targetTrigger.id = 'tcTargetTrigger';
    targetTrigger.setAttribute('aria-haspopup', 'listbox');
    targetTrigger.setAttribute('aria-expanded', 'false');

    const tgtCode = document.createElement('span');
    tgtCode.id = 'tcTgtCode';
    tgtCode.textContent = 'EN';
    targetTrigger.append(tgtCode, createSvgEl('chevronDown', 11));

    langPill.append(srcCode, langArrow, targetTrigger);

    const engineTag = document.createElement('span');
    engineTag.className = 'tc-engine-tag';
    engineTag.id = 'tcEngineTag';

    const langMenu = document.createElement('div');
    langMenu.className = 'tc-lang-menu';
    langMenu.id = 'tcLangMenu';
    langMenu.setAttribute('role', 'listbox');

    for (const l of TARGET_LANG_LIST) {
      const optBtn = document.createElement('button');
      optBtn.type = 'button';
      optBtn.className = 'tc-lang-opt';
      optBtn.setAttribute('data-lang', l.code);
      optBtn.setAttribute('role', 'option');
      optBtn.setAttribute('aria-selected', 'false');

      const nameSpan = document.createElement('span');
      nameSpan.textContent = l.name;

      const rightSpan = document.createElement('span');
      rightSpan.className = 'tc-lang-opt-right';

      const codeSpan = document.createElement('span');
      codeSpan.className = 'tc-lang-code';
      codeSpan.textContent = l.code.toUpperCase();

      const checkSpan = document.createElement('span');
      checkSpan.className = 'tc-lang-check';
      checkSpan.appendChild(createSvgEl('check', 13));

      rightSpan.append(codeSpan, checkSpan);
      optBtn.append(nameSpan, rightSpan);
      langMenu.appendChild(optBtn);
    }

    hdrLeft.append(langPill, engineTag, langMenu);

    const hdrRight = document.createElement('div');
    hdrRight.className = 'tc-hdr-right';

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'tc-icon-btn';
    pinBtn.id = 'tcPinBtn';
    pinBtn.setAttribute('aria-pressed', 'false');
    pinBtn.appendChild(createSvgEl('pin', 14));

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tc-icon-btn';
    closeBtn.id = 'tcCloseBtn';
    closeBtn.appendChild(createSvgEl('x', 15));

    hdrRight.append(pinBtn, closeBtn);
    header.append(hdrLeft, hdrRight);

    // Body
    const body = document.createElement('div');
    body.className = 'tc-body';
    body.id = 'tcBody';

    const loadingWrap = document.createElement('div');
    loadingWrap.className = 'tc-loading-wrap tc-hidden';
    loadingWrap.id = 'tcLoadingWrap';
    const skel1 = document.createElement('div');
    skel1.className = 'tc-skel';
    const skel2 = document.createElement('div');
    skel2.className = 'tc-skel w85';
    const skel3 = document.createElement('div');
    skel3.className = 'tc-skel w60';
    const loadingLabel = document.createElement('div');
    loadingLabel.className = 'tc-loading-label';
    const spin = document.createElement('span');
    spin.className = 'tc-spin';
    const loadingText = document.createElement('span');
    loadingText.id = 'tcLoadingText';
    loadingLabel.append(spin, loadingText);
    loadingWrap.append(skel1, skel2, skel3, loadingLabel);

    const errorBox = document.createElement('div');
    errorBox.className = 'tc-error-box tc-hidden';
    errorBox.id = 'tcErrorBox';
    const errorText = document.createElement('span');
    errorText.id = 'tcErrorText';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'tc-retry-btn';
    retryBtn.id = 'tcRetryBtn';
    const retryLabel = document.createElement('span');
    retryLabel.id = 'tcRetryLabel';
    retryBtn.append(createSvgEl('refresh', 12), retryLabel);
    errorBox.append(errorText, retryBtn);

    const transScroll = document.createElement('div');
    transScroll.className = 'tc-body-scroll tc-hidden';
    transScroll.id = 'tcTransScroll';
    const transText = document.createElement('div');
    transText.className = 'tc-translation';
    transText.id = 'tcTransText';
    transScroll.appendChild(transText);

    const inlineNotice = document.createElement('div');
    inlineNotice.className = 'tc-inline-notice tc-hidden';
    inlineNotice.id = 'tcInlineNotice';

    const accWrap = document.createElement('div');
    accWrap.className = 'tc-acc-wrap tc-hidden';
    accWrap.id = 'tcAccWrap';
    const accBtn = document.createElement('button');
    accBtn.type = 'button';
    accBtn.className = 'tc-acc-btn';
    accBtn.id = 'tcAccBtn';
    accBtn.setAttribute('aria-expanded', 'false');
    const accLabel = document.createElement('span');
    accLabel.id = 'tcAccLabel';
    const accChev = document.createElement('span');
    accChev.className = 'tc-acc-chev';
    accChev.appendChild(createSvgEl('chevronDown', 13));
    accBtn.append(accLabel, accChev);

    const accPanel = document.createElement('div');
    accPanel.className = 'tc-acc-panel';
    accPanel.id = 'tcAccPanel';
    const accPanelInner = document.createElement('div');
    accPanelInner.className = 'tc-acc-panel-inner';
    const accContentPad = document.createElement('div');
    accContentPad.className = 'tc-acc-content-pad';
    const origText = document.createElement('div');
    origText.className = 'tc-orig-text';
    origText.id = 'tcOrigText';
    const readingText = document.createElement('div');
    readingText.className = 'tc-reading-text tc-hidden';
    readingText.id = 'tcReadingText';
    accContentPad.append(origText, readingText);
    accPanelInner.appendChild(accContentPad);
    accPanel.appendChild(accPanelInner);
    accWrap.append(accBtn, accPanel);

    body.append(loadingWrap, errorBox, transScroll, inlineNotice, accWrap);

    // Glossary bar
    const glossaryBar = document.createElement('div');
    glossaryBar.className = 'tc-glossary-bar';
    glossaryBar.id = 'tcGlossaryBar';

    const glossTerm = document.createElement('input');
    glossTerm.type = 'text';
    glossTerm.className = 'tc-glossary-input';
    glossTerm.id = 'tcGlossTerm';
    glossTerm.autocomplete = 'off';
    glossTerm.spellcheck = false;

    const glossMeaning = document.createElement('input');
    glossMeaning.type = 'text';
    glossMeaning.className = 'tc-glossary-input';
    glossMeaning.id = 'tcGlossMeaning';
    glossMeaning.autocomplete = 'off';
    glossMeaning.spellcheck = false;

    const glossSaveBtn = document.createElement('button');
    glossSaveBtn.type = 'button';
    glossSaveBtn.className = 'tc-mini-btn save';
    glossSaveBtn.id = 'tcGlossSaveBtn';
    glossSaveBtn.appendChild(createSvgEl('check', 13));

    const glossCancelBtn = document.createElement('button');
    glossCancelBtn.type = 'button';
    glossCancelBtn.className = 'tc-mini-btn';
    glossCancelBtn.id = 'tcGlossCancelBtn';
    glossCancelBtn.appendChild(createSvgEl('x', 13));

    glossaryBar.append(glossTerm, glossMeaning, glossSaveBtn, glossCancelBtn);

    // Footer
    const footer = document.createElement('div');
    footer.className = 'tc-footer';
    footer.id = 'tcFooter';

    const footerLeft = document.createElement('div');
    footerLeft.className = 'tc-footer-left';
    const aiUpgradeBtn = document.createElement('button');
    aiUpgradeBtn.type = 'button';
    aiUpgradeBtn.className = 'tc-act-btn tc-hidden';
    aiUpgradeBtn.id = 'tcAiUpgradeBtn';
    const glossaryBtn = document.createElement('button');
    glossaryBtn.type = 'button';
    glossaryBtn.className = 'tc-act-btn tc-hidden';
    glossaryBtn.id = 'tcGlossaryBtn';
    footerLeft.append(aiUpgradeBtn, glossaryBtn);

    const footerRight = document.createElement('div');
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'tc-act-btn copy-ghost tc-hidden';
    copyBtn.id = 'tcCopyBtn';
    footerRight.appendChild(copyBtn);

    footer.append(footerLeft, footerRight);

    card.append(header, body, glossaryBar, footer);
    shadowRoot.appendChild(card);

    shellRefs = {
      card,
      header,
      srcCode,
      tgtCode,
      targetTrigger,
      engineTag,
      langMenu,
      pinBtn,
      closeBtn,
      loadingWrap,
      loadingText,
      errorBox,
      errorText,
      retryBtn,
      retryLabel,
      transScroll,
      transText,
      inlineNotice,
      accWrap,
      accBtn,
      accLabel,
      accPanel,
      origText,
      readingText,
      glossaryBar,
      glossTerm,
      glossMeaning,
      glossSaveBtn,
      glossCancelBtn,
      aiUpgradeBtn,
      glossaryBtn,
      copyBtn
    };

    bindDragHandlers(shellRefs.header, shellRefs.card);

    shellRefs.closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismissPopover();
    });

    shellRefs.pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cardState.pinned = !cardState.pinned;
      syncHeaderUI();
    });

    shellRefs.targetTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      cardState.langMenuOpen = !cardState.langMenuOpen;
      syncLangMenuUI();
    });

    shellRefs.langMenu.querySelectorAll('.tc-lang-opt').forEach((optBtn) => {
      optBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextLang = optBtn.getAttribute('data-lang');
        cardState.langMenuOpen = false;
        syncLangMenuUI();
        if (!nextLang || nextLang.toLowerCase() === String(cardState.sessionTargetLang).toLowerCase()) {
          return;
        }
        // Session-only override (never mutates global targetLang in chrome.storage.local)
        cardState.sessionTargetLang = nextLang;
        cardState.engine = 'gtx';
        cardState.inlineNotice = '';
        cardState.glossaryEditorOpen = false;
        syncGlossaryEditorUI();
        runContextTranslate({ forceAI: false });
      });
    });

    // Surgical accordion toggle: ONLY flips CSS class + aria-expanded, zero re-render!
    shellRefs.accBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cardState.accordionOpen = !cardState.accordionOpen;
      shellRefs.accWrap.classList.toggle('tc-open', cardState.accordionOpen);
      shellRefs.accBtn.setAttribute('aria-expanded', String(cardState.accordionOpen));
      if (cardState.accordionOpen) {
        setTimeout(clampViewportSoft, 175);
      }
    });

    shellRefs.retryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      runContextTranslate({ forceAI: false, bypassCache: true });
    });

    shellRefs.aiUpgradeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (shellRefs.aiUpgradeBtn.disabled) return;
      runContextTranslate({ forceAI: true });
    });

    shellRefs.glossaryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (shellRefs.glossaryBtn.disabled) return;
      cardState.glossaryEditorOpen = !cardState.glossaryEditorOpen;
      if (cardState.glossaryEditorOpen) {
        shellRefs.glossTerm.value = cardState.originalText.trim();
        shellRefs.glossMeaning.value = cardState.translation.trim();
      }
      syncGlossaryEditorUI();
      if (cardState.glossaryEditorOpen) {
        setTimeout(() => {
          shellRefs?.glossMeaning?.focus();
          shellRefs?.glossMeaning?.select();
          clampViewportSoft();
        }, 20);
      }
    });

    // Guard YouTube player shortcuts (k, f, m, space, j, l, etc.) inside glossary inputs
    const guardInputKeys = (e) => {
      e.stopPropagation();
      if (e.type === 'keydown') {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveGlossaryDraft();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cardState.glossaryEditorOpen = false;
          syncGlossaryEditorUI();
        }
      }
    };
    for (const inputEl of [shellRefs.glossTerm, shellRefs.glossMeaning]) {
      inputEl.addEventListener('keydown', guardInputKeys);
      inputEl.addEventListener('keyup', guardInputKeys);
      inputEl.addEventListener('keypress', guardInputKeys);
    }

    shellRefs.glossSaveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      saveGlossaryDraft();
    });

    shellRefs.glossCancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cardState.glossaryEditorOpen = false;
      syncGlossaryEditorUI();
    });

    shellRefs.copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!cardState.translation) return;
      navigator.clipboard.writeText(cardState.translation).then(() => {
        if (!shellRefs?.copyBtn) return;
        clearTimeout(copyResetTimer);
        shellRefs.copyBtn.classList.add('is-copied');
        setBtnIconLabel(shellRefs.copyBtn, 'check', 13, t('ctxCopied'));
        copyResetTimer = setTimeout(() => {
          if (!shellRefs?.copyBtn) return;
          shellRefs.copyBtn.classList.remove('is-copied');
          setBtnIconLabel(shellRefs.copyBtn, 'copy', 13, t('ctxCopy'));
        }, 1500);
      }).catch(() => {});
    });

    return shellRefs;
  }

  function syncHeaderUI() {
    if (!shellRefs) return;
    const srcCode = (cardState.detectedLang && cardState.detectedLang.toLowerCase() !== 'auto')
      ? cardState.detectedLang.toUpperCase()
      : 'AUTO';
    const tgtCode = String(cardState.sessionTargetLang || prefs.targetLang || 'en').toUpperCase();
    const isAi = cardState.engine === 'gemini';

    shellRefs.srcCode.textContent = srcCode;
    shellRefs.tgtCode.textContent = tgtCode;
    shellRefs.targetTrigger.title = t('ctxSwitchTargetTip');

    shellRefs.engineTag.className = `tc-engine-tag${isAi ? ' is-ai' : ''}`;
    shellRefs.engineTag.replaceChildren();
    if (isAi) shellRefs.engineTag.appendChild(createSvgEl('sparkles', 11));
    const engLabel = document.createElement('span');
    engLabel.textContent = isAi ? 'AI' : 'GTX';
    shellRefs.engineTag.appendChild(engLabel);

    shellRefs.pinBtn.classList.toggle('tc-pinned', cardState.pinned);
    shellRefs.pinBtn.setAttribute('aria-pressed', String(cardState.pinned));
    shellRefs.pinBtn.title = cardState.pinned ? t('ctxUnpinTip') : t('ctxPinTip');
    shellRefs.closeBtn.title = t('ctxCloseTip');
  }

  function syncLangMenuUI() {
    if (!shellRefs) return;
    shellRefs.langMenu.classList.toggle('is-open', cardState.langMenuOpen);
    shellRefs.targetTrigger.setAttribute('aria-expanded', String(cardState.langMenuOpen));
    const activeCode = String(cardState.sessionTargetLang || 'en').toLowerCase();
    shellRefs.langMenu.querySelectorAll('.tc-lang-opt').forEach((btn) => {
      const isMatch = (btn.getAttribute('data-lang') || '').toLowerCase() === activeCode;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
  }

  function syncBodyUI() {
    if (!shellRefs) return;
    const isLoading = cardState.loading;
    const hasError = !isLoading && Boolean(cardState.errorText);
    const hasResult = !isLoading && !hasError;

    shellRefs.loadingWrap.classList.toggle('tc-hidden', !isLoading);
    shellRefs.loadingText.textContent = t('ctxTranslating');

    shellRefs.errorBox.classList.toggle('tc-hidden', !hasError);
    shellRefs.errorText.textContent = cardState.errorText || '';
    shellRefs.retryLabel.textContent = t('ctxRetry');

    shellRefs.transScroll.classList.toggle('tc-hidden', !hasResult);
    shellRefs.transText.textContent = cardState.translation || '';

    const hasNotice = hasResult && Boolean(cardState.inlineNotice);
    shellRefs.inlineNotice.classList.toggle('tc-hidden', !hasNotice);
    shellRefs.inlineNotice.textContent = cardState.inlineNotice || '';

    const showAcc = hasResult && Boolean(cardState.originalText);
    shellRefs.accWrap.classList.toggle('tc-hidden', !showAcc);
    if (showAcc) {
      const showReading = Boolean(
        cardState.romaji &&
        cardState.romaji.trim() &&
        cardState.romaji.trim().toLowerCase() !== cardState.originalText.trim().toLowerCase() &&
        needsRomajiForText(cardState.originalText)
      );
      shellRefs.accLabel.textContent = showReading ? t('ctxOriginalReading') : t('ctxOriginalOnly');
      shellRefs.origText.textContent = cardState.originalText;
      shellRefs.readingText.classList.toggle('tc-hidden', !showReading);
      shellRefs.readingText.textContent = showReading ? cardState.romaji : '';
      shellRefs.accWrap.classList.toggle('tc-open', cardState.accordionOpen);
      shellRefs.accBtn.setAttribute('aria-expanded', String(cardState.accordionOpen));
    }
  }

  function syncGlossaryEditorUI() {
    if (!shellRefs) return;
    shellRefs.glossaryBar.classList.toggle('is-open', cardState.glossaryEditorOpen);
    shellRefs.glossTerm.placeholder = t('ctxGlossaryTermPh');
    shellRefs.glossMeaning.placeholder = t('ctxGlossaryMeaningPh');
    shellRefs.glossSaveBtn.title = t('ctxGlossarySaveTip');
    shellRefs.glossCancelBtn.title = t('ctxGlossaryCancelTip');
  }

  function syncFooterUI() {
    if (!shellRefs) return;
    const ready = !cardState.loading && !cardState.errorText;
    const isAi = cardState.engine === 'gemini';

    // AI Upgrade Button
    shellRefs.aiUpgradeBtn.classList.toggle('tc-hidden', !ready);
    if (ready) {
      if (isAi) {
        shellRefs.aiUpgradeBtn.className = 'tc-act-btn';
        shellRefs.aiUpgradeBtn.disabled = true;
        shellRefs.aiUpgradeBtn.title = t('ctxUpgradedAi');
        setBtnIconLabel(shellRefs.aiUpgradeBtn, 'sparkles', 12, t('ctxUpgradedAi'));
      } else {
        shellRefs.aiUpgradeBtn.className = 'tc-act-btn ai-upgrade';
        shellRefs.aiUpgradeBtn.disabled = cardState.aiLoading;
        shellRefs.aiUpgradeBtn.removeAttribute('title');
        setBtnIconLabel(
          shellRefs.aiUpgradeBtn,
          'sparkles',
          12,
          cardState.aiLoading ? t('ctxUpgradingAi') : t('ctxUpgradeAi'),
          cardState.aiLoading
        );
      }
    }

    // Contextual Glossary Button (clean bookOpen icon without double '+')
    const eligible = ready && isGlossaryEligible(cardState.originalText, cardState.translation);
    shellRefs.glossaryBtn.classList.toggle('tc-hidden', !eligible);
    if (eligible) {
      const saved = isTermSavedInGlossary(cardState.originalText);
      if (saved) {
        shellRefs.glossaryBtn.className = 'tc-act-btn is-saved';
        shellRefs.glossaryBtn.disabled = true;
        setBtnIconLabel(shellRefs.glossaryBtn, 'check', 12, t('ctxGlossarySaved'));
      } else {
        shellRefs.glossaryBtn.className = 'tc-act-btn';
        shellRefs.glossaryBtn.disabled = false;
        setBtnIconLabel(shellRefs.glossaryBtn, 'bookOpen', 12, t('ctxAddGlossary'));
      }
    }

    // Copy Button
    const canCopy = ready && Boolean(cardState.translation);
    shellRefs.copyBtn.classList.toggle('tc-hidden', !canCopy);
    if (canCopy && !shellRefs.copyBtn.classList.contains('is-copied')) {
      setBtnIconLabel(shellRefs.copyBtn, 'copy', 13, t('ctxCopy'));
    }
  }

  function syncAllCardViews(reposition = false) {
    if (!cardState.open) return;
    ensureCardShell();
    applyHostThemeVars();
    syncHeaderUI();
    syncLangMenuUI();
    syncBodyUI();
    syncGlossaryEditorUI();
    syncFooterUI();
    if (reposition) {
      positionCardInitial();
      requestAnimationFrame(clampViewportSoft);
    } else {
      requestAnimationFrame(clampViewportSoft);
    }
  }

  async function runContextTranslate({ forceAI = false, bypassCache = false, isInitialOpen = false } = {}) {
    const seq = ++cardReqSeq;
    if (forceAI) {
      cardState.aiLoading = true;
      cardState.inlineNotice = '';
      syncBodyUI();
      syncFooterUI();
    } else {
      cardState.loading = true;
      cardState.errorText = '';
      cardState.inlineNotice = '';
      syncAllCardViews(isInitialOpen);
    }

    try {
      const res = await chrome.runtime.sendMessage({
        action: 'contextTranslate',
        text: cardState.originalText,
        sourceLang: cardState.sourceLang || 'auto',
        targetLang: cardState.sessionTargetLang || prefs.targetLang || 'en',
        needRomaji: needsRomajiForText(cardState.originalText),
        videoId: cardState.videoId || getActiveVideoId(),
        forceAI,
        bypassCache
      });

      if (seq !== cardReqSeq || !cardState.open) return;

      if (!res || !res.success) {
        if (forceAI) {
          cardState.aiLoading = false;
          cardState.inlineNotice = formatErrorText(res);
          syncBodyUI();
          syncFooterUI();
          requestAnimationFrame(clampViewportSoft);
          return;
        }
        cardState.loading = false;
        cardState.errorText = formatErrorText(res);
        syncBodyUI();
        syncFooterUI();
        requestAnimationFrame(clampViewportSoft);
        return;
      }

      cardState.loading = false;
      cardState.aiLoading = false;
      cardState.errorText = '';
      cardState.inlineNotice = '';
      cardState.translation = res.translation || cardState.originalText;
      cardState.romaji = res.romaji || '';
      cardState.detectedLang = res.detectedLang || 'AUTO';
      cardState.engine = res.engine || (forceAI ? 'gemini' : 'gtx');
      syncHeaderUI();
      syncBodyUI();
      syncFooterUI();
      requestAnimationFrame(clampViewportSoft);
    } catch {
      if (seq !== cardReqSeq || !cardState.open) return;
      if (forceAI) {
        cardState.aiLoading = false;
        cardState.inlineNotice = t('ctxTranslateFailed');
      } else {
        cardState.loading = false;
        cardState.errorText = t('ctxTranslateFailed');
      }
      syncBodyUI();
      syncFooterUI();
      requestAnimationFrame(clampViewportSoft);
    }
  }

  function dismissPopover() {
    cardReqSeq++;
    clearTimeout(copyResetTimer);
    cardState.open = false;
    cardState.langMenuOpen = false;
    cardState.glossaryEditorOpen = false;
    cardState.pos = null;
    shellRefs = null;
    if (shadowRoot) shadowRoot.replaceChildren();
  }

  // Click outside closes popover unless pinned (no full re-render on dropdown close!)
  document.addEventListener('mousedown', (e) => {
    if (!cardState.open) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    const insideHost = tooltipHost && (e.target === tooltipHost || path.includes(tooltipHost));
    if (insideHost) {
      if (cardState.langMenuOpen && shellRefs) {
        if (!path.includes(shellRefs.langMenu) && !path.includes(shellRefs.targetTrigger)) {
          cardState.langMenuOpen = false;
          syncLangMenuUI();
        }
      }
      return;
    }
    if (!cardState.pinned) {
      dismissPopover();
    } else if (cardState.langMenuOpen) {
      cardState.langMenuOpen = false;
      syncLangMenuUI();
    }
  }, true);

  // Escape closes dropdown/editor first, then popover
  document.addEventListener('keydown', (e) => {
    if (!cardState.open || e.key !== 'Escape') return;
    if (cardState.langMenuOpen) {
      e.preventDefault();
      cardState.langMenuOpen = false;
      syncLangMenuUI();
      return;
    }
    if (cardState.glossaryEditorOpen) {
      e.preventDefault();
      cardState.glossaryEditorOpen = false;
      syncGlossaryEditorUI();
      return;
    }
    e.preventDefault();
    dismissPopover();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    let shouldSyncText = false;
    let shouldSyncFooter = false;
    if (changes.textColor || changes.accentColor) {
      const raw = changes.textColor?.newValue || changes.accentColor?.newValue || '#38bdf8';
      prefs.textColor = /^#[0-9a-fA-F]{6}$/.test(String(raw).trim()) ? String(raw).trim() : '#38bdf8';
      applyHostThemeVars();
    }
    if (changes.fontSize) {
      prefs.fontSize = String(changes.fontSize.newValue || '13');
      applyHostThemeVars();
    }
    if (changes.uiLanguage) {
      prefs.uiLanguage = changes.uiLanguage.newValue || 'auto';
      shouldSyncText = true;
    }
    if (changes.targetLang) {
      prefs.targetLang = changes.targetLang.newValue || 'en';
    }
    if (changes.displayContent) {
      prefs.displayContent = changes.displayContent.newValue || 'both';
      shouldSyncText = true;
    }
    if (changes.romajiMode) {
      prefs.romajiMode = changes.romajiMode.newValue || 'ja';
      shouldSyncText = true;
    }
    if (changes.customGlossary) {
      prefs.customGlossary = (changes.customGlossary.newValue && typeof changes.customGlossary.newValue === 'object')
        ? changes.customGlossary.newValue
        : {};
      shouldSyncFooter = true;
    }
    if (changes.geminiApiKey) {
      prefs.hasGeminiKey = Boolean(typeof changes.geminiApiKey.newValue === 'string' && changes.geminiApiKey.newValue.trim().length > 0);
    }
    if (cardState.open) {
      if (shouldSyncText) syncAllCardViews(false);
      else if (shouldSyncFooter) syncFooterUI();
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'startContextTranslation' && message.selectionText) {
      const text = String(message.selectionText).trim();
      if (!text) return;
      loadPrefs().then(() => {
        const wasOpen = cardState.open && Boolean(shellRefs);
        cardState = {
          ...cardState,
          open: true,
          loading: true,
          aiLoading: false,
          originalText: text,
          sourceLang: message.sourceLang || prefs.sourceLang || 'auto',
          sessionTargetLang: message.targetLang || prefs.targetLang || 'en',
          detectedLang: 'AUTO',
          translation: '',
          romaji: '',
          engine: 'gtx',
          errorText: '',
          inlineNotice: '',
          videoId: message.videoId || getActiveVideoId(),
          accordionOpen: false,
          langMenuOpen: false,
          glossaryEditorOpen: false,
          anchorRect: captureSelectionAnchorRect(),
          pos: cardState.pinned ? cardState.pos : null
        };
        runContextTranslate({ forceAI: false, isInitialOpen: !wasOpen || !cardState.pinned });
      });
      sendResponse({ received: true });
      return true;
    }

    if (message.action === 'showContextTranslation' && message.result) {
      const text = String(message.selectionText || message.result.originalText || '').trim();
      loadPrefs().then(() => {
        cardState = {
          ...cardState,
          open: true,
          loading: false,
          aiLoading: false,
          originalText: text,
          sourceLang: prefs.sourceLang || 'auto',
          sessionTargetLang: prefs.targetLang || 'en',
          detectedLang: message.result.detectedLang || 'AUTO',
          translation: message.result.translation || text,
          romaji: message.result.romaji || '',
          engine: message.result.engine || 'gtx',
          errorText: message.result.success === false ? formatErrorText(message.result) : '',
          inlineNotice: '',
          videoId: getActiveVideoId(),
          accordionOpen: false,
          langMenuOpen: false,
          glossaryEditorOpen: false,
          anchorRect: captureSelectionAnchorRect(),
          pos: cardState.pinned ? cardState.pos : null
        };
        syncAllCardViews(!cardState.pinned);
      });
      sendResponse({ received: true });
      return true;
    }
  });

  loadPrefs();
})();
