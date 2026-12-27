// lib/bg/constants.js - TransChat Background Constants & Pure Utility Helpers
(function (global) {
  'use strict';

  const DEFAULT_SETTINGS = {
    schemaVersion: 2,
    targetLang: 'en',
    sourceLang: 'auto',
    uiLanguage: 'auto',
    enableLiveChat: true,
    enableComments: true,
    autoTranslateComments: true,
    bilingualDisplay: true,
    hideEmojiSpam: false,
    chatCompactMode: false,
    displayContent: 'both', // 'both' | 'trans_only' | 'romaji_only'
    romajiMode: 'ja', // 'off' | 'ja' | 'all'
    fontSize: '13',
    textColor: '#38bdf8',
    enableBotFilter: true,
    enableVipHighlight: true,
    enableLangFilter: true,
    enableSuperChatDrawer: true,
    enableHoverDictionary: true,
    enableSnipOCR: true,
    enableOcrAutoPause: false,
    enableFeedModule: true,
    feedScriptFilter: 'non-latin', // 'non-latin' | 'all-foreign'
    enableFeedTitles: true,
    feedDisplayMode: 'bilingual', // 'bilingual' | 'replace'
    enableWatchTitle: true,
    enableDescriptionButton: true,
    enableShortsTranslate: true,
    enableThumbnailOcr: true,
    ocrHotkey: 'Alt', // 'Alt' | 'Shift' | 'off'
    excludedChannels: [],
    geminiApiKey: '',
    enableAiChatContext: false,
    enableSharedWatchContext: true,
    streamBookmarks: [],
    superChatHistory: [],
    reverseTargetLang: 'ja',
    enableAutoPauseScroll: false,
    enableQuickMacros: true,
    customMacros: [
      { id: 'm1', label: '🌸 Konnichiwa', text: 'こんにちは！', meaning: 'Hello / Good afternoon!' },
      { id: 'm2', label: '🌙 Konbanwa', text: 'こんばんは！', meaning: 'Good evening!' },
      { id: 'm3', label: '👏 Otsukare', text: 'お疲れ様でした！', meaning: 'Thank you for the stream / Good work!' },
      { id: 'm4', label: '🎉 Omedetou', text: 'おめでとうございます！🎉', meaning: 'Congratulations!' },
      { id: 'm5', label: '🔥 Sugoi', text: 'すごい！！🔥', meaning: 'Amazing / Wow!' },
      { id: 'm6', label: '💖 Kawaii', text: 'かわいい！！✨', meaning: 'So cute!' },
      { id: 'm7', label: '🙏 Tasukaru', text: '助かる！🙏', meaning: 'Blessing / So helpful!' },
      { id: 'm8', label: '😂 Kusa / 草', text: '草ｗｗｗ', meaning: 'lol / haha' },
      { id: 'm9', label: '🎮 GG WP', text: 'GG WP！🎮', meaning: 'Good Game Well Played' },
      { id: 'm10', label: '👋 Mata ne', text: 'またね～！👋', meaning: 'See you next time!' }
    ],
    customGlossary: {
      'てぇてぇ': 'So precious / Wholesome (Teitei)!',
      '助かる': 'Blessing / So helpful (Tasukaru)!',
      '8888': '👏👏👏 (Applause / Clapping)',
      '草': '(lol / kusa)'
    },
    enabledGlossaryPacks: ['vtuber_stream'],
    enableAutoLearnGlossary: true,
    autoGlossary: {},
    autoGlossaryBlocklist: [],
    translatedCount: 0,
    translationStats: {
      langBreakdown: {},
      glossaryHits: {},
      dailyCounts: {}
    }
  };

  const MAX_CHAT_HISTORY = 100;
  const MAX_SC_HISTORY = 50;
  const MAX_VIDEO_WATCH_CONTEXTS = 25;
  const MAX_CONCURRENT_REQUESTS = 5;

  const ENDPOINT_COOLDOWN_MS = 60000;
  const OCR_KEY_COOLDOWN_MS = 10 * 60 * 1000;

  const BATCH_WINDOW_MS = 100;
  const MAX_BATCH_SIZE = 10;
  const MAX_BATCH_CHARS = 1400;
  const BATCH_DELIMITER = '\n⟦TC_B⟧\n';
  const BATCH_DELIMITER_ALT = '\n⟨TC_S⟩\n';

  const GOOGLE_ENDPOINTS = [
    { name: 'googleapis', host: 'translate.googleapis.com' },
    { name: 'clients1', host: 'clients1.google.com' },
    { name: 'clients5', host: 'clients5.google.com' }
  ];

  const DEFAULT_GEMINI_MODELS = [
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash'
  ];

  const OCR_FALLBACK_KEYS = ['K88647898888957', 'helloworld', 'K81829888888957'];

  const ALLOWED_YT_IMAGE_HOSTS = new Set([
    'i.ytimg.com',
    'i9.ytimg.com',
    'yt3.ggpht.com',
    'yt3.googleusercontent.com'
  ]);

  const NON_LATIN_CHAR_RE = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u1100-\u11FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u0370-\u03FF]/g;

  const GENERIC_AUTO_STOPWORDS = new Set([
    'episode', 'chapter', 'part', 'live', 'stream', 'playthrough', 'video',
    'official', 'new', 'update', 'shorts', 'clip', 'vod', 'full', 'guide'
  ]);

  const SLANG_DICTIONARY = {
    ja: {
      id: {
        '草': '(wkwk / lucu)',
        '草草': '(wkwkwk)',
        '大草原': '(ngakak brutal)',
        '草生える': '(bikin ngakak)',
        '草w': '(wkwk)',
        'おつ': 'Semangat / Makasih streamnya!',
        '乙': 'Semangat / Makasih streamnya!',
        'お疲れ様': 'Terima kasih atas kerja kerasnya!',
        'おつかれ': 'Terima kasih atas kerja kerasnya!',
        'おつかれさま': 'Terima kasih atas kerja kerasnya!',
        'わこつ': 'Halo / Selamat datang di stream!',
        'うぽつ': 'Terima kasih sudah upload/stream!',
        'かわいい': 'Lucu banget / Cute!',
        'カワイイ': 'Lucu banget / Cute!',
        'たすかる': 'Sangat terbantu / Makasih banget!',
        '助かる': 'Sangat terbantu / Makasih banget!',
        '神': 'Dewa / Keren banget!',
        '天才': 'Jenius banget!',
        'やばい': 'Gawat / Gila sih!',
        'ヤバい': 'Gawat / Gila sih!',
        'すき': 'Suka banget / Love!',
        '好き': 'Suka banget / Love!',
        'てぇてぇ': 'Manis banget (Tetei) / Bikin baper!'
      },
      en: {
        '草': '(lol / kusa)',
        '草草': '(lol / kusa)',
        '大草原': '(lmao / big grass)',
        '草生える': '(that makes me laugh)',
        '草w': '(lol)',
        'おつ': 'Good job / Thanks for the stream!',
        '乙': 'Good job / Thanks for the stream!',
        'お疲れ様': 'Thanks for your hard work!',
        'おつかれ': 'Thanks for your hard work!',
        'おつかれさま': 'Thanks for your hard work!',
        'わこつ': 'Welcome to the stream!',
        'うぽつ': 'Thanks for the upload/stream!',
        'かわいい': 'So cute!',
        'カワイイ': 'So cute!',
        'たすかる': 'Blessing / So helpful!',
        '助かる': 'Blessing / So helpful!',
        '神': 'Godly / GOAT!',
        '天才': 'Genius!',
        'やばい': 'Crazy / Insane / Oh no!',
        'ヤバい': 'Crazy / Insane / Oh no!',
        'すき': 'Love it / I like you!',
        '好き': 'Love it / I like you!',
        'てぇてぇ': 'So precious / Wholesome (Teitei)!'
      }
    }
  };

  function escapeRegex(string) {
    return String(string || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function countNonLatinChars(str) {
    const m = String(str || '').match(NON_LATIN_CHAR_RE);
    return m ? m.length : 0;
  }

  function stripDiacritics(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
  }

  function normalizeGlossaryKey(str) {
    return String(str || '').trim().normalize('NFC').toLowerCase();
  }

  function normalizeForComparison(str) {
    if (!str) return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/gi, '')
      .trim();
  }

  function sanitizeContextField(str, maxLen) {
    return String(str || '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/[`"]/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function sanitizeErrorMessage(msg) {
    return String(msg || '')
      .replace(/([?&]key=)([^&\s'"]+)/gi, '$1REDACTED')
      .replace(/(AIza[0-9A-Za-z\-_]{10,})/g, 'REDACTED_KEY');
  }

  function isTrivialText(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed || trimmed.length === 0) return true;
    if (/^[\d\s.,+\-*/%=:!?#@$()]+$/.test(trimmed)) return true;
    if (/^(https?:\/\/|www\.)\S+$/i.test(trimmed)) return true;
    if (trimmed.length === 1 && !/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f\uac00-\ud7af]/i.test(trimmed)) {
      return true;
    }
    return false;
  }

  function detectScriptBucket(text) {
    const s = String(text || '');
    if (/[\u3040-\u30FF]/.test(s)) return 'ja';
    if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(s)) return 'ko';
    if (/[\u0400-\u04FF]/.test(s)) return 'ru';
    if (/[\u4E00-\u9FFF]/.test(s)) return 'zh-CN';
    if (/[\u0E00-\u0E7F]/.test(s)) return 'th';
    if (/[\u0600-\u06FF]/.test(s)) return 'ar';
    return 'auto';
  }

  function isLikelyTargetScript(text, targetLang) {
    const tl = (targetLang || 'en').toLowerCase().split('-')[0];
    const cleaned = (text || '').replace(/https?:\/\/\S+|@\S+|\s+/g, '');
    if (!cleaned) return true;

    if (tl === 'ja') {
      return /[\u3040-\u309F\u30A0-\u30FF]/.test(cleaned) && !/[\uAC00-\uD7AF\u0400-\u04FF\u0600-\u06FF\u0E00-\u0E7F]/.test(cleaned);
    }
    if (tl === 'ko') {
      return /[\uAC00-\uD7AF\u1100-\u11FF]/.test(cleaned) && !/[\u3040-\u309F\u30A0-\u30FF]/.test(cleaned);
    }
    if (tl === 'zh') {
      return /[\u4E00-\u9FFF]/.test(cleaned) && !/[\u3040-\u309F\u30A0-\u30FF\uAC00-\uD7AF\u1100-\u11FF]/.test(cleaned);
    }
    if (tl === 'ru') {
      return /[\u0400-\u04FF]/.test(cleaned) && !/[A-Za-z\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(cleaned);
    }
    if (tl === 'th') {
      return /[\u0E00-\u0E7F]/.test(cleaned) && !/[A-Za-z\u3040-\u30FF\u4E00-\u9FFF]/.test(cleaned);
    }
    if (tl === 'ar') {
      return /[\u0600-\u06FF]/.test(cleaned) && !/[A-Za-z\u3040-\u30FF\u4E00-\u9FFF]/.test(cleaned);
    }
    return false;
  }

  function isRateOrNetworkError(err) {
    const msg = String(err?.message || err || '');
    return /rate limit|429|redirect|http 0|timeout|abort|failed to fetch|network|cooling/i.test(msg);
  }

  function isAllowedYtImageUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'https:') return false;
      return ALLOWED_YT_IMAGE_HOSTS.has(u.hostname.toLowerCase());
    } catch {
      return false;
    }
  }

  function extractVideoIdFromUrl(rawUrl) {
    if (!rawUrl) return '';
    try {
      const u = new URL(rawUrl);
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const shortsMatch = u.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) return shortsMatch[1];
      const viMatch = u.pathname.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
      if (viMatch) return viMatch[1];
    } catch {}
    return '';
  }

  function looksLikeRawJsonLeak(str) {
    const s = String(str || '').trim();
    if (!s) return false;
    return s.startsWith('{') || /"(t|translation)"\s*:/.test(s);
  }

  function splitLongTextIntoChunks(text, maxChunkChars = 950) {
    const normalized = String(text || '').replace(/\r\n/g, '\n');
    if (normalized.length <= maxChunkChars) {
      return { chunks: [normalized], seps: [] };
    }

    const chunks = [];
    const seps = [];
    const paragraphs = normalized.split(/(\n{2,})/);
    let current = '';
    let pendingSep = '';

    const flushCurrent = (nextSep = '') => {
      if (current) {
        chunks.push(current);
        if (chunks.length > 1) seps.push(pendingSep);
        current = '';
        pendingSep = nextSep;
      } else if (nextSep) {
        pendingSep = pendingSep ? pendingSep + nextSep : nextSep;
      }
    };

    for (let i = 0; i < paragraphs.length; i++) {
      const part = paragraphs[i];
      if (i % 2 === 1) {
        if (current) {
          if (i + 1 < paragraphs.length && current.length + part.length + paragraphs[i + 1].length <= maxChunkChars) {
            current += part;
          } else {
            flushCurrent(part);
          }
        } else {
          pendingSep += part;
        }
        continue;
      }

      if (!part) continue;

      if (part.length <= maxChunkChars) {
        if (!current) {
          current = part;
        } else if (current.length + part.length <= maxChunkChars) {
          current += part;
        } else {
          flushCurrent('\n\n');
          current = part;
        }
      } else {
        if (current) flushCurrent('\n\n');
        const lines = part.split('\n');
        let lineBuf = '';
        for (let li = 0; li < lines.length; li++) {
          const line = lines[li];
          if (!lineBuf) {
            lineBuf = line;
          } else if (lineBuf.length + 1 + line.length <= maxChunkChars) {
            lineBuf += '\n' + line;
          } else {
            chunks.push(lineBuf);
            if (chunks.length > 1) seps.push(pendingSep || '\n');
            pendingSep = '\n';
            lineBuf = line;
          }
        }
        if (lineBuf) {
          current = lineBuf;
        }
      }
    }

    if (current) {
      chunks.push(current);
      if (chunks.length > 1) seps.push(pendingSep || '\n\n');
    }

    return { chunks, seps };
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 8000, fetchImpl = null) {
    const fn = fetchImpl || global.fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fn(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  const api = {
    DEFAULT_SETTINGS,
    MAX_CHAT_HISTORY,
    MAX_SC_HISTORY,
    MAX_VIDEO_WATCH_CONTEXTS,
    MAX_CONCURRENT_REQUESTS,
    ENDPOINT_COOLDOWN_MS,
    OCR_KEY_COOLDOWN_MS,
    BATCH_WINDOW_MS,
    MAX_BATCH_SIZE,
    MAX_BATCH_CHARS,
    BATCH_DELIMITER,
    BATCH_DELIMITER_ALT,
    GOOGLE_ENDPOINTS,
    DEFAULT_GEMINI_MODELS,
    OCR_FALLBACK_KEYS,
    ALLOWED_YT_IMAGE_HOSTS,
    NON_LATIN_CHAR_RE,
    GENERIC_AUTO_STOPWORDS,
    SLANG_DICTIONARY,
    escapeRegex,
    countNonLatinChars,
    stripDiacritics,
    normalizeGlossaryKey,
    normalizeForComparison,
    sanitizeContextField,
    sanitizeErrorMessage,
    isTrivialText,
    detectScriptBucket,
    isLikelyTargetScript,
    isRateOrNetworkError,
    isAllowedYtImageUrl,
    extractVideoIdFromUrl,
    looksLikeRawJsonLeak,
    splitLongTextIntoChunks,
    fetchWithTimeout
  };

  global.TransChatBgConstants = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
