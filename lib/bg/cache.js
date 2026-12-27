// lib/bg/cache.js - Cross-Browser & Node-Testable LRU Translation & Thumbnail OCR Cache
(function (global) {
  'use strict';

  const MAX_CACHE_SIZE = 2500;
  const MAX_PERSISTED_CACHE = 1000;
  const MAX_THUMB_OCR_CACHE = 150;
  const MAX_PERSIST_BYTES = 2 * 1024 * 1024;
  const PERSIST_DEBOUNCE_MS = 1800;

  function buildCacheKey(sl, tl, text) {
    return `${sl}->${tl}:${String(text || '').trim()}`;
  }

  function buildThumbOcrKey(videoId, targetLang) {
    return `thumbocr:${videoId}->${targetLang || 'en'}`;
  }

  function estimateJsonBytes(val) {
    try {
      const str = JSON.stringify(val);
      return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str).length : str.length * 2;
    } catch {
      return Infinity;
    }
  }

  function trimEntriesToByteCap(entries, maxBytes) {
    if (!Array.isArray(entries) || entries.length === 0) return [];
    let trimmed = entries;
    let bytes = estimateJsonBytes(trimmed);
    while (bytes > maxBytes && trimmed.length > 1) {
      const dropCount = Math.max(1, Math.ceil(trimmed.length * 0.2));
      trimmed = trimmed.slice(dropCount);
      bytes = estimateJsonBytes(trimmed);
    }
    if (bytes > maxBytes && trimmed.length === 1) {
      return [];
    }
    return trimmed;
  }

  function createCache(options = {}) {
    const maxCacheSize = options.maxCacheSize || MAX_CACHE_SIZE;
    const maxPersistedCache = options.maxPersistedCache || MAX_PERSISTED_CACHE;
    const maxThumbOcrCache = options.maxThumbOcrCache || MAX_THUMB_OCR_CACHE;
    const maxPersistBytes = options.maxPersistBytes || MAX_PERSIST_BYTES;
    const persistDebounceMs = options.persistDebounceMs ?? PERSIST_DEBOUNCE_MS;
    const storage = options.storage !== undefined
      ? options.storage
      : (typeof chrome !== 'undefined' && chrome?.storage?.local ? chrome.storage.local : null);

    const cache = new Map();
    const thumbOcrCache = new Map();
    let persistTimer = null;
    let thumbPersistTimer = null;

    const readyPromise = new Promise((resolve) => {
      if (!storage || typeof storage.get !== 'function') {
        resolve();
        return;
      }
      try {
        storage.get(['persistedTranslationCache', 'persistedThumbOcrCache'], (data) => {
          const lastErr = typeof chrome !== 'undefined' ? chrome?.runtime?.lastError : null;
          if (!lastErr && data) {
            if (Array.isArray(data.persistedTranslationCache)) {
              for (const [key, val] of data.persistedTranslationCache) {
                if (key && val && !cache.has(key)) {
                  cache.set(key, val);
                }
              }
            }
            if (Array.isArray(data.persistedThumbOcrCache)) {
              for (const [key, val] of data.persistedThumbOcrCache) {
                if (key && val && !thumbOcrCache.has(key)) {
                  thumbOcrCache.set(key, val);
                }
              }
            }
          }
          resolve();
        });
      } catch {
        resolve();
      }
    });

    function safePersistEntries(storageKey, entries) {
      if (!storage || typeof storage.set !== 'function') return;
      const capped = trimEntriesToByteCap(entries, maxPersistBytes);
      Promise.resolve()
        .then(() => storage.set({ [storageKey]: capped }))
        .catch(() => {
          if (capped.length > 20) {
            const half = capped.slice(-Math.floor(capped.length / 2));
            Promise.resolve().then(() => storage.set({ [storageKey]: half })).catch(() => {});
          }
        });
    }

    function schedulePersist() {
      if (!storage || persistTimer) return;
      persistTimer = setTimeout(() => {
        persistTimer = null;
        const entries = Array.from(cache.entries()).slice(-maxPersistedCache);
        safePersistEntries('persistedTranslationCache', entries);
      }, persistDebounceMs);
    }

    function scheduleThumbPersist() {
      if (!storage || thumbPersistTimer) return;
      thumbPersistTimer = setTimeout(() => {
        thumbPersistTimer = null;
        const entries = Array.from(thumbOcrCache.entries()).slice(-maxThumbOcrCache);
        safePersistEntries('persistedThumbOcrCache', entries);
      }, persistDebounceMs);
    }

    function get(sl, tl, text) {
      const key = buildCacheKey(sl, tl, text);
      if (cache.has(key)) {
        const value = cache.get(key);
        cache.delete(key);
        cache.set(key, value);
        return value;
      }
      return null;
    }

    function set(sl, tl, text, result) {
      const key = buildCacheKey(sl, tl, text);
      if (cache.size >= maxCacheSize) {
        const oldestKey = cache.keys().next().value;
        cache.delete(oldestKey);
      }
      cache.set(key, result);
      schedulePersist();
    }

    function getThumbOcr(videoId, targetLang) {
      if (!videoId) return null;
      const key = buildThumbOcrKey(videoId, targetLang);
      if (thumbOcrCache.has(key)) {
        const value = thumbOcrCache.get(key);
        thumbOcrCache.delete(key);
        thumbOcrCache.set(key, value);
        return value;
      }
      return null;
    }

    function setThumbOcr(videoId, targetLang, result) {
      if (!videoId || !result) return;
      const key = buildThumbOcrKey(videoId, targetLang);
      const safeTextOnly = {
        success: Boolean(result.success),
        engine: result.engine || 'ocr.space',
        originalText: String(result.originalText || ''),
        translation: String(result.translation || ''),
        romaji: String(result.romaji || ''),
        detectedSource: String(result.detectedSource || 'AUTO')
      };
      if (thumbOcrCache.size >= maxThumbOcrCache) {
        const oldestKey = thumbOcrCache.keys().next().value;
        thumbOcrCache.delete(oldestKey);
      }
      thumbOcrCache.set(key, safeTextOnly);
      scheduleThumbPersist();
    }

    function evictMatching(substring) {
      const needle = String(substring || '').trim().toLowerCase();
      if (!needle) return 0;
      let removedMain = 0;
      let removedThumb = 0;

      for (const [key, val] of cache.entries()) {
        const hitKey = key.toLowerCase().includes(needle);
        const hitVal = val && (
          String(val.translation || '').toLowerCase().includes(needle) ||
          String(val.romaji || '').toLowerCase().includes(needle)
        );
        if (hitKey || hitVal) {
          cache.delete(key);
          removedMain++;
        }
      }

      for (const [key, val] of thumbOcrCache.entries()) {
        const hitKey = key.toLowerCase().includes(needle);
        const hitVal = val && (
          String(val.originalText || '').toLowerCase().includes(needle) ||
          String(val.translation || '').toLowerCase().includes(needle) ||
          String(val.romaji || '').toLowerCase().includes(needle)
        );
        if (hitKey || hitVal) {
          thumbOcrCache.delete(key);
          removedThumb++;
        }
      }

      if (removedMain > 0) schedulePersist();
      if (removedThumb > 0) scheduleThumbPersist();
      return removedMain + removedThumb;
    }

    function clear() {
      cache.clear();
      thumbOcrCache.clear();
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      if (thumbPersistTimer) {
        clearTimeout(thumbPersistTimer);
        thumbPersistTimer = null;
      }
      if (storage && typeof storage.set === 'function') {
        Promise.resolve()
          .then(() => storage.set({ persistedTranslationCache: [], persistedThumbOcrCache: [] }))
          .catch(() => {});
      }
    }

    function size() {
      return cache.size + thumbOcrCache.size;
    }

    return {
      get,
      set,
      getThumbOcr,
      setThumbOcr,
      evictMatching,
      clear,
      size,
      ready: () => readyPromise
    };
  }

  const defaultInstance = createCache();

  const api = {
    ...defaultInstance,
    createCache,
    buildCacheKey,
    buildThumbOcrKey,
    estimateJsonBytes,
    trimEntriesToByteCap,
    MAX_CACHE_SIZE,
    MAX_PERSISTED_CACHE,
    MAX_THUMB_OCR_CACHE,
    MAX_PERSIST_BYTES
  };

  global.TransChatBgCache = api;
  global.TransChatCache = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
