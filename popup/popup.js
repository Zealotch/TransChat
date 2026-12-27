// popup.js - TransChat v2.3.1 Unified Popup Controller (Dynamic Accent + 5-Language i18n)
document.addEventListener('DOMContentLoaded', async () => {
  let currentUiLang = 'auto';
  let currentDisplayContent = 'both';
  let currentGeminiState = { state: 'empty', detail: '' };

  function ti(key, params = null) {
    const i18n = window.TransChatI18n;
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(key, currentUiLang, params);
    }
    return key;
  }

  function applyPopupAccent(hex) {
    const color = /^#[0-9a-fA-F]{6}$/.test(String(hex || '').trim()) ? String(hex).trim() : '#38bdf8';
    const root = document.documentElement;
    root.style.setProperty('--accent', color);
    // High-luminance hues like Warm Amber (#fbbf24) get a dark switch thumb for crisp contrast
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    root.style.setProperty('--switch-thumb-active', luminance > 0.68 ? '#0e1015' : '#ffffff');
    syncAppearancePreview({ color });
  }

  // --- Inline SVG Icon Helper (Lucide style, zero OS emojis) ---
  function createIcon(name, size = 14) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const shapes = {
      eye: [
        { tag: 'path', d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' },
        { tag: 'circle', cx: '12', cy: '12', r: '3' }
      ],
      eyeOff: [
        { tag: 'path', d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' },
        { tag: 'path', d: 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' },
        { tag: 'line', x1: '1', y1: '1', x2: '23', y2: '23' }
      ],
      x: [
        { tag: 'line', x1: '18', y1: '6', x2: '6', y2: '18' },
        { tag: 'line', x1: '6', y1: '6', x2: '18', y2: '18' }
      ],
      copy: [
        { tag: 'rect', x: '9', y: '9', width: '13', height: '13', rx: '2' },
        { tag: 'path', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }
      ],
      check: [
        { tag: 'polyline', points: '20 6 9 17 4 12' }
      ],
      pin: [
        { tag: 'path', d: 'M12 17v5' },
        { tag: 'path', d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' }
      ]
    };

    for (const def of shapes[name] || []) {
      const { tag, ...attrs } = def;
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function setButtonIcon(btn, iconName, size = 14) {
    if (!btn) return;
    btn.replaceChildren(createIcon(iconName, size));
  }

  const toastContainer = document.getElementById('toastContainer');
  function showToast(message, type = '') {
    if (!toastContainer) return;
    toastContainer.textContent = '';
    const toast = document.createElement('div');
    toast.className = `toast ${type ? 'toast-' + type : ''}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => {
        if (toast.parentElement) toast.remove();
      }, 190);
    }, 1800);
  }

  // --- Manifest Version Footer ---
  const manifestVersionText = document.getElementById('manifestVersionText');
  if (manifestVersionText) {
    const ver = chrome.runtime?.getManifest?.().version || '2.3.1';
    manifestVersionText.textContent = `TransChat v${ver}`;
  }

  // --- Primary Tab Navigation ---
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');
  const tabScrollArea = document.querySelector('.tab-scroll-area');

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTabId = btn.getAttribute('data-tab');
      tabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      tabPanes.forEach((p) => {
        p.classList.toggle('active', p.id === targetTabId);
      });
      if (tabScrollArea) tabScrollArea.scrollTop = 0;

      if (targetTabId === 'tabFeatures') {
        const activeSub = document.querySelector('.feature-subtab-btn.active');
        const paneId = activeSub?.getAttribute('data-feature-pane');
        if (paneId === 'tabHistory') loadChatHistory();
        else if (paneId === 'tabStats') loadDetailedStats();
      }
    });
  });

  // --- Tools Sub-tab Navigation ---
  const featureSubtabBtns = document.querySelectorAll('.feature-subtab-btn');
  const featurePanes = document.querySelectorAll('.feature-pane');

  featureSubtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPaneId = btn.getAttribute('data-feature-pane');
      featureSubtabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      featurePanes.forEach((p) => {
        p.classList.toggle('active', p.id === targetPaneId);
      });
      if (targetPaneId === 'tabHistory') loadChatHistory();
      else if (targetPaneId === 'tabStats') loadDetailedStats();
    });
  });

  // --- DOM References ---
  const engineHealthPill = document.getElementById('engineHealthPill');
  const engineHealthText = document.getElementById('engineHealthText');

  const sourceLangSelect = document.getElementById('sourceLang');
  const targetLangSelect = document.getElementById('targetLang');
  const btnSwapLang = document.getElementById('btnSwapLang');
  const reverseTargetLangSelect = document.getElementById('reverseTargetLangSelect');

  const enableLiveChatCheckbox = document.getElementById('enableLiveChat');
  const liveChatChildren = document.getElementById('liveChatChildren');
  const enableAutoPauseScrollCheckbox = document.getElementById('enableAutoPauseScroll');
  const enableMentionHighlightCheckbox = document.getElementById('enableMentionHighlight');
  const mentionKeywordsWrapper = document.getElementById('mentionKeywordsWrapper');
  const mentionKeywordsInput = document.getElementById('mentionKeywords');

  const enableCommentsCheckbox = document.getElementById('enableComments');
  const autoCommentsWrapper = document.getElementById('autoCommentsWrapper');
  const autoTranslateCommentsCheckbox = document.getElementById('autoTranslateComments');

  const bilingualDisplayCheckbox = document.getElementById('bilingualDisplay');
  const chatCompactModeCheckbox = document.getElementById('chatCompactMode');
  const contentModeSelector = document.getElementById('contentModeSelector');
  const romajiModeWrapper = document.getElementById('romajiModeWrapper');
  const romajiModeSelector = document.getElementById('romajiModeSelector');
  const enableQuickMacrosCheckbox = document.getElementById('enableQuickMacros');

  const feedControls = {
    enableFeedModule: document.getElementById('enableFeedModule'),
    feedScriptFilter: document.getElementById('feedScriptFilter'),
    enableFeedTitles: document.getElementById('enableFeedTitles'),
    feedDisplayMode: document.getElementById('feedDisplayMode'),
    enableWatchTitle: document.getElementById('enableWatchTitle'),
    enableDescriptionButton: document.getElementById('enableDescriptionButton'),
    enableShortsTranslate: document.getElementById('enableShortsTranslate'),
    enableThumbnailOcr: document.getElementById('enableThumbnailOcr'),
    ocrHotkey: document.getElementById('ocrHotkey')
  };
  const feedModuleChildren = document.getElementById('feedModuleChildren');
  const feedTitlesChildren = document.getElementById('feedTitlesChildren');
  const thumbOcrCard = document.getElementById('thumbOcrCard');
  const thumbOcrChildren = document.getElementById('thumbOcrChildren');

  const excludedChannelInput = document.getElementById('excludedChannelInput');
  const btnAddExcludedChannel = document.getElementById('btnAddExcludedChannel');
  const btnQuickExcludeChannel = document.getElementById('btnQuickExcludeChannel');
  const excludedChannelsList = document.getElementById('excludedChannelsList');

  const enableBotFilterCheckbox = document.getElementById('enableBotFilter');
  const enableVipHighlightCheckbox = document.getElementById('enableVipHighlight');
  const glossaryKeyInput = document.getElementById('glossaryKey');
  const glossaryValInput = document.getElementById('glossaryVal');
  const btnAddGlossary = document.getElementById('btnAddGlossary');
  const glossaryList = document.getElementById('glossaryList');
  const glossaryCountBadge = document.getElementById('glossaryCountBadge');
  const glossarySearchInput = document.getElementById('glossarySearchInput');
  const btnClearGlossarySearch = document.getElementById('btnClearGlossarySearch');
  const glossarySourceFilter = document.getElementById('glossarySourceFilter');
  const btnClearAutoGlossary = document.getElementById('btnClearAutoGlossary');
  const glossaryPacksList = document.getElementById('glossaryPacksList');
  const packsActiveCount = document.getElementById('packsActiveCount');
  const btnExportGlossary = document.getElementById('btnExportGlossary');
  const btnImportGlossary = document.getElementById('btnImportGlossary');
  const glossaryFileInput = document.getElementById('glossaryFileInput');
  const ocrAltConflictTip = document.getElementById('ocrAltConflictTip');

  const macroLabelInput = document.getElementById('macroLabel');
  const macroTextInput = document.getElementById('macroText');
  const macroMeaningInput = document.getElementById('macroMeaning');
  const btnAddMacro = document.getElementById('btnAddMacro');
  const macrosList = document.getElementById('macrosList');
  const btnExportMacros = document.getElementById('btnExportMacros');
  const btnImportMacros = document.getElementById('btnImportMacros');
  const macrosFileInput = document.getElementById('macrosFileInput');

  const historyListContainer = document.getElementById('historyListContainer');
  const historyCountBadge = document.getElementById('historyCountBadge');
  const historySearchInput = document.getElementById('historySearchInput');
  const btnClearHistory = document.getElementById('btnClearHistory');
  const historySubtabs = document.getElementById('historySubtabs');

  const statTotalTranslated = document.getElementById('statTotalTranslated');
  const statTodayCount = document.getElementById('statTodayCount');
  const statCacheSize = document.getElementById('statCacheSize');
  const statGlossarySize = document.getElementById('statGlossarySize');
  const statLangBreakdown = document.getElementById('statLangBreakdown');
  const statGlossaryHits = document.getElementById('statGlossaryHits');
  const statDailyChart = document.getElementById('statDailyChart');
  const btnResetStats = document.getElementById('btnResetStats');

  const geminiApiKeyInput = document.getElementById('geminiApiKeyInput');
  const btnToggleGeminiKey = document.getElementById('btnToggleGeminiKey');
  const btnTestGeminiKey = document.getElementById('btnTestGeminiKey');
  const geminiKeyStatusBadge = document.getElementById('geminiKeyStatusBadge');
  const enableAiChatContextEl = document.getElementById('enableAiChatContext');
  const toggleSharedWatchContextEl = document.getElementById('toggleSharedWatchContext');
  const enableAutoLearnGlossaryEl = document.getElementById('enableAutoLearnGlossary');

  const customOcrApiKeyInput = document.getElementById('customOcrApiKey');
  const btnToggleOcrKeyVisibility = document.getElementById('btnToggleOcrKeyVisibility');
  const ocrKeyStatusBadge = document.getElementById('ocrKeyStatusBadge');
  const enableOcrAutoPauseCheckbox = document.getElementById('enableOcrAutoPause');
  const btnRecordOcrShortcut = document.getElementById('btnRecordOcrShortcut');

  const fontSizeSlider = document.getElementById('fontSize');
  const fontSizeValue = document.getElementById('fontSizeValue');
  const colorPalette = document.getElementById('colorPalette');
  const previewBox = document.getElementById('appearancePreviewBox');
  const previewHeaderEl = document.getElementById('previewHeader');
  const previewSampleTextEl = document.getElementById('previewSampleText');
  const previewReadingTextEl = document.getElementById('previewReadingText');
  const selectUiLanguage = document.getElementById('selectUiLanguage');

  const statsCount = document.getElementById('statsCount');
  const btnClearCache = document.getElementById('btnClearCache');
  const btnExportFullBackup = document.getElementById('btnExportFullBackup');
  const btnImportFullBackup = document.getElementById('btnImportFullBackup');
  const fullBackupFileInput = document.getElementById('fullBackupFileInput');
  const btnFactoryReset = document.getElementById('btnFactoryReset');

  // Initialize eye icons for password toggles
  setButtonIcon(btnToggleGeminiKey, 'eye', 14);
  setButtonIcon(btnToggleOcrKeyVisibility, 'eye', 14);

  // --- Populate Uniform Language Selects (No flags, no duplicates) ---
  function formatLangLabel(item) {
    if (!item) return '';
    if (item.code === 'auto') return ti('popAutoDetect');
    return item.name;
  }

  function populateSelect(selectEl, items) {
    if (!selectEl || !Array.isArray(items)) return;
    const prev = selectEl.value;
    selectEl.textContent = '';
    for (const item of items) {
      const opt = document.createElement('option');
      opt.value = item.code;
      opt.textContent = formatLangLabel(item);
      selectEl.appendChild(opt);
    }
    if (prev) selectEl.value = prev;
  }

  const supportedLangs = typeof SUPPORTED_LANGUAGES !== 'undefined' ? SUPPORTED_LANGUAGES : [];
  const sourceLangs = typeof SOURCE_LANGUAGES !== 'undefined' ? SOURCE_LANGUAGES : supportedLangs;

  populateSelect(sourceLangSelect, sourceLangs);
  populateSelect(targetLangSelect, supportedLangs);
  populateSelect(reverseTargetLangSelect, supportedLangs);

  function syncSwapButtonState() {
    if (!btnSwapLang || !sourceLangSelect) return;
    btnSwapLang.disabled = sourceLangSelect.value === 'auto';
  }

  // --- Strict Parent-Child Collapse Sync ---
  function setCollapsed(el, collapsed) {
    if (!el) return;
    el.classList.toggle('is-collapsed', Boolean(collapsed));
  }

  function syncConditionalGroups() {
    const liveChatOn = Boolean(enableLiveChatCheckbox?.checked);
    const mentionOn = Boolean(enableMentionHighlightCheckbox?.checked);
    const commentsOn = Boolean(enableCommentsCheckbox?.checked);
    const feedOn = Boolean(feedControls.enableFeedModule?.checked);
    const feedTitlesOn = Boolean(feedControls.enableFeedTitles?.checked);
    const thumbOcrOn = Boolean(feedControls.enableThumbnailOcr?.checked);

    setCollapsed(liveChatChildren, !liveChatOn);
    setCollapsed(mentionKeywordsWrapper, !liveChatOn || !mentionOn);
    setCollapsed(autoCommentsWrapper, !commentsOn);
    setCollapsed(feedTitlesChildren, !feedTitlesOn);
    setCollapsed(thumbOcrChildren, !thumbOcrOn);
    setCollapsed(romajiModeWrapper, currentDisplayContent === 'trans_only');

    if (feedModuleChildren) {
      feedModuleChildren.classList.toggle('feed-dimmed', !feedOn);
    }
    if (thumbOcrCard) {
      thumbOcrCard.classList.toggle('feed-dimmed', !feedOn);
    }
  }

  function syncRomajiModeControl(mode) {
    if (!romajiModeSelector) return;
    const activeMode = mode || 'ja';
    romajiModeSelector.querySelectorAll('.seg-btn').forEach((btn) => {
      const isMatch = btn.getAttribute('data-romaji-mode') === activeMode;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  }

  if (romajiModeSelector) {
    romajiModeSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn[data-romaji-mode]');
      if (!btn) return;
      const mode = btn.getAttribute('data-romaji-mode') || 'ja';
      syncRomajiModeControl(mode);
      chrome.storage.local.set({ romajiMode: mode }, () => {
        const msgKey = mode === 'off' ? 'toastRomajiOff' : (mode === 'ja' ? 'toastRomajiJa' : 'toastRomajiAll');
        showToast(ti(msgKey));
      });
    });
  }

  // --- Segmented Control Binding Helper ---
  function syncSegmentedControl(selectId, value) {
    const group = document.querySelector(`.segmented-control[data-seg-for="${selectId}"]`);
    const selectEl = document.getElementById(selectId);
    if (selectEl) selectEl.value = value;
    if (!group) return;
    group.querySelectorAll('.seg-btn').forEach((btn) => {
      const isActive = btn.getAttribute('data-value') === value;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  function bindSegmentedControl(selectId, storageKey, onAfter) {
    const group = document.querySelector(`.segmented-control[data-seg-for="${selectId}"]`);
    if (!group) return;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const val = btn.getAttribute('data-value');
      if (!val) return;
      syncSegmentedControl(selectId, val);
      chrome.storage.local.set({ [storageKey]: val });
      if (onAfter) onAfter(val);
      showToast(ti('toastSaved'));
    });
  }

  bindSegmentedControl('feedScriptFilter', 'feedScriptFilter');
  bindSegmentedControl('feedDisplayMode', 'feedDisplayMode');
  bindSegmentedControl('ocrHotkey', 'ocrHotkey', () => syncAltConflictTip());

  // --- Master Power Interactive Pill ---
  function refreshMasterPower() {
    if (!engineHealthPill || !engineHealthText) return;
    const anyActive = Boolean(
      enableLiveChatCheckbox?.checked ||
      enableCommentsCheckbox?.checked ||
      feedControls.enableFeedModule?.checked
    );

    if (!anyActive) {
      engineHealthPill.setAttribute('data-state', 'paused');
      engineHealthPill.setAttribute('aria-pressed', 'false');
      engineHealthText.textContent = ti('popPowerPaused');
      engineHealthPill.title = ti('popPowerPausedTip');
      return;
    }

    engineHealthPill.setAttribute('data-state', 'active');
    engineHealthPill.setAttribute('aria-pressed', 'true');
    engineHealthText.textContent = ti('popPowerActive');

    chrome.runtime.sendMessage({ action: 'getEngineHealth' }, (res) => {
      if (chrome.runtime.lastError || !res) return;
      const stillActive = Boolean(
        enableLiveChatCheckbox?.checked ||
        enableCommentsCheckbox?.checked ||
        feedControls.enableFeedModule?.checked
      );
      if (!stillActive) return;
      const state = res.status || 'online';
      engineHealthPill.setAttribute('data-state', state === 'online' ? 'active' : state);
      const cd = res.coolingDown?.length ? ` | Cooldown: ${res.coolingDown.join(', ')}` : '';
      engineHealthPill.title = ti('popPowerActiveTip', {
        endpoint: res.activeEndpoint || 'online',
        cache: res.cacheSize || 0,
        cd
      });
    });
  }

  if (engineHealthPill) {
    engineHealthPill.addEventListener('click', async () => {
      const currentlyActive = Boolean(
        enableLiveChatCheckbox?.checked ||
        enableCommentsCheckbox?.checked ||
        feedControls.enableFeedModule?.checked
      );

      if (currentlyActive) {
        const snapshot = {
          enableLiveChat: Boolean(enableLiveChatCheckbox?.checked),
          enableComments: Boolean(enableCommentsCheckbox?.checked),
          enableFeedModule: Boolean(feedControls.enableFeedModule?.checked)
        };
        if (enableLiveChatCheckbox) enableLiveChatCheckbox.checked = false;
        if (enableCommentsCheckbox) enableCommentsCheckbox.checked = false;
        if (feedControls.enableFeedModule) feedControls.enableFeedModule.checked = false;

        await chrome.storage.local.set({
          pausedSnapshot: snapshot,
          enableLiveChat: false,
          enableComments: false,
          enableFeedModule: false
        });
        syncConditionalGroups();
        refreshMasterPower();
        showToast(ti('toastPaused'));
      } else {
        const stored = await chrome.storage.local.get(['pausedSnapshot']);
        const snap = stored?.pausedSnapshot;
        const hasValidSnap = snap && (snap.enableLiveChat || snap.enableComments || snap.enableFeedModule);
        const restored = hasValidSnap
          ? {
              enableLiveChat: Boolean(snap.enableLiveChat),
              enableComments: Boolean(snap.enableComments),
              enableFeedModule: Boolean(snap.enableFeedModule)
            }
          : {
              enableLiveChat: true,
              enableComments: true,
              enableFeedModule: true
            };

        if (enableLiveChatCheckbox) enableLiveChatCheckbox.checked = restored.enableLiveChat;
        if (enableCommentsCheckbox) enableCommentsCheckbox.checked = restored.enableComments;
        if (feedControls.enableFeedModule) feedControls.enableFeedModule.checked = restored.enableFeedModule;

        await chrome.storage.local.set(restored);
        await chrome.storage.local.remove('pausedSnapshot');
        syncConditionalGroups();
        refreshMasterPower();
        showToast(ti('toastActive'), 'success');
      }
    });
  }

  // --- Appearance Sync ---
  function syncFontSliderTrack(val) {
    if (!fontSizeSlider) return;
    const min = Number(fontSizeSlider.min || 11);
    const max = Number(fontSizeSlider.max || 16);
    const num = Math.min(max, Math.max(min, Number(val || 13)));
    const pct = ((num - min) / (max - min)) * 100;
    fontSizeSlider.style.setProperty('--slider-pct', `${pct}%`);
  }

  function syncAppearancePreview({ color, size, mode } = {}) {
    if (!previewBox) return;
    if (color) previewBox.style.setProperty('--preview-accent', color);
    if (size) previewBox.style.setProperty('--preview-size', `${size}px`);
    if (mode) previewBox.setAttribute('data-mode', mode);
    if (previewHeaderEl) {
      const tgt = String(targetLangSelect?.value || 'en').toUpperCase();
      previewHeaderEl.textContent = ti('popPreviewHeader', { lang: tgt });
    }
    if (previewSampleTextEl) {
      previewSampleTextEl.textContent = ti('popPreviewSample');
    }
    if (previewReadingTextEl) {
      previewReadingTextEl.textContent = ti('popPreviewReading');
    }
  }

  function updateActiveContentMode(mode) {
    currentDisplayContent = mode || 'both';
    if (!contentModeSelector) return;
    contentModeSelector.querySelectorAll('.mode-btn').forEach((btn) => {
      const active = btn.getAttribute('data-mode') === currentDisplayContent;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function updateActiveColor(color) {
    if (!colorPalette) return;
    colorPalette.querySelectorAll('.color-dot').forEach((dot) => {
      dot.classList.toggle('active', dot.getAttribute('data-color') === color);
    });
  }

  let memoryVerifyState = null;

  function keyFingerprint(key) {
    const clean = String(key || '').trim();
    return clean ? `${clean.length}:${clean.slice(-4)}` : '';
  }

  function formatShortModel(model) {
    return String(model || '')
      .replace(/^models\//, '')
      .replace(/^gemini-/, '')
      .trim() || 'flash';
  }

  async function readVerifySessionState() {
    try {
      if (chrome.storage?.session) {
        const res = await chrome.storage.session.get(['geminiKeyVerifyState']);
        if (res && res.geminiKeyVerifyState) return res.geminiKeyVerifyState;
      }
    } catch {}
    return memoryVerifyState;
  }

  async function writeVerifySessionState(state) {
    memoryVerifyState = state || null;
    try {
      if (chrome.storage?.session) {
        if (state) await chrome.storage.session.set({ geminiKeyVerifyState: state });
        else await chrome.storage.session.remove('geminiKeyVerifyState');
      }
    } catch {}
  }

  function setGeminiStatus(state, detail = '') {
    currentGeminiState = { state, detail };
    if (!geminiKeyStatusBadge) return;
    geminiKeyStatusBadge.textContent = '';
    geminiKeyStatusBadge.classList.remove('is-active');

    if (state === 'empty') {
      geminiKeyStatusBadge.setAttribute('data-status', 'empty');
      geminiKeyStatusBadge.textContent = ti('popKeyNoKey');
      geminiKeyStatusBadge.title = ti('errNoApiKey');
    } else if (state === 'saved') {
      geminiKeyStatusBadge.setAttribute('data-status', 'saved');
      geminiKeyStatusBadge.textContent = ti('popKeySaved');
      geminiKeyStatusBadge.title = ti('popTestKeyTip');
    } else if (state === 'testing') {
      geminiKeyStatusBadge.setAttribute('data-status', 'testing');
      const spin = document.createElement('span');
      spin.className = 'mini-spinner';
      const txt = document.createElement('span');
      txt.textContent = ti('popKeyTesting');
      geminiKeyStatusBadge.append(spin, txt);
      geminiKeyStatusBadge.title = ti('popKeyTesting');
    } else if (state === 'verified') {
      const shortModel = formatShortModel(detail);
      geminiKeyStatusBadge.setAttribute('data-status', 'verified');
      geminiKeyStatusBadge.textContent = ti('popKeyVerified', { model: shortModel });
      geminiKeyStatusBadge.title = detail || shortModel;
    } else if (state === 'rate_limited') {
      geminiKeyStatusBadge.setAttribute('data-status', 'warn');
      geminiKeyStatusBadge.textContent = ti('popKeyRateLimited');
      geminiKeyStatusBadge.title = detail || ti('errRateLimit');
    } else if (state === 'invalid') {
      geminiKeyStatusBadge.setAttribute('data-status', 'error');
      geminiKeyStatusBadge.textContent = ti('popKeyInvalid');
      geminiKeyStatusBadge.title = detail || ti('errInvalidKey');
    } else {
      geminiKeyStatusBadge.setAttribute('data-status', 'error');
      geminiKeyStatusBadge.textContent = ti('popKeyCheckFailed');
      geminiKeyStatusBadge.title = detail || ti('toastVerifyFailed');
    }

    if (btnTestGeminiKey && geminiApiKeyInput) {
      btnTestGeminiKey.disabled = state === 'testing' || !geminiApiKeyInput.value.trim();
    }
  }

  function updateOcrKeyBadge(key) {
    if (!ocrKeyStatusBadge) return;
    const hasKey = Boolean(key && key.trim().length > 0);
    ocrKeyStatusBadge.textContent = hasKey ? ti('popOcrCustomKey') : ti('popOcrSharedKey');
    ocrKeyStatusBadge.classList.toggle('is-active', hasKey);
  }

  // --- Unified 5-Language Popup i18n Application ---
  function applyPopupI18n(langPref = 'auto') {
    currentUiLang = langPref || 'auto';
    const resolved = window.TransChatI18n?.resolveUiLang
      ? window.TransChatI18n.resolveUiLang(currentUiLang)
      : 'en';
    document.documentElement.lang = resolved;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      const val = ti(key);
      if (val) el.textContent = val;
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (!key) return;
      const val = ti(key);
      if (val) el.setAttribute('placeholder', val);
    });

    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (!key) return;
      const val = ti(key);
      if (val) el.setAttribute('title', val);
    });

    // Update Auto Detect option inside Source select
    const autoOpt = sourceLangSelect?.querySelector('option[value="auto"]');
    if (autoOpt) autoOpt.textContent = ti('popAutoDetect');

    // Sync dynamic views cleanly
    refreshMasterPower();
    setGeminiStatus(currentGeminiState.state, currentGeminiState.detail);
    updateOcrKeyBadge(customOcrApiKeyInput?.value || '');
    syncAppearancePreview();
    if (typeof renderExcludedChannels === 'function') renderExcludedChannels();
    if (typeof renderGlossaryPacks === 'function') renderGlossaryPacks();
    if (typeof renderGlossaryList === 'function') renderGlossaryList();
    if (typeof renderMacrosList === 'function') renderMacrosList();
    if (document.getElementById('tabHistory')?.classList.contains('active') && typeof renderChatHistory === 'function') {
      renderChatHistory();
    }
    if (document.getElementById('tabStats')?.classList.contains('active') && typeof loadDetailedStats === 'function') {
      loadDetailedStats();
    }
  }

  // --- Load All Settings Once ---
  const settings = await chrome.storage.local.get([
    'targetLang',
    'sourceLang',
    'uiLanguage',
    'reverseTargetLang',
    'enableLiveChat',
    'enableAutoPauseScroll',
    'enableMentionHighlight',
    'mentionKeywords',
    'enableComments',
    'autoTranslateComments',
    'bilingualDisplay',
    'chatCompactMode',
    'displayContent',
    'romajiMode',
    'fontSize',
    'textColor',
    'enableBotFilter',
    'enableVipHighlight',
    'enableQuickMacros',
    'customMacros',
    'customGlossary',
    'enabledGlossaryPacks',
    'enableAutoLearnGlossary',
    'autoGlossary',
    'autoGlossaryBlocklist',
    'geminiApiKey',
    'enableAiChatContext',
    'enableSharedWatchContext',
    'customOcrApiKey',
    'enableOcrAutoPause',
    'ocrShortcut',
    'translatedCount',
    'enableFeedModule',
    'feedScriptFilter',
    'enableFeedTitles',
    'feedDisplayMode',
    'enableWatchTitle',
    'enableDescriptionButton',
    'enableShortsTranslate',
    'enableThumbnailOcr',
    'ocrHotkey',
    'excludedChannels'
  ]);

  // Zero-flicker accent & language application immediately after storage read
  const currentColor = settings.textColor || '#38bdf8';
  applyPopupAccent(currentColor);
  currentUiLang = settings.uiLanguage || 'auto';

  if (sourceLangSelect) sourceLangSelect.value = settings.sourceLang || 'auto';
  if (targetLangSelect) targetLangSelect.value = settings.targetLang || 'en';
  if (selectUiLanguage) selectUiLanguage.value = currentUiLang;
  if (reverseTargetLangSelect) reverseTargetLangSelect.value = settings.reverseTargetLang || 'ja';
  syncSwapButtonState();

  if (enableLiveChatCheckbox) enableLiveChatCheckbox.checked = settings.enableLiveChat !== false;
  if (enableAutoPauseScrollCheckbox) enableAutoPauseScrollCheckbox.checked = settings.enableAutoPauseScroll === true;
  if (enableMentionHighlightCheckbox) enableMentionHighlightCheckbox.checked = settings.enableMentionHighlight === true;
  if (mentionKeywordsInput) mentionKeywordsInput.value = settings.mentionKeywords || '';

  if (enableCommentsCheckbox) enableCommentsCheckbox.checked = settings.enableComments !== false;
  if (autoTranslateCommentsCheckbox) autoTranslateCommentsCheckbox.checked = settings.autoTranslateComments !== false;
  if (bilingualDisplayCheckbox) bilingualDisplayCheckbox.checked = settings.bilingualDisplay !== false;
  if (chatCompactModeCheckbox) chatCompactModeCheckbox.checked = settings.chatCompactMode === true;
  if (enableQuickMacrosCheckbox) enableQuickMacrosCheckbox.checked = settings.enableQuickMacros !== false;
  if (enableBotFilterCheckbox) enableBotFilterCheckbox.checked = settings.enableBotFilter !== false;
  if (enableVipHighlightCheckbox) enableVipHighlightCheckbox.checked = settings.enableVipHighlight !== false;

  if (feedControls.enableFeedModule) feedControls.enableFeedModule.checked = settings.enableFeedModule !== false;
  if (feedControls.enableFeedTitles) feedControls.enableFeedTitles.checked = settings.enableFeedTitles !== false;
  if (feedControls.enableWatchTitle) feedControls.enableWatchTitle.checked = settings.enableWatchTitle !== false;
  if (feedControls.enableDescriptionButton) feedControls.enableDescriptionButton.checked = settings.enableDescriptionButton !== false;
  if (feedControls.enableShortsTranslate) feedControls.enableShortsTranslate.checked = settings.enableShortsTranslate !== false;
  if (feedControls.enableThumbnailOcr) feedControls.enableThumbnailOcr.checked = settings.enableThumbnailOcr !== false;

  syncSegmentedControl('feedScriptFilter', settings.feedScriptFilter || 'non-latin');
  syncSegmentedControl('feedDisplayMode', settings.feedDisplayMode || 'bilingual');
  syncSegmentedControl('ocrHotkey', settings.ocrHotkey || 'Alt');

  currentDisplayContent = settings.displayContent || 'both';
  const currentFontSize = settings.fontSize || '13';
  const initialRomajiMode = settings.romajiMode !== undefined
    ? settings.romajiMode
    : (currentDisplayContent === 'trans_only' ? 'off' : 'ja');

  updateActiveContentMode(currentDisplayContent);
  syncRomajiModeControl(initialRomajiMode);
  if (fontSizeSlider) fontSizeSlider.value = currentFontSize;
  if (fontSizeValue) fontSizeValue.textContent = `${currentFontSize}px`;
  syncFontSliderTrack(currentFontSize);
  updateActiveColor(currentColor);
  syncAppearancePreview({ color: currentColor, size: currentFontSize, mode: currentDisplayContent });

  const initialGeminiKey = (settings.geminiApiKey || '').trim();
  if (geminiApiKeyInput) geminiApiKeyInput.value = initialGeminiKey;
  if (!initialGeminiKey) {
    setGeminiStatus('empty');
  } else {
    const cachedVerify = await readVerifySessionState();
    if (cachedVerify && cachedVerify.fp === keyFingerprint(initialGeminiKey) && cachedVerify.status === 'verified') {
      setGeminiStatus('verified', cachedVerify.model);
    } else {
      setGeminiStatus('saved');
    }
  }
  if (enableAiChatContextEl) enableAiChatContextEl.checked = Boolean(settings.enableAiChatContext);
  if (toggleSharedWatchContextEl) toggleSharedWatchContextEl.checked = settings.enableSharedWatchContext !== false;
  if (enableAutoLearnGlossaryEl) enableAutoLearnGlossaryEl.checked = settings.enableAutoLearnGlossary !== false;

  if (customOcrApiKeyInput) customOcrApiKeyInput.value = settings.customOcrApiKey || '';
  updateOcrKeyBadge(settings.customOcrApiKey || '');
  if (enableOcrAutoPauseCheckbox) enableOcrAutoPauseCheckbox.checked = Boolean(settings.enableOcrAutoPause);

  syncConditionalGroups();

  // --- Language Select & Swap Listeners ---
  if (sourceLangSelect) {
    sourceLangSelect.addEventListener('change', (e) => {
      chrome.storage.local.set({ sourceLang: e.target.value });
      syncSwapButtonState();
      showToast(ti('toastSaved'));
    });
  }

  if (targetLangSelect) {
    targetLangSelect.addEventListener('change', (e) => {
      chrome.storage.local.set({ targetLang: e.target.value });
      syncAppearancePreview();
      showToast(ti('toastSaved'));
    });
  }

  if (btnSwapLang && sourceLangSelect && targetLangSelect) {
    btnSwapLang.addEventListener('click', () => {
      const src = sourceLangSelect.value;
      const tgt = targetLangSelect.value;
      if (src === 'auto' || src === tgt) return;
      sourceLangSelect.value = tgt;
      targetLangSelect.value = src;
      chrome.storage.local.set({ sourceLang: tgt, targetLang: src });
      syncSwapButtonState();
      syncAppearancePreview();
      showToast(ti('toastLangSwapped'));
    });
  }

  if (reverseTargetLangSelect) {
    reverseTargetLangSelect.addEventListener('change', (e) => {
      chrome.storage.local.set({ reverseTargetLang: e.target.value });
      showToast(ti('toastSaved'));
    });
  }

  if (selectUiLanguage) {
    selectUiLanguage.addEventListener('change', (e) => {
      const val = e.target.value || 'auto';
      chrome.storage.local.set({ uiLanguage: val });
      applyPopupI18n(val);
      showToast(ti('toastUiLangUpdated'));
    });
  }

  // --- Toggle Listeners ---
  function bindCheckbox(el, storageKey, onAfter) {
    if (!el) return;
    el.addEventListener('change', (e) => {
      chrome.storage.local.set({ [storageKey]: e.target.checked });
      if (onAfter) onAfter(e.target.checked);
    });
  }

  bindCheckbox(enableLiveChatCheckbox, 'enableLiveChat', () => {
    syncConditionalGroups();
    refreshMasterPower();
  });
  bindCheckbox(enableAutoPauseScrollCheckbox, 'enableAutoPauseScroll');
  bindCheckbox(enableMentionHighlightCheckbox, 'enableMentionHighlight', () => syncConditionalGroups());
  bindCheckbox(enableCommentsCheckbox, 'enableComments', () => {
    syncConditionalGroups();
    refreshMasterPower();
  });
  bindCheckbox(autoTranslateCommentsCheckbox, 'autoTranslateComments');
  bindCheckbox(bilingualDisplayCheckbox, 'bilingualDisplay');
  bindCheckbox(chatCompactModeCheckbox, 'chatCompactMode');
  bindCheckbox(enableQuickMacrosCheckbox, 'enableQuickMacros');
  bindCheckbox(enableBotFilterCheckbox, 'enableBotFilter');
  bindCheckbox(enableVipHighlightCheckbox, 'enableVipHighlight');
  bindCheckbox(enableAiChatContextEl, 'enableAiChatContext');
  bindCheckbox(toggleSharedWatchContextEl, 'enableSharedWatchContext');
  bindCheckbox(enableAutoLearnGlossaryEl, 'enableAutoLearnGlossary');
  bindCheckbox(enableOcrAutoPauseCheckbox, 'enableOcrAutoPause');

  bindCheckbox(feedControls.enableFeedModule, 'enableFeedModule', () => {
    syncConditionalGroups();
    refreshMasterPower();
  });
  bindCheckbox(feedControls.enableFeedTitles, 'enableFeedTitles', () => syncConditionalGroups());
  bindCheckbox(feedControls.enableWatchTitle, 'enableWatchTitle');
  bindCheckbox(feedControls.enableDescriptionButton, 'enableDescriptionButton');
  bindCheckbox(feedControls.enableShortsTranslate, 'enableShortsTranslate');
  bindCheckbox(feedControls.enableThumbnailOcr, 'enableThumbnailOcr', () => syncConditionalGroups());

  if (mentionKeywordsInput) {
    let kwTimer = null;
    mentionKeywordsInput.addEventListener('input', (e) => {
      clearTimeout(kwTimer);
      kwTimer = setTimeout(() => {
        chrome.storage.local.set({ mentionKeywords: e.target.value.trim() });
      }, 450);
    });
  }

  if (contentModeSelector) {
    contentModeSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-btn');
      if (!btn) return;
      const mode = btn.getAttribute('data-mode');
      updateActiveContentMode(mode);
      syncConditionalGroups();
      syncAppearancePreview({ mode });
      chrome.storage.local.set({ displayContent: mode });
      showToast(ti('toastSaved'));
    });
  }

  if (fontSizeSlider) {
    fontSizeSlider.addEventListener('input', (e) => {
      const val = e.target.value;
      if (fontSizeValue) fontSizeValue.textContent = `${val}px`;
      syncFontSliderTrack(val);
      syncAppearancePreview({ size: val });
      chrome.storage.local.set({ fontSize: val });
    });
  }

  if (colorPalette) {
    colorPalette.addEventListener('click', (e) => {
      const dot = e.target.closest('.color-dot');
      if (!dot) return;
      const color = dot.getAttribute('data-color');
      updateActiveColor(color);
      applyPopupAccent(color);
      chrome.storage.local.set({ textColor: color });
    });
  }

  // --- API Keys Input, Verification & Show/Hide SVG ---
  if (geminiApiKeyInput) {
    let geminiTimer = null;
    geminiApiKeyInput.addEventListener('input', () => {
      const immediateVal = geminiApiKeyInput.value.trim();
      writeVerifySessionState(null);
      setGeminiStatus(immediateVal ? 'saved' : 'empty');
      clearTimeout(geminiTimer);
      geminiTimer = setTimeout(() => {
        const val = geminiApiKeyInput.value.trim();
        chrome.storage.local.set({ geminiApiKey: val });
      }, 400);
    });
  }

  if (btnTestGeminiKey && geminiApiKeyInput) {
    btnTestGeminiKey.addEventListener('click', async () => {
      const val = geminiApiKeyInput.value.trim();
      if (!val) {
        setGeminiStatus('empty');
        showToast(ti('toastEnterGeminiKey'), 'error');
        return;
      }
      await chrome.storage.local.set({ geminiApiKey: val });
      setGeminiStatus('testing');
      try {
        const res = await chrome.runtime.sendMessage({ action: 'testGeminiKey', apiKey: val });
        if (res && res.ok) {
          await writeVerifySessionState({
            fp: keyFingerprint(val),
            status: 'verified',
            model: res.activeModel || 'gemini-flash'
          });
          setGeminiStatus('verified', res.activeModel || 'gemini-flash');
          showToast(ti('popKeyVerified', { model: formatShortModel(res.activeModel) }), 'success');
        } else {
          await writeVerifySessionState(null);
          const code = res?.errorCode || '';
          const msg = res?.message || ti('toastVerifyFailed');
          if (code === 'INVALID_KEY') setGeminiStatus('invalid', msg);
          else if (code === 'RATE_LIMITED') setGeminiStatus('rate_limited', msg);
          else if (code === 'NO_API_KEY') setGeminiStatus('empty');
          else setGeminiStatus('failed', msg);
          showToast(msg, 'error');
        }
      } catch {
        setGeminiStatus('failed', ti('toastGeminiUnreachable'));
        showToast(ti('toastGeminiUnreachable'), 'error');
      }
    });
  }

  if (btnToggleGeminiKey && geminiApiKeyInput) {
    btnToggleGeminiKey.addEventListener('click', () => {
      const showing = geminiApiKeyInput.type === 'text';
      geminiApiKeyInput.type = showing ? 'password' : 'text';
      setButtonIcon(btnToggleGeminiKey, showing ? 'eye' : 'eyeOff', 14);
      btnToggleGeminiKey.title = showing ? ti('popShowKeyTip') : ti('popHideKeyTip');
    });
  }

  if (customOcrApiKeyInput) {
    customOcrApiKeyInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      chrome.storage.local.set({ customOcrApiKey: val });
      updateOcrKeyBadge(val);
    });
  }

  if (btnToggleOcrKeyVisibility && customOcrApiKeyInput) {
    btnToggleOcrKeyVisibility.addEventListener('click', () => {
      const showing = customOcrApiKeyInput.type === 'text';
      customOcrApiKeyInput.type = showing ? 'password' : 'text';
      setButtonIcon(btnToggleOcrKeyVisibility, showing ? 'eye' : 'eyeOff', 14);
      btnToggleOcrKeyVisibility.title = showing ? ti('popShowKeyTip') : ti('popHideKeyTip');
    });
  }

  // --- OCR Shortcut Recorder & Alt Conflict Tip ---
  const DEFAULT_OCR_SHORTCUT = { altKey: true, ctrlKey: false, shiftKey: false, key: 'x', label: 'Alt + X' };
  let currentOcrShortcut = settings.ocrShortcut?.key ? settings.ocrShortcut : { ...DEFAULT_OCR_SHORTCUT };
  let isRecordingShortcut = false;

  function syncAltConflictTip() {
    if (!ocrAltConflictTip) return;
    const hotkey = feedControls.ocrHotkey?.value || 'Alt';
    const snipUsesAlt = Boolean(currentOcrShortcut?.altKey);
    ocrAltConflictTip.style.display = (hotkey === 'Alt' && snipUsesAlt) ? 'block' : 'none';
  }
  syncAltConflictTip();

  if (btnRecordOcrShortcut) {
    btnRecordOcrShortcut.textContent = currentOcrShortcut.label || 'Alt + X';

    const stopRecording = () => {
      isRecordingShortcut = false;
      btnRecordOcrShortcut.classList.remove('recording');
      btnRecordOcrShortcut.textContent = currentOcrShortcut.label || 'Alt + X';
      document.removeEventListener('keydown', onShortcutKeyDown, true);
    };

    const onShortcutKeyDown = (e) => {
      if (!isRecordingShortcut) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        stopRecording();
        return;
      }
      if (['Alt', 'Control', 'Shift', 'Meta'].includes(e.key)) return;
      if (!e.altKey && !e.ctrlKey && !e.shiftKey) return;

      const parts = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
      const label = parts.join(' + ');

      const RESERVED = new Set([
        'Ctrl + C', 'Ctrl + V', 'Ctrl + X', 'Ctrl + A', 'Ctrl + Z',
        'Ctrl + T', 'Ctrl + W', 'Ctrl + R', 'Ctrl + L', 'Ctrl + F',
        'Ctrl + N', 'Ctrl + P', 'Alt + F4', 'Alt + ArrowLeft', 'Alt + ArrowRight'
      ]);
      if (RESERVED.has(label)) {
        stopRecording();
        btnRecordOcrShortcut.classList.add('conflict');
        btnRecordOcrShortcut.textContent = ti('popShortcutReserved');
        setTimeout(() => {
          btnRecordOcrShortcut.classList.remove('conflict');
          btnRecordOcrShortcut.textContent = currentOcrShortcut.label || 'Alt + X';
        }, 1400);
        return;
      }

      currentOcrShortcut = {
        altKey: e.altKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        key: e.key.toLowerCase(),
        label
      };
      chrome.storage.local.set({ ocrShortcut: currentOcrShortcut });
      stopRecording();
      syncAltConflictTip();
      showToast(ti('toastShortcutUpdated'), 'success');
    };

    btnRecordOcrShortcut.addEventListener('click', () => {
      if (isRecordingShortcut) {
        stopRecording();
        return;
      }
      isRecordingShortcut = true;
      btnRecordOcrShortcut.classList.add('recording');
      btnRecordOcrShortcut.textContent = ti('popShortcutPress');
      document.addEventListener('keydown', onShortcutKeyDown, true);
    });
  }

  // --- Excluded Channels Chips ---
  let currentExcludedChannels = Array.isArray(settings.excludedChannels) ? [...settings.excludedChannels] : [];

  function renderExcludedChannels() {
    if (!excludedChannelsList) return;
    excludedChannelsList.textContent = '';
    if (currentExcludedChannels.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = ti('popExcludeEmpty');
      excludedChannelsList.appendChild(empty);
      return;
    }
    currentExcludedChannels.forEach((ch, idx) => {
      const chip = document.createElement('span');
      chip.className = 'channel-chip';
      const lbl = document.createElement('span');
      lbl.className = 'channel-chip-label';
      lbl.textContent = ch;
      lbl.title = ch;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'chip-remove';
      del.title = ti('popExcludeRemoveTip', { channel: ch });
      del.setAttribute('aria-label', ti('popExcludeRemoveTip', { channel: ch }));
      del.appendChild(createIcon('x', 11));
      del.addEventListener('click', () => {
        currentExcludedChannels.splice(idx, 1);
        chrome.storage.local.set({ excludedChannels: currentExcludedChannels });
        renderExcludedChannels();
        showToast(ti('toastChannelRemoved'));
      });
      chip.append(lbl, del);
      excludedChannelsList.appendChild(chip);
    });
  }

  function addExcludedChannel(raw) {
    const val = String(raw || '').trim();
    if (!val) return false;
    const norm = val.toLowerCase().replace(/^@+/, '');
    if (currentExcludedChannels.some((c) => c.trim().toLowerCase().replace(/^@+/, '') === norm)) {
      showToast(ti('toastChannelExists'));
      return false;
    }
    currentExcludedChannels.push(val);
    chrome.storage.local.set({ excludedChannels: currentExcludedChannels });
    renderExcludedChannels();
    showToast(ti('toastChannelExcluded'), 'success');
    return true;
  }

  if (btnAddExcludedChannel && excludedChannelInput) {
    const submitChannel = () => {
      if (addExcludedChannel(excludedChannelInput.value)) {
        excludedChannelInput.value = '';
      }
    };
    btnAddExcludedChannel.addEventListener('click', submitChannel);
    excludedChannelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitChannel();
      }
    });
  }

  // --- Glossary Preset Packs ---
  const presetPacks = Array.isArray(window.TransChatGlossaryPresets?.PACKS)
    ? window.TransChatGlossaryPresets.PACKS
    : [];
  let enabledPacks = Array.isArray(settings.enabledGlossaryPacks)
    ? [...settings.enabledGlossaryPacks]
    : ['vtuber_stream'];

  function renderGlossaryPacks() {
    if (!glossaryPacksList) return;
    glossaryPacksList.textContent = '';
    const activeSet = new Set(enabledPacks);
    if (packsActiveCount) {
      const n = presetPacks.filter((p) => activeSet.has(p.id)).length;
      packsActiveCount.textContent = ti('popPacksActive', { n });
    }
    for (const pack of presetPacks) {
      const isOn = activeSet.has(pack.id);
      const count = Object.keys(pack.entries || {}).length;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `pack-chip${isOn ? ' active' : ''}`;
      chip.setAttribute('aria-pressed', String(isOn));
      chip.title = pack.description || pack.name;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = pack.name;
      const countSpan = document.createElement('span');
      countSpan.className = 'pack-chip-count';
      countSpan.textContent = `· ${count}`;
      chip.append(nameSpan, countSpan);

      chip.addEventListener('click', () => {
        const idx = enabledPacks.indexOf(pack.id);
        if (idx >= 0) {
          enabledPacks.splice(idx, 1);
          showToast(ti('toastPackDisabled', { name: pack.name }));
        } else {
          enabledPacks.push(pack.id);
          showToast(ti('toastPackEnabled', { name: pack.name }), 'success');
        }
        chrome.storage.local.set({ enabledGlossaryPacks: enabledPacks });
        renderGlossaryPacks();
      });

      glossaryPacksList.appendChild(chip);
    }
  }

  // --- Custom & Auto-Learned Glossary (Case-Insensitive Dedup, Newest-First & Live Search) ---
  function normalizeGlossaryKey(str) {
    return String(str || '').trim().normalize('NFC').toLowerCase();
  }

  function dedupeGlossary(obj) {
    const byNorm = new Map();
    let changed = false;
    for (const [rawKey, rawVal] of Object.entries(obj || {})) {
      const key = String(rawKey || '').trim().normalize('NFC');
      const val = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal || '').trim();
      const norm = normalizeGlossaryKey(key);
      if (!norm || !val) {
        changed = true;
        continue;
      }
      if (key !== rawKey || val !== rawVal) changed = true;
      if (byNorm.has(norm)) {
        changed = true;
        byNorm.delete(norm);
      }
      byNorm.set(norm, [key, val]);
    }
    const cleaned = {};
    for (const [k, v] of byNorm.values()) cleaned[k] = v;
    return { cleaned, changed };
  }

  const rawInitialGlossary = settings.customGlossary || {
    'てぇてぇ': 'So precious / Wholesome (Teitei)!',
    '助かる': 'Blessing / So helpful (Tasukaru)!',
    '8888': 'Applause / Clapping',
    '草': '(lol / kusa)'
  };
  const dedupInit = dedupeGlossary(rawInitialGlossary);
  let currentGlossary = dedupInit.cleaned;
  if (settings.customGlossary && dedupInit.changed) {
    chrome.storage.local.set({ customGlossary: currentGlossary });
  }

  let currentAutoGlossary = (settings.autoGlossary && typeof settings.autoGlossary === 'object')
    ? { ...settings.autoGlossary }
    : {};
  let currentAutoBlocklist = Array.isArray(settings.autoGlossaryBlocklist)
    ? [...settings.autoGlossaryBlocklist]
    : [];

  let glossaryQuery = '';
  let activeGlossaryFilter = 'all';

  function renderGlossaryList() {
    if (!glossaryList) return;
    glossaryList.textContent = '';

    const manualItems = Object.entries(currentGlossary).map(([key, val]) => ({
      key,
      val: String(val),
      isAuto: false
    }));

    const manualNorms = new Set(manualItems.map((i) => normalizeGlossaryKey(i.key)));
    const blockNorms = new Set(currentAutoBlocklist.map(normalizeGlossaryKey));

    const autoItems = Object.entries(currentAutoGlossary)
      .filter(([key, entry]) => {
        const norm = normalizeGlossaryKey(key);
        const meaning = typeof entry === 'string' ? entry : entry?.meaning;
        return Boolean(norm && meaning && !manualNorms.has(norm) && !blockNorms.has(norm));
      })
      .sort((a, b) => ((b[1]?.addedAt || 0) - (a[1]?.addedAt || 0)))
      .map(([key, entry]) => ({
        key,
        val: typeof entry === 'string' ? entry : String(entry?.meaning || ''),
        isAuto: true
      }));

    if (btnClearAutoGlossary) {
      btnClearAutoGlossary.style.display = autoItems.length > 0 ? 'inline-flex' : 'none';
    }

    const scoped = activeGlossaryFilter === 'manual'
      ? manualItems
      : (activeGlossaryFilter === 'auto' ? autoItems : [...manualItems, ...autoItems]);

    const total = scoped.length;
    const q = glossaryQuery.trim().toLowerCase();
    const entries = q
      ? scoped.filter((item) => item.key.toLowerCase().includes(q) || item.val.toLowerCase().includes(q))
      : scoped;

    if (glossaryCountBadge) {
      glossaryCountBadge.textContent = q
        ? `${entries.length} / ${total}`
        : (total === 1 ? ti('popTermCountOne') : ti('popTermCount', { n: total }));
    }

    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = q
        ? ti('popGlossaryNoMatch')
        : (activeGlossaryFilter === 'auto' ? ti('popGlossaryAutoEmpty') : ti('popGlossaryEmpty'));
      glossaryList.appendChild(empty);
      return;
    }

    entries.forEach(({ key, val, isAuto }) => {
      const item = document.createElement('div');
      item.className = 'list-item';
      const main = document.createElement('div');
      main.className = 'list-item-main';
      main.title = `${key} -> ${val}`;

      if (isAuto) {
        const badge = document.createElement('span');
        badge.className = 'auto-pill';
        badge.textContent = 'AUTO';
        main.appendChild(badge);
      }

      const kEl = document.createElement('span');
      kEl.className = 'list-key';
      kEl.textContent = key;
      const sep = document.createElement('span');
      sep.className = 'list-sep';
      sep.textContent = '->';
      const vEl = document.createElement('span');
      vEl.className = 'list-val';
      vEl.textContent = val;
      main.append(kEl, sep, vEl);

      const actions = document.createElement('div');
      actions.className = 'list-item-actions';

      if (isAuto) {
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'btn-pin-item';
        pinBtn.title = ti('popPinGlossaryTip');
        pinBtn.setAttribute('aria-label', ti('popPinGlossaryTip'));
        pinBtn.appendChild(createIcon('pin', 13));
        pinBtn.addEventListener('click', () => {
          const targetNorm = normalizeGlossaryKey(key);
          const next = { [key]: val };
          for (const [k, v] of Object.entries(currentGlossary)) {
            if (normalizeGlossaryKey(k) !== targetNorm) next[k] = v;
          }
          currentGlossary = next;
          delete currentAutoGlossary[key];
          chrome.storage.local.set({
            customGlossary: currentGlossary,
            autoGlossary: currentAutoGlossary
          });
          renderGlossaryList();
          showToast(ti('toastGlossaryPinned'), 'success');
        });
        actions.appendChild(pinBtn);
      }

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-del-item';
      del.title = isAuto ? ti('popDelAutoTip') : ti('popDelEntryTip');
      del.appendChild(createIcon('x', 13));
      del.addEventListener('click', () => {
        if (isAuto) {
          delete currentAutoGlossary[key];
          const norm = normalizeGlossaryKey(key);
          if (norm && !currentAutoBlocklist.map(normalizeGlossaryKey).includes(norm)) {
            currentAutoBlocklist.push(norm);
          }
          chrome.storage.local.set({
            autoGlossary: currentAutoGlossary,
            autoGlossaryBlocklist: currentAutoBlocklist
          });
          showToast(ti('toastGlossaryBlocked'));
        } else {
          delete currentGlossary[key];
          chrome.storage.local.set({ customGlossary: currentGlossary });
        }
        renderGlossaryList();
      });
      actions.appendChild(del);

      item.append(main, actions);
      glossaryList.appendChild(item);
    });
  }

  if (glossarySourceFilter) {
    glossarySourceFilter.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      activeGlossaryFilter = btn.getAttribute('data-filter') || 'all';
      glossarySourceFilter.querySelectorAll('.filter-pill').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderGlossaryList();
    });
  }

  if (btnClearAutoGlossary) {
    btnClearAutoGlossary.addEventListener('click', () => {
      currentAutoGlossary = {};
      chrome.storage.local.set({ autoGlossary: {} });
      chrome.runtime.sendMessage({ action: 'clearCache' }, () => { void chrome.runtime.lastError; });
      renderGlossaryList();
      showToast(ti('toastAutoCleared'), 'success');
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.autoGlossary) {
      currentAutoGlossary = (changes.autoGlossary.newValue && typeof changes.autoGlossary.newValue === 'object')
        ? { ...changes.autoGlossary.newValue }
        : {};
      renderGlossaryList();
    }
    if (changes.textColor && changes.textColor.newValue) {
      updateActiveColor(changes.textColor.newValue);
      applyPopupAccent(changes.textColor.newValue);
    }
    if (changes.bilingualDisplay && bilingualDisplayCheckbox) {
      bilingualDisplayCheckbox.checked = changes.bilingualDisplay.newValue !== false;
    }
    if (changes.chatCompactMode && chatCompactModeCheckbox) {
      chatCompactModeCheckbox.checked = changes.chatCompactMode.newValue === true;
    }
  });

  function upsertGlossaryTerm() {
    const key = (glossaryKeyInput?.value || '').trim().normalize('NFC');
    const val = (glossaryValInput?.value || '').trim();
    if (!key || !val) return;

    const targetNorm = normalizeGlossaryKey(key);
    let existed = false;
    const next = { [key]: val };
    for (const [k, v] of Object.entries(currentGlossary)) {
      if (normalizeGlossaryKey(k) === targetNorm) {
        existed = true;
        continue;
      }
      next[k] = v;
    }

    currentGlossary = next;
    chrome.storage.local.set({ customGlossary: currentGlossary });
    if (glossaryKeyInput) glossaryKeyInput.value = '';
    if (glossaryValInput) glossaryValInput.value = '';
    renderGlossaryList();
    showToast(existed ? ti('toastTermUpdated') : ti('toastTermAdded', { term: key }), 'success');
  }

  if (btnAddGlossary) {
    btnAddGlossary.addEventListener('click', upsertGlossaryTerm);
  }
  if (glossaryValInput) {
    glossaryValInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        upsertGlossaryTerm();
      }
    });
  }

  if (glossarySearchInput) {
    let searchTimer = null;
    const syncClearBtn = () => {
      if (btnClearGlossarySearch) {
        btnClearGlossarySearch.style.display = glossarySearchInput.value.length > 0 ? 'inline-flex' : 'none';
      }
    };
    glossarySearchInput.addEventListener('input', () => {
      syncClearBtn();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        glossaryQuery = glossarySearchInput.value;
        renderGlossaryList();
      }, 100);
    });
    if (btnClearGlossarySearch) {
      btnClearGlossarySearch.addEventListener('click', () => {
        glossarySearchInput.value = '';
        glossaryQuery = '';
        syncClearBtn();
        renderGlossaryList();
        glossarySearchInput.focus();
      });
    }
  }

  if (btnExportGlossary) {
    btnExportGlossary.addEventListener('click', () => {
      const entries = Object.keys(currentGlossary).length;
      if (entries === 0) {
        showToast(ti('toastGlossaryEmpty'), 'error');
        return;
      }
      const exportData = {
        _meta: {
          app: 'TransChat',
          version: chrome.runtime?.getManifest?.().version || '2.3.1',
          exportedAt: new Date().toISOString(),
          entryCount: entries
        },
        glossary: currentGlossary
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transchat-glossary-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(ti('toastExportedTerms', { n: entries }), 'success');
    });
  }

  if (btnImportGlossary && glossaryFileInput) {
    btnImportGlossary.addEventListener('click', () => glossaryFileInput.click());
    glossaryFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          let importedGlossary = null;
          if (parsed.glossary && typeof parsed.glossary === 'object' && !Array.isArray(parsed.glossary)) {
            importedGlossary = parsed.glossary;
          } else if (typeof parsed === 'object' && !Array.isArray(parsed) && !parsed._meta) {
            importedGlossary = parsed;
          }
          if (!importedGlossary || Object.keys(importedGlossary).length === 0) {
            showToast(ti('toastNoGlossaryEntries'), 'error');
            return;
          }
          for (const [k, v] of Object.entries(importedGlossary)) {
            if (typeof k !== 'string' || typeof v !== 'string') {
              showToast(ti('toastInvalidGlossaryFmt'), 'error');
              return;
            }
          }
          const normMap = new Map();
          for (const [k, v] of Object.entries(currentGlossary)) {
            normMap.set(normalizeGlossaryKey(k), [k, v]);
          }
          let newCount = 0;
          let updatedCount = 0;
          for (const [rawK, rawV] of Object.entries(importedGlossary)) {
            const k = rawK.trim().normalize('NFC');
            const v = rawV.trim();
            const norm = normalizeGlossaryKey(k);
            if (!norm || !v) continue;
            if (normMap.has(norm)) {
              updatedCount++;
              normMap.delete(norm);
            } else {
              newCount++;
            }
            normMap.set(norm, [k, v]);
          }
          const merged = {};
          for (const [k, v] of normMap.values()) merged[k] = v;
          currentGlossary = merged;
          chrome.storage.local.set({ customGlossary: currentGlossary });
          if (newCount > 0 || updatedCount > 0) {
            chrome.runtime.sendMessage({ action: 'clearCache' }, () => { void chrome.runtime.lastError; });
          }
          renderGlossaryList();
          showToast(ti('toastImportedTerms', { added: newCount, updated: updatedCount }), 'success');
        } catch {
          showToast(ti('toastParseJsonFailed'), 'error');
        }
      };
      reader.readAsText(file);
      glossaryFileInput.value = '';
    });
  }

  // --- Custom Macros ---
  let currentMacros = Array.isArray(settings.customMacros) ? settings.customMacros : [
    { id: 'm1', label: 'Konnichiwa', text: 'こんにちは！', meaning: 'Hello' },
    { id: 'm2', label: 'Otsukare', text: 'お疲れ様でした！', meaning: 'Good work' },
    { id: 'm3', label: 'Tasukaru', text: '助かる！', meaning: 'So helpful' },
    { id: 'm4', label: 'Kusa', text: '草ｗｗｗ', meaning: 'lol' },
    { id: 'm5', label: 'Mata ne', text: 'またね～！', meaning: 'See you next time' }
  ];

  function renderMacrosList() {
    if (!macrosList) return;
    macrosList.textContent = '';
    if (currentMacros.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = ti('popMacrosEmpty');
      macrosList.appendChild(empty);
      return;
    }

    currentMacros.forEach((macro, idx) => {
      const item = document.createElement('div');
      item.className = 'list-item';
      const main = document.createElement('div');
      main.className = 'list-item-main';
      main.title = `${macro.text}${macro.meaning ? ` (${macro.meaning})` : ''}`;

      const kEl = document.createElement('span');
      kEl.className = 'list-key';
      kEl.textContent = macro.label;
      const sep = document.createElement('span');
      sep.className = 'list-sep';
      sep.textContent = '->';
      const vEl = document.createElement('span');
      vEl.className = 'list-val';
      vEl.textContent = macro.meaning ? `${macro.text} (${macro.meaning})` : macro.text;
      main.append(kEl, sep, vEl);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-del-item';
      del.title = ti('popDelMacroTip');
      del.appendChild(createIcon('x', 13));
      del.addEventListener('click', () => {
        currentMacros.splice(idx, 1);
        chrome.storage.local.set({ customMacros: currentMacros });
        renderMacrosList();
        showToast(ti('toastMacroRemoved'));
      });

      item.append(main, del);
      macrosList.appendChild(item);
    });
  }

  if (btnAddMacro) {
    btnAddMacro.addEventListener('click', () => {
      const label = (macroLabelInput?.value || '').trim();
      const text = (macroTextInput?.value || '').trim();
      const meaning = (macroMeaningInput?.value || '').trim();
      if (!label || !text) {
        showToast(ti('toastMacroFields'), 'error');
        return;
      }
      currentMacros.push({ id: `m_${Date.now()}`, label, text, meaning });
      chrome.storage.local.set({ customMacros: currentMacros });
      if (macroLabelInput) macroLabelInput.value = '';
      if (macroTextInput) macroTextInput.value = '';
      if (macroMeaningInput) macroMeaningInput.value = '';
      renderMacrosList();
      showToast(ti('toastTermAdded', { term: label }), 'success');
    });
  }

  if (btnExportMacros) {
    btnExportMacros.addEventListener('click', () => {
      if (currentMacros.length === 0) {
        showToast(ti('toastNoMacrosExport'), 'error');
        return;
      }
      const exportData = {
        _meta: {
          app: 'TransChat',
          version: chrome.runtime?.getManifest?.().version || '2.3.1',
          exportedAt: new Date().toISOString(),
          type: 'macros',
          count: currentMacros.length
        },
        macros: currentMacros
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transchat-macros-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(ti('toastExportedMacros', { n: currentMacros.length }), 'success');
    });
  }

  if (btnImportMacros && macrosFileInput) {
    btnImportMacros.addEventListener('click', () => macrosFileInput.click());
    macrosFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          const importedMacros = Array.isArray(parsed.macros) ? parsed.macros : (Array.isArray(parsed) ? parsed : null);
          if (!importedMacros || importedMacros.length === 0) {
            showToast(ti('toastNoMacrosFound'), 'error');
            return;
          }
          const valid = importedMacros.filter((m) => m && typeof m.label === 'string' && typeof m.text === 'string');
          if (valid.length === 0) {
            showToast(ti('toastInvalidMacroFmt'), 'error');
            return;
          }
          currentMacros = valid;
          chrome.storage.local.set({ customMacros: currentMacros });
          renderMacrosList();
          showToast(ti('toastImportedMacros', { n: valid.length }), 'success');
        } catch {
          showToast(ti('toastParseJsonFailed'), 'error');
        } finally {
          macrosFileInput.value = '';
        }
      };
      reader.readAsText(file);
    });
  }

  // Apply unified i18n now that all renderers are defined
  applyPopupI18n(currentUiLang);

  // --- Stats & Clear Cache ---
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getStats' });
    const cnt = response && response.count !== undefined ? response.count : (settings.translatedCount || 0);
    if (statsCount) statsCount.textContent = Number(cnt).toLocaleString();
  } catch {
    if (statsCount) statsCount.textContent = Number(settings.translatedCount || 0).toLocaleString();
  }

  if (btnClearCache) {
    btnClearCache.addEventListener('click', async () => {
      try {
        await chrome.runtime.sendMessage({ action: 'clearCache' });
        refreshMasterPower();
        if (document.getElementById('tabStats')?.classList.contains('active')) {
          loadDetailedStats();
        }
        showToast(ti('toastCacheCleared'), 'success');
      } catch {}
    });
  }

  function getLanguageName(code) {
    if (!code) return 'Unknown';
    const found = supportedLangs.find((l) => l.code.toLowerCase() === code.toLowerCase());
    return found ? `${found.name} (${code.toUpperCase()})` : code.toUpperCase();
  }

  async function loadDetailedStats() {
    try {
      const res = await chrome.runtime.sendMessage({ action: 'getDetailedStats' });
      if (!res) return;

      const totalCount = res.totalCount || 0;
      const cacheCount = res.cacheSize || 0;
      const glossaryCount = res.glossarySize || 0;
      const stats = res.stats || {};
      const langBreakdown = stats.langBreakdown || {};
      const glossaryHits = stats.glossaryHits || {};
      const dailyCounts = stats.dailyCounts || {};

      const todayKey = new Date().toISOString().slice(0, 10);
      if (statTotalTranslated) statTotalTranslated.textContent = totalCount.toLocaleString();
      if (statTodayCount) statTodayCount.textContent = (dailyCounts[todayKey] || 0).toLocaleString();
      if (statCacheSize) statCacheSize.textContent = cacheCount.toLocaleString();
      if (statGlossarySize) statGlossarySize.textContent = glossaryCount.toLocaleString();

      const makeEmptyState = (text) => {
        const div = document.createElement('div');
        div.className = 'empty-state';
        div.textContent = text;
        return div;
      };

      const makeStatBarItem = (titleText, countVal, pct) => {
        const item = document.createElement('div');
        item.className = 'stat-bar-item';

        const header = document.createElement('div');
        header.className = 'stat-bar-header';
        const title = document.createElement('span');
        title.className = 'stat-bar-title';
        title.textContent = titleText;
        const countEl = document.createElement('span');
        countEl.className = 'stat-bar-count';
        countEl.textContent = countVal.toLocaleString();
        header.append(title, countEl);

        const track = document.createElement('div');
        track.className = 'stat-bar-track';
        const fill = document.createElement('div');
        fill.className = 'stat-bar-fill';
        fill.style.width = `${pct}%`;
        track.appendChild(fill);

        item.append(header, track);
        return item;
      };

      if (statLangBreakdown) {
        statLangBreakdown.replaceChildren();
        const entries = Object.entries(langBreakdown).sort((a, b) => b[1] - a[1]);
        if (entries.length === 0) {
          statLangBreakdown.appendChild(makeEmptyState(ti('popNoLangData')));
        } else {
          const maxVal = entries[0][1] || 1;
          entries.slice(0, 5).forEach(([code, count]) => {
            const pct = Math.min(100, Math.round((count / maxVal) * 100));
            statLangBreakdown.appendChild(makeStatBarItem(getLanguageName(code), count, pct));
          });
        }
      }

      if (statGlossaryHits) {
        statGlossaryHits.replaceChildren();
        const entries = Object.entries(glossaryHits).sort((a, b) => b[1] - a[1]);
        if (entries.length === 0) {
          statGlossaryHits.appendChild(makeEmptyState(ti('popNoGlossaryHits')));
        } else {
          const maxVal = entries[0][1] || 1;
          entries.slice(0, 5).forEach(([term, count]) => {
            const pct = Math.min(100, Math.round((count / maxVal) * 100));
            statGlossaryHits.appendChild(makeStatBarItem(term, count, pct));
          });
        }
      }

      if (statDailyChart) {
        statDailyChart.replaceChildren();
        const days = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          days.push(d.toISOString().slice(0, 10));
        }
        const counts = days.map((day) => dailyCounts[day] || 0);
        const maxDaily = Math.max(...counts, 1);
        const hasAny = counts.some((c) => c > 0);
        if (!hasAny && totalCount === 0) {
          statDailyChart.appendChild(makeEmptyState(ti('popNoActivity')));
        } else {
          days.forEach((day, idx) => {
            const count = counts[idx];
            const pct = Math.min(100, Math.round((count / maxDaily) * 100));
            const dayLabel = new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

            const row = document.createElement('div');
            row.className = 'stat-daily-item';

            const dateEl = document.createElement('span');
            dateEl.className = 'stat-daily-date';
            dateEl.textContent = dayLabel;

            const track = document.createElement('div');
            track.className = 'stat-daily-track';
            const fill = document.createElement('div');
            fill.className = 'stat-daily-fill';
            fill.style.width = `${pct}%`;
            track.appendChild(fill);

            const countEl = document.createElement('span');
            countEl.className = 'stat-daily-count';
            countEl.textContent = count.toLocaleString();

            row.append(dateEl, track, countEl);
            statDailyChart.appendChild(row);
          });
        }
      }
    } catch {}
  }

  if (btnResetStats) {
    btnResetStats.addEventListener('click', async () => {
      try {
        await chrome.runtime.sendMessage({ action: 'resetStats' });
        if (statsCount) statsCount.textContent = '0';
        loadDetailedStats();
        showToast(ti('toastStatsReset'), 'success');
      } catch {
        showToast(ti('toastStatsResetFailed'), 'error');
      }
    });
  }

  // --- Stream Archive (History / SuperChats / Bookmarks) ---
  let fullChatHistory = [];
  let fullSuperChats = [];
  let fullBookmarks = [];
  let activeHistorySubtab = 'all';

  if (historySubtabs) {
    historySubtabs.querySelectorAll('.subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        historySubtabs.querySelectorAll('.subtab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeHistorySubtab = btn.dataset.subtab || 'all';
        loadChatHistory();
      });
    });
  }

  async function loadChatHistory() {
    if (!historyListContainer) return;
    try {
      if (activeHistorySubtab === 'all') {
        const res = await chrome.runtime.sendMessage({ action: 'getChatHistory' });
        fullChatHistory = (res && Array.isArray(res.history)) ? res.history.slice().reverse() : [];
      } else if (activeHistorySubtab === 'superchats') {
        const res = await chrome.runtime.sendMessage({ action: 'getSuperChatHistory' });
        fullSuperChats = (res && Array.isArray(res.superChats)) ? res.superChats.slice().reverse() : [];
      } else if (activeHistorySubtab === 'bookmarks') {
        const res = await chrome.runtime.sendMessage({ action: 'getBookmarks' });
        fullBookmarks = (res && Array.isArray(res.bookmarks)) ? res.bookmarks.slice().reverse() : [];
      }
      renderChatHistory();
    } catch {}
  }

  function makeCopyButton(textToCopy) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.title = ti('popCopy');
    btn.appendChild(createIcon('copy', 12));
    const lbl = document.createElement('span');
    lbl.textContent = ti('popCopy');
    btn.appendChild(lbl);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(textToCopy || '').then(() => {
        btn.textContent = '';
        btn.appendChild(createIcon('check', 12));
        const ok = document.createElement('span');
        ok.textContent = ti('popCopied');
        btn.appendChild(ok);
        setTimeout(() => {
          btn.textContent = '';
          btn.appendChild(createIcon('copy', 12));
          const again = document.createElement('span');
          again.textContent = ti('popCopy');
          btn.appendChild(again);
        }, 1200);
      }).catch(() => {});
    });
    return btn;
  }

  function renderChatHistory() {
    if (!historyListContainer) return;
    const query = (historySearchInput?.value || '').toLowerCase().trim();
    const sourceArr = activeHistorySubtab === 'superchats'
      ? fullSuperChats
      : (activeHistorySubtab === 'bookmarks' ? fullBookmarks : fullChatHistory);

    const filtered = sourceArr.filter((item) => {
      if (!query) return true;
      return (
        (item.author && item.author.toLowerCase().includes(query)) ||
        (item.originalText && item.originalText.toLowerCase().includes(query)) ||
        (item.translation && item.translation.toLowerCase().includes(query)) ||
        (item.videoTitle && item.videoTitle.toLowerCase().includes(query)) ||
        (item.amount && item.amount.toLowerCase().includes(query)) ||
        (item.romaji && item.romaji.toLowerCase().includes(query))
      );
    });

    if (historyCountBadge) historyCountBadge.textContent = String(filtered.length);
    historyListContainer.textContent = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = query
        ? ti('popHistNoMatch')
        : (activeHistorySubtab === 'superchats'
            ? ti('popHistEmptySC')
            : (activeHistorySubtab === 'bookmarks'
                ? ti('popHistEmptyBookmarks')
                : ti('popHistEmptyAll')));
      historyListContainer.appendChild(empty);
      return;
    }

    for (const item of filtered) {
      const card = document.createElement('div');
      card.className = `history-item${activeHistorySubtab === 'superchats' ? ' is-sc' : (activeHistorySubtab === 'bookmarks' ? ' is-pin' : '')}`;

      const top = document.createElement('div');
      top.className = 'history-item-top';

      const meta = document.createElement('div');
      meta.className = 'history-meta';
      const plat = document.createElement('span');
      const isTwitch = item.platform === 'twitch';
      plat.className = `history-platform-badge${isTwitch ? ' twitch' : ''}`;
      plat.textContent = isTwitch ? 'Twitch' : 'YouTube';

      const author = document.createElement('span');
      author.className = 'history-author';
      author.textContent = activeHistorySubtab === 'bookmarks'
        ? (item.timestampStr || 'Moment')
        : (item.author || 'Viewer');
      meta.append(plat, author);
      top.appendChild(meta);

      if (activeHistorySubtab === 'superchats') {
        const amt = document.createElement('span');
        amt.className = 'sc-amount-badge';
        amt.textContent = item.amount || 'SuperChat';
        top.appendChild(amt);
      } else {
        const right = document.createElement('span');
        right.className = 'history-time';
        if (activeHistorySubtab === 'bookmarks') {
          right.textContent = item.videoTitle || '';
        } else if (item.timestamp) {
          right.textContent = new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        top.appendChild(right);
      }
      card.appendChild(top);

      if (item.originalText) {
        const raw = document.createElement('div');
        raw.className = 'history-raw';
        const hasRomaji = item.romaji && item.romaji !== item.originalText && item.romaji !== item.translation;
        raw.textContent = hasRomaji ? `${item.originalText} (${item.romaji})` : item.originalText;
        card.appendChild(raw);
      }

      const tlText = item.translation || item.originalText || '';
      if (tlText) {
        const trans = document.createElement('div');
        trans.className = 'history-trans';
        trans.textContent = tlText;
        card.appendChild(trans);
      }

      if (activeHistorySubtab === 'bookmarks' && item.url) {
        let seekUrl = item.url;
        if (item.seconds > 0 && !seekUrl.includes('&t=') && !seekUrl.includes('?t=')) {
          seekUrl = seekUrl.includes('?') ? `${seekUrl}&t=${Math.floor(item.seconds)}s` : `${seekUrl}?t=${Math.floor(item.seconds)}s`;
        }
        const a = document.createElement('a');
        a.className = 'history-bookmark-link';
        a.href = seekUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = ti('popOpenAt', { time: item.timestampStr || '0:00' });
        card.appendChild(a);
      }

      const actions = document.createElement('div');
      actions.className = 'history-item-actions';
      actions.appendChild(makeCopyButton(tlText || item.url || ''));
      card.appendChild(actions);

      historyListContainer.appendChild(card);
    }
  }

  if (historySearchInput) {
    historySearchInput.addEventListener('input', () => renderChatHistory());
  }

  if (btnClearHistory) {
    btnClearHistory.addEventListener('click', async () => {
      try {
        if (activeHistorySubtab === 'all') {
          await chrome.runtime.sendMessage({ action: 'clearChatHistory' });
          fullChatHistory = [];
          showToast(ti('toastChatCleared'), 'success');
        } else if (activeHistorySubtab === 'superchats') {
          await chrome.runtime.sendMessage({ action: 'clearSuperChatHistory' });
          fullSuperChats = [];
          showToast(ti('toastSCCleared'), 'success');
        } else if (activeHistorySubtab === 'bookmarks') {
          await chrome.runtime.sendMessage({ action: 'clearBookmarks' });
          fullBookmarks = [];
          showToast(ti('toastBookmarksCleared'), 'success');
        }
        renderChatHistory();
      } catch {}
    });
  }

  // --- Backup, Restore & Factory Reset ---
  if (btnExportFullBackup) {
    btnExportFullBackup.addEventListener('click', async () => {
      try {
        const allData = await chrome.storage.local.get(null);
        const backupPayload = {
          app: 'TransChat',
          version: chrome.runtime?.getManifest?.().version || '2.3.1',
          exportedAt: new Date().toISOString(),
          data: allData
        };
        const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `TransChat_Backup_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(ti('toastBackupExported'), 'success');
      } catch {
        showToast(ti('toastExportFailed'), 'error');
      }
    });
  }

  if (btnImportFullBackup && fullBackupFileInput) {
    btnImportFullBackup.addEventListener('click', () => {
      fullBackupFileInput.value = '';
      fullBackupFileInput.click();
    });

    fullBackupFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const parsed = JSON.parse(event.target.result);
          if (!parsed || (parsed.app !== 'TransChat' && !parsed.data && !parsed.targetLang)) {
            showToast(ti('toastInvalidBackup'), 'error');
            return;
          }
          await chrome.storage.local.set(parsed.data || parsed);
          showToast(ti('toastBackupRestored'), 'success');
          setTimeout(() => window.location.reload(), 700);
        } catch {
          showToast(ti('toastParseBackupFailed'), 'error');
        }
      };
      reader.readAsText(file);
    });
  }

  if (btnFactoryReset) {
    btnFactoryReset.addEventListener('click', async () => {
      if (!confirm(ti('confirmFactoryReset'))) return;
      try {
        await chrome.storage.local.clear();
        await chrome.runtime.sendMessage({ action: 'resetFactoryDefaults' });
        showToast(ti('toastResetComplete'), 'success');
        setTimeout(() => window.location.reload(), 700);
      } catch {
        showToast(ti('toastResetFailed'), 'error');
      }
    });
  }

  // --- Contextual Active Stream / Channel Detection ---
  function enableQuickExclude(channelLabel) {
    if (!btnQuickExcludeChannel || !channelLabel) return;
    btnQuickExcludeChannel.style.display = 'inline-flex';
    btnQuickExcludeChannel.disabled = false;
    btnQuickExcludeChannel.title = `${ti('channelExclude')}: ${channelLabel}`;
    btnQuickExcludeChannel.onclick = () => addExcludedChannel(channelLabel);
  }

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs && tabs[0];
    if (!activeTab) return;

    try {
      const u = new URL(activeTab.url || '');
      if (u.hostname.endsWith('youtube.com')) {
        const m = u.pathname.match(/^\/@([^/?#]+)/);
        if (m) enableQuickExclude(`@${decodeURIComponent(m[1])}`);
      }
    } catch {}

    chrome.tabs.sendMessage(activeTab.id, { action: 'getStreamerName' }, (response) => {
      if (chrome.runtime.lastError || !response || !response.channelName) return;

      enableQuickExclude(response.channelName);

      const streamerBar = document.getElementById('streamerBar');
      const streamerNameLabel = document.getElementById('currentStreamerName');
      const btnSaveStreamer = document.getElementById('btnSaveStreamerProfile');

      if (streamerBar && streamerNameLabel && btnSaveStreamer) {
        streamerBar.classList.add('is-visible');
        streamerNameLabel.textContent = response.channelName;
        btnSaveStreamer.disabled = false;
        btnSaveStreamer.onclick = () => {
          chrome.storage.local.get(['streamerProfiles', 'targetLang', 'displayContent'], (data) => {
            const profiles = data.streamerProfiles || {};
            profiles[response.channelName] = {
              targetLang: data.targetLang || 'en',
              displayContent: data.displayContent || 'both'
            };
            chrome.storage.local.set({ streamerProfiles: profiles }, () => {
              showToast(ti('toastProfileSaved', { channel: response.channelName }), 'success');
              chrome.tabs.sendMessage(activeTab.id, {
                action: 'broadcastStreamerProfileUpdate',
                channelName: response.channelName
              }, () => {
                void chrome.runtime.lastError;
              });
            });
          });
        };
      }
    });
  });
});
