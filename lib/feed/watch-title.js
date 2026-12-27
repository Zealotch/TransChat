// lib/feed/watch-title.js - Watch Main Title (auto + manual), Description Toolbar & Shared Watch Context
(function (global) {
  'use strict';

  function createWatchController(deps) {
    const {
      SEL,
      helpers,
      getSettings,
      isActive,
      isTornDown,
      isExtensionValid,
      isMasterPowerActive,
      safeSendMessage,
      teardown,
      t,
      formatErrorMessage,
      buildFeedBadge,
      isChannelExcluded
    } = deps;

    let watchTitleMetaObserver = null;
    let watchTitleObserverTarget = null;
    let watchTitleDebounceTimer = null;
    let manualTitleRetryTimers = [];
    let lastWatchVideoId = '';
    let lastWatchDescOriginal = '';
    let lastWatchDescTranslation = '';
    let lastWatchContextSig = '';
    let watchTitleReqSeq = 0;
    let manualWatchTitleCache = null; // { videoId, originalText, badge }

    if (typeof window !== 'undefined' && window.location) {
      lastWatchVideoId = new URLSearchParams(window.location.search).get('v') || '';
    }

    function extractActualWatchTitle(h1) {
      if (!h1) return '';
      const formatted = h1.querySelector('yt-formatted-string');
      const raw = (formatted && formatted.textContent && formatted.textContent.trim())
        ? formatted.textContent
        : (h1.textContent || '');
      return raw.replace(/\s+/g, ' ').trim();
    }

    function createBanSvgIcon(size = 14) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', String(size));
      svg.setAttribute('height', String(size));
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '10');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('d', 'm4.9 4.9 14.2 14.2');
      svg.appendChild(circle);
      svg.appendChild(line);
      return svg;
    }

    function removeDescriptionToolbar() {
      document.querySelectorAll('.tc-desc-toolbar, .tc-desc-box').forEach((el) => el.remove());
      resetDescCache();
    }

    function updateDescTlBtnUi(tlBtn) {
      if (!tlBtn) return;
      const st = tlBtn.dataset.tcState || 'idle';
      let tip = t('descTranslate');
      if (st === 'loading') tip = t('descTranslating');
      else if (st === 'shown') tip = t('descShowOriginal');
      else if (st === 'same') tip = t('descSameLanguage');
      else if (st === 'failed') tip = t('descTranslateFailed');

      tlBtn.classList.toggle('tc-active', st === 'shown');
      tlBtn.classList.toggle('tc-loading', st === 'loading');
      tlBtn.classList.toggle('tc-error', st === 'failed');
      tlBtn.setAttribute('aria-pressed', String(st === 'shown'));
      tlBtn.title = tip;
      tlBtn.setAttribute('aria-label', tip);

      if (st === 'loading') {
        const spin = document.createElement('span');
        spin.className = 'tc-spin';
        tlBtn.replaceChildren(spin);
      } else {
        tlBtn.replaceChildren(helpers.createLanguagesSvgIcon(15));
      }
    }

    function removeWatchTitleManualButton(removeManualBadge = false) {
      document.querySelectorAll('#tc-watch-title-manual-btn').forEach((btn) => {
        const parent = btn.parentElement;
        btn.remove();
        if (parent && parent.classList.contains('tc-watch-title-row')) {
          parent.classList.remove('tc-watch-title-row');
        }
      });
      if (removeManualBadge) {
        document.querySelectorAll('#tc-watch-title-badge[data-tc-manual="true"], .tc-watch-title-bar[data-tc-manual="true"]').forEach((el) => el.remove());
        manualWatchTitleCache = null;
      }
    }

    function updateManualWatchBtnTooltip(btn) {
      if (!btn) return;
      let tip = t('watchTitleTranslateTip');
      if (btn.classList.contains('tc-loading')) {
        tip = t('watchTitleTranslatingTip');
      } else if (manualWatchTitleCache && manualWatchTitleCache.badge && manualWatchTitleCache.badge.isConnected) {
        const isVisible = manualWatchTitleCache.badge.style.display !== 'none';
        tip = isVisible ? t('watchTitleHideTip') : t('watchTitleShowTip');
        btn.classList.toggle('tc-active', isVisible);
        btn.setAttribute('aria-pressed', String(isVisible));
      } else {
        btn.classList.remove('tc-active');
        btn.setAttribute('aria-pressed', 'false');
      }
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    }

    function clearWatchTitleRetryTimers() {
      while (manualTitleRetryTimers.length > 0) {
        clearTimeout(manualTitleRetryTimers.pop());
      }
      if (watchTitleDebounceTimer) {
        clearTimeout(watchTitleDebounceTimer);
        watchTitleDebounceTimer = null;
      }
    }

    function disconnectWatchTitleObserver() {
      if (watchTitleMetaObserver) {
        watchTitleMetaObserver.disconnect();
        watchTitleMetaObserver = null;
      }
      watchTitleObserverTarget = null;
      if (watchTitleDebounceTimer) {
        clearTimeout(watchTitleDebounceTimer);
        watchTitleDebounceTimer = null;
      }
    }

    function debouncedSyncWatchTitleButton() {
      if (isTornDown()) return;
      if (watchTitleDebounceTimer) clearTimeout(watchTitleDebounceTimer);
      watchTitleDebounceTimer = setTimeout(() => {
        watchTitleDebounceTimer = null;
        syncWatchTitleManualButton();
      }, 120);
    }

    function ensureWatchTitleObserver() {
      if (isTornDown()) return;
      if (!window.location.pathname.startsWith('/watch') || !isMasterPowerActive()) {
        disconnectWatchTitleObserver();
        return;
      }

      const watchMeta = document.querySelector('ytd-watch-metadata');
      const desiredTarget = watchMeta || document.body;
      if (!desiredTarget) return;

      if (watchTitleMetaObserver && watchTitleObserverTarget === desiredTarget) {
        return;
      }

      disconnectWatchTitleObserver();

      const obs = new MutationObserver((mutations) => {
        if (isTornDown() || document.hidden) return;
        if (!window.location.pathname.startsWith('/watch') || !isMasterPowerActive()) {
          disconnectWatchTitleObserver();
          removeWatchTitleManualButton(true);
          return;
        }

        // Upgrade observer target from temporary document.body to ytd-watch-metadata as soon as it mounts
        if (watchTitleObserverTarget === document.body) {
          const metaNow = document.querySelector('ytd-watch-metadata');
          if (metaNow) {
            ensureWatchTitleObserver();
            debouncedSyncWatchTitleButton();
            return;
          }
          return;
        }

        // Ignore self-caused mutations on our button/badge
        let hasExternalMutation = false;
        for (const m of mutations) {
          const target = m.target;
          const targetEl = target?.nodeType === Node.ELEMENT_NODE ? target : target?.parentElement;
          if (targetEl && targetEl.closest && targetEl.closest('#tc-watch-title-manual-btn, #tc-watch-title-badge, .tc-watch-title-bar, .tc-desc-toolbar, .tc-desc-box')) {
            continue;
          }
          if (m.type === 'childList' && m.addedNodes.length > 0 && m.removedNodes.length === 0) {
            let allOurs = true;
            for (const n of m.addedNodes) {
              if (!helpers.isOurNode(n)) { allOurs = false; break; }
            }
            if (allOurs) continue;
          }
          hasExternalMutation = true;
          break;
        }

        if (hasExternalMutation) {
          debouncedSyncWatchTitleButton();
        }
      });

      obs.observe(desiredTarget, {
        childList: true,
        subtree: true,
        characterData: desiredTarget !== document.body
      });
      watchTitleMetaObserver = obs;
      watchTitleObserverTarget = desiredTarget;
    }

    function scheduleWatchTitleButtonSync() {
      clearWatchTitleRetryTimers();
      if (isTornDown()) return;

      if (!window.location.pathname.startsWith('/watch') || !isMasterPowerActive()) {
        disconnectWatchTitleObserver();
        removeWatchTitleManualButton(true);
        return;
      }

      ensureWatchTitleObserver();
      syncWatchTitleManualButton();

      for (const delay of [100, 350, 800, 1600]) {
        const id = setTimeout(() => {
          if (isTornDown()) return;
          ensureWatchTitleObserver();
          syncWatchTitleManualButton();
        }, delay);
        manualTitleRetryTimers.push(id);
      }
    }

    function syncWatchTitleManualButton() {
      if (isTornDown()) return;

      if (!window.location.pathname.startsWith('/watch') || !isMasterPowerActive()) {
        disconnectWatchTitleObserver();
        removeWatchTitleManualButton(true);
        removeDescriptionToolbar();
        return;
      }

      ensureWatchTitleObserver();
      injectDescriptionToolbar();

      const h1 = document.querySelector(SEL.WATCH.TITLE_H1);
      const titleContainer = h1?.parentElement || document.querySelector('ytd-watch-metadata #title, #title.ytd-watch-metadata');
      if (!h1 || !titleContainer) {
        return;
      }

      const videoId = new URLSearchParams(window.location.search).get('v') || '';
      if (videoId && videoId !== lastWatchVideoId) {
        lastWatchVideoId = videoId;
      }

      const currentText = extractActualWatchTitle(h1);
      // Title still hydrating (empty): leave for next observer/retry tick without marking done
      if (!currentText) {
        return;
      }

      const settings = getSettings();
      const ch = helpers.getWatchChannelInfo(SEL);
      const channelExcluded = isChannelExcluded(ch.name, ch.handle);
      const autoWatchActive = Boolean(settings.enableFeedModule && settings.enableWatchTitle && !channelExcluded);

      // If auto Watch Title is active, remove manual button cleanly (no duplicate UI)
      if (autoWatchActive) {
        removeWatchTitleManualButton(false);
        return;
      }

      // If video or title changed, discard stale manual translation badge
      if (
        manualWatchTitleCache &&
        (manualWatchTitleCache.videoId !== videoId || manualWatchTitleCache.originalText !== currentText)
      ) {
        if (manualWatchTitleCache.badge && manualWatchTitleCache.badge.isConnected) {
          manualWatchTitleCache.badge.remove();
        }
        manualWatchTitleCache = null;
      }

      if (!helpers.shouldShowManualWatchButtonForText(currentText, settings)) {
        removeWatchTitleManualButton(true);
        return;
      }

      // Singleton guard
      const allBtns = document.querySelectorAll('#tc-watch-title-manual-btn');
      if (allBtns.length > 1) {
        for (let i = 1; i < allBtns.length; i++) allBtns[i].remove();
      }

      let btn = document.getElementById('tc-watch-title-manual-btn');
      if (!titleContainer.classList.contains('tc-watch-title-row')) {
        titleContainer.classList.add('tc-watch-title-row');
      }

      // Self-healing placement: ensure button is still direct sibling right after <h1>
      if (btn && btn.parentElement === titleContainer) {
        if (btn.previousElementSibling !== h1) {
          h1.insertAdjacentElement('afterend', btn);
        }
        btn.dataset.tcVideoId = videoId;
        btn.dataset.tcOriginalTitle = currentText;
        updateManualWatchBtnTooltip(btn);
        return;
      }
      if (btn) btn.remove();

      btn = document.createElement('button');
      btn.id = 'tc-watch-title-manual-btn';
      btn.type = 'button';
      btn.className = 'tc-watch-title-manual-btn';
      btn.dataset.tcVideoId = videoId;
      btn.dataset.tcOriginalTitle = currentText;
      btn.appendChild(helpers.createLanguagesSvgIcon(15));
      updateManualWatchBtnTooltip(btn);
      helpers.shieldButtonNav(btn);

      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (btn.disabled || isTornDown()) return;

        const liveH1 = document.querySelector(SEL.WATCH.TITLE_H1);
        const liveText = extractActualWatchTitle(liveH1);
        const liveVid = new URLSearchParams(window.location.search).get('v') || '';
        if (!liveH1 || !liveText) return;

        // Instant Show/Hide toggle from local memory (0 API requests)
        if (
          manualWatchTitleCache &&
          manualWatchTitleCache.videoId === liveVid &&
          manualWatchTitleCache.originalText === liveText &&
          manualWatchTitleCache.badge &&
          manualWatchTitleCache.badge.isConnected
        ) {
          const badgeEl = manualWatchTitleCache.badge;
          const willShow = badgeEl.style.display === 'none';
          badgeEl.style.display = willShow ? '' : 'none';
          updateManualWatchBtnTooltip(btn);
          return;
        }

        btn.disabled = true;
        btn.classList.remove('tc-error');
        btn.classList.add('tc-loading');
        btn.textContent = '';
        const spin = document.createElement('span');
        spin.className = 'tc-spin';
        btn.appendChild(spin);
        updateManualWatchBtnTooltip(btn);

        const mySeq = ++watchTitleReqSeq;
        const currentSettings = getSettings();
        try {
          const res = await safeSendMessage({
            action: 'translate',
            text: liveText,
            sourceLang: currentSettings.sourceLang || 'auto',
            targetLang: currentSettings.targetLang || 'en',
            preferFreeBatch: false
          }, 20000);

          if (mySeq !== watchTitleReqSeq || isTornDown() || !btn.isConnected) return;
          if (extractActualWatchTitle(liveH1) !== liveText) return;

          btn.disabled = false;
          btn.classList.remove('tc-loading');
          btn.textContent = '';
          btn.appendChild(helpers.createLanguagesSvgIcon(15));

          if (!res || !res.success || !res.translation) {
            const errMsg = formatErrorMessage(res, 'descTranslateFailed');
            btn.classList.add('tc-error');
            btn.title = errMsg;
            btn.setAttribute('aria-label', errMsg);
            setTimeout(() => {
              if (!btn.isConnected) return;
              btn.classList.remove('tc-error');
              updateManualWatchBtnTooltip(btn);
            }, 2600);
            return;
          }

          if (res.isTrivial || res.translation.trim().toLowerCase() === liveText.toLowerCase()) {
            const sameMsg = t('descSameLanguage');
            btn.title = sameMsg;
            btn.setAttribute('aria-label', sameMsg);
            setTimeout(() => {
              if (btn.isConnected) updateManualWatchBtnTooltip(btn);
            }, 2200);
            return;
          }

          const watchMeta = document.querySelector('ytd-watch-metadata');
          if (watchMeta) {
            watchMeta.querySelectorAll('#tc-watch-title-badge, .tc-watch-title-bar').forEach((el) => el.remove());
          }
          if (liveH1.parentElement) {
            liveH1.parentElement.querySelectorAll('#tc-watch-title-badge, .tc-watch-title-bar').forEach((el) => el.remove());
          }

          const bar = buildFeedBadge(liveH1, liveText, res, true);
          bar.id = 'tc-watch-title-badge';
          bar.dataset.tcManual = 'true';
          btn.insertAdjacentElement('afterend', bar);

          manualWatchTitleCache = { videoId: liveVid, originalText: liveText, badge: bar };
          updateManualWatchBtnTooltip(btn);
        } catch {
          if (!btn.isConnected) return;
          btn.disabled = false;
          btn.classList.remove('tc-loading');
          btn.textContent = '';
          btn.appendChild(helpers.createLanguagesSvgIcon(15));
          btn.classList.add('tc-error');
          btn.title = t('descTranslateFailed');
          setTimeout(() => {
            if (!btn.isConnected) return;
            btn.classList.remove('tc-error');
            updateManualWatchBtnTooltip(btn);
          }, 2600);
        }
      });

      h1.insertAdjacentElement('afterend', btn);
    }

    async function processWatchTitle() {
      const settings = getSettings();
      if (isTornDown() || !isActive() || !settings.enableFeedModule || !settings.enableWatchTitle) return;
      if (!window.location.pathname.startsWith('/watch')) return;
      const h1 = document.querySelector(SEL.WATCH.TITLE_H1);
      if (!h1) return;
      const currentText = (h1.textContent || '').trim();
      if (!currentText) return;

      const mySeq = ++watchTitleReqSeq;
      const watchMeta = document.querySelector('ytd-watch-metadata');
      const getExistingWatchBadges = () => {
        const found = [];
        if (watchMeta) watchMeta.querySelectorAll('#tc-watch-title-badge, .tc-watch-title-bar').forEach((el) => found.push(el));
        if (h1.parentElement) h1.parentElement.querySelectorAll('#tc-watch-title-badge, .tc-watch-title-bar').forEach((el) => { if (!found.includes(el)) found.push(el); });
        return found;
      };

      const ch = helpers.getWatchChannelInfo(SEL);
      const existingList = getExistingWatchBadges();
      if (isChannelExcluded(ch.name, ch.handle)) {
        existingList.forEach((el) => el.remove());
        return;
      }
      if (existingList.length === 1 && existingList[0].dataset.tcOriginalTitle === currentText) return;
      if (existingList.length > 1) {
        const keep = existingList.find((el) => el.dataset.tcOriginalTitle === currentText);
        existingList.forEach((el) => { if (el !== keep) el.remove(); });
        if (keep) {
          keep.id = 'tc-watch-title-badge';
          return;
        }
      } else if (existingList.length === 1) {
        existingList[0].remove();
      }
      if (!helpers.shouldTranslateText(currentText, settings)) return;

      const res = await safeSendMessage({
        action: 'translate',
        text: currentText,
        sourceLang: settings.sourceLang || 'auto',
        targetLang: settings.targetLang || 'en',
        preferFreeBatch: false
      }, 20000);
      const latestSettings = getSettings();
      if (mySeq !== watchTitleReqSeq) return;
      if (isTornDown() || !isActive() || !latestSettings.enableFeedModule || !latestSettings.enableWatchTitle) return;
      if ((h1.textContent || '').trim() !== currentText) return;
      if (!res || !res.success || !res.translation || res.isTrivial) return;
      if (res.translation.trim().toLowerCase() === currentText.toLowerCase()) return;

      getExistingWatchBadges().forEach((el) => el.remove());
      const bar = buildFeedBadge(h1, currentText, res, true);
      bar.id = 'tc-watch-title-badge';
      h1.insertAdjacentElement('afterend', bar);
    }

    function getDescriptionExpander(descContainer) {
      if (!descContainer) return document.querySelector(SEL.WATCH.DESCRIPTION_EXPANDER);
      if (descContainer.matches && descContainer.matches('ytd-text-inline-expander')) return descContainer;
      return (
        descContainer.querySelector?.('ytd-text-inline-expander') ||
        descContainer.closest?.('ytd-text-inline-expander') ||
        document.querySelector(SEL.WATCH.DESCRIPTION_EXPANDER)
      );
    }

    function findExpandedDescriptionText(root) {
      if (!root) return '';
      const candidates = root.querySelectorAll(SEL.WATCH.DESCRIPTION_EXPANDED_TEXT);
      for (const el of candidates) {
        if (el.closest(SEL.WATCH.DESCRIPTION_FORBIDDEN_ANCESTORS)) continue;
        if (el.closest('.tc-desc-toolbar, .tc-desc-box')) continue;
        const raw = (el.innerText && el.innerText.trim()) ? el.innerText : (el.textContent || '');
        const cleaned = helpers.cleanDescriptionText(raw);
        if (cleaned) return cleaned;
      }
      return '';
    }

    function extractDescriptionRawText(descContainer) {
      if (!descContainer) return '';
      const expander = getDescriptionExpander(descContainer);

      // Priority 1: Full expanded content strictly inside #expanded
      const fromExpander = findExpandedDescriptionText(expander);
      if (fromExpander) return fromExpander;
      if (descContainer !== expander) {
        const fromContainer = findExpandedDescriptionText(descContainer);
        if (fromContainer) return fromContainer;
      }

      // Priority 2: Fallback clone with strict noise removal (excludes #snippet & #info-container)
      const clone = descContainer.cloneNode(true);
      clone.querySelectorAll(SEL.WATCH.DESCRIPTION_NOISE).forEach((el) => el.remove());
      const fromClone = helpers.cleanDescriptionText(clone.innerText || clone.textContent || '');
      if (fromClone) return fromClone;

      // Priority 3: Short description safety net (when no #expanded content exists at all)
      const snippetEl = (expander || descContainer).querySelector('#snippet yt-attributed-string, #attributed-snippet-text, #plain-snippet-text, #snippet-text');
      if (snippetEl && !snippetEl.closest('#info-container, #info, #always-shown-info')) {
        return helpers.cleanDescriptionText(snippetEl.innerText || snippetEl.textContent || '');
      }
      return '';
    }

    async function ensureWatchDescriptionExpanded(descContainer) {
      if (!window.location.pathname.startsWith('/watch')) return;
      const expander = getDescriptionExpander(descContainer);
      if (!expander || expander.hasAttribute('is-expanded')) return;

      const expandBtn =
        expander.querySelector(SEL.WATCH.DESCRIPTION_EXPAND_BTN) ||
        descContainer?.querySelector(SEL.WATCH.DESCRIPTION_EXPAND_BTN);
      if (!expandBtn || expandBtn.hidden || expandBtn.offsetParent === null) return;

      try {
        expandBtn.click();
      } catch {
        return;
      }

      const maxWaitMs = 350;
      const stepMs = 50;
      let waited = 0;
      while (waited < maxWaitMs) {
        await new Promise((resolve) => setTimeout(resolve, stepMs));
        waited += stepMs;
        if (isTornDown() || !expander.isConnected) return;
        if (expander.hasAttribute('is-expanded') && findExpandedDescriptionText(expander)) {
          return;
        }
      }
    }

    function injectDescriptionToolbar() {
      const settings = getSettings();
      if (
        isTornDown() ||
        !window.location.pathname.startsWith('/watch') ||
        !isMasterPowerActive() ||
        settings.enableDescriptionButton === false
      ) {
        removeDescriptionToolbar();
        return;
      }
      const descContainer = document.querySelector(SEL.WATCH.DESCRIPTION_CONTAINER);
      if (!descContainer) return;
      if (descContainer.querySelector('.tc-desc-toolbar')) return;

      const toolbar = document.createElement('div');
      toolbar.className = 'tc-desc-toolbar';

      const tlBtn = document.createElement('button');
      tlBtn.type = 'button';
      tlBtn.className = 'tc-desc-btn tc-desc-icon-btn';
      tlBtn.dataset.tcRole = 'desc-tl';
      tlBtn.dataset.tcState = 'idle';
      updateDescTlBtnUi(tlBtn);
      helpers.shieldButtonNav(tlBtn);

      const exclBtn = document.createElement('button');
      exclBtn.type = 'button';
      exclBtn.className = 'tc-desc-btn tc-desc-icon-btn secondary';
      exclBtn.dataset.tcRole = 'desc-excl';
      exclBtn.appendChild(createBanSvgIcon(14));
      helpers.shieldButtonNav(exclBtn);

      function refreshExclLabel() {
        const ch = helpers.getWatchChannelInfo(SEL);
        const excluded = isChannelExcluded(ch.name, ch.handle);
        const tip = excluded ? t('channelExcludedTip') : t('channelExcludeTip');
        exclBtn.dataset.tcExcluded = excluded ? 'true' : 'false';
        exclBtn.classList.toggle('tc-excluded', excluded);
        exclBtn.setAttribute('aria-pressed', String(excluded));
        exclBtn.title = tip;
        exclBtn.setAttribute('aria-label', tip);
      }
      refreshExclLabel();

      tlBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const liveContainer = descContainer.isConnected
          ? descContainer
          : (document.querySelector(SEL.WATCH.DESCRIPTION_CONTAINER) || descContainer);
        const existingBox = liveContainer.querySelector('.tc-desc-box');
        if (existingBox && existingBox.style.display !== 'none') {
          existingBox.style.display = 'none';
          tlBtn.dataset.tcState = 'idle';
          updateDescTlBtnUi(tlBtn);
          return;
        }

        tlBtn.disabled = true;
        tlBtn.dataset.tcState = 'loading';
        updateDescTlBtnUi(tlBtn);

        await ensureWatchDescriptionExpanded(liveContainer);
        const activeContainer = liveContainer.isConnected
          ? liveContainer
          : (document.querySelector(SEL.WATCH.DESCRIPTION_CONTAINER) || liveContainer);
        const rawText = extractDescriptionRawText(activeContainer);
        if (!rawText) {
          tlBtn.disabled = false;
          tlBtn.dataset.tcState = 'idle';
          updateDescTlBtnUi(tlBtn);
          return;
        }

        const currentBox = activeContainer.querySelector('.tc-desc-box');
        if (currentBox && currentBox.dataset.tcOriginalText === rawText) {
          currentBox.style.display = 'block';
          tlBtn.disabled = false;
          tlBtn.dataset.tcState = 'shown';
          updateDescTlBtnUi(tlBtn);
          return;
        }
        if (currentBox) currentBox.remove();

        let translated = '';
        let isSameLang = false;
        if (rawText === lastWatchDescOriginal && lastWatchDescTranslation) {
          translated = lastWatchDescTranslation;
        } else {
          const curSettings = getSettings();
          const slicedText = rawText.slice(0, 6000);
          const res = await safeSendMessage({
            action: 'translate',
            text: slicedText,
            sourceLang: curSettings.sourceLang || 'auto',
            targetLang: curSettings.targetLang || 'en',
            preferFreeBatch: false,
            isDescription: true,
            needRomaji: false
          }, 45000);
          if (res && res.success) {
            if (res.isTrivial || (res.translation && res.translation.trim().toLowerCase() === slicedText.trim().toLowerCase())) {
              isSameLang = true;
            } else if (res.translation && !helpers.isCorruptedJsonTranslation(res.translation)) {
              translated = helpers.normalizeDescriptionWhitespace(res.translation);
              lastWatchDescOriginal = rawText;
              lastWatchDescTranslation = translated;
            }
          }
        }
        tlBtn.disabled = false;
        if (isSameLang) {
          tlBtn.dataset.tcState = 'same';
          updateDescTlBtnUi(tlBtn);
          setTimeout(() => {
            if (tlBtn.isConnected && tlBtn.dataset.tcState === 'same') {
              tlBtn.dataset.tcState = 'idle';
              updateDescTlBtnUi(tlBtn);
            }
          }, 2400);
          return;
        }
        if (!translated) {
          tlBtn.dataset.tcState = 'failed';
          updateDescTlBtnUi(tlBtn);
          setTimeout(() => {
            if (tlBtn.isConnected && tlBtn.dataset.tcState === 'failed') {
              tlBtn.dataset.tcState = 'idle';
              updateDescTlBtnUi(tlBtn);
            }
          }, 2600);
          return;
        }
        const box = document.createElement('div');
        box.className = 'tc-desc-box';
        box.dataset.tcOriginalText = rawText;
        box.appendChild(helpers.renderRichDescriptionFragment(helpers.normalizeDescriptionWhitespace(translated)));
        toolbar.insertAdjacentElement('afterend', box);
        tlBtn.dataset.tcState = 'shown';
        updateDescTlBtnUi(tlBtn);
      });

      exclBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const ch = helpers.getWatchChannelInfo(SEL);
        const key = ch.handle ? `@${ch.handle}` : ch.name;
        if (!key) return;
        const norm = helpers.normalizeChannelKey(key);
        const curSettings = getSettings();
        const list = Array.isArray(curSettings.excludedChannels) ? [...curSettings.excludedChannels] : [];
        const idx = list.findIndex((item) => helpers.normalizeChannelKey(item) === norm);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(key);
        curSettings.excludedChannels = list;
        if (isExtensionValid()) {
          try { chrome.storage.local.set({ excludedChannels: list }); } catch {}
        } else {
          teardown();
        }
        refreshExclLabel();
        processWatchTitle();
      });

      toolbar.appendChild(tlBtn);
      toolbar.appendChild(exclBtn);
      descContainer.prepend(toolbar);
    }

    function syncWatchContext() {
      const settings = getSettings();
      if (isTornDown() || settings.enableSharedWatchContext === false) return;
      if (!window.location.pathname.startsWith('/watch')) return;
      if (!isExtensionValid()) { teardown(); return; }

      const videoId = new URLSearchParams(window.location.search).get('v') || '';
      if (!videoId) return;

      const h1Text = (document.querySelector(SEL.WATCH.TITLE_H1)?.textContent || '').replace(/\s+/g, ' ').trim();
      const fallbackTitle = (document.title || '').replace(/\s*-\s*YouTube$/i, '').replace(/\s+/g, ' ').trim();
      const title = (h1Text || fallbackTitle).slice(0, 100);

      const ch = helpers.getWatchChannelInfo(SEL);
      const channelName = (ch.name || (ch.handle ? `@${ch.handle}` : '')).replace(/\s+/g, ' ').trim().slice(0, 50);

      if (!title && !channelName) return;
      const sig = `${videoId}|${title}|${channelName}`;
      if (sig === lastWatchContextSig) return;
      lastWatchContextSig = sig;

      safeSendMessage({
        action: 'setWatchContext',
        videoId,
        title,
        channelName
      }, 5000);
    }

    function resetDescCache() {
      lastWatchDescOriginal = '';
      lastWatchDescTranslation = '';
    }

    function resetContextSig() {
      lastWatchContextSig = '';
    }

    function setLastWatchVideoId(videoId) {
      lastWatchVideoId = videoId || '';
    }

    function onNavigateStart() {
      lastWatchContextSig = '';
      watchTitleReqSeq++;
      clearWatchTitleRetryTimers();
      removeWatchTitleManualButton(true);
      removeDescriptionToolbar();
    }

    function onNavigateFinish() {
      lastWatchVideoId = new URLSearchParams(window.location.search).get('v') || '';
      scheduleWatchTitleButtonSync();
    }

    function refreshUiLabels() {
      if (isTornDown()) return;

      document.querySelectorAll('.tc-desc-toolbar').forEach((toolbar) => {
        const tlBtn = toolbar.querySelector('[data-tc-role="desc-tl"]');
        if (tlBtn) {
          updateDescTlBtnUi(tlBtn);
        }
        const exclBtn = toolbar.querySelector('[data-tc-role="desc-excl"]');
        if (exclBtn) {
          const ch = helpers.getWatchChannelInfo(SEL);
          const excluded = isChannelExcluded(ch.name, ch.handle);
          const tip = excluded ? t('channelExcludedTip') : t('channelExcludeTip');
          exclBtn.dataset.tcExcluded = excluded ? 'true' : 'false';
          exclBtn.classList.toggle('tc-excluded', excluded);
          exclBtn.setAttribute('aria-pressed', String(excluded));
          exclBtn.title = tip;
          exclBtn.setAttribute('aria-label', tip);
        }
      });

      const manualBtn = document.getElementById('tc-watch-title-manual-btn');
      if (manualBtn) {
        updateManualWatchBtnTooltip(manualBtn);
      }
    }

    function destroy() {
      clearWatchTitleRetryTimers();
      disconnectWatchTitleObserver();
      removeWatchTitleManualButton(true);
      removeDescriptionToolbar();
      resetContextSig();
    }

    return {
      extractActualWatchTitle,
      removeWatchTitleManualButton,
      removeDescriptionToolbar,
      updateManualWatchBtnTooltip,
      clearWatchTitleRetryTimers,
      disconnectWatchTitleObserver,
      ensureWatchTitleObserver,
      scheduleWatchTitleButtonSync,
      syncWatchTitleManualButton,
      processWatchTitle,
      getDescriptionExpander,
      findExpandedDescriptionText,
      extractDescriptionRawText,
      ensureWatchDescriptionExpanded,
      injectDescriptionToolbar,
      syncWatchContext,
      resetDescCache,
      resetContextSig,
      setLastWatchVideoId,
      onNavigateStart,
      onNavigateFinish,
      refreshUiLabels,
      destroy
    };
  }

  const api = {
    createWatchController
  };

  global.TransChatFeedWatch = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
