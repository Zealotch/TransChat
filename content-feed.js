// content-feed.js - Thin orchestrator for TransChat YouTube Feed, Watch, Shorts & Thumbnail OCR
(function () {
  'use strict';

  if (window.location.pathname.startsWith('/live_chat')) return;

  const core = window.TransChatCore || {};
  const helpers = window.TransChatFeedHelpers || {};
  const watchMod = window.TransChatFeedWatch;
  const ocrMod = window.TransChatFeedOcr;
  const SEL = window.TransChatSelectors || helpers.FALLBACK_SELECTORS;

  const isExtensionValid = core.isExtensionValid || (() => {
    try { return typeof chrome !== 'undefined' && Boolean(chrome?.runtime?.id); } catch { return false; }
  });
  const safeSendMessage = core.safeSendMessage || ((p, timeoutMs = 20000) => {
    if (!isExtensionValid()) return Promise.resolve(null);
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; clearTimeout(t); resolve(v); } };
      const t = timeoutMs > 0 ? setTimeout(() => done({ success: false, errorCode: 'TIMEOUT', error: 'Request timed out.' }), timeoutMs) : null;
      try { chrome.runtime.sendMessage(p).then(done).catch(() => done(null)); } catch { done(null); }
    });
  });

  const DEFAULT_FEED_SETTINGS = helpers.DEFAULT_FEED_SETTINGS || {
    targetLang: 'en',
    sourceLang: 'auto',
    uiLanguage: 'auto',
    textColor: '#38bdf8',
    enableLiveChat: true,
    enableComments: true,
    enableFeedModule: true,
    feedScriptFilter: 'non-latin',
    enableFeedTitles: true,
    feedDisplayMode: 'bilingual',
    enableWatchTitle: true,
    enableDescriptionButton: true,
    enableShortsTranslate: true,
    enableThumbnailOcr: true,
    enableSharedWatchContext: true,
    ocrHotkey: 'Alt',
    excludedChannels: []
  };

  let settings = { ...DEFAULT_FEED_SETTINGS };
  let isActive = false;
  let isTornDown = false;
  let mutationObserver = null;
  let intersectionObserver = null;
  let themeObserver = null;
  let spaTimer = null;
  let lastUrl = window.location.href;

  let observedTitles = new WeakSet();
  let processedTitles = new WeakMap();
  let badgeAiInFlight = new WeakSet();
  const pendingRoots = new Set();
  let pendingFullScan = false;

  let glossaryRefreshTimer = null;
  const pendingSelectiveTerms = new Set();
  let pendingFullGlossaryRefresh = false;

  function t(key, params = null) {
    const i18n = window.TransChatI18n;
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(key, settings.uiLanguage || 'auto', params);
    }
    return key;
  }

  function formatErrorMessage(res, fallbackKey = 'errGeneric') {
    return helpers.formatErrorMessage(res, t, fallbackKey);
  }

  function isChannelExcluded(channelName, channelHandle) {
    const hasInput = Boolean(helpers.normalizeChannelKey(channelName) || helpers.normalizeChannelKey(channelHandle));
    const fallbackPage = hasInput ? null : helpers.getPageChannelInfo(SEL);
    return helpers.isChannelExcludedInList(settings.excludedChannels, channelName, channelHandle, fallbackPage);
  }

  function isMasterPowerActive() {
    return Boolean(settings.enableLiveChat || settings.enableComments || settings.enableFeedModule);
  }

  function buildFeedBadge(origEl, originalText, res, isWatchTitle = false) {
    const badge = document.createElement('div');
    badge.className = isWatchTitle ? 'tc-watch-title-bar' : `tc-feed-badge${settings.feedDisplayMode === 'replace' ? ' tc-mode-replace' : ''}`;
    badge.dataset.tcOriginalTitle = originalText;
    let currentTranslation = res.translation;
    badge.title = currentTranslation;

    const src = (res.detectedLang && res.detectedLang.toLowerCase() !== 'auto') ? res.detectedLang.toUpperCase() : 'AUTO';
    const tgt = String(settings.targetLang || 'EN').toUpperCase();

    const content = document.createElement('div');
    content.className = 'tc-feed-content';

    const chip = document.createElement('span');
    chip.className = 'tc-feed-chip';
    const langChipText = src !== tgt ? `${src}→${tgt}` : tgt;
    chip.textContent = langChipText;
    chip.dataset.tcLangChip = langChipText;
    content.appendChild(chip);

    const textSpan = document.createElement('span');
    textSpan.className = 'tc-feed-text';
    textSpan.textContent = currentTranslation;
    content.appendChild(textSpan);

    badge.appendChild(content);

    const aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = 'tc-feed-ai-btn';
    aiBtn.textContent = '✦';
    aiBtn.title = t('upgradeAiTip');
    helpers.shieldButtonNav(aiBtn);

    aiBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (isTornDown || badgeAiInFlight.has(badge)) return;
      if (!isExtensionValid()) { teardownFeedModule(); return; }

      badgeAiInFlight.add(badge);
      aiBtn.disabled = true;
      aiBtn.textContent = '';
      const spinner = document.createElement('span');
      spinner.className = 'tc-spin';
      aiBtn.appendChild(spinner);

      try {
        const fresh = await safeSendMessage({
          action: 'retranslateTitle',
          text: originalText,
          sourceLang: settings.sourceLang || 'auto',
          targetLang: settings.targetLang || 'en',
          bypassCache: true
        }, 20000);

        if (!badge.isConnected || isTornDown) return;

        if (fresh && fresh.success && fresh.translation) {
          currentTranslation = fresh.translation;
          textSpan.textContent = currentTranslation;
          if (isWatchTitle || settings.feedDisplayMode !== 'replace') {
            badge.title = currentTranslation;
          }
          badge.classList.add('tc-ai-upgraded');
          aiBtn.title = t('upgradedAiTip');
          aiBtn.textContent = '✦';
        } else {
          const errTip = formatErrorMessage(fresh, 'errGeneric');
          aiBtn.title = errTip;
          aiBtn.textContent = '!';
          setTimeout(() => {
            if (aiBtn.isConnected) {
              aiBtn.textContent = '✦';
              aiBtn.title = badge.classList.contains('tc-ai-upgraded') ? t('upgradedAiTip') : t('upgradeAiTip');
            }
          }, 2400);
        }
      } finally {
        badgeAiInFlight.delete(badge);
        if (aiBtn.isConnected) aiBtn.disabled = false;
      }
    });
    badge.appendChild(aiBtn);

    if (!isWatchTitle && settings.feedDisplayMode === 'replace') {
      origEl.classList.add('tc-hidden-original');
      let showingTranslated = true;
      badge.dataset.tcShowingOriginal = 'false';
      badge.title = t('badgeToggleOriginalTip');
      badge.addEventListener('click', (e) => {
        if (e.target === aiBtn || aiBtn.contains(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        showingTranslated = !showingTranslated;
        badge.dataset.tcShowingOriginal = showingTranslated ? 'false' : 'true';
        if (showingTranslated) {
          origEl.classList.add('tc-hidden-original');
          chip.textContent = chip.dataset.tcLangChip || langChipText;
          textSpan.textContent = currentTranslation;
        } else {
          origEl.classList.remove('tc-hidden-original');
          chip.textContent = t('badgeOriginalLabel');
          textSpan.textContent = originalText;
        }
      });
    }

    return badge;
  }

  const watchCtrl = watchMod.createWatchController({
    SEL,
    helpers,
    getSettings: () => settings,
    isActive: () => isActive,
    isTornDown: () => isTornDown,
    isExtensionValid,
    isMasterPowerActive,
    safeSendMessage,
    teardown: () => teardownFeedModule(),
    t,
    formatErrorMessage,
    buildFeedBadge,
    isChannelExcluded
  });

  const ocrCtrl = ocrMod.createOcrController({
    SEL,
    helpers,
    getSettings: () => settings,
    isActive: () => isActive,
    isTornDown: () => isTornDown,
    isExtensionValid,
    safeSendMessage,
    teardown: () => teardownFeedModule(),
    t,
    formatErrorMessage
  });

  function applyFeedAccent() {
    const accent = helpers.getResolvedFeedAccent(settings.textColor);
    document.documentElement.style.setProperty('--tc-accent', accent);
    ocrCtrl.applyPopoverThemeVars();
  }

  function cleanupAllInjections() {
    document.querySelectorAll('.tc-feed-badge, .tc-watch-title-bar, .tc-shorts-badge, .tc-desc-toolbar, .tc-desc-box').forEach((el) => el.remove());
    document.querySelectorAll('.tc-hidden-original').forEach((el) => el.classList.remove('tc-hidden-original'));
    observedTitles = new WeakSet();
    processedTitles = new WeakMap();
    badgeAiInFlight = new WeakSet();
    pendingRoots.clear();
    if (intersectionObserver) {
      intersectionObserver.disconnect();
    }
    ocrCtrl.closeThumbOcrPopover();
    watchCtrl.resetDescCache();
  }

  function cleanupWatchAndShorts() {
    document.querySelectorAll('.tc-watch-title-bar, .tc-shorts-badge, .tc-desc-toolbar, .tc-desc-box').forEach((el) => el.remove());
    watchCtrl.resetDescCache();
  }

  function findFeedTitleNode(card) {
    if (!card || !card.querySelectorAll) return null;
    const candidates = card.querySelectorAll(SEL.FEED.TITLES);
    for (const el of candidates) {
      if (el.closest(SEL.EXCLUSIONS.FEED_CONTAINERS)) continue;
      if (helpers.isOurNode(el)) continue;
      const txt = helpers.getFullTitleText(el);
      if (txt.length > 0) return el;
    }
    return null;
  }

  async function processFeedTitleElement(titleEl) {
    if (isTornDown || !isActive || !settings.enableFeedModule || !settings.enableFeedTitles) return;
    if (!titleEl || !titleEl.isConnected) return;
    if (titleEl.closest(SEL.EXCLUSIONS.FEED_CONTAINERS) || titleEl.closest('ytd-watch-metadata')) return;

    const currentText = helpers.getFullTitleText(titleEl);
    if (!currentText) return;

    const card = titleEl.closest(SEL.FEED.CARD_ROOTS) || titleEl.parentElement;
    const existingBadge = card
      ? card.querySelector('.tc-feed-badge')
      : (titleEl.nextElementSibling?.classList?.contains('tc-feed-badge') ? titleEl.nextElementSibling : null);

    if (existingBadge) {
      if (existingBadge.dataset.tcOriginalTitle === currentText) {
        processedTitles.set(titleEl, currentText);
        return;
      }
      existingBadge.remove();
      titleEl.classList.remove('tc-hidden-original');
      processedTitles.delete(titleEl);
    }

    if (processedTitles.get(titleEl) === currentText) return;

    const ch = helpers.getCardChannelInfo(card, SEL);
    if (isChannelExcluded(ch.name, ch.handle)) {
      processedTitles.set(titleEl, currentText);
      return;
    }

    if (!helpers.shouldTranslateText(currentText, settings)) {
      processedTitles.set(titleEl, currentText);
      return;
    }

    processedTitles.set(titleEl, currentText);
    const res = await safeSendMessage({
      action: 'translate',
      text: currentText,
      sourceLang: settings.sourceLang || 'auto',
      targetLang: settings.targetLang || 'en',
      preferFreeBatch: true
    }, 20000);

    if (isTornDown || !isActive || !settings.enableFeedModule || !settings.enableFeedTitles) return;
    if (!titleEl.isConnected) return;
    const verifyText = helpers.getFullTitleText(titleEl);
    if (verifyText !== currentText) {
      processedTitles.delete(titleEl);
      return;
    }
    if (!res || !res.success || !res.translation || res.isTrivial) {
      if (!res || !res.success) processedTitles.delete(titleEl);
      return;
    }
    if (res.translation.trim().toLowerCase() === currentText.toLowerCase()) return;

    const badge = buildFeedBadge(titleEl, currentText, res, false);
    if (titleEl.parentElement) {
      titleEl.insertAdjacentElement('afterend', badge);
    }
  }

  function observeFeedCards(root = document) {
    if (isTornDown || !isActive || !settings.enableFeedModule || !settings.enableFeedTitles || !intersectionObserver) return;
    const seenCards = new Set();
    const cards = [];
    if (root !== document && root.matches && root.matches(SEL.FEED.CARD_ROOTS)) {
      cards.push(root);
    }
    if (root.querySelectorAll) {
      root.querySelectorAll(SEL.FEED.CARD_ROOTS).forEach((c) => cards.push(c));
    }
    cards.forEach((card) => {
      if (seenCards.has(card) || !card.isConnected) return;
      if (card.closest && card.closest('ytd-watch-metadata')) return;
      seenCards.add(card);
      const titleEl = findFeedTitleNode(card);
      if (!titleEl) return;
      const curText = helpers.getFullTitleText(titleEl);
      const existing = card.querySelector('.tc-feed-badge');
      if (existing && existing.dataset.tcOriginalTitle !== curText) {
        existing.remove();
        titleEl.classList.remove('tc-hidden-original');
        processedTitles.delete(titleEl);
        observedTitles.delete(titleEl);
      }
      if (observedTitles.has(titleEl)) return;
      observedTitles.add(titleEl);
      intersectionObserver.observe(titleEl);
    });
  }

  async function processShortsTitle() {
    if (isTornDown || !isActive || !settings.enableFeedModule || !settings.enableShortsTranslate) return;
    if (!window.location.pathname.startsWith('/shorts/')) return;
    const activeReel = document.querySelector(SEL.SHORTS.ACTIVE_REEL);
    if (!activeReel) return;
    const titleEl = activeReel.querySelector(SEL.SHORTS.TITLE);
    if (!titleEl) return;
    const currentText = (titleEl.textContent || '').trim();
    if (!currentText) return;

    const chLink = activeReel.querySelector(SEL.SHORTS.CHANNEL_NAME);
    const chName = (chLink?.textContent || '').trim();
    const chHref = chLink?.getAttribute?.('href') || '';
    const chHandleMatch = chHref.match(/^\/@([^/?#]+)/);
    const chHandle = chHandleMatch ? chHandleMatch[1] : '';
    const existing = titleEl.parentElement?.querySelector('.tc-shorts-badge');
    if (isChannelExcluded(chName, chHandle)) {
      if (existing) existing.remove();
      return;
    }

    if (existing && existing.dataset.tcOriginalTitle === currentText) return;
    if (existing) existing.remove();
    if (!helpers.shouldTranslateText(currentText, settings)) return;

    const res = await safeSendMessage({
      action: 'translate',
      text: currentText,
      sourceLang: settings.sourceLang || 'auto',
      targetLang: settings.targetLang || 'en',
      preferFreeBatch: true
    }, 20000);
    if (isTornDown || !isActive || !settings.enableFeedModule || !settings.enableShortsTranslate) return;
    if ((titleEl.textContent || '').trim() !== currentText) return;
    if (!res || !res.success || !res.translation || res.isTrivial) return;
    if (res.translation.trim().toLowerCase() === currentText.toLowerCase()) return;

    const badge = document.createElement('div');
    badge.className = 'tc-shorts-badge';
    badge.dataset.tcOriginalTitle = currentText;
    const chip = document.createElement('span');
    chip.className = 'tc-feed-chip';
    chip.textContent = String(settings.targetLang || 'EN').toUpperCase();
    const txt = document.createElement('span');
    txt.className = 'tc-feed-text';
    txt.textContent = res.translation;
    badge.appendChild(chip);
    badge.appendChild(txt);
    titleEl.insertAdjacentElement('afterend', badge);
  }

  function runPageProcessors() {
    if (isTornDown || document.hidden) return;
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      watchCtrl.setLastWatchVideoId(new URLSearchParams(window.location.search).get('v') || '');
      if (isActive) cleanupWatchAndShorts();
      pendingFullScan = true;
      watchCtrl.scheduleWatchTitleButtonSync();
    } else {
      watchCtrl.syncWatchTitleManualButton();
    }
    watchCtrl.syncWatchContext();
    if (!isActive || !settings.enableFeedModule) return;
    if (!isExtensionValid()) { teardownFeedModule(); return; }
    if (pendingFullScan || pendingRoots.size === 0) {
      pendingFullScan = false;
      pendingRoots.clear();
      observeFeedCards(document);
    } else {
      const roots = Array.from(pendingRoots);
      pendingRoots.clear();
      for (const r of roots) {
        if (r && r.isConnected) observeFeedCards(r);
      }
    }
    watchCtrl.processWatchTitle();
    processShortsTitle();
    watchCtrl.injectDescriptionToolbar();
  }

  function scheduleProcessorRun(delay = 350, fullScan = false) {
    if (isTornDown) return;
    if (fullScan) pendingFullScan = true;
    if (spaTimer) clearTimeout(spaTimer);
    spaTimer = setTimeout(() => {
      spaTimer = null;
      runPageProcessors();
    }, delay);
  }

  function refreshUiLabels() {
    if (isTornDown) return;

    watchCtrl.refreshUiLabels();

    document.querySelectorAll('.tc-feed-badge, .tc-watch-title-bar').forEach((badge) => {
      const aiBtn = badge.querySelector('.tc-feed-ai-btn');
      if (aiBtn && !aiBtn.disabled) {
        aiBtn.title = badge.classList.contains('tc-ai-upgraded') ? t('upgradedAiTip') : t('upgradeAiTip');
      }
      if (badge.classList.contains('tc-mode-replace')) {
        badge.title = t('badgeToggleOriginalTip');
        if (badge.dataset.tcShowingOriginal === 'true') {
          const chip = badge.querySelector('.tc-feed-chip');
          if (chip) chip.textContent = t('badgeOriginalLabel');
        }
      }
    });

    ocrCtrl.refreshUiLabels();
  }

  function startEngine() {
    if (isActive || isTornDown) return;
    isActive = true;

    intersectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!el.isConnected) {
          intersectionObserver.unobserve(el);
          continue;
        }
        if (!entry.isIntersecting) continue;
        intersectionObserver.unobserve(el);
        processFeedTitleElement(el);
      }
    }, { rootMargin: '250px 0px', threshold: 0.01 });

    mutationObserver = new MutationObserver((mutations) => {
      if (isTornDown || document.hidden || !settings.enableFeedModule) return;
      let hasRelevant = false;
      for (const m of mutations) {
        if (m.addedNodes.length === 0) continue;
        for (const n of m.addedNodes) {
          if (helpers.isRelevantMutationNode(n, SEL)) {
            pendingRoots.add(n);
            hasRelevant = true;
          }
        }
      }
      if (hasRelevant) scheduleProcessorRun(350, false);
    });

    if (document.body) {
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    if (!themeObserver && document.documentElement) {
      themeObserver = new MutationObserver((mutations) => {
        let darkChanged = false;
        let langChanged = false;
        for (const m of mutations) {
          if (m.attributeName === 'dark') darkChanged = true;
          if (m.attributeName === 'lang') langChanged = true;
        }
        if (darkChanged) {
          ocrCtrl.refreshTheme();
        }
        if (langChanged && (settings.uiLanguage || 'auto') === 'auto') {
          refreshUiLabels();
        }
      });
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['dark', 'lang'] });
    }

    pendingFullScan = true;
    runPageProcessors();
  }

  function refreshAllTitleBadges() {
    if (!isActive || isTornDown) return;
    document.querySelectorAll('.tc-feed-badge, .tc-watch-title-bar, .tc-shorts-badge').forEach((el) => el.remove());
    document.querySelectorAll('.tc-hidden-original').forEach((el) => el.classList.remove('tc-hidden-original'));
    observedTitles = new WeakSet();
    processedTitles = new WeakMap();
    if (intersectionObserver) intersectionObserver.disconnect();
    pendingFullScan = true;
    runPageProcessors();
  }

  function selectiveRefreshAutoGlossary(terms) {
    if (!isActive || isTornDown || !terms || terms.length === 0) return;
    document.querySelectorAll('.tc-feed-badge:not(.tc-ai-upgraded)').forEach((badge) => {
      const origTitle = badge.dataset.tcOriginalTitle || '';
      if (!origTitle) return;
      const matches = terms.some((term) => term && origTitle.includes(term));
      if (!matches) return;
      const card = badge.closest(SEL.FEED.CARD_ROOTS) || badge.parentElement;
      const titleEl = card ? findFeedTitleNode(card) : null;
      badge.remove();
      if (titleEl) {
        titleEl.classList.remove('tc-hidden-original');
        processedTitles.delete(titleEl);
        observedTitles.delete(titleEl);
        if (intersectionObserver) {
          observedTitles.add(titleEl);
          intersectionObserver.observe(titleEl);
        }
      }
    });
  }

  function scheduleGlossaryDomRefresh(isFull, autoTerms = []) {
    if (!isActive || isTornDown) return;
    if (isFull) {
      pendingFullGlossaryRefresh = true;
    } else {
      for (const term of autoTerms) pendingSelectiveTerms.add(term);
    }
    if (glossaryRefreshTimer) clearTimeout(glossaryRefreshTimer);
    glossaryRefreshTimer = setTimeout(() => {
      glossaryRefreshTimer = null;
      const runFull = pendingFullGlossaryRefresh;
      const terms = Array.from(pendingSelectiveTerms);
      pendingFullGlossaryRefresh = false;
      pendingSelectiveTerms.clear();
      if (runFull) {
        refreshAllTitleBadges();
      } else if (terms.length > 0) {
        selectiveRefreshAutoGlossary(terms);
      }
    }, 250);
  }

  function stopEngine() {
    isActive = false;
    if (spaTimer) { clearTimeout(spaTimer); spaTimer = null; }
    if (glossaryRefreshTimer) { clearTimeout(glossaryRefreshTimer); glossaryRefreshTimer = null; }
    pendingFullGlossaryRefresh = false;
    pendingSelectiveTerms.clear();
    ocrCtrl.cancelHoverDwell();
    if (mutationObserver) { mutationObserver.disconnect(); mutationObserver = null; }
    if (intersectionObserver) { intersectionObserver.disconnect(); intersectionObserver = null; }
    if (themeObserver) { themeObserver.disconnect(); themeObserver = null; }
    cleanupAllInjections();
  }

  function onNavigateStart() {
    watchCtrl.onNavigateStart();
    if (!isActive || isTornDown) return;
    cleanupWatchAndShorts();
    ocrCtrl.closeThumbOcrPopover();
    ocrCtrl.cancelHoverDwell();
  }

  function onNavigateFinish() {
    lastUrl = window.location.href;
    watchCtrl.onNavigateFinish();
    scheduleProcessorRun(500, true);
  }

  function onPageDataUpdated() {
    watchCtrl.scheduleWatchTitleButtonSync();
    scheduleProcessorRun(600, true);
  }

  function onPopState() {
    watchCtrl.scheduleWatchTitleButtonSync();
    scheduleProcessorRun(400, true);
  }

  function onVisibilityChange() {
    if (!document.hidden && !isTornDown) {
      watchCtrl.scheduleWatchTitleButtonSync();
    }
  }

  function teardownFeedModule() {
    if (isTornDown) return;
    isTornDown = true;
    watchCtrl.destroy();
    stopEngine();
    ocrCtrl.destroy();
    window.removeEventListener('yt-navigate-start', onNavigateStart);
    window.removeEventListener('yt-navigate-finish', onNavigateFinish);
    window.removeEventListener('yt-page-data-updated', onPageDataUpdated);
    window.removeEventListener('popstate', onPopState);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  window.addEventListener('yt-navigate-start', onNavigateStart);
  window.addEventListener('yt-navigate-finish', onNavigateFinish);
  window.addEventListener('yt-page-data-updated', onPageDataUpdated);
  window.addEventListener('popstate', onPopState);
  document.addEventListener('visibilitychange', onVisibilityChange);
  ocrCtrl.attachGlobalListeners();

  if (typeof core.onContextInvalidated === 'function') {
    core.onContextInvalidated(teardownFeedModule);
  }

  if (isExtensionValid()) {
    chrome.runtime.onMessage.addListener((request) => {
      ocrCtrl.handleContextMessage(request);
    });

    chrome.storage.local.get(Object.keys(DEFAULT_FEED_SETTINGS), (data) => {
      if (chrome.runtime?.lastError || isTornDown) return;
      settings = { ...DEFAULT_FEED_SETTINGS, ...(data || {}) };
      applyFeedAccent();
      if (settings.enableFeedModule) startEngine();
      else watchCtrl.syncWatchContext();
      watchCtrl.scheduleWatchTitleButtonSync();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || isTornDown) return;
      let shouldRescan = false;
      let shouldSyncManualWatchBtn = false;
      for (const [key, { newValue }] of Object.entries(changes)) {
        if (key in settings) {
          settings[key] = newValue;
          if (key === 'textColor') {
            applyFeedAccent();
          }
          if (key === 'uiLanguage') {
            refreshUiLabels();
          }
          if (key === 'enableSharedWatchContext' && newValue !== false) {
            watchCtrl.resetContextSig();
            watchCtrl.syncWatchContext();
          }
          if (key === 'enableLiveChat' || key === 'enableComments') {
            shouldSyncManualWatchBtn = true;
          }
          if (key === 'enableFeedModule') {
            if (newValue) startEngine();
            else stopEngine();
            watchCtrl.scheduleWatchTitleButtonSync();
            return;
          }
          if (['feedScriptFilter', 'feedDisplayMode', 'targetLang', 'sourceLang', 'excludedChannels', 'enableFeedTitles', 'enableWatchTitle', 'enableShortsTranslate', 'enableDescriptionButton'].includes(key)) {
            shouldRescan = true;
            shouldSyncManualWatchBtn = true;
            if (key === 'targetLang' || key === 'sourceLang' || key === 'enableWatchTitle') {
              watchCtrl.removeWatchTitleManualButton(true);
            }
          }
        }
      }
      if (shouldRescan && isActive) {
        cleanupAllInjections();
        scheduleProcessorRun(200, true);
        watchCtrl.scheduleWatchTitleButtonSync();
        return;
      }
      if (shouldSyncManualWatchBtn) {
        watchCtrl.scheduleWatchTitleButtonSync();
      }

      if (isActive && (changes.customGlossary || changes.enabledGlossaryPacks || changes.enableAutoLearnGlossary || changes.autoGlossaryBlocklist)) {
        scheduleGlossaryDomRefresh(true);
      } else if (isActive && changes.autoGlossary) {
        const oldMap = changes.autoGlossary.oldValue || {};
        const newMap = changes.autoGlossary.newValue || {};
        const changedTerms = [];
        for (const [k, v] of Object.entries(newMap)) {
          const prevM = typeof oldMap[k] === 'string' ? oldMap[k] : oldMap[k]?.meaning;
          const nextM = typeof v === 'string' ? v : v?.meaning;
          if (prevM !== nextM) changedTerms.push(k);
        }
        if (changedTerms.length > 0) {
          scheduleGlossaryDomRefresh(false, changedTerms);
        }
      }
    });
  }
})();
