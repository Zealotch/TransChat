// lib/ocr-engine.js - TransChat Video On-Screen Snip & Translate Engine
(function (global) {
  'use strict';

  let activeSnipOverlay = null;
  let activeOverlayCleanup = null;
  let activeResultCard = null;
  let lastVideoEl = null;
  let lastTargetLang = 'en';
  let showOriginalText = false;
  let showRomajiText = false;
  let activeCardCleanup = null;
  let lastSnipNormRect = null;
  let liveWatchTimer = null;
  let isLiveWatching = false;
  let isWatchScanning = false;
  let lastWatchSignature = null;
  let lastWatchOriginalText = '';
  let unchangedWatchTicks = 0;
  let watchGeneration = 0;
  let emptyScanRetries = 0;
  let sigCanvas = null;
  let sigCtx = null;
  let captureCanvas = null;
  let captureCtx = null;
  const sigBuffers = [new Uint8Array(64 * 32), new Uint8Array(64 * 32)];
  let watchFrameEl = null;
  let watchViewportCleanup = null;
  let isCompactCard = false;
  let ocrFontSize = 14;
  let lastDetectedSource = '';
  let lastScanStartedAt = 0;
  let lastOcrEngine = '';

  if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
    try {
      chrome.storage.local.get(['ocrFontSize', 'ocrShowOriginal', 'ocrShowRomaji'], (res) => {
        if (chrome.runtime?.lastError || !res) return;
        if (typeof res.ocrFontSize === 'number') {
          ocrFontSize = Math.min(22, Math.max(11, res.ocrFontSize));
        }
        if (typeof res.ocrShowOriginal === 'boolean') {
          showOriginalText = res.ocrShowOriginal;
        }
        if (typeof res.ocrShowRomaji === 'boolean') {
          showRomajiText = res.ocrShowRomaji;
        }
      });
    } catch {}
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const OCR_SVG_SHAPES = {
    close: [{ tag: 'path', d: 'M18 6L6 18M6 6l12 12' }],
    eye: [
      { tag: 'path', d: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z' },
      { tag: 'circle', cx: '12', cy: '12', r: '3' }
    ],
    romaji: [
      { tag: 'path', d: 'M5 19l4.5-11L14 19' },
      { tag: 'path', d: 'M6.8 15h5.4' },
      { tag: 'path', d: 'M6 5h7' },
      { tag: 'path', d: 'M17.5 11.5a3.5 3.5 0 0 1 0 5' },
      { tag: 'path', d: 'M20 9a7 7 0 0 1 0 10' }
    ],
    resnip: [
      { tag: 'path', d: 'M4 7V5a1 1 0 0 1 1-1h2' },
      { tag: 'path', d: 'M17 4h2a1 1 0 0 1 1 1v2' },
      { tag: 'path', d: 'M20 17v2a1 1 0 0 1-1 1h-2' },
      { tag: 'path', d: 'M7 20H5a1 1 0 0 1-1-1v-2' },
      { tag: 'path', d: 'M9 12h6' },
      { tag: 'path', d: 'M12 9v6' }
    ],
    copy: [
      { tag: 'rect', x: '9', y: '9', width: '13', height: '13', rx: '2' },
      { tag: 'path', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }
    ],
    check: [{ tag: 'path', d: 'M20 6L9 17l-5-5' }],
    watch: [
      { tag: 'circle', cx: '12', cy: '12', r: '9' },
      { tag: 'circle', cx: '12', cy: '12', r: '3' }
    ],
    fontDown: [
      { tag: 'path', d: 'M4 18l4.5-11L13 18' },
      { tag: 'path', d: 'M5.8 14h5.4' },
      { tag: 'path', d: 'M15 12h5' }
    ],
    fontUp: [
      { tag: 'path', d: 'M4 18l4.5-11L13 18' },
      { tag: 'path', d: 'M5.8 14h5.4' },
      { tag: 'path', d: 'M15 12h5' },
      { tag: 'path', d: 'M17.5 9.5v5' }
    ],
    compact: [
      { tag: 'rect', x: '3', y: '6', width: '18', height: '12', rx: '2' },
      { tag: 'path', d: 'M7 14h10' }
    ],
    snipFrame: [
      { tag: 'path', d: 'M4 7V5a1 1 0 0 1 1-1h2' },
      { tag: 'path', d: 'M17 4h2a1 1 0 0 1 1 1v2' },
      { tag: 'path', d: 'M20 17v2a1 1 0 0 1-1 1h-2' },
      { tag: 'path', d: 'M7 20H5a1 1 0 0 1-1-1v-2' },
      { tag: 'rect', x: '7', y: '8', width: '10', height: '8', rx: '1.5' }
    ]
  };

  function createOcrSvg(name, size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'check' ? '2.2' : '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const def of OCR_SVG_SHAPES[name] || []) {
      const { tag, ...attrs } = def;
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.appendChild(el);
    }
    return svg;
  }

  function getReadingLabel(srcCode) {
    const base = String(srcCode || '').toUpperCase().split('-')[0];
    if (base === 'JA') return 'ROMAJI';
    if (base === 'ZH') return 'PINYIN';
    if (base === 'KO') return 'ROMANIZATION';
    return 'READING';
  }

  function updateWatchFrame(rect, isScanning = false) {
    if (!rect || rect.width < 15 || rect.height < 15) return;
    if (!watchFrameEl) {
      watchFrameEl = document.createElement('div');
      watchFrameEl.id = 'transchat-watch-frame';
      watchFrameEl.className = 'transchat-watch-frame';
      document.body.appendChild(watchFrameEl);
    }
    watchFrameEl.style.left = `${rect.left}px`;
    watchFrameEl.style.top = `${rect.top}px`;
    watchFrameEl.style.width = `${rect.width}px`;
    watchFrameEl.style.height = `${rect.height}px`;
    watchFrameEl.classList.toggle('scanning', isScanning);
  }

  function removeWatchFrame() {
    if (watchFrameEl) {
      watchFrameEl.remove();
      watchFrameEl = null;
    }
  }

  function setWatchStatus(state) {
    if (!activeResultCard) return;
    const titleMap = {
      idle: 'Live Watch — Auto re-OCR when text changes',
      watching: 'Live Watch: Watching — Click to stop',
      scanning: 'Live Watch: Scanning region...',
      paused: 'Live Watch: Paused (video paused)',
      ratelimit: 'OCR.space free limit reached — add a free Gemini API key in Settings for unlimited fast Watch'
    };
    const btn = activeResultCard.querySelector('#transchatSnipWatchBtn');
    if (btn) {
      btn.classList.remove('state-watching', 'state-scanning', 'state-paused', 'state-ratelimit');
      if (state !== 'idle') {
        btn.classList.add(`state-${state}`);
      }
      const tip = titleMap[state] || titleMap.idle;
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    }
    const dot = activeResultCard.querySelector('.snip-live-dot');
    if (dot) {
      dot.classList.remove('state-watching', 'state-scanning', 'state-paused');
      if (state === 'ratelimit') {
        dot.classList.add('state-paused');
      } else if (state !== 'idle') {
        dot.classList.add(`state-${state}`);
      }
    }
  }

  function stopLiveWatch() {
    watchGeneration++;
    isLiveWatching = false;
    isWatchScanning = false;
    lastScanStartedAt = 0;
    lastWatchSignature = null;
    lastWatchOriginalText = '';
    unchangedWatchTicks = 0;
    emptyScanRetries = 0;
    if (liveWatchTimer) {
      clearTimeout(liveWatchTimer);
      liveWatchTimer = null;
    }
    if (watchViewportCleanup) {
      watchViewportCleanup();
      watchViewportCleanup = null;
    }
    removeWatchFrame();
    setWatchStatus('idle');
    if (activeResultCard) {
      const watchBtn = activeResultCard.querySelector('#transchatSnipWatchBtn');
      if (watchBtn) {
        watchBtn.classList.remove('watching', 'active', 'state-watching', 'state-scanning', 'state-paused', 'state-ratelimit');
      }
    }
  }

  function getRectFromNormalized(videoEl, normRect) {
    const vr = videoEl.getBoundingClientRect();
    return {
      left: vr.left + normRect.nx * vr.width,
      top: vr.top + normRect.ny * vr.height,
      width: normRect.nw * vr.width,
      height: normRect.nh * vr.height
    };
  }

  function computeRegionSignature(videoEl, rect) {
    try {
      const vr = videoEl.getBoundingClientRect();
      const sx = (rect.left - vr.left) * ((videoEl.videoWidth || vr.width) / vr.width);
      const sy = (rect.top - vr.top) * ((videoEl.videoHeight || vr.height) / vr.height);
      const sw = rect.width * ((videoEl.videoWidth || vr.width) / vr.width);
      const sh = rect.height * ((videoEl.videoHeight || vr.height) / vr.height);
      if (sw <= 0 || sh <= 0) return null;

      if (!sigCanvas) {
        sigCanvas = document.createElement('canvas');
        sigCanvas.width = 64;
        sigCanvas.height = 32;
        sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });
      }
      sigCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, 64, 32);
      const pixels = sigCtx.getImageData(0, 0, 64, 32).data;
      const sig = lastWatchSignature === sigBuffers[0] ? sigBuffers[1] : sigBuffers[0];
      for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
        sig[p] = (pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8;
      }
      return sig;
    } catch {
      return null;
    }
  }

  function hasSignatureChanged(sigA, sigB) {
    if (!sigA || !sigB || sigA.length !== sigB.length) return true;
    let diffSum = 0;
    let brightChanged = 0;
    for (let i = 0; i < sigA.length; i++) {
      const d = Math.abs(sigA[i] - sigB[i]);
      diffSum += d;
      if ((sigA[i] >= 145 || sigB[i] >= 145) && d >= 22) {
        brightChanged++;
      }
    }
    return (brightChanged / sigA.length) > 0.012 || (diffSum / sigA.length) > 10.5;
  }

  function startLiveWatch() {
    if (liveWatchTimer) {
      clearTimeout(liveWatchTimer);
      liveWatchTimer = null;
    }
    if (watchViewportCleanup) {
      watchViewportCleanup();
      watchViewportCleanup = null;
    }
    const gen = ++watchGeneration;
    isLiveWatching = true;
    isWatchScanning = false;
    lastScanStartedAt = 0;
    lastWatchSignature = null;
    lastWatchOriginalText = '';
    unchangedWatchTicks = 0;
    emptyScanRetries = 0;

    const syncWatchFramePosition = () => {
      if (!isLiveWatching || !lastVideoEl || !lastVideoEl.isConnected || !lastSnipNormRect) return;
      const r = getRectFromNormalized(lastVideoEl, lastSnipNormRect);
      if (r.width >= 15 && r.height >= 15) {
        updateWatchFrame(r, isWatchScanning);
      }
    };
    window.addEventListener('scroll', syncWatchFramePosition, { passive: true });
    window.addEventListener('resize', syncWatchFramePosition, { passive: true });
    watchViewportCleanup = () => {
      window.removeEventListener('scroll', syncWatchFramePosition);
      window.removeEventListener('resize', syncWatchFramePosition);
    };

    const scheduleNextWatchTick = (delay) => {
      if (!isLiveWatching || gen !== watchGeneration) return;
      if (liveWatchTimer) clearTimeout(liveWatchTimer);
      liveWatchTimer = setTimeout(runWatchTick, delay);
    };

    const runWatchTick = async () => {
      if (gen !== watchGeneration || !isLiveWatching) return;
      if (!activeResultCard || !document.body.contains(activeResultCard) || !lastSnipNormRect) {
        stopLiveWatch();
        return;
      }
      if (!lastVideoEl || !lastVideoEl.isConnected) {
        lastVideoEl = document.querySelector('video.html5-main-video') || document.querySelector('video');
        if (!lastVideoEl) {
          stopLiveWatch();
          return;
        }
      }
      if (isWatchScanning) {
        if (lastScanStartedAt && Date.now() - lastScanStartedAt > 8000) {
          isWatchScanning = false;
          lastScanStartedAt = 0;
        } else {
          scheduleNextWatchTick(500);
          return;
        }
      }
      if (lastVideoEl.paused) {
        const pausedRect = getRectFromNormalized(lastVideoEl, lastSnipNormRect);
        if (pausedRect.width >= 15 && pausedRect.height >= 15) {
          updateWatchFrame(pausedRect, false);
        }
        setWatchStatus('paused');
        scheduleNextWatchTick(800);
        return;
      }

      const rect = getRectFromNormalized(lastVideoEl, lastSnipNormRect);
      if (rect.width < 15 || rect.height < 15) {
        scheduleNextWatchTick(800);
        return;
      }
      updateWatchFrame(rect, false);

      const sig = computeRegionSignature(lastVideoEl, rect);
      if (sig && lastWatchSignature && !hasSignatureChanged(sig, lastWatchSignature)) {
        setWatchStatus('watching');
        unchangedWatchTicks++;
        const backoffDelay = unchangedWatchTicks <= 3 ? 500 : (unchangedWatchTicks <= 8 ? 950 : 1500);
        scheduleNextWatchTick(backoffDelay);
        return;
      }
      unchangedWatchTicks = 0;

      isWatchScanning = true;
      lastScanStartedAt = Date.now();
      setWatchStatus('scanning');
      updateWatchFrame(rect, true);

      let nextDelay = lastOcrEngine === 'gemini' ? 700 : 1500;
      let hitRateLimit = false;

      try {
        let dataUrl = captureVideoRegion(lastVideoEl, rect, true);
        if (!dataUrl) {
          dataUrl = await Promise.race([
            captureVisibleTabRegion(rect).catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 3000))
          ]);
        }
        if (gen !== watchGeneration || !isLiveWatching) return;
        if (!dataUrl || typeof chrome === 'undefined' || !chrome.runtime?.id) return;

        let sendPromise;
        try {
          sendPromise = chrome.runtime.sendMessage({
            action: 'processSnipOCR',
            imageDataUrl: dataUrl,
            targetLang: lastTargetLang,
            fastMode: true,
            hintLang: lastDetectedSource,
            needRomaji: showRomajiText
          }).catch(() => null);
        } catch {
          stopLiveWatch();
          return;
        }
        const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 6500));
        const res = await Promise.race([sendPromise, timeoutPromise]);

        if (gen !== watchGeneration || !isLiveWatching) return;

        if (res && res.engine) {
          lastOcrEngine = res.engine;
          nextDelay = lastOcrEngine === 'gemini' ? 700 : 1500;
        }

        if (res && res.rateLimited) {
          hitRateLimit = true;
          if (sig) lastWatchSignature = sig;
          setWatchStatus('ratelimit');
          nextDelay = 6000;
        } else if (res && res.success && (res.translation || res.originalText)) {
          if (sig) lastWatchSignature = sig;
          emptyScanRetries = 0;
          if (res.detectedSource && res.detectedSource !== 'AUTO') {
            lastDetectedSource = String(res.detectedSource).toUpperCase();
          }
          const nextOrig = (res.originalText || '').trim();
          const isPlaceholder = nextOrig === 'No text detected in selected region';
          if ((!isPlaceholder || !lastWatchOriginalText) && nextOrig !== lastWatchOriginalText) {
            lastWatchOriginalText = nextOrig;
            const origEl = activeResultCard.querySelector('.snip-text-orig');
            const romajiEl = activeResultCard.querySelector('.snip-text-romaji');
            const romajiLabelEl = activeResultCard.querySelector('.snip-romaji-label');
            const tlEl = activeResultCard.querySelector('.snip-text-tl');
            const badgeEl = activeResultCard.querySelector('.snip-lang-badge');
            if (origEl && res.originalText) origEl.textContent = res.originalText;
            if (romajiEl) {
              const rText = (res.romaji || '').trim();
              romajiEl.textContent = rText || 'No reading available';
              romajiEl.classList.toggle('snip-text-romaji-empty', !rText);
            }
            if (romajiLabelEl && res.detectedSource) {
              romajiLabelEl.textContent = getReadingLabel(res.detectedSource);
            }
            if (tlEl && res.translation) {
              tlEl.textContent = res.translation;
              tlEl.classList.remove('snip-updated');
              void tlEl.offsetWidth;
              tlEl.classList.add('snip-updated');
            }
            if (badgeEl && res.detectedSource) {
              badgeEl.textContent = `${String(res.detectedSource).toUpperCase()} → ${String(lastTargetLang || 'EN').toUpperCase()}`;
            }
          }
        } else {
          emptyScanRetries++;
          if (sig && emptyScanRetries >= 1) {
            lastWatchSignature = sig;
          }
        }
      } finally {
        if (gen === watchGeneration) {
          isWatchScanning = false;
          lastScanStartedAt = 0;
          updateWatchFrame(rect, false);
          if (isLiveWatching) {
            if (!hitRateLimit) {
              setWatchStatus('watching');
            }
            scheduleNextWatchTick(nextDelay);
          }
        }
      }
    };

    scheduleNextWatchTick(0);
  }

  function closeSnipOverlay() {
    if (activeOverlayCleanup) {
      activeOverlayCleanup();
      activeOverlayCleanup = null;
    }
    if (activeSnipOverlay) {
      activeSnipOverlay.remove();
      activeSnipOverlay = null;
    }
  }

  function closeResultCard() {
    stopLiveWatch();
    if (activeCardCleanup) {
      activeCardCleanup();
      activeCardCleanup = null;
    }
    if (activeResultCard) {
      activeResultCard.remove();
      activeResultCard = null;
    }
  }

  function captureVideoRegion(videoEl, rect, fastMode = false) {
    try {
      if (!captureCanvas) {
        captureCanvas = document.createElement('canvas');
        captureCtx = captureCanvas.getContext('2d');
      }
      const canvas = captureCanvas;
      const ctx = captureCtx;

      const videoRect = videoEl.getBoundingClientRect();
      const scaleX = (videoEl.videoWidth || videoRect.width) / videoRect.width;
      const scaleY = (videoEl.videoHeight || videoRect.height) / videoRect.height;

      const sx = (rect.left - videoRect.left) * scaleX;
      const sy = (rect.top - videoRect.top) * scaleY;
      const sw = rect.width * scaleX;
      const sh = rect.height * scaleY;

      if (sw <= 0 || sh <= 0) return null;

      // Upscale small text regions so OCR can clearly recognize kanji and stylized stream text
      let targetW = sw;
      let targetH = sh;
      if (targetW < 500) {
        const factor = Math.min(3.5, 650 / targetW);
        targetW = Math.round(targetW * factor);
        targetH = Math.round(targetH * factor);
      }

      const maxW = fastMode ? 1280 : 1920;
      const maxH = fastMode ? 720 : 1080;
      canvas.width = Math.min(Math.max(100, targetW), maxW);
      canvas.height = Math.min(Math.max(50, targetH), maxH);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Draw cleanly with maximum quality
      ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      // Test if canvas is tainted (CORS) by trying toDataURL
      const dataUrl = canvas.toDataURL('image/jpeg', fastMode ? 0.86 : 0.95);
      return dataUrl;
    } catch (err) {
      console.warn('[TransChat OCR] Canvas capture failed (CORS or blank frame):', err);
      return null;
    }
  }

  /**
   * Fallback: capture the visible tab via background service worker,
   * then crop to the selected region client-side.
   */
  async function captureVisibleTabRegion(rect) {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return null;
      const res = await chrome.runtime.sendMessage({ action: 'captureVisibleTab' }).catch(() => null);
      if (!res || !res.dataUrl) return null;

      // Crop the full-tab screenshot to the selected region
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = res.dataUrl;
      });

      const dpr = window.devicePixelRatio || 1;
      const cropX = rect.left * dpr;
      const cropY = rect.top * dpr;
      const cropW = rect.width * dpr;
      const cropH = rect.height * dpr;

      if (cropW <= 0 || cropH <= 0) return null;

      // Upscale small regions for better OCR
      let targetW = cropW;
      let targetH = cropH;
      if (targetW < 500) {
        const factor = Math.min(3.5, 650 / targetW);
        targetW = Math.round(targetW * factor);
        targetH = Math.round(targetH * factor);
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.min(Math.max(100, targetW), 1920);
      canvas.height = Math.min(Math.max(50, targetH), 1080);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);

      return canvas.toDataURL('image/jpeg', 0.95);
    } catch (err) {
      console.warn('[TransChat OCR] Tab capture fallback failed:', err);
      return null;
    }
  }

  function showSnipResultCard(x, y, data) {
    let targetX = x;
    let targetY = y;
    if (activeResultCard && document.body.contains(activeResultCard)) {
      const currentRect = activeResultCard.getBoundingClientRect();
      targetX = currentRect.left;
      targetY = currentRect.top;
    }
    closeResultCard();

    const card = document.createElement('div');
    card.className = `transchat-snip-result-card${isCompactCard ? ' compact' : ''}`;
    card.style.position = 'fixed';
    card.style.zIndex = '99999999';
    card.style.setProperty('--ocr-font-size', `${ocrFontSize}px`);

    if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
      try {
        chrome.storage.local.get(['ocrFontSize', 'ocrShowOriginal', 'ocrShowRomaji'], (res) => {
          if (chrome.runtime?.lastError || !res) return;
          if (typeof res.ocrFontSize === 'number') {
            ocrFontSize = Math.min(22, Math.max(11, res.ocrFontSize));
            card.style.setProperty('--ocr-font-size', `${ocrFontSize}px`);
          }
          if (typeof res.ocrShowOriginal === 'boolean' && res.ocrShowOriginal !== showOriginalText) {
            showOriginalText = res.ocrShowOriginal;
            const oBlock = card.querySelector('.snip-card-original');
            const oBtn = card.querySelector('#transchatSnipToggleOrigBtn');
            if (oBlock) oBlock.style.display = showOriginalText ? '' : 'none';
            if (oBtn) oBtn.classList.toggle('active', showOriginalText);
          }
          if (typeof res.ocrShowRomaji === 'boolean' && res.ocrShowRomaji !== showRomajiText) {
            showRomajiText = res.ocrShowRomaji;
            const rBlock = card.querySelector('.snip-card-romaji');
            const rBtn = card.querySelector('#transchatSnipToggleRomajiBtn');
            if (rBlock) rBlock.style.display = showRomajiText ? '' : 'none';
            if (rBtn) rBtn.classList.toggle('active', showRomajiText);
          }
        });
      } catch {}
    }

    // Ensure within viewport
    const left = Math.min(Math.max(10, targetX), window.innerWidth - 360);
    const top = Math.min(Math.max(10, targetY), window.innerHeight - 280);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;

    const srcCode = String(data.sourceLang || 'AUTO').toUpperCase();
    const tgtCode = String(data.targetLang || 'EN').toUpperCase();
    const romajiValue = (data.romaji || '').trim();
    const romajiDisplay = data.isLoading ? 'Analyzing reading...' : (romajiValue || 'No reading available');
    const romajiEmptyClass = (!data.isLoading && !romajiValue) ? ' snip-text-romaji-empty' : '';
    const readingLabel = getReadingLabel(srcCode);

    const makeIconBtn = (id, cls, title, iconName, iconSize = 14, ariaLabel = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.id = id;
      b.title = title;
      if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
      b.appendChild(createOcrSvg(iconName, iconSize));
      return b;
    };

    const cardHeader = document.createElement('div');
    cardHeader.className = 'snip-card-header';
    cardHeader.title = 'Drag to move';

    const cardTitle = document.createElement('div');
    cardTitle.className = 'snip-card-title';
    const liveDot = document.createElement('span');
    liveDot.className = `snip-live-dot${isLiveWatching ? ' state-watching' : ''}`;
    const titleSpan = document.createElement('span');
    titleSpan.textContent = 'Video OCR';
    const langBadge = document.createElement('span');
    langBadge.className = 'snip-lang-badge';
    langBadge.textContent = `${srcCode} → ${tgtCode}`;
    cardTitle.append(liveDot, titleSpan, langBadge);

    const headerActions = document.createElement('div');
    headerActions.className = 'snip-header-actions';
    headerActions.append(
      makeIconBtn('transchatSnipCompactBtn', `snip-icon-btn${isCompactCard ? ' active' : ''}`, 'Toggle Compact Subtitle Mode', 'compact', 13),
      makeIconBtn('transchatSnipCloseBtn', 'snip-card-close', 'Close (ESC)', 'close', 14)
    );
    cardHeader.append(cardTitle, headerActions);

    const cardBody = document.createElement('div');
    cardBody.className = 'snip-card-body';

    const tlWrap = document.createElement('div');
    tlWrap.className = 'snip-card-translation';
    const tlLabel = document.createElement('span');
    tlLabel.className = 'snip-label';
    tlLabel.textContent = 'TRANSLATION';
    const tlP = document.createElement('p');
    tlP.className = 'snip-text-tl';
    tlP.textContent = data.translation || 'Translating...';
    tlWrap.append(tlLabel, tlP);

    const romWrap = document.createElement('div');
    romWrap.className = 'snip-card-romaji';
    if (!showRomajiText) romWrap.style.display = 'none';
    const romLabel = document.createElement('span');
    romLabel.className = 'snip-label snip-romaji-label';
    romLabel.textContent = readingLabel;
    const romP = document.createElement('p');
    romP.className = `snip-text-romaji${romajiEmptyClass}`;
    romP.textContent = romajiDisplay;
    romWrap.append(romLabel, romP);

    const origWrap = document.createElement('div');
    origWrap.className = 'snip-card-original';
    if (!showOriginalText) origWrap.style.display = 'none';
    const origLabel = document.createElement('span');
    origLabel.className = 'snip-label';
    origLabel.textContent = 'ORIGINAL';
    const origP = document.createElement('p');
    origP.className = 'snip-text-orig';
    origP.textContent = data.originalText || 'No text detected';
    origWrap.append(origLabel, origP);

    cardBody.append(tlWrap, romWrap, origWrap);

    const cardFooter = document.createElement('div');
    cardFooter.className = 'snip-card-footer';

    const footerLeft = document.createElement('div');
    footerLeft.className = 'snip-footer-left';
    const div1 = document.createElement('span');
    div1.className = 'snip-footer-divider';
    div1.setAttribute('aria-hidden', 'true');
    footerLeft.append(
      makeIconBtn(
        'transchatSnipWatchBtn',
        `snip-action-btn snip-action-icon${isLiveWatching ? ' watching active state-watching' : ''}`,
        isLiveWatching ? 'Live Watch: Watching — Click to stop' : 'Live Watch — Auto re-OCR when text changes',
        'watch',
        14,
        'Toggle Live Watch'
      ),
      makeIconBtn('transchatSnipResnipBtn', 'snip-action-btn snip-action-icon', 'Re-snip Area', 'resnip', 14, 'Re-snip Area'),
      div1,
      makeIconBtn('transchatSnipToggleOrigBtn', `snip-action-btn snip-action-icon${showOriginalText ? ' active' : ''}`, 'Toggle Original Text', 'eye', 14, 'Toggle Original Text'),
      makeIconBtn('transchatSnipToggleRomajiBtn', `snip-action-btn snip-action-icon${showRomajiText ? ' active' : ''}`, 'Toggle Romaji / Reading', 'romaji', 14, 'Toggle Romaji / Reading')
    );

    const footerRight = document.createElement('div');
    footerRight.className = 'snip-footer-right';
    const div2 = document.createElement('span');
    div2.className = 'snip-footer-divider';
    div2.setAttribute('aria-hidden', 'true');
    const copyBtnEl = makeIconBtn('transchatSnipCopyBtn', 'snip-copy-btn', 'Copy Translation', 'copy', 14, 'Copy Translation');
    if (data.isLoading) copyBtnEl.style.display = 'none';
    footerRight.append(
      makeIconBtn('transchatSnipFontDownBtn', 'snip-font-btn', 'Smaller Font', 'fontDown', 14, 'Smaller Font'),
      makeIconBtn('transchatSnipFontUpBtn', 'snip-font-btn', 'Larger Font', 'fontUp', 14, 'Larger Font'),
      div2,
      copyBtnEl
    );

    cardFooter.append(footerLeft, footerRight);
    card.append(cardHeader, cardBody, cardFooter);

    card.querySelector('#transchatSnipCloseBtn').addEventListener('click', () => {
      closeResultCard();
    });

    const compactBtn = card.querySelector('#transchatSnipCompactBtn');
    compactBtn.addEventListener('click', () => {
      isCompactCard = !isCompactCard;
      card.classList.toggle('compact', isCompactCard);
      compactBtn.classList.toggle('active', isCompactCard);
    });

    card.querySelector('#transchatSnipFontDownBtn').addEventListener('click', () => {
      ocrFontSize = Math.max(11, ocrFontSize - 1);
      card.style.setProperty('--ocr-font-size', `${ocrFontSize}px`);
      if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
        try { chrome.storage.local.set({ ocrFontSize }); } catch {}
      }
    });

    card.querySelector('#transchatSnipFontUpBtn').addEventListener('click', () => {
      ocrFontSize = Math.min(22, ocrFontSize + 1);
      card.style.setProperty('--ocr-font-size', `${ocrFontSize}px`);
      if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
        try { chrome.storage.local.set({ ocrFontSize }); } catch {}
      }
    });

    const toggleOrigBtn = card.querySelector('#transchatSnipToggleOrigBtn');
    const origBlock = card.querySelector('.snip-card-original');
    toggleOrigBtn.addEventListener('click', () => {
      showOriginalText = !showOriginalText;
      origBlock.style.display = showOriginalText ? '' : 'none';
      toggleOrigBtn.classList.toggle('active', showOriginalText);
      if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
        try { chrome.storage.local.set({ ocrShowOriginal: showOriginalText }); } catch {}
      }
    });

    const toggleRomajiBtn = card.querySelector('#transchatSnipToggleRomajiBtn');
    const romajiBlock = card.querySelector('.snip-card-romaji');
    toggleRomajiBtn.addEventListener('click', () => {
      showRomajiText = !showRomajiText;
      romajiBlock.style.display = showRomajiText ? '' : 'none';
      toggleRomajiBtn.classList.toggle('active', showRomajiText);
      if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
        try { chrome.storage.local.set({ ocrShowRomaji: showRomajiText }); } catch {}
      }
    });

    const resnipBtn = card.querySelector('#transchatSnipResnipBtn');
    resnipBtn.addEventListener('click', () => {
      closeResultCard();
      if (lastVideoEl) {
        TransChatOCR.startSnipMode(lastVideoEl, lastTargetLang);
      }
    });

    const watchBtn = card.querySelector('#transchatSnipWatchBtn');
    if (watchBtn) {
      watchBtn.addEventListener('click', () => {
        if (isLiveWatching) {
          stopLiveWatch();
        } else {
          watchBtn.classList.add('watching', 'active', 'state-watching');
          startLiveWatch();
        }
      });
    }

    const copyBtn = card.querySelector('#transchatSnipCopyBtn');
    let copyResetTimer = null;
    copyBtn.addEventListener('click', () => {
      const liveTl = card.querySelector('.snip-text-tl')?.textContent || '';
      const liveOrig = card.querySelector('.snip-text-orig')?.textContent || '';
      navigator.clipboard.writeText(liveTl || liveOrig || data.translation || data.originalText || '').then(() => {
        copyBtn.replaceChildren(createOcrSvg('check', 14));
        copyBtn.classList.add('copied');
        copyBtn.title = 'Copied!';
        if (copyResetTimer) clearTimeout(copyResetTimer);
        copyResetTimer = setTimeout(() => {
          copyBtn.replaceChildren(createOcrSvg('copy', 14));
          copyBtn.classList.remove('copied');
          copyBtn.title = 'Copy Translation';
        }, 1500);
      }).catch(() => {});
    });

    // Drag-and-drop on header
    const header = card.querySelector('.snip-card-header');
    let isDragging = false;
    let dragOffsetX = 0;
    let dragOffsetY = 0;

    function onDragStart(e) {
      if (e.button !== 0 || e.target.closest('button')) return;
      isDragging = true;
      const rect = card.getBoundingClientRect();
      dragOffsetX = e.clientX - rect.left;
      dragOffsetY = e.clientY - rect.top;
      header.classList.add('dragging');
      e.preventDefault();
    }

    function onDragMove(e) {
      if (!isDragging) return;
      const maxLeft = Math.max(10, window.innerWidth - card.offsetWidth - 10);
      const maxTop = Math.max(10, window.innerHeight - card.offsetHeight - 10);
      const nextLeft = Math.min(Math.max(10, e.clientX - dragOffsetX), maxLeft);
      const nextTop = Math.min(Math.max(10, e.clientY - dragOffsetY), maxTop);
      card.style.left = `${nextLeft}px`;
      card.style.top = `${nextTop}px`;
    }

    function onDragEnd() {
      if (!isDragging) return;
      isDragging = false;
      header.classList.remove('dragging');
    }

    header.addEventListener('mousedown', onDragStart);
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);

    // ESC to close result card
    function onResultKeyDown(e) {
      if (e.key === 'Escape') {
        closeResultCard();
      }
    }
    document.addEventListener('keydown', onResultKeyDown);

    activeCardCleanup = () => {
      header.removeEventListener('mousedown', onDragStart);
      document.removeEventListener('mousemove', onDragMove);
      document.removeEventListener('mouseup', onDragEnd);
      document.removeEventListener('keydown', onResultKeyDown);
    };

    document.body.appendChild(card);
    activeResultCard = card;
  }

  const TransChatOCR = {
    startSnipMode(targetVideo, targetLang = 'en') {
      if (activeSnipOverlay) {
        closeSnipOverlay();
        return;
      }
      closeResultCard();

      const video = targetVideo || document.querySelector('video');
      if (!video) {
        alert('TransChat: No video stream found on this page.');
        return;
      }

      lastVideoEl = video;
      lastTargetLang = targetLang || 'en';

      let didAutoPause = false;
      if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local) {
        try {
          chrome.storage.local.get(['enableOcrAutoPause'], (res) => {
            if (chrome.runtime?.lastError || !res) return;
            if (res.enableOcrAutoPause && !video.paused) {
              didAutoPause = true;
              video.pause();
            }
          });
        } catch {}
      }

      function resumeIfAutoPaused() {
        if (didAutoPause) {
          didAutoPause = false;
          if (video && video.paused) {
            video.play().catch(() => {});
          }
        }
      }

      const overlay = document.createElement('div');
      overlay.className = 'transchat-snip-overlay';
      overlay.setAttribute('tabindex', '0');

      const tipBar = document.createElement('div');
      tipBar.className = 'snip-overlay-tip';

      const tipLabel = document.createElement('span');
      tipLabel.className = 'snip-overlay-label';
      const tipText = document.createElement('span');
      tipText.textContent = 'Drag area to translate';
      tipLabel.append(createOcrSvg('snipFrame', 14), tipText);

      const tipActions = document.createElement('div');
      tipActions.className = 'snip-overlay-actions';
      const escKbd = document.createElement('kbd');
      escKbd.className = 'snip-kbd';
      escKbd.textContent = 'ESC';
      const tipCloseBtn = document.createElement('button');
      tipCloseBtn.type = 'button';
      tipCloseBtn.className = 'snip-overlay-close-btn';
      tipCloseBtn.title = 'Cancel Snip';
      tipCloseBtn.appendChild(createOcrSvg('close', 14));
      tipActions.append(escKbd, tipCloseBtn);

      tipBar.append(tipLabel, tipActions);

      const box = document.createElement('div');
      box.className = 'snip-selection-box';
      box.id = 'transchatSnipBox';
      box.style.display = 'none';

      overlay.append(tipBar, box);

      let startX = 0;
      let startY = 0;
      let isDrawing = false;

      function cleanup() {
        closeSnipOverlay();
      }

      activeOverlayCleanup = () => {
        overlay.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('keydown', onKeyDown);
        resumeIfAutoPaused();
      };

      overlay.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        cleanup();
        resumeIfAutoPaused();
      });

      function onMouseDown(e) {
        if (e.button !== 0) return;
        // Don't start drawing if clicking the close button
        if (e.target.closest('.snip-overlay-close-btn')) return;
        isDrawing = true;
        startX = e.clientX;
        startY = e.clientY;
        box.style.left = `${startX}px`;
        box.style.top = `${startY}px`;
        box.style.width = '0px';
        box.style.height = '0px';
        box.style.display = 'block';
      }

      function onMouseMove(e) {
        if (!isDrawing) return;
        const currentX = e.clientX;
        const currentY = e.clientY;

        const left = Math.min(startX, currentX);
        const top = Math.min(startY, currentY);
        const width = Math.abs(currentX - startX);
        const height = Math.abs(currentY - startY);

        box.style.left = `${left}px`;
        box.style.top = `${top}px`;
        box.style.width = `${width}px`;
        box.style.height = `${height}px`;
      }

      async function onMouseUp(e) {
        if (!isDrawing) return;
        isDrawing = false;

        const rect = box.getBoundingClientRect();
        cleanup();

        if (rect.width < 15 || rect.height < 15) {
          resumeIfAutoPaused();
          return;
        }

        const vr = video.getBoundingClientRect();
        if (vr.width > 0 && vr.height > 0) {
          lastSnipNormRect = {
            nx: (rect.left - vr.left) / vr.width,
            ny: (rect.top - vr.top) / vr.height,
            nw: rect.width / vr.width,
            nh: rect.height / vr.height
          };
        }

        // Try canvas capture first (fastest, no network), then fallback to tab capture
        let dataUrl = captureVideoRegion(video, rect);

        if (!dataUrl) {
          // Fallback: capture the visible tab screenshot and crop
          dataUrl = await captureVisibleTabRegion(rect);
        }

        resumeIfAutoPaused();

        // Show loading indicator card
        showSnipResultCard(rect.right + 10, rect.top, {
          originalText: 'Scanning video region...',
          translation: 'Analyzing on-screen text...',
          targetLang,
          isLoading: true
        });

        if (!dataUrl) {
          showSnipResultCard(rect.right + 10, rect.top, {
            originalText: 'Could not capture video frame.',
            translation: 'The video may be protected by CORS. Try a different stream or use a smaller selection.',
            targetLang
          });
          return;
        }

        // Send to background for OCR processing & translation
        try {
          if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
          const res = await chrome.runtime.sendMessage({
            action: 'processSnipOCR',
            imageDataUrl: dataUrl,
            targetLang
          }).catch(() => null);

          if (res && res.engine) lastOcrEngine = res.engine;
          if (res && res.detectedSource && res.detectedSource !== 'AUTO') {
            lastDetectedSource = String(res.detectedSource).toUpperCase();
          }
          if (res && (res.translation || res.originalText)) {
            showSnipResultCard(rect.right + 10, rect.top, {
              originalText: res.originalText,
              romaji: res.romaji,
              translation: res.translation,
              sourceLang: res.detectedSource || 'AUTO',
              targetLang
            });
          } else {
            showSnipResultCard(rect.right + 10, rect.top, {
              originalText: 'No readable text detected.',
              translation: 'Try selecting a clearer or larger text area.',
              targetLang
            });
          }
        } catch (err) {
          showSnipResultCard(rect.right + 10, rect.top, {
            originalText: 'Recognition failed.',
            translation: 'OCR error: ' + (err.message || 'Unknown error. Check console for details.'),
            targetLang
          });
        }
      }

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cleanup();
          resumeIfAutoPaused();
        }
      }

      // Close button on the overlay tip bar
      const closeBtn = overlay.querySelector('.snip-overlay-close-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          cleanup();
          resumeIfAutoPaused();
        });
      }

      overlay.addEventListener('mousedown', onMouseDown);
      overlay.addEventListener('mousemove', onMouseMove);
      overlay.addEventListener('mouseup', onMouseUp);

      // Listen on both the overlay and the document for ESC
      overlay.addEventListener('keydown', onKeyDown);
      document.addEventListener('keydown', onKeyDown);

      document.body.appendChild(overlay);
      activeSnipOverlay = overlay;

      // Auto-focus the overlay so keyboard events work immediately
      setTimeout(() => overlay.focus(), 50);
    }
  };

  global.TransChatOCR = TransChatOCR;
})(typeof window !== 'undefined' ? window : this);

