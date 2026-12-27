// lib/feed/helpers.js - Pure helpers & DOM utilities for TransChat YouTube Feed module
(function (global) {
  'use strict';

  const FALLBACK_SELECTORS = {
    FEED: {
      CARD_ROOTS: 'yt-lockup-view-model, ytd-rich-item-renderer, ytd-rich-grid-media, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-panel-video-renderer, ytd-reel-item-renderer',
      TITLES: 'h3.yt-lockup-metadata-view-model-wiz__title, h3.yt-lockup-metadata-view-model__title, yt-lockup-view-model h3, yt-lockup-metadata-view-model h3, #video-title, a#video-title-link, a#video-title',
      CARD_CHANNEL_NAME: 'ytd-channel-name #text, ytd-channel-name a, .yt-content-metadata-view-model-wiz__metadata-text, .yt-content-metadata-view-model__metadata-text',
      CARD_CHANNEL_LINK: 'a[href^="/@"], a[href*="/channel/"], a[href*="/user/"]',
      PAGE_CHANNEL_HEADER_NAME: 'yt-page-header-renderer h1, #channel-header #channel-name #text',
      PAGE_CHANNEL_HEADER_HANDLE: '#channel-header #channel-handle',
      VIDEO_LINK: 'a[href*="/watch?v="], a[href*="/shorts/"]'
    },
    WATCH: {
      TITLE_H1: 'ytd-watch-metadata #title h1, #title.ytd-watch-metadata h1',
      OWNER_NAME: 'ytd-watch-metadata #owner ytd-channel-name a, ytd-watch-metadata #owner ytd-channel-name #text, #upload-info #channel-name a',
      OWNER_LINK: 'ytd-watch-metadata #owner a[href^="/@"], #upload-info a[href^="/@"]',
      DESCRIPTION_CONTAINER: 'ytd-watch-metadata #description-inline-expander, ytd-watch-metadata #description',
      DESCRIPTION_EXPANDER: 'ytd-watch-metadata ytd-text-inline-expander, ytd-watch-metadata #description-inline-expander, ytd-text-inline-expander',
      DESCRIPTION_EXPAND_BTN: 'tp-yt-paper-button#expand, #expand',
      DESCRIPTION_EXPANDED_TEXT: 'ytd-text-inline-expander #expanded yt-attributed-string, #expanded #attributed-description-text, #expanded #plain-description-text, #expanded #description-text, #expanded yt-formatted-string, #expanded yt-attributed-string',
      DESCRIPTION_FORBIDDEN_ANCESTORS: '#snippet, #snippet-text, #plain-snippet-text, #attributed-snippet-text, #info-container, #info, #always-shown-info',
      DESCRIPTION_NOISE: '#snippet, #snippet-text, #plain-snippet-text, #attributed-snippet-text, #info-container, #info, #always-shown-info, #tooltip, #factoids, ytd-factoid-renderer, #structured-description, ytd-structured-description-content-renderer, #expand, #collapse, tp-yt-paper-button, button, .tc-desc-toolbar, .tc-desc-box, [hidden]'
    },
    SHORTS: {
      ACTIVE_REEL: 'ytd-reel-video-renderer[is-active]',
      TITLE: '#overlay #headline, #overlay h2.title, #overlay yt-formatted-string.title, .ytReelMetadataviewModelHostHeadline',
      CHANNEL_NAME: 'ytd-channel-name a, ytd-channel-name #text, a[href^="/@"]'
    },
    THUMBNAIL: {
      CONTAINERS: 'yt-thumbnail-view-model, ytd-thumbnail, ytd-playlist-thumbnail, [class*="content-image"]'
    },
    EXCLUSIONS: {
      FEED_CONTAINERS: 'ytd-channel-name, ytd-video-owner-renderer, #owner, #channel-name, #channel-header, yt-avatar-shape, #avatar, #author-thumbnail, #author-text, ytd-comment-renderer, ytd-comment-thread-renderer, a[href^="/@"], a[href*="/channel/"], a[href*="/user/"], ytd-subscribe-button-renderer, ytd-button-renderer, button, #chapters, #macro-markers, ytd-expandable-metadata-renderer, ytd-rich-shelf-renderer #header, ytd-reel-shelf-renderer, ytd-watch-metadata #title h1'
    }
  };

  const DEFAULT_FEED_SETTINGS = {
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

  const NON_LATIN_REGEX = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u1100-\u11FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u0370-\u03FF]/;

  const DESC_META_PATTERNS = [
    /^\s*[\d,.\s]+[KMBkmb]?\s*(views?|ditonton|x ditonton)\b[^\n]*/i,
    /^\s*[\d,.\s]+[KMBkmb]?\s*(watching now|waiting|sedang menonton|menunggu)\b[^\n]*/i,
    /^\s*(Started streaming|Streamed live|Premiered|Premieres|Scheduled for|Mulai streaming|Disiarkan langsung|Tayang perdana|Dijadwalkan)[^\n]*/i
  ];

  function normalizeChannelKey(str) {
    return String(str || '').trim().toLowerCase().replace(/^@+/, '');
  }

  function normalizeTitleText(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function getResolvedFeedAccent(textColor) {
    const raw = String(textColor || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#38bdf8';
  }

  function debounce(fn, delay) {
    let timer = null;
    const debounced = function (...args) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        fn.apply(this, args);
      }, delay);
    };
    debounced.cancel = function () {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    return debounced;
  }

  function formatErrorMessage(res, tFn, fallbackKey = 'errGeneric') {
    const t = typeof tFn === 'function' ? tFn : (k) => k;
    if (!res) return t(fallbackKey);
    switch (res.errorCode) {
      case 'NO_API_KEY':
        return t('errNoApiKey');
      case 'INVALID_KEY':
        return t('errInvalidKey');
      case 'COOLDOWN':
        return res.retryAfterSec
          ? t('errCooldownSec', { sec: res.retryAfterSec })
          : t('errCooldown');
      case 'RATE_LIMITED':
        return res.retryAfterSec
          ? t('errRateLimitSec', { sec: res.retryAfterSec })
          : t('errRateLimit');
      case 'TIMEOUT':
        return t('errTimeout');
      case 'IMAGE_ERROR':
        return t('errImageError');
      case 'NO_TEXT':
        return t('errNoText');
      case 'NETWORK_ERROR':
        return t('errNetworkError');
      default:
        return t(fallbackKey);
    }
  }

  function isChannelExcludedInList(excludedChannels, channelName, channelHandle, fallbackPageInfo = null) {
    const list = Array.isArray(excludedChannels) ? excludedChannels : [];
    if (list.length === 0) return false;
    let nameKey = normalizeChannelKey(channelName);
    let handleKey = normalizeChannelKey(channelHandle);
    if (!nameKey && !handleKey && fallbackPageInfo) {
      nameKey = normalizeChannelKey(fallbackPageInfo.name);
      handleKey = normalizeChannelKey(fallbackPageInfo.handle);
    }
    for (const raw of list) {
      const target = normalizeChannelKey(raw);
      if (!target) continue;
      if ((nameKey && nameKey === target) || (handleKey && handleKey === target)) {
        return true;
      }
    }
    return false;
  }

  function shouldTranslateText(text, settings = {}) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    const filter = settings.feedScriptFilter || 'non-latin';
    if (filter === 'non-latin') {
      return NON_LATIN_REGEX.test(clean);
    }
    const tl = String(settings.targetLang || 'en').toLowerCase().split('-')[0];
    if (tl === 'ja') return !/[\u3040-\u30FF]/.test(clean) || /[\uAC00-\uD7AF]/.test(clean);
    if (tl === 'ko') return !/[\uAC00-\uD7AF]/.test(clean);
    if (tl === 'zh') return !/[\u4E00-\u9FFF]/.test(clean) || /[\u3040-\u30FF\uAC00-\uD7AF]/.test(clean);
    return true;
  }

  function shouldShowManualWatchButtonForText(text, settings = {}) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    const tl = String(settings.targetLang || 'en').toLowerCase().split('-')[0];
    if (tl === 'ja' && /[\u3040-\u30FF]/.test(clean) && !/[\uAC00-\uD7AF]/.test(clean)) return false;
    if (tl === 'ko' && /[\uAC00-\uD7AF]/.test(clean)) return false;
    if (tl === 'zh' && /[\u4E00-\u9FFF]/.test(clean) && !/[\u3040-\u30FF\uAC00-\uD7AF]/.test(clean)) return false;
    const filter = settings.feedScriptFilter || 'non-latin';
    if (filter === 'non-latin') {
      return NON_LATIN_REGEX.test(clean);
    }
    if (tl === 'en' && !/[^\x00-\x7F]/.test(clean)) {
      return false;
    }
    return shouldTranslateText(clean, settings);
  }

  function extractVideoIdFromUrl(rawUrl, baseOrigin) {
    if (!rawUrl) return '';
    try {
      const origin = baseOrigin || (typeof global.location !== 'undefined' && global.location?.origin) || 'https://www.youtube.com';
      const u = new URL(rawUrl, origin);
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const shortsMatch = u.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) return shortsMatch[1];
      const viMatch = u.pathname.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
      if (viMatch) return viMatch[1];
    } catch {}
    return '';
  }

  function clampPopoverPosition(anchorRect, vw, vh, pw = 310, ph = 180, gap = 10, margin = 12) {
    let left = Math.round((vw - pw) / 2);
    let top = 80;
    if (anchorRect && anchorRect.width > 0 && anchorRect.height > 0) {
      if (anchorRect.right + pw + gap + margin < vw) {
        left = anchorRect.right + gap;
        top = anchorRect.top;
      } else if (anchorRect.left - pw - gap - margin > 0) {
        left = anchorRect.left - pw - gap;
        top = anchorRect.top;
      } else if (anchorRect.bottom + ph + gap + margin < vh) {
        left = anchorRect.left;
        top = anchorRect.bottom + gap;
      } else {
        left = anchorRect.left;
        top = anchorRect.top - ph - gap;
      }
    }
    return {
      left: Math.max(margin, Math.min(left, vw - pw - margin)),
      top: Math.max(margin, Math.min(top, vh - ph - margin))
    };
  }

  function normalizeDescriptionWhitespace(rawText) {
    return String(rawText || '')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function cleanDescriptionText(rawText) {
    const text = String(rawText || '')
      .replace(/\r\n?/g, '\n')
      .replace(/^\s*(Show transcript|Ask|Show less|\.\.\.more)\s*$/gim, '')
      .replace(/\.\.\.more\s*$/gi, '')
      .replace(/^\s*\d{7,}\s*$/gm, '');

    const lines = text.split('\n');
    let checked = 0;
    let startIdx = 0;
    while (startIdx < lines.length && checked < 3) {
      const trimmed = lines[startIdx].trim();
      if (!trimmed) {
        startIdx++;
        continue;
      }
      if (DESC_META_PATTERNS.some((re) => re.test(trimmed))) {
        startIdx++;
        checked++;
        continue;
      }
      break;
    }

    return normalizeDescriptionWhitespace(lines.slice(startIdx).join('\n'));
  }

  function trimTrailingUrlPunctuation(rawUrl) {
    let url = String(rawUrl || '');
    let trailing = '';
    while (url.length > 0) {
      const last = url[url.length - 1];
      if (last === '.' || last === ',' || last === ';') {
        trailing = last + trailing;
        url = url.slice(0, -1);
      } else if (last === ')') {
        const opens = (url.match(/\(/g) || []).length;
        const closes = (url.match(/\)/g) || []).length;
        if (closes > opens) {
          trailing = last + trailing;
          url = url.slice(0, -1);
        } else {
          break;
        }
      } else if (last === ']') {
        const opens = (url.match(/\[/g) || []).length;
        const closes = (url.match(/\]/g) || []).length;
        if (closes > opens) {
          trailing = last + trailing;
          url = url.slice(0, -1);
        } else {
          break;
        }
      } else {
        break;
      }
    }
    return { url, trailing };
  }

  function isCorruptedJsonTranslation(str) {
    const s = String(str || '').trim();
    return /^\{[\s\S]*"(t|translation)"\s*:/.test(s);
  }

  // --- DOM Helpers (safe to import in Node; only called in browser runtime) ---

  function getPageChannelInfo(sel = FALLBACK_SELECTORS) {
    let handle = '';
    const path = (typeof window !== 'undefined' && window.location?.pathname) || '';
    const handleMatch = path.match(/^\/@([^/?#]+)/);
    if (handleMatch) {
      try { handle = decodeURIComponent(handleMatch[1]); } catch { handle = handleMatch[1]; }
    }
    if (typeof document === 'undefined') return { name: '', handle };
    const headerNameEl = document.querySelector(sel.FEED.PAGE_CHANNEL_HEADER_NAME);
    const name = (headerNameEl?.textContent || '').trim();
    if (!handle) {
      const headerHandleEls = document.querySelectorAll(sel.FEED.PAGE_CHANNEL_HEADER_HANDLE);
      for (const el of headerHandleEls) {
        const txt = (el.textContent || '').trim();
        if (txt.startsWith('@')) {
          handle = txt.slice(1).split(/\s/)[0];
          break;
        }
      }
    }
    return { name, handle };
  }

  function getCardChannelInfo(cardEl, sel = FALLBACK_SELECTORS) {
    if (!cardEl) return getPageChannelInfo(sel);
    const nameEl = cardEl.querySelector(sel.FEED.CARD_CHANNEL_NAME);
    const linkEl = cardEl.querySelector(sel.FEED.CARD_CHANNEL_LINK);
    const name = (nameEl?.textContent || '').trim();
    let handle = '';
    const href = linkEl?.getAttribute('href') || '';
    const handleMatch = href.match(/^\/@([^/?#]+)/);
    if (handleMatch) {
      try { handle = decodeURIComponent(handleMatch[1]); } catch { handle = handleMatch[1]; }
    }
    if (!name && !handle) {
      const path = (typeof window !== 'undefined' && window.location?.pathname) || '';
      if (/^\/(@|channel\/|c\/|user\/)/.test(path)) {
        return getPageChannelInfo(sel);
      }
    }
    return { name, handle };
  }

  function getWatchChannelInfo(sel = FALLBACK_SELECTORS) {
    if (typeof document === 'undefined') return { name: '', handle: '' };
    const nameEl = document.querySelector(sel.WATCH.OWNER_NAME);
    const linkEl = document.querySelector(sel.WATCH.OWNER_LINK);
    const name = (nameEl?.textContent || '').trim();
    let handle = '';
    const href = linkEl?.getAttribute('href') || '';
    const handleMatch = href.match(/^\/@([^/?#]+)/);
    if (handleMatch) {
      try { handle = decodeURIComponent(handleMatch[1]); } catch { handle = handleMatch[1]; }
    }
    return { name, handle };
  }

  function getFullTitleText(el) {
    if (!el) return '';
    const textContent = normalizeTitleText(el.textContent || '');
    const candidates = [
      el.getAttribute?.('title'),
      el.closest?.('a[title]')?.getAttribute('title'),
      el.querySelector?.('[title]')?.getAttribute('title')
    ];
    for (const raw of candidates) {
      const attr = normalizeTitleText(raw || '');
      if (!attr) continue;
      if (attr.length > textContent.length && !/\b\d+\s*(views|watching|seconds?|minutes?|hours?|days?)\b/i.test(attr)) {
        return attr;
      }
    }
    return textContent;
  }

  function extractCardVideoInfo(el, sel = FALLBACK_SELECTORS) {
    const card = el?.closest ? (el.closest(sel.FEED.CARD_ROOTS) || el.closest(sel.THUMBNAIL.CONTAINERS) || el) : null;
    if (!card) return { videoId: '', fallbackUrl: '', anchorEl: el };
    let videoId = '';
    const link = card.querySelector(sel.FEED.VIDEO_LINK) || (el.closest ? el.closest('a[href]') : null);
    if (link) videoId = extractVideoIdFromUrl(link.getAttribute('href') || '');
    const img = card.querySelector('img');
    const fallbackUrl = img?.currentSrc || img?.src || '';
    if (!videoId && fallbackUrl) videoId = extractVideoIdFromUrl(fallbackUrl);
    return { videoId, fallbackUrl, anchorEl: card.querySelector(sel.THUMBNAIL.CONTAINERS) || card };
  }

  function isOurNode(node) {
    const ELEMENT_NODE = typeof Node !== 'undefined' ? Node.ELEMENT_NODE : 1;
    if (!node || node.nodeType !== ELEMENT_NODE) return false;
    if (node.id === 'tc-thumb-ocr-host' || node.id === 'tc-watch-title-manual-btn' || node.id === 'tc-watch-title-badge') return true;
    const cl = node.classList;
    if (cl) {
      for (const cls of cl) {
        if (cls.startsWith('tc-')) return true;
      }
    }
    return false;
  }

  function isRelevantMutationNode(node, sel = FALLBACK_SELECTORS) {
    const ELEMENT_NODE = typeof Node !== 'undefined' ? Node.ELEMENT_NODE : 1;
    if (!node || node.nodeType !== ELEMENT_NODE) return false;
    if (isOurNode(node)) return false;
    if (node.closest && node.closest('.tc-feed-badge, .tc-watch-title-bar, .tc-shorts-badge, .tc-desc-toolbar, .tc-desc-box, #tc-thumb-ocr-host, #tc-watch-title-manual-btn')) {
      return false;
    }
    const tag = node.tagName || '';
    if (tag.startsWith('YT') || node.id === 'description' || node.id === 'title') return true;
    if (node.matches && node.matches(sel.FEED.CARD_ROOTS)) return true;
    if (node.querySelector && node.querySelector(sel.FEED.CARD_ROOTS)) return true;
    return false;
  }

  function shieldButtonNav(btn) {
    const block = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    btn.addEventListener('mousedown', block);
    btn.addEventListener('pointerdown', block);
  }

  function createSvgIcon(paths, viewBox = '0 0 24 24', size = 14) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const def of paths) {
      const el = document.createElementNS(ns, def.tag || 'path');
      for (const [k, v] of Object.entries(def.attrs)) {
        el.setAttribute(k, v);
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function createLanguagesSvgIcon(size = 15) {
    return createSvgIcon([
      { tag: 'path', attrs: { d: 'm5 8 6 6' } },
      { tag: 'path', attrs: { d: 'm4 14 6-6 2-3' } },
      { tag: 'path', attrs: { d: 'M2 5h12' } },
      { tag: 'path', attrs: { d: 'M7 2h1' } },
      { tag: 'path', attrs: { d: 'm22 22-5-10-5 10' } },
      { tag: 'path', attrs: { d: 'M14 18h6' } }
    ], '0 0 24 24', size);
  }

  function renderRichDescriptionFragment(text) {
    const frag = document.createDocumentFragment();
    const tokenRegex = /(https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+|@[A-Za-z0-9_.\-]+|#[\p{L}\p{N}_]+)/gu;
    let lastIndex = 0;
    let match;
    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      let trailing = '';
      let linkText = token;
      const a = document.createElement('a');
      a.className = 'tc-desc-link';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (token.startsWith('http://') || token.startsWith('https://')) {
        const split = trimTrailingUrlPunctuation(token);
        linkText = split.url;
        trailing = split.trailing;
        a.href = linkText;
      } else if (token.startsWith('@')) {
        a.href = `https://www.youtube.com/${encodeURIComponent(token).replace('%40', '@')}`;
      } else if (token.startsWith('#')) {
        a.href = `https://www.youtube.com/hashtag/${encodeURIComponent(token.slice(1))}`;
      }
      a.textContent = linkText;
      frag.appendChild(a);
      if (trailing) {
        frag.appendChild(document.createTextNode(trailing));
      }
      lastIndex = tokenRegex.lastIndex;
    }
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    return frag;
  }

  const api = {
    FALLBACK_SELECTORS,
    DEFAULT_FEED_SETTINGS,
    NON_LATIN_REGEX,
    DESC_META_PATTERNS,
    normalizeChannelKey,
    normalizeTitleText,
    getResolvedFeedAccent,
    debounce,
    formatErrorMessage,
    isChannelExcludedInList,
    shouldTranslateText,
    shouldTranslateTitle: shouldTranslateText,
    shouldShowManualWatchButtonForText,
    extractVideoIdFromUrl,
    clampPopoverPosition,
    normalizeDescriptionWhitespace,
    cleanDescriptionText,
    trimTrailingUrlPunctuation,
    isCorruptedJsonTranslation,
    getPageChannelInfo,
    getCardChannelInfo,
    getWatchChannelInfo,
    getFullTitleText,
    extractCardVideoInfo,
    isOurNode,
    isRelevantMutationNode,
    shieldButtonNav,
    createSvgIcon,
    createLanguagesSvgIcon,
    renderRichDescriptionFragment
  };

  global.TransChatFeedHelpers = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
