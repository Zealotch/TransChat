// content-comments.js - TransChat Regular Video Comments & Interactive Reverse Translator Engine
(function () {
  'use strict';

  console.log('[TransChat] Video Comments & Input Translator Script loaded.');

  const {
    isExtensionValid,
    safeSendMessage,
    formatTime,
    QUICK_LANGUAGES,
    showToast,
    parseSlashCommand
  } = window.TransChatCore;

  function safeStorageSet(obj) {
    if (!isExtensionValid()) return;
    try {
      chrome.storage.local.set(obj);
    } catch (e) {}
  }

  let settings = {
    targetLang: 'en',
    sourceLang: 'auto',
    uiLanguage: 'auto',
    reverseTargetLang: 'ja',
    enableLiveChat: true,
    enableComments: true,
    autoTranslateComments: true,
    bilingualDisplay: true,
    displayContent: 'both',
    romajiMode: 'ja',
    fontSize: '13',
    textColor: '#38bdf8',
    ocrShortcut: { altKey: true, ctrlKey: false, shiftKey: false, key: 'x', label: 'Alt + X' }
  };

  function t(key, params = null) {
    const i18n = window.TransChatI18n;
    return i18n && typeof i18n.t === 'function' ? i18n.t(key, settings.uiLanguage || 'auto', params) : key;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgIcon(name, size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'chevronDown' || name === 'check' ? '2.2' : '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const add = (tag, attrs) => {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.appendChild(el);
    };

    if (name === 'languages') {
      add('path', { d: 'm5 8 6 6' });
      add('path', { d: 'm4 14 6-6 2-3' });
      add('path', { d: 'M2 5h12' });
      add('path', { d: 'M7 2h1' });
      add('path', { d: 'm22 22-5-10-5 10' });
      add('path', { d: 'M14 18h6' });
    } else if (name === 'arrowRight') {
      add('path', { d: 'M5 12h14' });
      add('path', { d: 'm12 5 7 7-7 7' });
    } else if (name === 'chevronDown') {
      add('polyline', { points: '6 9 12 15 18 9' });
    } else if (name === 'search') {
      add('circle', { cx: '11', cy: '11', r: '8' });
      add('path', { d: 'm21 21-4.3-4.3' });
    } else if (name === 'x') {
      add('path', { d: 'M18 6 6 18' });
      add('path', { d: 'm6 6 12 12' });
    } else if (name === 'check') {
      add('polyline', { points: '20 6 9 17 4 12' });
    } else if (name === 'sparkles') {
      add('path', { d: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z' });
    } else if (name === 'pointerClick') {
      add('path', { d: 'M14 4.1 12 6' });
      add('path', { d: 'm5.1 8-2.9-.8' });
      add('path', { d: 'm6 12-1.9 2' });
      add('path', { d: 'M7.2 2.2 8 5.1' });
      add('path', { d: 'M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z' });
    } else if (name === 'ocrSnip') {
      add('path', { d: 'M4 7V5a1 1 0 0 1 1-1h2' });
      add('path', { d: 'M17 4h2a1 1 0 0 1 1 1v2' });
      add('path', { d: 'M20 17v2a1 1 0 0 1-1 1h-2' });
      add('path', { d: 'M7 20H5a1 1 0 0 1-1-1v-2' });
      add('rect', { x: '7', y: '8', width: '10', height: '8', rx: '1.5' });
      add('circle', { cx: '12', cy: '12', r: '2' });
    }
    return svg;
  }

  function needsRomajiForText(text) {
    if (settings.displayContent === 'trans_only') return false;
    const mode = settings.romajiMode || 'ja';
    if (mode === 'off') return false;
    if (mode === 'all') return true;
    return /[\u3040-\u30FF\u4E00-\u9FFF]/.test(text);
  }

  // Load initial settings
  chrome.storage.local.get(
    [
      'targetLang',
      'sourceLang',
      'uiLanguage',
      'reverseTargetLang',
      'enableLiveChat',
      'enableComments',
      'autoTranslateComments',
      'bilingualDisplay',
      'displayContent',
      'romajiMode',
      'fontSize',
      'textColor',
      'ocrShortcut'
    ],
    (data) => {
      const migratedRomaji = data.romajiMode !== undefined
        ? data.romajiMode
        : (data.displayContent === 'trans_only' ? 'off' : 'ja');
      settings = { ...settings, ...data, romajiMode: migratedRomaji };
      applyThemeStyles();
      initCommentsObserver();
      injectReverseCommentTranslators();
    }
  );

  // Real-time settings sync & auto re-translate when language or mode changes
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      let shouldReapplyTheme = false;
      let shouldRetranslate = false;
      let shouldUpdateToggleUI = false;

      for (const [key, { newValue }] of Object.entries(changes)) {
        if (settings[key] !== undefined) {
          settings[key] = newValue;
        }
        if (key === 'fontSize' || key === 'textColor' || key === 'displayContent' || key === 'bilingualDisplay') {
          shouldReapplyTheme = true;
        }
        if (key === 'enableComments' || key === 'autoTranslateComments' || key === 'uiLanguage') {
          shouldUpdateToggleUI = true;
        }
        if (key === 'uiLanguage') {
          document.querySelectorAll('.transchat-btn-translate span').forEach((sp) => {
            const btn = sp.closest('.transchat-btn-translate');
            const box = btn?.closest('ytd-comment-renderer, ytd-comment-view-model')?.querySelector('.transchat-comment-box');
            const isShown = box && box.style.display !== 'none' && box.childElementCount > 0;
            sp.textContent = btn?.classList.contains('loading')
              ? t('commentTranslating')
              : (isShown ? t('commentShowOriginal') : t('commentTranslateBtn'));
          });
          updateReverseButtonLabels();
          if (typeof activePickerRefresh === 'function') activePickerRefresh();
        }
        if (key === 'targetLang' || key === 'sourceLang' || key === 'autoTranslateComments' || key === 'romajiMode') {
          shouldRetranslate = true;
        }
        if (key === 'reverseTargetLang') {
          updateReverseButtonLabels();
          if (typeof activePickerRefresh === 'function') activePickerRefresh();
        }
        if (key === 'ocrShortcut') {
          const ocrBtn = document.getElementById('transchat-player-ocr-btn');
          if (ocrBtn) {
            ocrBtn.removeAttribute('title');
            const kbd = ocrBtn.querySelector('.transchat-yt-tooltip kbd');
            if (kbd) {
              const sc = newValue || { altKey: true, ctrlKey: false, shiftKey: false, key: 'x' };
              const parts = [];
              if (sc.ctrlKey) parts.push('Ctrl');
              if (sc.altKey) parts.push('Alt');
              if (sc.shiftKey) parts.push('Shift');
              parts.push((sc.key || 'x').toUpperCase());
              kbd.textContent = parts.join('+');
            }
          }
        }
      }

      if (shouldReapplyTheme) applyThemeStyles();
      if (shouldUpdateToggleUI) updateCommentsHeaderToggleUI();

      if (shouldRetranslate) {
        console.log('[TransChat] Settings changed, re-translating visible comments to:', settings.targetLang);
        // Clear existing comment boxes & flags to force re-translation
        commentViewportObserver.disconnect();
        disconnectShortsViewportObserver();
        document.querySelectorAll('.transchat-comment-box').forEach((box) => box.remove());
        document.querySelectorAll('.transchat-btn-translate').forEach((btn) => btn.remove());
        document.querySelectorAll('.transchat-comment-translated').forEach((el) => el.classList.remove('transchat-comment-translated'));
        document.querySelectorAll('[data-transchat-done], [data-transchat-btn-injected], [data-transchat-pending], [data-transchat-observed], [data-transchat-orig-text]').forEach((el) => {
          el.dataset.transchatSeq = String((Number(el.dataset.transchatSeq || 0) + 1));
          delete el.dataset.transchatDone;
          delete el.dataset.transchatPending;
          delete el.dataset.transchatBtnInjected;
          delete el.dataset.transchatObserved;
          delete el.dataset.transchatOrigText;
          delete el.dataset.transchatVideoId;
        });
        scanAndQueueComments();
      } else {
        updateAllCommentsVisibility();
        if (changes.enableComments && changes.enableComments.newValue === true) {
          scanAndQueueComments();
        }
      }
    }
  });

  function applyThemeStyles() {
    const rawColor = String(settings.textColor || '').trim();
    const accent = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#38bdf8';
    const r = parseInt(accent.slice(1, 3), 16);
    const g = parseInt(accent.slice(3, 5), 16);
    const b = parseInt(accent.slice(5, 7), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    document.documentElement.style.setProperty('--transchat-font-size', `${settings.fontSize || 13}px`);
    document.documentElement.style.setProperty('--tc-accent', accent);
    document.documentElement.style.setProperty('--tc-switch-thumb-active', lum > 0.68 ? '#0e1015' : '#ffffff');
    document.documentElement.style.setProperty('--transchat-accent', accent);
    document.documentElement.style.setProperty('--transchat-color', accent);
    document.documentElement.setAttribute('data-transchat-mode', settings.displayContent || 'both');
    document.documentElement.classList.toggle('transchat-comments-hide-orig', settings.bilingualDisplay === false);
  }

  function updateAllCommentsVisibility() {
    const boxes = document.querySelectorAll('.transchat-comment-box');
    boxes.forEach((box) => {
      const show = Boolean(settings.enableComments);
      box.style.display = show ? 'block' : 'none';
      const parentComment = box.closest('ytd-comment-renderer, ytd-comment-view-model');
      if (parentComment) {
        parentComment.classList.toggle('transchat-comment-translated', show);
      }
    });

    const buttons = document.querySelectorAll('.transchat-btn-translate');
    buttons.forEach((btn) => {
      btn.style.display = settings.enableComments && !settings.autoTranslateComments ? 'inline-flex' : 'none';
    });
    updateCommentsHeaderToggleUI();
  }

  // ── Shorts Detection & Lifecycle State ─────────────────────────────────────
  const SHORTS_PANEL_SELECTOR = 'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"]';
  const SHORTS_RETRY_DELAYS = [100, 350, 800];

  let shortsViewportObserver = null;
  let shortsObserverRoot = null;
  let shortsPanelContentObserver = null;
  let shortsObservedContentPanel = null;
  let shortsVisibilityObserver = null;
  let shortsWatchedPanels = new WeakSet();
  let shortsRetryTimers = [];
  let shortsPanelScanTimer = null;
  let lastKnownPath = window.location.pathname;
  let lastShortsVideoId = '';

  function isShortsPage() {
    return window.location.pathname.startsWith('/shorts/');
  }

  function getActiveVideoId() {
    if (isShortsPage()) {
      const match = window.location.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,})/);
      return match ? match[1] : '';
    }
    return new URLSearchParams(window.location.search).get('v') || '';
  }

  function isPanelExpanded(panel) {
    if (!panel || !panel.isConnected) return false;
    const vis = panel.getAttribute('visibility');
    if (vis === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED') return true;
    if (vis === 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN') return false;
    const rect = panel.getBoundingClientRect();
    return rect.width > 120 && rect.height > 120;
  }

  function getShortsCommentPanels() {
    const all = Array.from(document.querySelectorAll(SHORTS_PANEL_SELECTOR));
    if (all.length <= 1) return all;
    const inShorts = all.filter((p) => p.closest('ytd-shorts, #anchored-panel'));
    return inShorts.length > 0 ? inShorts : all;
  }

  function getActiveShortsCommentsPanel() {
    if (!isShortsPage()) return null;
    const candidates = getShortsCommentPanels();
    for (const panel of candidates) {
      if (isPanelExpanded(panel)) return panel;
    }
    return null;
  }

  function findShortsScrollRoot(panel) {
    if (!panel) return null;
    const candidates = [
      panel.querySelector(':scope > #content'),
      panel.querySelector('#content'),
      panel.querySelector('ytd-section-list-renderer'),
      panel.querySelector('ytd-section-list-renderer #contents'),
      panel.querySelector('#contents'),
      panel
    ].filter(Boolean);

    for (const el of candidates) {
      try {
        const oy = window.getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') {
          return el;
        }
      } catch (e) {}
    }
    return candidates[0] || panel;
  }

  function disconnectShortsViewportObserver() {
    if (shortsViewportObserver) {
      shortsViewportObserver.disconnect();
      shortsViewportObserver = null;
    }
    shortsObserverRoot = null;
  }

  function disconnectShortsPanelContentObserver() {
    if (shortsPanelContentObserver) {
      shortsPanelContentObserver.disconnect();
      shortsPanelContentObserver = null;
    }
    shortsObservedContentPanel = null;
    if (shortsPanelScanTimer) {
      clearTimeout(shortsPanelScanTimer);
      shortsPanelScanTimer = null;
    }
  }

  function clearShortsRetryTimers() {
    shortsRetryTimers.forEach((id) => clearTimeout(id));
    shortsRetryTimers = [];
  }

  function cleanupShortsLifecycle(removeBars = false) {
    clearShortsRetryTimers();
    disconnectShortsViewportObserver();
    disconnectShortsPanelContentObserver();
    if (shortsVisibilityObserver) {
      shortsVisibilityObserver.disconnect();
      shortsVisibilityObserver = null;
    }
    shortsWatchedPanels = new WeakSet();
    if (removeBars) {
      document.querySelectorAll('.transchat-shorts-comments-bar').forEach((bar) => bar.remove());
    }
  }

  function isTransChatMutation(mutation) {
    const target = mutation.target;
    if (target && target.nodeType === 1 && target.closest('.transchat-comment-box, .transchat-btn-translate, .transchat-shorts-comments-bar, .transchat-comments-header-toggle')) {
      return true;
    }
    const touched = [...mutation.addedNodes, ...mutation.removedNodes];
    if (touched.length > 0 && touched.every((n) => n.nodeType === 1 && (
      n.classList?.contains('transchat-comment-box') ||
      n.classList?.contains('transchat-btn-translate') ||
      n.classList?.contains('transchat-shorts-comments-bar') ||
      n.classList?.contains('transchat-comments-header-toggle')
    ))) {
      return true;
    }
    return false;
  }

  function ensureShortsPanelContentObserver(panel) {
    if (!panel || !panel.isConnected) return;
    if (shortsObservedContentPanel === panel && shortsPanelContentObserver) return;

    disconnectShortsPanelContentObserver();
    shortsObservedContentPanel = panel;

    shortsPanelContentObserver = new MutationObserver((mutations) => {
      if (document.hidden || !isShortsPage()) return;
      if (!isPanelExpanded(panel)) return;
      const hasRelevant = mutations.some((m) => !isTransChatMutation(m));
      if (!hasRelevant) return;

      if (shortsPanelScanTimer) clearTimeout(shortsPanelScanTimer);
      shortsPanelScanTimer = setTimeout(() => {
        shortsPanelScanTimer = null;
        if (!isShortsPage() || !isPanelExpanded(panel)) return;
        injectShortsCommentsControlBar(panel);
        scanAndQueueComments(panel);
      }, 120);
    });

    shortsPanelContentObserver.observe(panel, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function attachShortsPanelVisibilityWatchers() {
    if (!isShortsPage()) return;
    const panels = getShortsCommentPanels();
    if (panels.length === 0) return;

    if (!shortsVisibilityObserver) {
      shortsVisibilityObserver = new MutationObserver((mutations) => {
        if (!isShortsPage()) return;
        for (const m of mutations) {
          if (m.type === 'attributes' && m.attributeName === 'visibility') {
            const panel = m.target;
            if (isPanelExpanded(panel)) {
              scheduleShortsSync();
            } else {
              disconnectShortsViewportObserver();
              disconnectShortsPanelContentObserver();
            }
          }
        }
      });
    }

    panels.forEach((panel) => {
      if (!shortsWatchedPanels.has(panel)) {
        shortsWatchedPanels.add(panel);
        shortsVisibilityObserver.observe(panel, {
          attributes: true,
          attributeFilter: ['visibility']
        });
      }
    });
  }

  function scheduleShortsSync() {
    if (!isShortsPage()) return;
    clearShortsRetryTimers();

    const runSync = () => {
      if (!isShortsPage()) return;
      attachShortsPanelVisibilityWatchers();
      const panel = getActiveShortsCommentsPanel();
      if (!panel) return;
      injectShortsCommentsControlBar(panel);
      ensureShortsPanelContentObserver(panel);
      scanAndQueueComments(panel);
    };

    runSync();
    SHORTS_RETRY_DELAYS.forEach((delay) => {
      const id = setTimeout(runSync, delay);
      shortsRetryTimers.push(id);
    });
  }

  function resetShortsCommentsState(cleanExistingBoxes = false) {
    clearShortsRetryTimers();
    commentsQueue = [];
    disconnectShortsViewportObserver();
    disconnectShortsPanelContentObserver();

    if (cleanExistingBoxes) {
      getShortsCommentPanels().forEach((panel) => {
        panel.querySelectorAll('ytd-comment-view-model, ytd-comment-renderer').forEach((node) => {
          reconcileRecycledCommentNode(node, true);
        });
      });
    }
  }

  function checkShortsNavigationChange() {
    const currentPath = window.location.pathname;
    const onShorts = isShortsPage();

    if (!onShorts) {
      if (lastShortsVideoId || shortsVisibilityObserver || shortsPanelContentObserver || shortsViewportObserver) {
        lastShortsVideoId = '';
        cleanupShortsLifecycle(true);
      }
      lastKnownPath = currentPath;
      return false;
    }

    const currentVideoId = getActiveVideoId();
    if (currentPath !== lastKnownPath || currentVideoId !== lastShortsVideoId) {
      const switchedShorts = Boolean(lastShortsVideoId && currentVideoId && lastShortsVideoId !== currentVideoId);
      lastKnownPath = currentPath;
      lastShortsVideoId = currentVideoId;
      resetShortsCommentsState(switchedShorts);
      attachShortsPanelVisibilityWatchers();
      scheduleShortsSync();
      return true;
    }

    return false;
  }

  // ── Comments Header Toggle (Watch & Shorts) ────────────────────────────────
  let _toggleRetryTimer = null;

  function buildCommentsControlChip(id, extraClass = '') {
    const toggleWrapper = document.createElement('div');
    if (id) toggleWrapper.id = id;
    toggleWrapper.className = `transchat-comments-header-toggle${extraClass ? ` ${extraClass}` : ''}`;

    const mainSeg = document.createElement('div');
    mainSeg.className = 'tc-chip-main';
    mainSeg.setAttribute('role', 'button');
    mainSeg.setAttribute('tabindex', '0');
    mainSeg.setAttribute('aria-label', t('commentsToggleTip'));

    const iconSpan = document.createElement('span');
    iconSpan.className = 'tc-chip-icon';
    iconSpan.appendChild(createSvgIcon('languages', 14));

    const labelSpan = document.createElement('span');
    labelSpan.className = 'tc-chip-label';
    labelSpan.textContent = t('commentsLabel');

    const switchSpan = document.createElement('span');
    switchSpan.className = 'tc-chip-switch';
    switchSpan.setAttribute('aria-hidden', 'true');
    const thumbSpan = document.createElement('span');
    thumbSpan.className = 'tc-chip-thumb';
    switchSpan.appendChild(thumbSpan);

    mainSeg.append(iconSpan, labelSpan, switchSpan);

    const divider = document.createElement('span');
    divider.className = 'tc-chip-divider';
    divider.setAttribute('aria-hidden', 'true');

    const modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'tc-chip-mode';
    modeBtn.setAttribute('aria-label', 'Switch Auto or Manual mode');

    const modeIcon = document.createElement('span');
    modeIcon.className = 'tc-chip-mode-icon';
    const modeLabel = document.createElement('span');
    modeLabel.className = 'tc-chip-mode-label';
    modeBtn.append(modeIcon, modeLabel);

    toggleWrapper.append(mainSeg, divider, modeBtn);

    const handleMainToggle = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const newState = !settings.enableComments;
      settings.enableComments = newState;
      safeStorageSet({ enableComments: newState });
      updateCommentsHeaderToggleUI();
      updateAllCommentsVisibility();
      if (newState) scanAndQueueComments();
    };

    mainSeg.addEventListener('click', handleMainToggle);
    mainSeg.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') handleMainToggle(e);
    });

    modeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!settings.enableComments) {
        settings.enableComments = true;
        safeStorageSet({ enableComments: true });
      }
      const newAuto = !settings.autoTranslateComments;
      settings.autoTranslateComments = newAuto;
      safeStorageSet({ autoTranslateComments: newAuto });
      updateCommentsHeaderToggleUI();
      if (newAuto) scanAndQueueComments();
      else updateAllCommentsVisibility();
    });

    return toggleWrapper;
  }

  function injectShortsCommentsControlBar(targetPanel = null) {
    if (!isShortsPage()) return;
    const panel = targetPanel || getActiveShortsCommentsPanel();
    if (!panel || !panel.isConnected) return;

    const existingBars = panel.querySelectorAll('.transchat-shorts-comments-bar');
    if (existingBars.length > 1) {
      for (let i = 1; i < existingBars.length; i++) existingBars[i].remove();
    }
    if (existingBars.length === 1 && existingBars[0].isConnected) {
      updateCommentsHeaderToggleUI();
      return;
    }

    const headerEl = panel.querySelector(':scope > #header') || panel.querySelector('ytd-engagement-panel-title-header-renderer');
    if (!headerEl) return;

    const bar = document.createElement('div');
    bar.id = 'transchat-shorts-comments-bar';
    bar.className = 'transchat-shorts-comments-bar';

    const chip = buildCommentsControlChip('transchat-shorts-comments-toggle', 'is-shorts-chip');
    bar.appendChild(chip);

    if (headerEl.parentElement === panel) {
      headerEl.insertAdjacentElement('afterend', bar);
    } else {
      const contentEl = panel.querySelector(':scope > #content');
      if (contentEl && contentEl.parentElement === panel) {
        panel.insertBefore(bar, contentEl);
      } else {
        headerEl.insertAdjacentElement('afterend', bar);
      }
    }

    updateCommentsHeaderToggleUI();
  }

  function injectCommentsHeaderToggle() {
    clearTimeout(_toggleRetryTimer);

    if (isShortsPage()) {
      attachShortsPanelVisibilityWatchers();
      const activePanel = getActiveShortsCommentsPanel();
      if (activePanel) {
        injectShortsCommentsControlBar(activePanel);
        ensureShortsPanelContentObserver(activePanel);
      }
      return;
    }

    // Already present and valid → just refresh state
    const existing = document.getElementById('transchat-comments-header-toggle');
    if (existing && document.body.contains(existing)) {
      updateCommentsHeaderToggleUI();
      return;
    }
    if (existing) existing.remove();

    // Strategy: Find the comments section's header renderer first.
    const commentsSection = document.querySelector('ytd-comments#comments, #comments');
    if (!commentsSection) {
      _toggleRetryTimer = setTimeout(injectCommentsHeaderToggle, 1500);
      return;
    }

    const headerRenderer = commentsSection.querySelector('ytd-comments-header-renderer');
    if (!headerRenderer) {
      _toggleRetryTimer = setTimeout(injectCommentsHeaderToggle, 1500);
      return;
    }

    const sortMenu = headerRenderer.querySelector('#sort-menu, yt-sort-filter-sub-menu-renderer, #filter-menu');
    const titleEl = headerRenderer.querySelector('#title');

    const toggleWrapper = buildCommentsControlChip('transchat-comments-header-toggle');

    let placed = false;

    if (sortMenu && sortMenu.parentElement) {
      sortMenu.parentElement.appendChild(toggleWrapper);
      placed = true;
    }

    if (!placed && titleEl && titleEl.parentElement) {
      titleEl.parentElement.appendChild(toggleWrapper);
      placed = true;
    }

    if (!placed) {
      headerRenderer.insertAdjacentElement('afterend', toggleWrapper);
    }

    updateCommentsHeaderToggleUI();
  }

  function updateCommentsHeaderToggleUI() {
    const wrappers = document.querySelectorAll('.transchat-comments-header-toggle');
    if (!wrappers.length) return;

    const isActive = Boolean(settings.enableComments);
    const isAuto = Boolean(settings.autoTranslateComments);

    wrappers.forEach((wrapper) => {
      wrapper.classList.toggle('is-active', isActive);

      const mainSeg = wrapper.querySelector('.tc-chip-main');
      if (mainSeg) {
        mainSeg.setAttribute('aria-pressed', String(isActive));
        mainSeg.title = t('commentsToggleTip');
      }

      const labelEl = wrapper.querySelector('.tc-chip-label');
      if (labelEl) {
        labelEl.textContent = t('commentsLabel');
      }

      const sw = wrapper.querySelector('.tc-chip-switch');
      if (sw) {
        sw.classList.toggle('on', isActive);
      }

      const modeBtn = wrapper.querySelector('.tc-chip-mode');
      if (modeBtn) {
        modeBtn.classList.toggle('is-auto', isAuto);
        modeBtn.classList.toggle('is-manual', !isAuto);
        modeBtn.title = isAuto ? t('commentsModeAutoTip') : t('commentsModeManualTip');
        const iconSlot = modeBtn.querySelector('.tc-chip-mode-icon');
        const textSlot = modeBtn.querySelector('.tc-chip-mode-label');
        if (iconSlot) iconSlot.replaceChildren(createSvgIcon(isAuto ? 'sparkles' : 'pointerClick', 13));
        if (textSlot) textSlot.textContent = isAuto ? t('commentsModeAuto') : t('commentsModeManual');
      }
    });
  }

  function findCommentTextElement(container) {
    if (!container) return null;
    return container.querySelector(
      '#content-text, yt-attributed-string#content-text, span.yt-core-attributed-string, [id="content-text"], .yt-core-attributed-string'
    );
  }

  function extractCommentText(contentEl) {
    if (!contentEl) return '';
    return (contentEl.innerText || contentEl.textContent || '').trim();
  }

  function findInsertionAnchor(container, textEl) {
    if (!textEl) return null;
    
    // Look for toolbar/actions container so we can place box directly above it
    const toolbar = findToolbarElement(container);
    if (toolbar && toolbar.parentNode) {
      return toolbar;
    }

    const expander = container.querySelector('#expander, ytd-expander, #content');
    if (expander && expander.contains(textEl)) {
      return expander;
    }
    const attributedStr = textEl.closest('yt-attributed-string');
    if (attributedStr) return attributedStr;

    return textEl;
  }

  function findToolbarElement(container) {
    return (
      container.querySelector('#action-buttons, #toolbar, ytd-comment-action-buttons-renderer, #actions, .ytd-comment-action-buttons-renderer') ||
      container.querySelector('#header-author, #header')
    );
  }

  function findManualButtonContainer(container) {
    if (container && container.closest(SHORTS_PANEL_SELECTOR)) {
      const innerToolbar = container.querySelector('ytd-comment-action-buttons-renderer #toolbar, #action-buttons #toolbar');
      if (innerToolbar) return innerToolbar;
    }
    return findToolbarElement(container);
  }

  function reconcileRecycledCommentNode(node, forceReset = false) {
    if (!node || !node.dataset) return false;
    const prevOrig = node.dataset.transchatOrigText;
    const prevVideoId = node.dataset.transchatVideoId || '';
    const activeVideoId = getActiveVideoId();
    const textEl = findCommentTextElement(node);
    const currentText = extractCommentText(textEl);

    const textChanged = prevOrig !== undefined && currentText !== prevOrig;
    const videoChanged = Boolean(prevVideoId && activeVideoId && prevVideoId !== activeVideoId);

    if (!forceReset && !textChanged && !videoChanged) {
      return false;
    }

    node.dataset.transchatSeq = String((Number(node.dataset.transchatSeq || 0) + 1));
    node.querySelectorAll('.transchat-comment-box').forEach((b) => b.remove());
    node.querySelectorAll('.transchat-btn-translate').forEach((b) => b.remove());
    node.classList.remove('transchat-comment-translated');
    delete node.dataset.transchatDone;
    delete node.dataset.transchatPending;
    delete node.dataset.transchatBtnInjected;
    delete node.dataset.transchatObserved;
    delete node.dataset.transchatOrigText;
    delete node.dataset.transchatVideoId;
    return true;
  }

  async function translateCommentNode(commentContainer, force = false) {
    if (!settings.enableComments) return;
    if (!force && !settings.autoTranslateComments) return;
    if (!force && commentContainer.dataset.transchatDone === 'true') return;

    const contentTextEl = findCommentTextElement(commentContainer);
    if (!contentTextEl) return;

    const text = extractCommentText(contentTextEl);
    if (!text || text.length === 0) return;

    const reqSeq = String((Number(commentContainer.dataset.transchatSeq || 0) + 1));
    const startVideoId = getActiveVideoId();
    commentContainer.dataset.transchatSeq = reqSeq;
    commentContainer.dataset.transchatOrigText = text;
    commentContainer.dataset.transchatVideoId = startVideoId;
    commentContainer.dataset.transchatPending = 'true';

    try {
      const response = await safeSendMessage({
        action: 'translate',
        text: text,
        sourceLang: settings.sourceLang,
        targetLang: settings.targetLang,
        isComment: true,
        needRomaji: needsRomajiForText(text),
        videoId: startVideoId
      });

      // Discard stale response if node detached, recycled, or user swiped to another Short
      if (
        !commentContainer.isConnected ||
        commentContainer.dataset.transchatSeq !== reqSeq ||
        (startVideoId && getActiveVideoId() && getActiveVideoId() !== startVideoId) ||
        extractCommentText(findCommentTextElement(commentContainer)) !== text
      ) {
        delete commentContainer.dataset.transchatPending;
        return;
      }

      if (!response || !response.success) {
        delete commentContainer.dataset.transchatPending;
        if (force) {
          showToast(t('commentTranslateFailed'), 'transchat-page-toast');
        }
        return;
      }

      commentContainer.dataset.transchatDone = 'true';
      delete commentContainer.dataset.transchatPending;

      // If text is trivial or already in the target language
      const isAlreadyTarget = response.isTrivial || (response.translation.trim().toLowerCase() === text.toLowerCase() && !response.romaji);
      if (isAlreadyTarget) {
        if (force) {
          let box = commentContainer.querySelector('.transchat-comment-box');
          if (!box) {
            box = document.createElement('div');
            box.className = 'transchat-comment-box';
            const toolbar = findToolbarElement(commentContainer);
            if (toolbar && toolbar.parentNode) {
              toolbar.parentNode.insertBefore(box, toolbar);
            } else if (contentTextEl && contentTextEl.parentNode) {
              contentTextEl.parentNode.insertBefore(box, contentTextEl.nextSibling);
            } else {
              commentContainer.appendChild(box);
            }
          }
          box.dataset.tcOrigText = text;
          const infoHdr = document.createElement('div');
          infoHdr.className = 'transchat-comment-header';
          const infoPill = document.createElement('span');
          infoPill.className = 'transchat-lang-pill';
          infoPill.textContent = 'INFO';
          infoHdr.appendChild(infoPill);

          const infoText = document.createElement('div');
          infoText.className = 'transchat-comment-text';
          infoText.style.opacity = '0.72';
          infoText.style.fontStyle = 'italic';
          infoText.textContent = t('commentAlreadyTarget', { lang: (settings.targetLang || 'EN').toUpperCase() });

          box.replaceChildren(infoHdr, infoText);
          box.style.display = 'block';
        }
        return;
      }

      // Create box only when there is an actual translation to display
      let box = commentContainer.querySelector('.transchat-comment-box');
      if (!box) {
        box = document.createElement('div');
        box.className = 'transchat-comment-box';

        const toolbar = findToolbarElement(commentContainer);
        if (toolbar && toolbar.parentNode) {
          toolbar.parentNode.insertBefore(box, toolbar);
        } else if (contentTextEl && contentTextEl.parentNode) {
          contentTextEl.parentNode.insertBefore(box, contentTextEl.nextSibling);
        } else {
          commentContainer.appendChild(box);
        }
      }

      const langLabel = (settings.targetLang || 'en').toUpperCase();
      const srcCode = response.detectedLang && response.detectedLang.toLowerCase() !== 'auto'
        ? response.detectedLang.toUpperCase()
        : '';
      const pillLabel = srcCode && srcCode !== langLabel ? `${srcCode} → ${langLabel}` : langLabel;
      const hasRomaji = Boolean(response.romaji && response.romaji !== response.translation && needsRomajiForText(text));
      box.classList.toggle('transchat-has-romaji', hasRomaji);
      box.dataset.tcOrigText = text;

      const transSection = document.createElement('div');
      transSection.className = 'transchat-comment-trans-section';

      const hdrDiv = document.createElement('div');
      hdrDiv.className = 'transchat-comment-header';
      const pillSpan = document.createElement('span');
      pillSpan.className = 'transchat-lang-pill';
      pillSpan.textContent = pillLabel;
      hdrDiv.appendChild(pillSpan);

      const textDiv = document.createElement('div');
      textDiv.className = 'transchat-comment-text';
      textDiv.textContent = response.translation;
      transSection.append(hdrDiv, textDiv);

      const children = [transSection];
      if (hasRomaji) {
        const romajiDiv = document.createElement('div');
        romajiDiv.className = 'transchat-comment-romaji';
        romajiDiv.textContent = response.romaji;
        children.push(romajiDiv);
      }

      box.replaceChildren(...children);
      box.style.display = settings.enableComments ? 'block' : 'none';
      commentContainer.classList.toggle('transchat-comment-translated', Boolean(settings.enableComments));
    } catch (err) {
      delete commentContainer.dataset.transchatPending;
      if (!err.message?.includes('Extension context invalidated')) {
        console.warn('[TransChat] Comment translate error:', err);
      }
    }
  }

  function injectManualButton(commentContainer) {
    const existingBtn = commentContainer.querySelector('.transchat-btn-translate');
    if (commentContainer.dataset.transchatBtnInjected === 'true' && existingBtn) return;

    const btnHost = findManualButtonContainer(commentContainer);
    if (!btnHost) return;

    const currentText = extractCommentText(findCommentTextElement(commentContainer));
    if (currentText) {
      commentContainer.dataset.transchatOrigText = currentText;
    }
    commentContainer.dataset.transchatVideoId = getActiveVideoId();
    commentContainer.dataset.transchatBtnInjected = 'true';

    const setManualBtnLabel = (targetBtn, label) => {
      const span = document.createElement('span');
      span.textContent = label;
      targetBtn.replaceChildren(createSvgIcon('languages', 13), span);
    };

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'transchat-btn-translate';
    setManualBtnLabel(btn, t('commentTranslateBtn'));
    btn.style.display = settings.enableComments && !settings.autoTranslateComments ? 'inline-flex' : 'none';

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      e.preventDefault();

      const freshText = extractCommentText(findCommentTextElement(commentContainer));
      let existingBox = commentContainer.querySelector('.transchat-comment-box');
      if (existingBox && existingBox.dataset.tcOrigText && freshText && existingBox.dataset.tcOrigText !== freshText) {
        existingBox.remove();
        existingBox = null;
        delete commentContainer.dataset.transchatDone;
      }

      if (existingBox && existingBox.childElementCount > 0) {
        const isVisible = existingBox.style.display !== 'none';
        existingBox.style.display = isVisible ? 'none' : 'block';
        commentContainer.classList.toggle('transchat-comment-translated', !isVisible);
        btn.classList.toggle('is-active', !isVisible);
        setManualBtnLabel(btn, isVisible ? t('commentTranslateBtn') : t('commentShowOriginal'));
      } else {
        btn.classList.add('loading');
        setManualBtnLabel(btn, t('commentTranslating'));
        await translateCommentNode(commentContainer, true);
        const createdBox = commentContainer.querySelector('.transchat-comment-box');
        btn.classList.remove('loading');
        const hasResult = Boolean(createdBox && createdBox.childElementCount > 0);
        btn.classList.toggle('is-active', hasResult);
        setManualBtnLabel(btn, hasResult ? t('commentShowOriginal') : t('commentTranslateBtn'));
      }
    });

    btnHost.appendChild(btn);
  }

  function processCommentElement(el) {
    if (!settings.enableComments) return;
    reconcileRecycledCommentNode(el);

    if (settings.autoTranslateComments) {
      translateCommentNode(el);
    } else {
      injectManualButton(el);
    }
  }

  function handleCommentIntersection(entries, observer) {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      observer.unobserve(el);
      if (!settings.enableComments) {
        delete el.dataset.transchatObserved;
        return;
      }
      reconcileRecycledCommentNode(el);
      if (el.dataset.transchatDone === 'true' || el.dataset.transchatPending === 'true') return;
      processCommentElement(el);
    });
  }

  const commentViewportObserver = new IntersectionObserver(
    handleCommentIntersection,
    { rootMargin: '250px 0px', threshold: 0.01 }
  );

  function getActiveViewportObserver(node) {
    if (!isShortsPage()) return commentViewportObserver;

    const panel = (node && node.closest(SHORTS_PANEL_SELECTOR)) || getActiveShortsCommentsPanel();
    if (!panel) return commentViewportObserver;

    const scrollRoot = findShortsScrollRoot(panel);
    if (!shortsViewportObserver || shortsObserverRoot !== scrollRoot) {
      disconnectShortsViewportObserver();
      shortsObserverRoot = scrollRoot;
      shortsViewportObserver = new IntersectionObserver(
        handleCommentIntersection,
        { root: scrollRoot, rootMargin: '180px 0px', threshold: 0.01 }
      );
    }
    return shortsViewportObserver;
  }

  let commentsQueue = [];
  let isProcessingComments = false;

  function scheduleCommentsProcessing() {
    if (isProcessingComments) return;
    if (commentsQueue.length === 0) return;

    isProcessingComments = true;

    requestAnimationFrame(() => {
      const batch = commentsQueue.splice(0, 15);
      batch.forEach((el) => {
        if (el && el.isConnected) processCommentElement(el);
      });
      isProcessingComments = false;

      if (commentsQueue.length > 0) {
        scheduleCommentsProcessing();
      }
    });
  }

  function scanAndQueueComments(rootNode = document) {
    // Always inject UI controls (toggle button & reply box TL) even if comment translation is currently turned OFF
    injectCommentsHeaderToggle();
    injectReverseCommentTranslators();

    if (!settings.enableComments) return;

    let scanRoot = rootNode;
    if (isShortsPage() && rootNode === document) {
      const activePanel = getActiveShortsCommentsPanel();
      if (!activePanel) return;
      scanRoot = activePanel;
      ensureShortsPanelContentObserver(activePanel);
    }

    const viewModels = scanRoot.querySelectorAll('ytd-comment-view-model, ytd-comment-renderer');
    const nodesToProcess = [];

    if (viewModels.length > 0) {
      viewModels.forEach((node) => nodesToProcess.push(node));
    } else {
      const threads = scanRoot.querySelectorAll('ytd-comment-thread-renderer, ytd-comment-thread-view-model');
      threads.forEach((node) => nodesToProcess.push(node));
    }

    nodesToProcess.forEach((node) => {
      reconcileRecycledCommentNode(node);

      if (!settings.autoTranslateComments && node.dataset.transchatBtnInjected === 'true' && !node.querySelector('.transchat-btn-translate')) {
        delete node.dataset.transchatBtnInjected;
      }

      if (node.dataset.transchatDone === 'true' || node.dataset.transchatPending === 'true') {
        return;
      }

      const textEl = findCommentTextElement(node);
      const text = extractCommentText(textEl);

      if (text && text.length > 0) {
        if (settings.autoTranslateComments) {
          if (node.dataset.transchatObserved !== 'true') {
            node.dataset.transchatObserved = 'true';
            const io = getActiveViewportObserver(node);
            io.observe(node);
          }
        } else if (node.dataset.transchatBtnInjected !== 'true' && !commentsQueue.includes(node)) {
          commentsQueue.push(node);
        }
      }
    });

    scheduleCommentsProcessing();
  }

  // ==========================================================================
  // Interactive Reverse Quick-Chat Translator & Reply Language Picker (Pure DOM)
  // ==========================================================================
  function renderReverseButtonContent(btn, isTranslating = false) {
    if (!btn) return;
    const targetLang = String(settings.reverseTargetLang || 'ja').toUpperCase();
    btn.title = t('chatReverseTip', { lang: targetLang });
    btn.textContent = '';

    const langIcon = document.createElement('span');
    langIcon.className = 'tc-rev-icon';
    langIcon.appendChild(createSvgIcon('languages', 14));
    btn.appendChild(langIcon);

    if (isTranslating) {
      const busyLabel = document.createElement('span');
      busyLabel.className = 'transchat-btn-label';
      busyLabel.textContent = t('commentTranslating');
      btn.appendChild(busyLabel);
      return;
    }

    const arrowIcon = document.createElement('span');
    arrowIcon.className = 'tc-rev-arrow';
    arrowIcon.appendChild(createSvgIcon('arrowRight', 11));
    btn.appendChild(arrowIcon);

    const langTrigger = document.createElement('span');
    langTrigger.className = 'tc-rev-lang-trigger';
    langTrigger.title = t('chatPickerReplyTitle');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'transchat-btn-label';
    labelSpan.textContent = targetLang;
    langTrigger.appendChild(labelSpan);

    const chevronSpan = document.createElement('span');
    chevronSpan.className = 'transchat-btn-arrow';
    chevronSpan.appendChild(createSvgIcon('chevronDown', 12));
    langTrigger.appendChild(chevronSpan);

    btn.appendChild(langTrigger);
  }

  function updateReverseButtonLabels() {
    document.querySelectorAll('.transchat-reverse-comment-btn').forEach((btn) => {
      renderReverseButtonContent(btn, btn.dataset.tcBusy === 'true');
    });
  }

  // Floating Reply Language Picker Overlay (Pure DOM API)
  let activePicker = null;
  let activePickerAnchor = null;
  let activePickerRefresh = null;
  let activePickerEscHandler = null;

  function closeQuickPicker() {
    if (activePicker) {
      activePicker.remove();
      activePicker = null;
    }
    if (activePickerAnchor) {
      activePickerAnchor.classList.remove('tc-active');
      activePickerAnchor.setAttribute('aria-expanded', 'false');
      activePickerAnchor = null;
    }
    if (activePickerEscHandler) {
      document.removeEventListener('keydown', activePickerEscHandler, true);
      activePickerEscHandler = null;
    }
    activePickerRefresh = null;
  }

  document.addEventListener('click', (e) => {
    if (
      activePicker &&
      !activePicker.contains(e.target) &&
      !e.target.closest('.transchat-reverse-comment-btn') &&
      !e.target.closest('.transchat-reverse-tl-btn')
    ) {
      closeQuickPicker();
    }
  });

  function openQuickLanguagePicker(anchorBtn, onSelected) {
    if (activePicker && activePickerAnchor === anchorBtn) {
      closeQuickPicker();
      return;
    }
    closeQuickPicker();

    const picker = document.createElement('div');
    picker.className = 'transchat-quick-lang-picker';
    picker.setAttribute('role', 'dialog');
    picker.setAttribute('aria-label', t('chatPickerReplyTitle'));

    const header = document.createElement('div');
    header.className = 'transchat-picker-header';

    const titleEl = document.createElement('span');
    titleEl.className = 'transchat-picker-title';
    titleEl.textContent = t('chatPickerReplyTitle');
    header.appendChild(titleEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'transchat-picker-close-btn';
    closeBtn.title = t('chatPickerCloseTip');
    closeBtn.setAttribute('aria-label', t('chatPickerCloseTip'));
    closeBtn.appendChild(createSvgIcon('x', 14));
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeQuickPicker();
    });
    header.appendChild(closeBtn);
    picker.appendChild(header);

    const searchWrap = document.createElement('div');
    searchWrap.className = 'transchat-picker-search';

    const searchIcon = document.createElement('span');
    searchIcon.className = 'transchat-picker-search-icon';
    searchIcon.appendChild(createSvgIcon('search', 14));
    searchWrap.appendChild(searchIcon);

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'transchat-picker-input';
    searchInput.placeholder = t('chatPickerSearchPh');
    searchInput.autocomplete = 'off';
    searchInput.spellcheck = false;
    searchWrap.appendChild(searchInput);
    picker.appendChild(searchWrap);

    const listEl = document.createElement('div');
    listEl.className = 'transchat-picker-list';
    listEl.setAttribute('role', 'listbox');
    picker.appendChild(listEl);

    function renderList(filter = '') {
      listEl.textContent = '';
      const currentLang = settings.reverseTargetLang || 'ja';
      const query = filter.trim().toLowerCase();
      const filtered = QUICK_LANGUAGES.filter(
        (l) =>
          !query ||
          l.name.toLowerCase().includes(query) ||
          l.code.toLowerCase().includes(query)
      );

      if (filtered.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'transchat-picker-empty';
        emptyEl.textContent = t('chatPickerNoMatch');
        listEl.appendChild(emptyEl);
        return;
      }

      filtered.forEach((lang) => {
        const isCurrent = lang.code === currentLang;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = isCurrent ? 'transchat-picker-item active' : 'transchat-picker-item';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(isCurrent));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'picker-name';
        nameSpan.textContent = lang.name;
        item.appendChild(nameSpan);

        const rightSpan = document.createElement('span');
        rightSpan.className = 'picker-right';

        const codeSpan = document.createElement('span');
        codeSpan.className = 'picker-code';
        codeSpan.textContent = lang.code.toUpperCase();
        rightSpan.appendChild(codeSpan);

        if (isCurrent) {
          const checkSpan = document.createElement('span');
          checkSpan.className = 'picker-check';
          checkSpan.appendChild(createSvgIcon('check', 13));
          rightSpan.appendChild(checkSpan);
        }

        item.appendChild(rightSpan);

        item.addEventListener('click', (e) => {
          e.stopPropagation();
          safeStorageSet({ reverseTargetLang: lang.code });
          settings.reverseTargetLang = lang.code;
          updateReverseButtonLabels();
          closeQuickPicker();
          if (onSelected) onSelected(lang.code);
        });

        listEl.appendChild(item);
      });
    }

    renderList();

    searchInput.addEventListener('input', (e) => {
      renderList(e.target.value);
    });
    searchInput.addEventListener('click', (e) => e.stopPropagation());
    const guardKeys = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeQuickPicker();
        return;
      }
      e.stopPropagation();
    };
    searchInput.addEventListener('keydown', guardKeys);
    searchInput.addEventListener('keyup', (e) => e.stopPropagation());
    searchInput.addEventListener('keypress', (e) => e.stopPropagation());

    document.body.appendChild(picker);

    // Clamp cleanly inside viewport (fixed positioning works on both /watch and /shorts)
    const rect = anchorBtn.getBoundingClientRect();
    const pickerRect = picker.getBoundingClientRect();
    const pickerW = pickerRect.width || 256;
    const pickerH = pickerRect.height || 292;
    const margin = 12;

    let topPos = rect.top - pickerH - 8;
    if (topPos < margin) {
      topPos = rect.bottom + 8;
    }
    topPos = Math.max(margin, Math.min(window.innerHeight - pickerH - margin, topPos));

    let leftPos = rect.left + rect.width / 2 - pickerW / 2;
    leftPos = Math.max(margin, Math.min(window.innerWidth - pickerW - margin, leftPos));

    picker.style.top = `${Math.round(topPos)}px`;
    picker.style.left = `${Math.round(leftPos)}px`;

    anchorBtn.classList.add('tc-active');
    anchorBtn.setAttribute('aria-expanded', 'true');
    activePicker = picker;
    activePickerAnchor = anchorBtn;

    activePickerRefresh = () => {
      titleEl.textContent = t('chatPickerReplyTitle');
      picker.setAttribute('aria-label', t('chatPickerReplyTitle'));
      closeBtn.title = t('chatPickerCloseTip');
      closeBtn.setAttribute('aria-label', t('chatPickerCloseTip'));
      searchInput.placeholder = t('chatPickerSearchPh');
      renderList(searchInput.value);
    };

    activePickerEscHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeQuickPicker();
      }
    };
    document.addEventListener('keydown', activePickerEscHandler, true);

    setTimeout(() => {
      if (activePicker === picker) searchInput.focus();
    }, 30);
  }

  function injectReverseCommentTranslators() {
    const commentBoxes = document.querySelectorAll('ytd-commentbox');

    commentBoxes.forEach((box) => {
      const buttonsContainer = box.querySelector('#buttons, #footer #buttons, #action-buttons, div#buttons.ytd-commentbox');
      if (!buttonsContainer) return;

      const existingBtns = buttonsContainer.querySelectorAll('.transchat-reverse-comment-btn');
      if (existingBtns.length > 1) {
        for (let i = 1; i < existingBtns.length; i++) {
          existingBtns[i].remove();
        }
      }
      if (existingBtns.length === 1) return;

      const inputEl = box.querySelector('#contenteditable-root, div#contenteditable-root, [contenteditable="true"]');
      if (!inputEl) return;

      const btn = document.createElement('button');
      btn.className = 'transchat-reverse-comment-btn';
      btn.type = 'button';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-expanded', 'false');
      renderReverseButtonContent(btn, false);

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Click on code or chevron opens/toggles language picker
        if (e.target.closest('.tc-rev-lang-trigger') || e.target.closest('.transchat-btn-arrow')) {
          openQuickLanguagePicker(btn, () => {
            triggerReverseCommentTranslation(inputEl, btn);
          });
          return;
        }

        triggerReverseCommentTranslation(inputEl, btn);
      });

      // Right-click opens language picker menu
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openQuickLanguagePicker(btn, () => {
          triggerReverseCommentTranslation(inputEl, btn);
        });
      });

      // Insert before Cancel button or prepend safely
      try {
        const cancelBtn = buttonsContainer.querySelector('#cancel-button');
        if (cancelBtn && cancelBtn.parentElement === buttonsContainer) {
          buttonsContainer.insertBefore(btn, cancelBtn);
        } else {
          buttonsContainer.prepend(btn);
        }
      } catch (e) {
        try { buttonsContainer.appendChild(btn); } catch (err) {}
      }

      // Attach Alt + Enter shortcut on the input box
      if (!inputEl.dataset.transchatKeyHooked) {
        inputEl.dataset.transchatKeyHooked = 'true';
        inputEl.addEventListener('keydown', (e) => {
          if (e.altKey && e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            triggerReverseCommentTranslation(inputEl, btn);
          }
        });
      }
    });
  }

  async function triggerReverseCommentTranslation(inputEl, btn) {
    if (!inputEl) return;

    let originalText = (inputEl.innerText || inputEl.textContent || '').trim();
    if (!originalText) return;

    let targetLanguage = settings.reverseTargetLang || 'ja';

    // Check for inline slash command (e.g. "/en halo apa kabar")
    const slashParsed = parseSlashCommand(originalText);
    if (slashParsed) {
      targetLanguage = slashParsed.targetLang;
      originalText = slashParsed.text;
    }

    if (btn) {
      btn.dataset.tcBusy = 'true';
      renderReverseButtonContent(btn, true);
    }

    try {
      const res = await safeSendMessage({
        action: 'translate',
        text: originalText,
        sourceLang: 'auto',
        targetLang: targetLanguage
      });

      if (res && res.translation) {
        inputEl.focus();

        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(inputEl);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }

        const success = document.execCommand('insertText', false, res.translation);
        if (!success || inputEl.innerText.trim() !== res.translation.trim()) {
          inputEl.innerText = res.translation;
        }

        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        inputEl.dispatchEvent(new Event('change', { bubbles: true }));

        const endRange = document.createRange();
        endRange.selectNodeContents(inputEl);
        endRange.collapse(false);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(endRange);
        }
      }
    } catch (err) {
      console.warn('[TransChat] Reverse comment translate error:', err);
    } finally {
      if (btn) {
        delete btn.dataset.tcBusy;
        renderReverseButtonContent(btn, false);
      }
    }
  }

  let scanDebounceTimer = null;
  function debouncedScan() {
    if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
    scanDebounceTimer = setTimeout(() => {
      scanAndQueueComments();
    }, 400);
  }

  function initCommentsObserver() {
    // Initial run
    if (isShortsPage()) {
      lastShortsVideoId = getActiveVideoId();
      attachShortsPanelVisibilityWatchers();
      scheduleShortsSync();
    } else {
      scanAndQueueComments();
    }
    injectPlayerOCRButton();
    initOCRShortcut();
    setTimeout(() => postStreamerProfileToChat(detectActiveStreamerName()), 1500);

    // Observe body for dynamic page navigation & Shorts panel mounting
    const observer = new MutationObserver((mutations) => {
      if (document.hidden) return;
      checkShortsNavigationChange();
      if (isShortsPage()) {
        attachShortsPanelVisibilityWatchers();
        if (mutations.some((m) => m.addedNodes.length > 0 && !isTransChatMutation(m))) {
          debouncedScan();
        }
        return;
      }
      if (mutations.some((m) => m.addedNodes.length > 0)) {
        debouncedScan();
      }
    });

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }

    const handleSpaNavigation = () => {
      commentsQueue = [];
      if (isShortsPage()) {
        if (!checkShortsNavigationChange()) {
          scheduleShortsSync();
        }
        return;
      }
      checkShortsNavigationChange();
      setTimeout(() => {
        scanAndQueueComments();
        injectPlayerOCRButton();
        postStreamerProfileToChat(detectActiveStreamerName());
      }, 500);
    };

    window.addEventListener('yt-navigate-finish', handleSpaNavigation);
    window.addEventListener('yt-page-data-updated', () => {
      if (isShortsPage()) {
        if (!checkShortsNavigationChange()) {
          scheduleShortsSync();
        }
      } else {
        checkShortsNavigationChange();
      }
    });
    window.addEventListener('popstate', handleSpaNavigation);

    let scrollThrottleTimer = null;
    window.addEventListener('scroll', () => {
      if (isShortsPage()) return;
      const existingToggle = document.getElementById('transchat-comments-header-toggle');
      if (existingToggle && document.body.contains(existingToggle)) return;
      if (scrollThrottleTimer) return;
      scrollThrottleTimer = setTimeout(() => {
        scrollThrottleTimer = null;
        injectCommentsHeaderToggle();
      }, 300);
    }, { passive: true });

    setInterval(() => {
      if (document.hidden) return;
      checkShortsNavigationChange();
      if (isShortsPage()) {
        attachShortsPanelVisibilityWatchers();
        const activePanel = getActiveShortsCommentsPanel();
        if (activePanel) {
          injectShortsCommentsControlBar(activePanel);
          ensureShortsPanelContentObserver(activePanel);
          if (settings.enableComments) {
            scanAndQueueComments(activePanel);
          }
        }
        return;
      }
      injectCommentsHeaderToggle();
      injectPlayerOCRButton();
      if ((settings.enableComments || !document.getElementById('transchat-comments-header-toggle')) && document.querySelector('ytd-comments, ytd-commentbox')) {
        scanAndQueueComments();
      }
      initPiPVideoListener();
    }, 3000);

    initPiPVideoListener();
    console.log('[TransChat] Comments MutationObserver, PiP Companion & Reverse Translator active.');
  }

  // YouTube Player HUD removed as requested to keep video player clean.

  // ==========================================================================
  // 🖼️ Floating PiP Translation Companion Subtitle Bar
  // ==========================================================================
  let activePiPBar = null;
  let pipDragCleanup = null;
  let pipSubtitleHistory = [];
  let pipFontSize = 13;
  let pipOpacity = 0.92;

  function closePiPCompanionBar() {
    if (pipDragCleanup) {
      pipDragCleanup();
      pipDragCleanup = null;
    }
    if (activePiPBar) {
      activePiPBar.remove();
      activePiPBar = null;
    }
  }

  function togglePiPCompanionBar() {
    if (activePiPBar) {
      closePiPCompanionBar();
      showToast('💬 PiP Subtitle Companion Closed', 'transchat-page-toast');
      return;
    }

    createPiPCompanionBar();
    showToast('💬 PiP Subtitle Companion Active!', 'transchat-page-toast');
  }

  function createPiPCompanionBar() {
    if (document.getElementById('transchat-pip-companion')) return;

    const bar = document.createElement('div');
    bar.id = 'transchat-pip-companion';
    bar.className = 'transchat-pip-companion';
    bar.style.setProperty('--pip-font-size', `${pipFontSize}px`);
    bar.style.setProperty('--pip-opacity', String(pipOpacity));

    if (isExtensionValid()) {
      try {
        chrome.storage.local.get(['pipFontSize', 'pipOpacity'], (res) => {
          if (chrome.runtime?.lastError || !res) return;
          if (typeof res.pipFontSize === 'number') {
            pipFontSize = Math.min(20, Math.max(10, res.pipFontSize));
            bar.style.setProperty('--pip-font-size', `${pipFontSize}px`);
          }
          if (typeof res.pipOpacity === 'number') {
            pipOpacity = res.pipOpacity;
            bar.style.setProperty('--pip-opacity', String(pipOpacity));
          }
        });
      } catch (e) {}
    }

    const dragHandle = document.createElement('div');
    dragHandle.className = 'pip-drag-handle';

    const brand = document.createElement('span');
    brand.className = 'pip-brand';
    const liveDot = document.createElement('span');
    liveDot.className = 'pip-live-dot';
    brand.append(liveDot, document.createTextNode('TransChat PiP'));

    const actions = document.createElement('div');
    actions.className = 'pip-actions';
    const makePipBtn = (id, cls, title, text) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.id = id;
      b.title = title;
      b.textContent = text;
      return b;
    };
    actions.append(
      makePipBtn('pipFontDownBtn', 'pip-btn', 'Smaller Font', 'A-'),
      makePipBtn('pipFontUpBtn', 'pip-btn', 'Larger Font', 'A+'),
      makePipBtn('pipOpacityBtn', 'pip-btn', 'Cycle Opacity', '◐'),
      makePipBtn('pipMinBtn', 'pip-btn pip-min-btn', 'Minimize', '_'),
      makePipBtn('pipCloseBtn', 'pip-btn pip-close-btn', 'Close', '✕')
    );
    dragHandle.append(brand, actions);

    const pipBody = document.createElement('div');
    pipBody.className = 'pip-body';
    pipBody.id = 'pipSubBody';
    const initLine = document.createElement('div');
    initLine.className = 'pip-sub-line active-line';
    const initAuthor = document.createElement('span');
    initAuthor.className = 'pip-author';
    initAuthor.textContent = 'Streamer:';
    const initText = document.createElement('span');
    initText.className = 'pip-text';
    initText.textContent = 'Waiting for live speech / chat translation...';
    initLine.append(initAuthor, document.createTextNode(' '), initText);
    pipBody.appendChild(initLine);

    bar.append(dragHandle, pipBody);

    document.body.appendChild(bar);
    activePiPBar = bar;

    // Draggable logic
    const handle = bar.querySelector('.pip-drag-handle');
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let initialLeft = 0;
    let initialTop = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('.pip-actions')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = bar.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;
      bar.style.bottom = 'auto';
      bar.style.right = 'auto';
      bar.style.left = `${initialLeft}px`;
      bar.style.top = `${initialTop}px`;
      e.preventDefault();
    });

    const onPiPMouseMove = (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      bar.style.left = `${Math.max(10, Math.min(window.innerWidth - 320, initialLeft + dx))}px`;
      bar.style.top = `${Math.max(10, Math.min(window.innerHeight - 80, initialTop + dy))}px`;
    };

    const onPiPMouseUp = () => {
      isDragging = false;
    };

    window.addEventListener('mousemove', onPiPMouseMove);
    window.addEventListener('mouseup', onPiPMouseUp);
    pipDragCleanup = () => {
      window.removeEventListener('mousemove', onPiPMouseMove);
      window.removeEventListener('mouseup', onPiPMouseUp);
    };

    bar.querySelector('#pipFontDownBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      pipFontSize = Math.max(10, pipFontSize - 1);
      bar.style.setProperty('--pip-font-size', `${pipFontSize}px`);
      safeStorageSet({ pipFontSize });
    });

    bar.querySelector('#pipFontUpBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      pipFontSize = Math.min(20, pipFontSize + 1);
      bar.style.setProperty('--pip-font-size', `${pipFontSize}px`);
      safeStorageSet({ pipFontSize });
    });

    bar.querySelector('#pipOpacityBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      const levels = [0.92, 0.76, 0.58];
      const idx = levels.indexOf(pipOpacity);
      pipOpacity = levels[(idx + 1) % levels.length];
      bar.style.setProperty('--pip-opacity', String(pipOpacity));
      safeStorageSet({ pipOpacity });
    });

    bar.querySelector('#pipCloseBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      closePiPCompanionBar();
    });

    bar.querySelector('#pipMinBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      bar.classList.toggle('minimized');
    });
  }

  function updatePiPSubtitle(item) {
    if (!activePiPBar) return;
    const body = activePiPBar.querySelector('#pipSubBody');
    if (!body || !item || !item.translation) return;

    pipSubtitleHistory.push({
      author: item.author || 'Live',
      translation: item.translation,
      role: item.role || '',
      roleLabel: item.roleLabel || ''
    });
    if (pipSubtitleHistory.length > 3) {
      pipSubtitleHistory = pipSubtitleHistory.slice(-3);
    }

    const lines = pipSubtitleHistory.map((entry, idx) => {
      const isLatest = idx === pipSubtitleHistory.length - 1;
      const line = document.createElement('div');
      line.className = `pip-sub-line${isLatest ? ' active-line' : ''}${entry.role ? ` pip-role-${entry.role}` : ''}`;

      if (entry.role && entry.roleLabel) {
        const badge = document.createElement('span');
        badge.className = `pip-role-badge role-${entry.role}`;
        badge.textContent = entry.roleLabel;
        line.appendChild(badge);
      }

      const authorEl = document.createElement('span');
      authorEl.className = 'pip-author';
      authorEl.textContent = `${entry.author}:`;

      const textEl = document.createElement('span');
      textEl.className = 'pip-text';
      textEl.textContent = entry.translation;

      line.append(authorEl, document.createTextNode(' '), textEl);
      return line;
    });
    body.replaceChildren(...lines);
  }

  // Auto detect HTML5 Video Picture-in-Picture event
  function initPiPVideoListener() {
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (!video || video.dataset.transchatPipHooked === 'true') return;
    video.dataset.transchatPipHooked = 'true';
    video.addEventListener('enterpictureinpicture', () => {
      createPiPCompanionBar();
    });
    video.addEventListener('leavepictureinpicture', () => {
      // Keep active or user can close
    });
  }

  // ==========================================================================
  // 📸 Video Snip OCR & 📌 Bookmark Bridge (Top-Level YouTube Page)
  // ==========================================================================
  function handleStartSnip(targetLang) {
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (!video) {
      alert('TransChat: No YouTube video element found.');
      return;
    }
    if (window.TransChatOCR) {
      window.TransChatOCR.startSnipMode(video, targetLang || settings.targetLang || 'en');
    } else {
      console.warn('[TransChat] TransChatOCR engine not found on page.');
    }
  }

  let _ocrShortcutBound = false;

  function initOCRShortcut() {
    if (_ocrShortcutBound) return;
    _ocrShortcutBound = true;
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const sc = settings.ocrShortcut || { altKey: true, ctrlKey: false, shiftKey: false, key: 'x' };
      if (
        e.altKey === !!sc.altKey &&
        e.ctrlKey === !!sc.ctrlKey &&
        e.shiftKey === !!sc.shiftKey &&
        !e.metaKey &&
        e.key.toLowerCase() === (sc.key || 'x')
      ) {
        e.preventDefault();
        e.stopPropagation();
        handleStartSnip(settings.targetLang);
      }
    });
  }

  function injectPlayerOCRButton() {
    if (document.getElementById('transchat-player-ocr-btn')) return;

    const rightControls = document.querySelector('#movie_player .ytp-right-controls, .ytp-right-controls');
    if (!rightControls) return;

    const sc = settings.ocrShortcut || { altKey: true, ctrlKey: false, shiftKey: false, key: 'x' };
    const shortcutParts = [];
    if (sc.ctrlKey) shortcutParts.push('Ctrl');
    if (sc.altKey) shortcutParts.push('Alt');
    if (sc.shiftKey) shortcutParts.push('Shift');
    shortcutParts.push((sc.key || 'x').toUpperCase());
    const shortcutLabel = shortcutParts.join('+');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'transchat-player-ocr-btn';
    btn.className = 'ytp-button transchat-player-ocr-btn';
    btn.setAttribute('aria-label', 'OCR Snip');
    const tipSpan = document.createElement('span');
    tipSpan.className = 'transchat-yt-tooltip';
    const kbdEl = document.createElement('kbd');
    kbdEl.textContent = shortcutLabel;
    tipSpan.append(document.createTextNode('OCR Snip '), kbdEl);
    btn.append(createSvgIcon('ocrSnip', 22), tipSpan);

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleStartSnip(settings.targetLang);
    });

    rightControls.prepend(btn);
  }

  function handleAddBookmark(quoteData) {
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    const curSeconds = video ? video.currentTime : 0;
    const timeStr = formatTime(curSeconds);

    const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1 yt-formatted-string');
    const videoTitle = titleEl ? titleEl.innerText.trim() : document.title.replace(/ - YouTube$/, '').trim();

    const channelEl = document.querySelector('#upload-info #text a, ytd-channel-name yt-formatted-string');
    const channelName = channelEl ? channelEl.innerText.trim() : 'YouTube Streamer';

    const urlParams = new URLSearchParams(window.location.search);
    const videoId = urlParams.get('v') || '';
    const bookmarkUrl = videoId
      ? `https://www.youtube.com/watch?v=${videoId}&t=${Math.floor(curSeconds)}s`
      : window.location.href;

    const bookmarkItem = {
      timestampStr: timeStr,
      seconds: curSeconds,
      videoTitle: videoTitle || 'Live Stream',
      channel: channelName,
      originalText: quoteData?.originalText || '',
      translation: quoteData?.translation || '',
      author: quoteData?.author || 'Streamer',
      url: bookmarkUrl,
      platform: 'youtube'
    };

    safeSendMessage({
      action: 'addBookmark',
      bookmark: bookmarkItem
    }).then(() => {
      showToast(`📌 Stream Moment Bookmarked at ${timeStr}!`, 'transchat-page-toast');
    });
  }

  function handleSeekVideo(seconds) {
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (video && typeof seconds === 'number' && !isNaN(seconds)) {
      video.currentTime = Math.max(0, seconds);
      video.play().catch(() => {});
      showToast(`⏩ Jumped to ${formatTime(seconds)}!`, 'transchat-page-toast');
    }
  }

  // Cross-frame listener from Live Chat iframe
  window.addEventListener('message', (event) => {
    if (!event.data) return;
    if (event.data.type === 'TRANSCHAT_START_SNIP' || event.data.action === 'startSnip') {
      handleStartSnip(event.data.targetLang);
    }
    if (event.data.type === 'TRANSCHAT_ADD_PIN' || event.data.action === 'addBookmark') {
      handleAddBookmark(event.data.quote);
    }
    if (event.data.type === 'TRANSCHAT_SEEK_VIDEO' || event.data.action === 'seekVideo') {
      handleSeekVideo(event.data.seconds);
    }
    if (event.data.action === 'liveChatTranslated' && event.data.item) {
      updatePiPSubtitle(event.data.item);
    }
    if (event.data.type === 'TRANSCHAT_REQUEST_STREAM_INFO') {
      postStreamerProfileToChat(detectActiveStreamerName());
    }
  });

  function detectActiveStreamerName() {
    const el = document.querySelector(
      'ytd-watch-metadata #owner ytd-channel-name yt-formatted-string a, ytd-watch-metadata #owner ytd-channel-name yt-formatted-string, #upload-info #channel-name a, ytd-video-owner-renderer #channel-name a'
    );
    return el ? (el.textContent || '').trim() : '';
  }

  function postStreamerProfileToChat(channelName) {
    const videoId = new URLSearchParams(window.location.search).get('v') || '';
    const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1 yt-formatted-string');
    const videoTitle = titleEl ? titleEl.innerText.trim() : document.title.replace(/ - YouTube$/, '').trim();
    if (!channelName && !videoId && !videoTitle) return;
    const chatFrame = document.querySelector('iframe#chatframe, ytd-live-chat-frame iframe');
    if (chatFrame && chatFrame.contentWindow) {
      try {
        chatFrame.contentWindow.postMessage({
          type: 'TRANSCHAT_STREAMER_INFO',
          channelName: channelName || '',
          videoId,
          videoTitle,
          url: window.location.href
        }, '*');
      } catch (e) {}
    }
  }

  // Direct Chrome runtime messages
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getStreamerName') {
      sendResponse({ channelName: detectActiveStreamerName() });
      return true;
    }
    if (request.action === 'broadcastStreamerProfileUpdate') {
      postStreamerProfileToChat(request.channelName || detectActiveStreamerName());
      sendResponse({ success: true });
      return true;
    }
    if (request.action === 'triggerSnipOCR') {
      handleStartSnip(request.targetLang);
      sendResponse({ success: true });
    }
    if (request.action === 'triggerBookmark') {
      handleAddBookmark(request.quote);
      sendResponse({ success: true });
    }
    if (request.action === 'seekVideo') {
      handleSeekVideo(request.seconds);
      sendResponse({ success: true });
    }
  });
})();
