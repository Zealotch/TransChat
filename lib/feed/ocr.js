// lib/feed/ocr.js - Thumbnail OCR Zero-Clutter (Hotkey+Hover + Context Menu + Shadow Popover)
(function (global) {
  'use strict';

  function createOcrController(deps) {
    const {
      SEL,
      helpers,
      getSettings,
      isActive,
      isTornDown,
      isExtensionValid,
      safeSendMessage,
      teardown,
      t,
      formatErrorMessage
    } = deps;

    let ocrHost = null;
    let ocrShadow = null;
    let activePopoverEl = null;
    let activePopoverAnchor = null;
    let lastPopoverArgs = null;
    let popoverListenersAttached = false;
    let globalListenersAttached = false;
    let repositionRaf = null;
    let hoverDwellTimer = null;
    let activeHoverThumb = null;
    let lastPointerTarget = null;
    let lastContextCard = null;
    let currentOcrVideoId = '';
    let ocrInFlightVideoId = '';

    function ensureOcrShadow() {
      if (!ocrHost || !ocrHost.isConnected) {
        ocrHost = document.createElement('div');
        ocrHost.id = 'tc-thumb-ocr-host';
        ocrHost.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483646;pointer-events:none;';
        document.body.appendChild(ocrHost);
        ocrShadow = ocrHost.attachShadow({ mode: 'open' });
      }
      return ocrShadow;
    }

    function applyPopoverThemeVars() {
      if (!ocrHost) return;
      const isDark = document.documentElement.hasAttribute('dark');
      const accent = helpers.getResolvedFeedAccent(getSettings().textColor);
      const vars = isDark
        ? {
            '--tc-accent': accent,
            '--bg': 'rgba(20, 22, 27, 0.94)',
            '--border': 'rgba(255, 255, 255, 0.1)',
            '--shadow': '0 12px 32px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35)',
            '--text': '#f4f4f5',
            '--muted': '#a1a1aa',
            '--hover': 'rgba(255, 255, 255, 0.1)',
            '--divider': 'rgba(255, 255, 255, 0.08)',
            '--accent': accent,
            '--accent-bg': `color-mix(in srgb, ${accent} 16%, transparent)`,
            '--thumb': 'rgba(255, 255, 255, 0.22)',
            '--skel-a': 'rgba(255,255,255,0.06)',
            '--skel-b': 'rgba(255,255,255,0.13)',
            '--rm': '#fcd34d'
          }
        : {
            '--tc-accent': accent,
            '--bg': 'rgba(255, 255, 255, 0.96)',
            '--border': 'rgba(0, 0, 0, 0.08)',
            '--shadow': '0 12px 30px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.06)',
            '--text': '#0f172a',
            '--muted': '#64748b',
            '--hover': 'rgba(0, 0, 0, 0.06)',
            '--divider': 'rgba(0, 0, 0, 0.08)',
            '--accent': `color-mix(in srgb, ${accent} 72%, #0f172a)`,
            '--accent-bg': `color-mix(in srgb, ${accent} 14%, transparent)`,
            '--thumb': 'rgba(0, 0, 0, 0.2)',
            '--skel-a': 'rgba(0,0,0,0.05)',
            '--skel-b': 'rgba(0,0,0,0.1)',
            '--rm': '#b45309'
          };
      for (const [k, v] of Object.entries(vars)) {
        ocrHost.style.setProperty(k, v);
      }
    }

    function cancelHoverDwell() {
      if (hoverDwellTimer) {
        clearTimeout(hoverDwellTimer);
        hoverDwellTimer = null;
      }
      activeHoverThumb = null;
    }

    function onPopoverOutsideMouseDown(e) {
      if (!ocrHost) return;
      if (e.target === ocrHost || (typeof e.composedPath === 'function' && e.composedPath().includes(ocrHost))) {
        return;
      }
      closeThumbOcrPopover();
    }

    function onPopoverKeyDown(e) {
      if (e.key === 'Escape') {
        closeThumbOcrPopover();
        cancelHoverDwell();
      }
    }

    function positionOcrPopover(popEl, anchorEl) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
      const pos = helpers.clampPopoverPosition(rect, vw, vh, 310, 180, 10, 12);
      popEl.style.left = `${pos.left}px`;
      popEl.style.top = `${pos.top}px`;
    }

    function onPopoverViewportChange() {
      if (!activePopoverEl) return;
      if (repositionRaf) return;
      repositionRaf = requestAnimationFrame(() => {
        repositionRaf = null;
        if (!activePopoverEl) return;
        if (activePopoverAnchor && !activePopoverAnchor.isConnected) {
          closeThumbOcrPopover();
          return;
        }
        positionOcrPopover(activePopoverEl, activePopoverAnchor);
      });
    }

    function attachPopoverListeners() {
      if (popoverListenersAttached) return;
      popoverListenersAttached = true;
      document.addEventListener('mousedown', onPopoverOutsideMouseDown, true);
      document.addEventListener('keydown', onPopoverKeyDown);
      window.addEventListener('scroll', onPopoverViewportChange, { passive: true, capture: true });
      window.addEventListener('resize', onPopoverViewportChange, { passive: true });
    }

    function detachPopoverListeners() {
      if (!popoverListenersAttached) return;
      popoverListenersAttached = false;
      document.removeEventListener('mousedown', onPopoverOutsideMouseDown, true);
      document.removeEventListener('keydown', onPopoverKeyDown);
      window.removeEventListener('scroll', onPopoverViewportChange, { capture: true });
      window.removeEventListener('resize', onPopoverViewportChange);
      if (repositionRaf) {
        cancelAnimationFrame(repositionRaf);
        repositionRaf = null;
      }
    }

    function closeThumbOcrPopover() {
      currentOcrVideoId = '';
      activePopoverEl = null;
      activePopoverAnchor = null;
      lastPopoverArgs = null;
      detachPopoverListeners();
      if (ocrShadow) {
        ocrShadow.textContent = '';
      }
    }

    function renderOcrPopover(args) {
      const { state, videoId, fallbackUrl, anchorEl, data, error, errorRes } = args;
      const settings = getSettings();
      lastPopoverArgs = args;
      const shadow = ensureOcrShadow();
      applyPopoverThemeVars();
      shadow.textContent = '';

      const style = document.createElement('style');
      style.textContent = `
      @keyframes popIn {
        from { opacity: 0; transform: translateY(4px); }
        to { opacity: 1; transform: translateY(0); }
      }
      @keyframes shimmer {
        0% { background-position: -220px 0; }
        100% { background-position: 220px 0; }
      }
      .tc-ocr-pop {
        position: fixed;
        min-width: 260px;
        max-width: 330px;
        width: 310px;
        max-height: 360px;
        display: flex;
        flex-direction: column;
        background: var(--bg);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border: 1px solid var(--border);
        border-radius: 12px;
        box-shadow: var(--shadow);
        color: var(--text);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        pointer-events: auto;
        overflow: hidden;
        animation: popIn 140ms cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
      }
      .hdr {
        position: sticky;
        top: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 7px 9px 7px 11px;
        border-bottom: 1px solid var(--divider);
        gap: 8px;
        flex-shrink: 0;
      }
      .hdr-left { display: flex; align-items: center; gap: 6px; min-width: 0; }
      .lang-pill {
        padding: 2px 6px;
        border-radius: 5px;
        background: var(--accent-bg);
        color: var(--accent);
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.2px;
        white-space: nowrap;
      }
      .eng { font-size: 10.5px; color: var(--muted); white-space: nowrap; }
      .hdr-right { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
      .icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        padding: 0;
        background: transparent;
        border: none;
        border-radius: 6px;
        color: var(--muted);
        cursor: pointer;
        transition: background 0.12s ease, color 0.12s ease;
      }
      .icon-btn:hover { background: var(--hover); color: var(--text); }
      .icon-btn.ok { color: #10b981; }
      .upgrade-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        height: 22px;
        padding: 0 7px;
        border-radius: 999px;
        border: none;
        background: var(--accent-bg);
        color: var(--accent);
        font-size: 10px;
        font-weight: 600;
        cursor: pointer;
        margin-right: 2px;
      }
      .upgrade-pill:hover { filter: brightness(1.15); }
      .body {
        padding: 11px 13px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        overflow-y: auto;
        flex: 1;
      }
      .body::-webkit-scrollbar { width: 5px; }
      .body::-webkit-scrollbar-track { background: transparent; }
      .body::-webkit-scrollbar-thumb { background: var(--thumb); border-radius: 99px; }
      .body::-webkit-scrollbar-button { display: none; }
      @supports (-moz-appearance: none) {
        .body {
          scrollbar-width: thin;
          scrollbar-color: rgba(148, 163, 184, 0.32) transparent;
        }
      }
      .tl {
        font-size: 13.5px;
        line-height: 1.45;
        font-weight: 500;
        color: var(--text);
        white-space: pre-wrap;
        word-break: break-word;
      }
      .muted { color: var(--muted); font-size: 12px; }
      .skel-line {
        height: 11px;
        border-radius: 5px;
        background: linear-gradient(90deg, var(--skel-a) 25%, var(--skel-b) 50%, var(--skel-a) 75%);
        background-size: 440px 100%;
        animation: shimmer 1.2s infinite linear;
      }
      .skel-line.short { width: 62%; }
      .skel-line.med { width: 84%; }
      .acc-toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 6px 2px 2px 2px;
        margin-top: 2px;
        border: none;
        border-top: 1px solid var(--divider);
        background: transparent;
        color: var(--muted);
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        text-align: left;
      }
      .acc-toggle:hover { color: var(--text); }
      .acc-panel {
        display: none;
        flex-direction: column;
        gap: 6px;
        padding-top: 4px;
      }
      .acc-panel.open { display: flex; }
      .rm { color: var(--rm); font-style: italic; font-size: 11.5px; line-height: 1.4; white-space: pre-wrap; word-break: break-word; }
      .orig { color: var(--muted); font-size: 11.5px; line-height: 1.4; white-space: pre-wrap; word-break: break-word; }
      .acc-divider { border-top: 1px solid var(--divider); }
    `;
      shadow.appendChild(style);

      const pop = document.createElement('div');
      pop.className = 'tc-ocr-pop';

      const hdr = document.createElement('div');
      hdr.className = 'hdr';
      const hdrLeft = document.createElement('div');
      hdrLeft.className = 'hdr-left';

      const langPill = document.createElement('span');
      langPill.className = 'lang-pill';
      if (data && data.detectedSource) {
        langPill.textContent = `${data.detectedSource} → ${String(settings.targetLang || 'EN').toUpperCase()}`;
      } else {
        langPill.textContent = 'OCR';
      }
      hdrLeft.appendChild(langPill);

      if (data && data.engine) {
        const eng = document.createElement('span');
        eng.className = 'eng';
        eng.textContent = data.engine === 'gemini' ? '✦ Gemini' : 'OCR.space';
        hdrLeft.appendChild(eng);
      }

      const hdrRight = document.createElement('div');
      hdrRight.className = 'hdr-right';
      if (state === 'ready' && data?.translation) {
        if (data.engine !== 'gemini') {
          const upgBtn = document.createElement('button');
          upgBtn.type = 'button';
          upgBtn.className = 'upgrade-pill';
          upgBtn.textContent = `✦ ${t('ocrUpgradeAi')}`;
          upgBtn.title = t('ocrUpgradeAiTip');
          upgBtn.addEventListener('click', () => triggerThumbnailOcr(videoId, fallbackUrl, anchorEl, true));
          hdrRight.appendChild(upgBtn);
        } else {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'icon-btn';
          retryBtn.title = t('ocrRetryTip');
          retryBtn.appendChild(helpers.createSvgIcon([
            { tag: 'path', attrs: { d: 'M21 12a9 9 0 1 1-2.64-6.36' } },
            { tag: 'polyline', attrs: { points: '21 3 21 9 15 9' } }
          ]));
          retryBtn.addEventListener('click', () => triggerThumbnailOcr(videoId, fallbackUrl, anchorEl, true));
          hdrRight.appendChild(retryBtn);
        }

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'icon-btn';
        copyBtn.title = t('ocrCopyTip');
        const copyIcon = () => helpers.createSvgIcon([
          { tag: 'rect', attrs: { x: '9', y: '9', width: '13', height: '13', rx: '2' } },
          { tag: 'path', attrs: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' } }
        ]);
        const checkIcon = () => helpers.createSvgIcon([
          { tag: 'polyline', attrs: { points: '20 6 9 17 4 12' } }
        ]);
        copyBtn.appendChild(copyIcon());
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(data.translation).then(() => {
            copyBtn.textContent = '';
            copyBtn.classList.add('ok');
            copyBtn.title = t('ocrCopiedTip');
            copyBtn.appendChild(checkIcon());
            setTimeout(() => {
              copyBtn.textContent = '';
              copyBtn.classList.remove('ok');
              copyBtn.title = t('ocrCopyTip');
              copyBtn.appendChild(copyIcon());
            }, 1400);
          }).catch(() => {});
        });
        hdrRight.appendChild(copyBtn);
      }

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'icon-btn';
      closeBtn.title = t('ocrCloseTip');
      closeBtn.appendChild(helpers.createSvgIcon([
        { tag: 'line', attrs: { x1: '18', y1: '6', x2: '6', y2: '18' } },
        { tag: 'line', attrs: { x1: '6', y1: '6', x2: '18', y2: '18' } }
      ]));
      closeBtn.addEventListener('click', closeThumbOcrPopover);
      hdrRight.appendChild(closeBtn);

      hdr.appendChild(hdrLeft);
      hdr.appendChild(hdrRight);
      pop.appendChild(hdr);

      const body = document.createElement('div');
      body.className = 'body';
      if (state === 'loading') {
        const s1 = document.createElement('div');
        s1.className = 'skel-line';
        const s2 = document.createElement('div');
        s2.className = 'skel-line med';
        const s3 = document.createElement('div');
        s3.className = 'skel-line short';
        const m = document.createElement('div');
        m.className = 'muted';
        m.textContent = t('ocrReading');
        body.append(s1, s2, s3, m);
      } else if (state === 'error') {
        const m = document.createElement('div');
        m.className = 'muted';
        m.textContent = errorRes ? formatErrorMessage(errorRes, 'errGeneric') : (error || t('errGeneric'));
        body.appendChild(m);
      } else if (data) {
        const tl = document.createElement('div');
        tl.className = 'tl';
        tl.textContent = data.translation || data.originalText || t('ocrNoText');
        body.appendChild(tl);

        const hasRomaji = Boolean(data.romaji && data.romaji.trim());
        const hasOrig = Boolean(data.originalText && data.originalText.trim() && data.originalText.trim() !== (data.translation || '').trim());
        if (hasRomaji || hasOrig) {
          const toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.className = 'acc-toggle';
          const label = document.createElement('span');
          label.textContent = hasRomaji && hasOrig
            ? t('ocrOriginalReading')
            : (hasRomaji ? t('ocrReadingOnly') : t('ocrOriginalOnly'));
          const arrow = document.createElement('span');
          arrow.textContent = '▾';
          toggle.append(label, arrow);

          const panel = document.createElement('div');
          panel.className = 'acc-panel';
          if (hasRomaji) {
            const rm = document.createElement('div');
            rm.className = 'rm';
            rm.textContent = data.romaji;
            panel.appendChild(rm);
          }
          if (hasRomaji && hasOrig) {
            const div = document.createElement('div');
            div.className = 'acc-divider';
            panel.appendChild(div);
          }
          if (hasOrig) {
            const orig = document.createElement('div');
            orig.className = 'orig';
            orig.textContent = data.originalText;
            panel.appendChild(orig);
          }

          toggle.addEventListener('click', () => {
            const isOpen = panel.classList.toggle('open');
            arrow.textContent = isOpen ? '▴' : '▾';
          });

          body.append(toggle, panel);
        }
      }
      pop.appendChild(body);
      positionOcrPopover(pop, anchorEl);
      shadow.appendChild(pop);
      activePopoverEl = pop;
      activePopoverAnchor = anchorEl || null;
      attachPopoverListeners();
    }

    async function triggerThumbnailOcr(videoId, fallbackUrl, anchorEl, forceGemini = false) {
      const settings = getSettings();
      if (isTornDown() || !settings.enableFeedModule || !settings.enableThumbnailOcr) return;
      if (!isExtensionValid()) { teardown(); return; }
      if (!videoId) {
        renderOcrPopover({ state: 'error', errorRes: { errorCode: 'IMAGE_ERROR' }, anchorEl });
        return;
      }
      if (!forceGemini && (ocrInFlightVideoId === videoId || (currentOcrVideoId === videoId && activePopoverEl))) return;
      currentOcrVideoId = videoId;
      ocrInFlightVideoId = videoId;
      renderOcrPopover({ state: 'loading', videoId, fallbackUrl, anchorEl });

      try {
        const res = await safeSendMessage({
          action: 'ocrThumbnailUrl',
          videoId,
          fallbackUrl: fallbackUrl || '',
          targetLang: settings.targetLang || 'en',
          forceGemini: Boolean(forceGemini)
        }, 22000);
        if (isTornDown() || currentOcrVideoId !== videoId) return;
        if (!res || !res.success) {
          renderOcrPopover({
            state: 'error',
            videoId,
            fallbackUrl,
            anchorEl,
            errorRes: res || { errorCode: 'NETWORK_ERROR' }
          });
          return;
        }
        renderOcrPopover({ state: 'ready', videoId, fallbackUrl, anchorEl, data: res });
      } finally {
        if (ocrInFlightVideoId === videoId) ocrInFlightVideoId = '';
      }
    }

    function isModifierActive(e) {
      const hotkey = getSettings().ocrHotkey;
      if (hotkey === 'Alt') return e.altKey && !e.ctrlKey && !e.metaKey;
      if (hotkey === 'Shift') return e.shiftKey && !e.ctrlKey && !e.metaKey;
      return false;
    }

    function onPointerMove(e) {
      lastPointerTarget = e.target;
      const settings = getSettings();
      if (isTornDown() || !isActive() || !settings.enableFeedModule || !settings.enableThumbnailOcr) return;
      if (settings.ocrHotkey === 'off') return;
      if (!isModifierActive(e)) {
        cancelHoverDwell();
        return;
      }
      const thumb = e.target?.closest ? e.target.closest(SEL.THUMBNAIL.CONTAINERS) : null;
      if (!thumb) {
        cancelHoverDwell();
        return;
      }
      const rect = thumb.getBoundingClientRect();
      if (rect.width < 90 || rect.height < 50) return;

      if (activeHoverThumb === thumb && hoverDwellTimer) return;
      cancelHoverDwell();
      activeHoverThumb = thumb;
      const expectAlt = e.altKey;
      const expectShift = e.shiftKey;
      hoverDwellTimer = setTimeout(() => {
        hoverDwellTimer = null;
        const targetThumb = activeHoverThumb;
        activeHoverThumb = null;
        const curSettings = getSettings();
        if (isTornDown() || !targetThumb || !targetThumb.isConnected) return;
        if (!lastPointerTarget || !targetThumb.contains(lastPointerTarget)) return;
        if (curSettings.ocrHotkey === 'Alt' && !expectAlt) return;
        if (curSettings.ocrHotkey === 'Shift' && !expectShift) return;
        const info = helpers.extractCardVideoInfo(targetThumb, SEL);
        if (info.videoId && currentOcrVideoId !== info.videoId && ocrInFlightVideoId !== info.videoId) {
          triggerThumbnailOcr(info.videoId, info.fallbackUrl, targetThumb, false);
        }
      }, 250);
    }

    function onKeyUp(e) {
      const hotkey = getSettings().ocrHotkey;
      if (
        (hotkey === 'Alt' && (e.key === 'Alt' || !e.altKey)) ||
        (hotkey === 'Shift' && (e.key === 'Shift' || !e.shiftKey))
      ) {
        cancelHoverDwell();
      }
    }

    function onWindowBlur() {
      cancelHoverDwell();
    }

    function onDocumentPointerLeave() {
      cancelHoverDwell();
    }

    function onContextMenu(e) {
      const info = helpers.extractCardVideoInfo(e.target, SEL);
      lastContextCard = info.videoId ? info : null;
    }

    function attachGlobalListeners() {
      if (globalListenersAttached) return;
      globalListenersAttached = true;
      window.addEventListener('blur', onWindowBlur);
      document.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('pointerleave', onDocumentPointerLeave, { passive: true });
      document.addEventListener('keyup', onKeyUp, { passive: true });
      document.addEventListener('contextmenu', onContextMenu, { passive: true });
    }

    function detachGlobalListeners() {
      if (!globalListenersAttached) return;
      globalListenersAttached = false;
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onDocumentPointerLeave);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('contextmenu', onContextMenu);
    }

    function handleContextMessage(request) {
      if (isTornDown()) return;
      if (request && request.action === 'showThumbnailOcr') {
        const videoId = request.videoId || lastContextCard?.videoId || '';
        const fallbackUrl = request.fallbackUrl || lastContextCard?.fallbackUrl || '';
        const anchorEl = lastContextCard?.anchorEl || null;
        triggerThumbnailOcr(videoId, fallbackUrl, anchorEl, false);
      }
    }

    function refreshTheme() {
      if (ocrHost && activePopoverEl) {
        applyPopoverThemeVars();
      }
    }

    function refreshUiLabels() {
      if (activePopoverEl && lastPopoverArgs) {
        renderOcrPopover(lastPopoverArgs);
      }
    }

    function destroy() {
      cancelHoverDwell();
      closeThumbOcrPopover();
      detachGlobalListeners();
    }

    return {
      applyPopoverThemeVars,
      refreshTheme,
      refreshUiLabels,
      closeThumbOcrPopover,
      renderOcrPopover,
      triggerThumbnailOcr,
      cancelHoverDwell,
      handleContextMessage,
      attachGlobalListeners,
      detachGlobalListeners,
      destroy
    };
  }

  const api = {
    createOcrController
  };

  global.TransChatFeedOcr = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
