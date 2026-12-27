// background.js - TransChat Translation Service Worker (Edge/Chrome) & Event Page (Firefox MV3)
if (typeof importScripts === 'function' && !globalThis.TransChatBgConstants) {
  importScripts(
    'lib/glossary-presets.js',
    'lib/bg/constants.js',
    'lib/bg/cache.js',
    'lib/bg/glossary.js',
    'lib/bg/gtx.js',
    'lib/bg/gemini.js'
  );
}

console.log('[TransChat] Service Worker initialized.');

const C = globalThis.TransChatBgConstants;
const bgCache = globalThis.TransChatBgCache;
const G = globalThis.TransChatBgGlossary;
const GtxMod = globalThis.TransChatBgGtx;
const GeminiMod = globalThis.TransChatBgGemini;

const { DEFAULT_SETTINGS } = C;

// In-memory buffers & active stream registry
let chatHistoryBuffer = [];
let superChatBuffer = [];
let bookmarksBuffer = [];
const activeStreamsRegistry = new Map();

const buffersReadyPromise = chrome.storage.local
  .get(['chatHistory', 'superChatHistory', 'streamBookmarks'])
  .then((data) => {
    if (Array.isArray(data.chatHistory)) {
      chatHistoryBuffer = data.chatHistory.slice(-C.MAX_CHAT_HISTORY);
    }
    if (Array.isArray(data.superChatHistory)) {
      superChatBuffer = data.superChatHistory.slice(-C.MAX_SC_HISTORY);
    }
    if (Array.isArray(data.streamBookmarks)) {
      bookmarksBuffer = data.streamBookmarks;
    }
  })
  .catch(() => {});

// Runtime settings & AI state
let userGeminiApiKey = '';
let userGeminiKeyLoaded = false;
let userAiChatContext = false;
let userEnableSharedWatchContext = true;
const recentChatContext = [];

function pushChatContext(text) {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return;
  recentChatContext.push(clean.slice(0, 80));
  if (recentChatContext.length > 3) recentChatContext.shift();
}

// Concurrency queue (max 5 concurrent requests)
let activeRequests = 0;
const pendingQueue = [];

function processQueue() {
  if (activeRequests >= C.MAX_CONCURRENT_REQUESTS || pendingQueue.length === 0) return;
  const { task, resolve, reject } = pendingQueue.shift();
  activeRequests++;
  task()
    .then(resolve)
    .catch(reject)
    .finally(() => {
      activeRequests--;
      processQueue();
    });
}

function queueRequest(task) {
  return new Promise((resolve, reject) => {
    pendingQueue.push({ task, resolve, reject });
    processQueue();
  });
}

// Endpoint cooldowns, health & error classification
const endpointCooldowns = new Map();
const ocrKeyCooldowns = new Map();
const engineHealth = {
  status: 'online',
  activeEndpoint: 'googleapis',
  lastError: null,
  updatedAt: Date.now()
};

function setEngineHealth(status, activeEndpoint, lastError = null) {
  engineHealth.status = status;
  engineHealth.activeEndpoint = activeEndpoint;
  engineHealth.lastError = lastError ? C.sanitizeErrorMessage(lastError) : null;
  engineHealth.updatedAt = Date.now();
}

function getEndpointRetryAfterSec(name) {
  const until = endpointCooldowns.get(name);
  if (!until) return 0;
  const diff = until - Date.now();
  if (diff <= 0) {
    endpointCooldowns.delete(name);
    return 0;
  }
  return Math.max(1, Math.ceil(diff / 1000));
}

function isEndpointCoolingDown(name) {
  return getEndpointRetryAfterSec(name) > 0;
}

function markEndpointRateLimited(name) {
  endpointCooldowns.set(name, Date.now() + C.ENDPOINT_COOLDOWN_MS);
}

function classifyError(err) {
  const raw = C.sanitizeErrorMessage(err?.message || err || '');
  if (/not configured|no api key/i.test(raw)) {
    return { errorCode: 'NO_API_KEY', retryAfterSec: 0, message: raw };
  }
  if (/429|rate limit|quota/i.test(raw)) {
    return { errorCode: 'RATE_LIMITED', retryAfterSec: getEndpointRetryAfterSec('gemini') || 60, message: raw };
  }
  if (/cooldown|cooling/i.test(raw)) {
    return { errorCode: 'COOLDOWN', retryAfterSec: getEndpointRetryAfterSec('gemini') || 30, message: raw };
  }
  if (err?.name === 'AbortError' || /abort|timeout|timed out/i.test(raw)) {
    return { errorCode: 'TIMEOUT', retryAfterSec: 0, message: raw || 'Request timed out' };
  }
  return { errorCode: 'NETWORK_ERROR', retryAfterSec: 0, message: raw || 'Network error' };
}

// Shared Watch Context Dual-Layer Store (tabId + bounded 25-video LRU) backed by chrome.storage.session
const tabWatchContext = new Map();
const videoWatchContext = new Map();
let watchContextPersistTimer = null;

function scheduleWatchContextPersist() {
  if (!chrome.storage?.session) return;
  if (watchContextPersistTimer) clearTimeout(watchContextPersistTimer);
  watchContextPersistTimer = setTimeout(() => {
    watchContextPersistTimer = null;
    chrome.storage.session.set({
      tcWatchContextStore: {
        tabs: Array.from(tabWatchContext.entries()),
        videos: Array.from(videoWatchContext.entries()).slice(-C.MAX_VIDEO_WATCH_CONTEXTS)
      }
    }).catch(() => {});
  }, 600);
}

async function hydrateWatchContextStore() {
  if (!chrome.storage?.session) return;
  try {
    const res = await chrome.storage.session.get(['tcWatchContextStore']);
    const store = res?.tcWatchContextStore;
    if (!store || typeof store !== 'object') return;
    if (Array.isArray(store.tabs)) {
      for (const [tabId, ctx] of store.tabs) {
        if (typeof tabId === 'number' && ctx && typeof ctx === 'object' && !tabWatchContext.has(tabId)) {
          tabWatchContext.set(tabId, ctx);
        }
      }
    }
    if (Array.isArray(store.videos)) {
      for (const [vid, ctx] of store.videos.slice(-C.MAX_VIDEO_WATCH_CONTEXTS)) {
        if (vid && ctx && typeof ctx === 'object' && !videoWatchContext.has(vid)) {
          videoWatchContext.set(vid, ctx);
        }
      }
    }
  } catch {}
}

function setBoundedVideoContext(videoId, ctx) {
  if (!videoId) return;
  if (videoWatchContext.has(videoId)) videoWatchContext.delete(videoId);
  videoWatchContext.set(videoId, ctx);
  while (videoWatchContext.size > C.MAX_VIDEO_WATCH_CONTEXTS) {
    const oldest = videoWatchContext.keys().next().value;
    videoWatchContext.delete(oldest);
  }
}

function upsertWatchContext(tabId, payload) {
  const videoId = String(payload?.videoId || '').trim();
  const title = C.sanitizeContextField(payload?.title, 100);
  const channelName = C.sanitizeContextField(payload?.channelName, 50);
  const incomingOcr = payload?.ocrSummary ? C.sanitizeContextField(payload.ocrSummary, 120) : '';
  if (!videoId && !title && !channelName) return;

  const existingVid = videoId ? videoWatchContext.get(videoId) : null;
  const existingTab = typeof tabId === 'number' ? tabWatchContext.get(tabId) : null;
  const preservedOcr = incomingOcr
    || (existingVid?.ocrSummary || '')
    || (existingTab && existingTab.videoId === videoId ? (existingTab.ocrSummary || '') : '');

  const ctx = {
    videoId,
    title: title || existingVid?.title || '',
    channelName: channelName || existingVid?.channelName || '',
    ocrSummary: preservedOcr,
    updatedAt: Date.now()
  };

  if (typeof tabId === 'number') tabWatchContext.set(tabId, ctx);
  if (videoId) setBoundedVideoContext(videoId, ctx);
  scheduleWatchContextPersist();
}

function updateWatchContextOcrSummary(videoId, rawText) {
  if (!videoId) return;
  const ocrSummary = C.sanitizeContextField(rawText, 120);
  if (!ocrSummary) return;

  const existing = videoWatchContext.get(videoId) || { videoId, title: '', channelName: '', ocrSummary: '', updatedAt: 0 };
  const updated = { ...existing, videoId, ocrSummary, updatedAt: Date.now() };
  setBoundedVideoContext(videoId, updated);

  for (const [tid, tCtx] of tabWatchContext.entries()) {
    if (tCtx && tCtx.videoId === videoId) {
      tabWatchContext.set(tid, { ...tCtx, ocrSummary, updatedAt: Date.now() });
    }
  }
  scheduleWatchContextPersist();
}

function getWatchContextForRequest(tabId, videoId) {
  if (!userEnableSharedWatchContext) return null;
  const fromTab = typeof tabId === 'number' ? tabWatchContext.get(tabId) : null;
  const fromVideo = videoId ? videoWatchContext.get(videoId) : null;
  const ctx = fromTab && (!videoId || !fromTab.videoId || fromTab.videoId === videoId)
    ? fromTab
    : (fromVideo || fromTab);
  if (!ctx || (!ctx.title && !ctx.channelName)) return null;
  return ctx;
}

if (chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabWatchContext.delete(tabId)) scheduleWatchContextPersist();
  });
}

// Debounced stats counter
let sessionCount = 0;
let pendingStats = { langBreakdown: {}, glossaryHits: {}, dailyCounts: {} };
let saveTimeout = null;

function incrementCounter(detectedLang = null, glossaryHit = null) {
  sessionCount++;
  const today = new Date().toISOString().slice(0, 10);
  pendingStats.dailyCounts[today] = (pendingStats.dailyCounts[today] || 0) + 1;
  if (detectedLang && detectedLang !== 'auto') {
    const langKey = detectedLang.toLowerCase();
    pendingStats.langBreakdown[langKey] = (pendingStats.langBreakdown[langKey] || 0) + 1;
  }
  if (glossaryHit) {
    pendingStats.glossaryHits[glossaryHit] = (pendingStats.glossaryHits[glossaryHit] || 0) + 1;
  }

  if (!saveTimeout) {
    saveTimeout = setTimeout(async () => {
      saveTimeout = null;
      const deltaCount = sessionCount;
      sessionCount = 0;
      const deltaStats = pendingStats;
      pendingStats = { langBreakdown: {}, glossaryHits: {}, dailyCounts: {} };
      if (deltaCount === 0) return;

      try {
        const data = await chrome.storage.local.get(['translatedCount', 'translationStats']);
        const count = (data.translatedCount || 0) + deltaCount;
        const currentStats = data.translationStats || { langBreakdown: {}, glossaryHits: {}, dailyCounts: {} };

        for (const [lang, c] of Object.entries(deltaStats.langBreakdown)) {
          currentStats.langBreakdown[lang] = (currentStats.langBreakdown[lang] || 0) + c;
        }
        for (const [term, c] of Object.entries(deltaStats.glossaryHits)) {
          currentStats.glossaryHits[term] = (currentStats.glossaryHits[term] || 0) + c;
        }
        for (const [day, c] of Object.entries(deltaStats.dailyCounts)) {
          currentStats.dailyCounts[day] = (currentStats.dailyCounts[day] || 0) + c;
        }

        await chrome.storage.local.set({ translatedCount: count, translationStats: currentStats });
      } catch (err) {
        console.warn('[TransChat] Failed to update stats:', err);
      }
    }, 3000);
  }
}

// Module instances: Glossary, GTX, Gemini
const glossary = G.createGlossaryManager({
  getPackMap: () => globalThis.TransChatGlossaryPresets?.PACK_MAP || {},
  onTermsAdded: (terms) => {
    for (const term of terms) bgCache.evictMatching(term);
  },
  onPersistAutoGlossary: (autoObj) => {
    chrome.storage.local.set({ autoGlossary: autoObj }).catch(() => {});
  }
});

function finalizeTranslation(text, sourceLang, targetLang, rawResult, options = {}) {
  const fromGemini = Boolean(options && options.fromGemini);
  const finalTranslation = glossary.apply(text, rawResult.translation, rawResult.romaji, { fromGemini });
  const engine = fromGemini ? 'gemini' : 'gtx';
  const result = {
    translation: finalTranslation,
    romaji: rawResult.romaji || '',
    detectedLang: rawResult.detectedLang || sourceLang,
    engine
  };
  if (!options?.skipCacheAndStats) {
    bgCache.set(sourceLang, targetLang, text, result);
    incrementCounter(result.detectedLang);
  }
  return {
    success: true,
    translation: result.translation,
    romaji: result.romaji,
    detectedLang: result.detectedLang,
    engine,
    originalText: text
  };
}

const gtx = GtxMod.createGtxClient({
  queueRequest,
  isEndpointCoolingDown,
  markEndpointRateLimited,
  setEngineHealth,
  preSubstitute: (text) => glossary.preSubstitute(text),
  restoreTokens: (text, tokens) => glossary.restoreTokens(text, tokens),
  finalizeTranslation
});

const gemini = GeminiMod.createGeminiClient({
  getApiKey: async () => ensureGeminiKeyLoaded(),
  isCoolingDown: () => isEndpointCoolingDown('gemini'),
  markRateLimited: () => markEndpointRateLimited('gemini'),
  getRetryAfterSec: () => getEndpointRetryAfterSec('gemini'),
  queueRequest,
  getGlossaryHints: (text, maxItems) => glossary.getHints(text, maxItems),
  applyGlossary: (orig, trans, romaji, opts) => glossary.apply(orig, trans, romaji, opts),
  isAutoLearnEnabled: () => glossary.isAutoLearnEnabled(),
  recordAutoLearnedTerms: (orig, terms) => glossary.recordAutoLearnedTerms(orig, terms),
  isAiChatContextEnabled: () => userAiChatContext,
  getRecentChatContext: () => recentChatContext,
  classifyError
});

// Cold-start hydration & dynamic context menu (safe across Chromium SW & Firefox Event Page wakeups)
function safeContextMenuUpsert(id, updateProps, createProps) {
  if (!chrome.contextMenus) return;
  try {
    const maybePromise = chrome.contextMenus.update(id, updateProps, () => {
      if (chrome.runtime?.lastError) {
        try {
          const createRes = chrome.contextMenus.create(createProps, () => {
            void chrome.runtime?.lastError;
          });
          if (createRes && typeof createRes.catch === 'function') {
            createRes.catch(() => {});
          }
        } catch {}
      }
    });
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {
        try {
          const createRes = chrome.contextMenus.create(createProps, () => {
            void chrome.runtime?.lastError;
          });
          if (createRes && typeof createRes.catch === 'function') {
            createRes.catch(() => {});
          }
        } catch {}
      });
    }
  } catch {}
}

function updateContextMenuTitle(targetLang) {
  const code = String(targetLang || 'en').trim().toUpperCase() || 'EN';
  const title = `TransChat (→ ${code}): "%s"`;
  safeContextMenuUpsert(
    'transchat-translate-selection',
    { title },
    {
      id: 'transchat-translate-selection',
      title,
      contexts: ['selection']
    }
  );
}

function ensureThumbnailContextMenu() {
  const title = 'Translate Thumbnail (OCR)';
  safeContextMenuUpsert(
    'transchat-ocr-thumbnail',
    { title },
    {
      id: 'transchat-ocr-thumbnail',
      title,
      contexts: ['image', 'link', 'page'],
      documentUrlPatterns: ['*://*.youtube.com/*']
    }
  );
}

let initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const data = await chrome.storage.local.get([
          'customGlossary',
          'enabledGlossaryPacks',
          'enableAutoLearnGlossary',
          'autoGlossary',
          'autoGlossaryBlocklist',
          'geminiApiKey',
          'enableAiChatContext',
          'enableSharedWatchContext'
        ]);
        if (Array.isArray(data?.enabledGlossaryPacks)) glossary.setEnabledPacks(data.enabledGlossaryPacks);
        if (typeof data?.enableAutoLearnGlossary === 'boolean') glossary.setEnableAutoLearn(data.enableAutoLearnGlossary);
        if (typeof data?.enableSharedWatchContext === 'boolean') userEnableSharedWatchContext = data.enableSharedWatchContext;
        if (data?.autoGlossary && typeof data.autoGlossary === 'object') glossary.setAutoGlossary(data.autoGlossary);
        if (Array.isArray(data?.autoGlossaryBlocklist)) glossary.setAutoBlocklist(data.autoGlossaryBlocklist);
        if (data && data.customGlossary) {
          const { cleaned, changed } = G.dedupeGlossaryObject(data.customGlossary);
          glossary.setCustomGlossary(cleaned);
          if (changed) chrome.storage.local.set({ customGlossary: cleaned }).catch(() => {});
        }
        glossary.rebuild();
        if (data && typeof data.geminiApiKey === 'string') userGeminiApiKey = data.geminiApiKey.trim();
        if (data && typeof data.enableAiChatContext === 'boolean') userAiChatContext = data.enableAiChatContext;
        userGeminiKeyLoaded = true;
      } catch {
        userGeminiKeyLoaded = true;
      }
      await bgCache.ready();
      await hydrateWatchContextStore();
      try {
        const langData = await chrome.storage.local.get(['targetLang']);
        updateContextMenuTitle(langData?.targetLang || DEFAULT_SETTINGS.targetLang);
        ensureThumbnailContextMenu();
      } catch {}
    })();
  }
  return initPromise;
}

async function ensureGeminiKeyLoaded() {
  await ensureInitialized();
  return userGeminiApiKey;
}

// Install / Update lifecycle
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('[TransChat] Extension installed/updated:', details.reason);
  const data = await chrome.storage.local.get(null);
  const newSettings = { ...DEFAULT_SETTINGS };

  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (data[key] !== undefined) newSettings[key] = data[key];
  }

  const { cleaned: dedupedGlossary } = G.dedupeGlossaryObject(newSettings.customGlossary || {});
  newSettings.customGlossary = dedupedGlossary;
  await chrome.storage.local.set(newSettings);

  glossary.setCustomGlossary(dedupedGlossary);
  glossary.setEnabledPacks(Array.isArray(newSettings.enabledGlossaryPacks) ? newSettings.enabledGlossaryPacks : [...DEFAULT_SETTINGS.enabledGlossaryPacks]);
  glossary.setEnableAutoLearn(newSettings.enableAutoLearnGlossary !== false);
  glossary.setAutoGlossary(newSettings.autoGlossary && typeof newSettings.autoGlossary === 'object' ? newSettings.autoGlossary : {});
  glossary.setAutoBlocklist(Array.isArray(newSettings.autoGlossaryBlocklist) ? newSettings.autoGlossaryBlocklist : []);
  glossary.rebuild();

  updateContextMenuTitle(newSettings.targetLang || DEFAULT_SETTINGS.targetLang);
  ensureThumbnailContextMenu();
});

ensureInitialized();

// Real-time storage sync
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  let shouldRebuild = false;
  let shouldClearCache = false;

  if (changes.targetLang) {
    updateContextMenuTitle(changes.targetLang.newValue || DEFAULT_SETTINGS.targetLang);
  }
  if (changes.enableAiChatContext) {
    userAiChatContext = Boolean(changes.enableAiChatContext.newValue);
  }
  if (changes.enableSharedWatchContext) {
    userEnableSharedWatchContext = changes.enableSharedWatchContext.newValue !== false;
  }
  if (changes.customGlossary) {
    glossary.setCustomGlossary(changes.customGlossary.newValue || {});
    shouldRebuild = true;
    shouldClearCache = true;
  }
  if (changes.enabledGlossaryPacks) {
    glossary.setEnabledPacks(Array.isArray(changes.enabledGlossaryPacks.newValue) ? changes.enabledGlossaryPacks.newValue : []);
    shouldRebuild = true;
    shouldClearCache = true;
  }
  if (changes.enableAutoLearnGlossary) {
    glossary.setEnableAutoLearn(changes.enableAutoLearnGlossary.newValue !== false);
    shouldRebuild = true;
    shouldClearCache = true;
  }
  if (changes.autoGlossaryBlocklist) {
    glossary.setAutoBlocklist(Array.isArray(changes.autoGlossaryBlocklist.newValue) ? changes.autoGlossaryBlocklist.newValue : []);
    shouldRebuild = true;
    shouldClearCache = true;
  }
  if (changes.autoGlossary) {
    glossary.setAutoGlossary(changes.autoGlossary.newValue && typeof changes.autoGlossary.newValue === 'object' ? changes.autoGlossary.newValue : {});
    shouldRebuild = true;
  }
  if (shouldRebuild) glossary.rebuild();
  if (shouldClearCache) bgCache.clear();
  if (changes.geminiApiKey) {
    userGeminiApiKey = (changes.geminiApiKey.newValue || '').trim();
    userGeminiKeyLoaded = true;
    endpointCooldowns.delete('gemini');
    bgCache.clear();
  }
});

// Translation Orchestration (Single, Long-Text Chunking, Micro-Batching, Dedup)
async function fetchSingleTranslation(text, sourceLang, targetLang, isLiveChat = false, watchContext = null, options = {}) {
  return queueRequest(async () => {
    let lastError = null;
    const isDescription = Boolean(options?.isDescription);
    const needRomaji = options?.needRomaji !== false && !isDescription;
    const skipCacheAndStats = Boolean(options?.skipCacheAndStats);
    const apiKey = await ensureGeminiKeyLoaded();

    if (apiKey && !isEndpointCoolingDown('gemini')) {
      try {
        const rawResult = await gemini.translateSingle(
          text,
          sourceLang,
          targetLang,
          isLiveChat,
          isDescription ? 20000 : 15000,
          !isLiveChat && !isDescription,
          watchContext,
          { isDescription, needRomaji }
        );
        setEngineHealth('online', 'gemini');
        return finalizeTranslation(text, sourceLang, targetLang, rawResult, { fromGemini: true, skipCacheAndStats });
      } catch (err) {
        console.warn('[TransChat] Gemini failed, falling back to GTX:', err.message);
        lastError = err;
      }
    }

    try {
      const rawResult = await gtx.fetchSingle(text, sourceLang, targetLang, { needRomaji });
      return finalizeTranslation(text, sourceLang, targetLang, rawResult, { fromGemini: false, skipCacheAndStats });
    } catch (err) {
      lastError = err;
    }

    if (!isLiveChat) {
      try {
        const rawResult = await gtx.fetchMyMemory(text, sourceLang, targetLang);
        if (!needRomaji) rawResult.romaji = '';
        setEngineHealth('fallback', 'mymemory');
        return finalizeTranslation(text, sourceLang, targetLang, rawResult, { fromGemini: false, skipCacheAndStats });
      } catch (err) {
        lastError = err;
      }
    }

    setEngineHealth('degraded', 'none', lastError?.message || 'All endpoints failed');
    throw new Error(`All translation strategies failed. Last error: ${lastError?.message}`);
  });
}

async function translateLongText(text, sourceLang, targetLang, options = {}) {
  const { chunks, seps } = C.splitLongTextIntoChunks(text, 950);
  if (chunks.length <= 1) {
    return fetchSingleTranslation(text, sourceLang, targetLang, false, null, options);
  }

  const results = new Array(chunks.length);
  let detectedLang = sourceLang;
  let translatedAny = false;
  let lastError = null;
  let cursor = 0;
  const maxConcurrency = 2;

  async function worker() {
    while (cursor < chunks.length) {
      const idx = cursor++;
      const chunk = chunks[idx];
      if (!chunk.trim() || C.isTrivialText(chunk) || (sourceLang === 'auto' && C.isLikelyTargetScript(chunk, targetLang))) {
        results[idx] = chunk;
        continue;
      }
      try {
        const res = await fetchSingleTranslation(chunk, sourceLang, targetLang, false, null, {
          ...options,
          skipCacheAndStats: true
        });
        results[idx] = res.translation || chunk;
        if (res.detectedLang && res.detectedLang !== 'auto') detectedLang = res.detectedLang;
        translatedAny = true;
      } catch (err) {
        lastError = err;
        results[idx] = chunk;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(maxConcurrency, chunks.length) }, () => worker()));
  if (!translatedAny && lastError) throw lastError;

  let fullTranslation = results[0] || '';
  for (let i = 1; i < results.length; i++) {
    fullTranslation += (seps[i - 1] ?? '\n\n') + (results[i] || '');
  }

  const finalObj = { translation: fullTranslation, romaji: '', detectedLang: detectedLang || sourceLang };
  bgCache.set(sourceLang, targetLang, text, finalObj);
  incrementCounter(finalObj.detectedLang);

  return {
    success: true,
    translation: finalObj.translation,
    romaji: '',
    detectedLang: finalObj.detectedLang,
    originalText: text
  };
}

const batchBuckets = new Map();
const inFlightRequests = new Map();

async function flushBatch(bucketKey) {
  const bucket = batchBuckets.get(bucketKey);
  if (!bucket) return;
  batchBuckets.delete(bucketKey);
  clearTimeout(bucket.timer);

  const { items, sourceLang, targetLang, preferFreeBatch, watchContext, needRomaji } = bucket;
  if (items.length === 1 && !preferFreeBatch) {
    const item = items[0];
    fetchSingleTranslation(item.text, sourceLang, targetLang, item.isLiveChat, watchContext, { needRomaji }).then(item.resolve, item.reject);
    return;
  }

  if (!preferFreeBatch) {
    const apiKey = await ensureGeminiKeyLoaded();
    if (apiKey && !isEndpointCoolingDown('gemini')) {
      try {
        const results = await gemini.translateBatch(items, sourceLang, targetLang, watchContext, needRomaji);
        setEngineHealth('online', 'gemini');
        items.forEach((item, idx) => {
          item.resolve(finalizeTranslation(item.text, sourceLang, targetLang, results[idx], { fromGemini: true }));
        });
        return;
      } catch (err) {
        console.warn('[TransChat] Batch Gemini failed, falling back to GTX:', err.message);
      }
    }
  }

  await gtx.runGoogleBatchWithBinarySplit(items, sourceLang, targetLang, needRomaji);
}

function enqueueBatchTranslation(text, sourceLang, targetLang, isLiveChat = false, preferFreeBatch = false, watchContext = null, needRomaji = true) {
  if (!preferFreeBatch && (text.match(/\n/g) || []).length > 4) {
    return fetchSingleTranslation(text, sourceLang, targetLang, isLiveChat, watchContext, { needRomaji });
  }
  const effectiveSourceLang = sourceLang === 'auto' ? C.detectScriptBucket(text) : sourceLang;
  return new Promise((resolve, reject) => {
    const ctxTag = (!preferFreeBatch && watchContext?.videoId) ? `|v:${watchContext.videoId}` : '';
    const rmTag = needRomaji ? 'rm:' : 'norm:';
    const bucketKey = `${preferFreeBatch ? 'free:' : ''}${rmTag}${effectiveSourceLang}->${targetLang}${ctxTag}`;
    let bucket = batchBuckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        items: [],
        chars: 0,
        sourceLang: effectiveSourceLang,
        targetLang,
        preferFreeBatch,
        needRomaji,
        watchContext: preferFreeBatch ? null : watchContext,
        timer: setTimeout(() => flushBatch(bucketKey), C.BATCH_WINDOW_MS)
      };
      batchBuckets.set(bucketKey, bucket);
    }

    bucket.items.push({ text, resolve, reject, isLiveChat });
    bucket.chars += text.length + C.BATCH_DELIMITER.length;

    if (bucket.items.length >= C.MAX_BATCH_SIZE || bucket.chars >= C.MAX_BATCH_CHARS) {
      flushBatch(bucketKey);
    }
  });
}

async function performTranslation(text, sourceLang = 'auto', targetLang = 'en', isLiveChat = false, options = {}) {
  await ensureInitialized();
  const preferFreeBatch = Boolean(options && options.preferFreeBatch);
  const bypassCache = Boolean(options && options.bypassCache);
  const isDescription = Boolean(options && options.isDescription);
  const needRomaji = options?.needRomaji !== false && !isDescription;

  if (C.isTrivialText(text)) {
    return { success: true, translation: text, isTrivial: true, originalText: text };
  }
  if (isLiveChat) pushChatContext(text);

  if (sourceLang === 'auto' && C.isLikelyTargetScript(text, targetLang)) {
    return { success: true, translation: text, isTrivial: true, skippedLocal: true, originalText: text };
  }

  const slangResult = glossary.checkSlang(text, targetLang);
  if (slangResult) {
    return { success: true, translation: slangResult, isSlang: true, originalText: text };
  }

  await bgCache.ready();
  if (!bypassCache) {
    const cached = bgCache.get(sourceLang, targetLang, text);
    if (cached) {
      return {
        success: true,
        translation: cached.translation,
        romaji: cached.romaji,
        detectedLang: cached.detectedLang,
        engine: cached.engine || 'gtx',
        cached: true,
        originalText: text
      };
    }
  }

  const watchContext = (!preferFreeBatch && options?.useWatchContext)
    ? getWatchContextForRequest(options.tabId ?? null, options.videoId || '')
    : null;

  const dedupKey = `${preferFreeBatch ? 'free:' : ''}${isDescription ? 'desc:' : ''}${bypassCache ? 'fresh:' : ''}${sourceLang}->${targetLang}:${text.trim()}`;
  if (inFlightRequests.has(dedupKey)) return inFlightRequests.get(dedupKey);

  const workPromise = (!preferFreeBatch && (isDescription || text.length > 1100))
    ? translateLongText(text, sourceLang, targetLang, { isDescription, needRomaji })
    : enqueueBatchTranslation(text, sourceLang, targetLang, isLiveChat, preferFreeBatch, watchContext, needRomaji);

  const promise = workPromise.finally(() => inFlightRequests.delete(dedupKey));
  inFlightRequests.set(dedupKey, promise);
  return promise;
}

async function handleRetranslateTitle(request) {
  await ensureInitialized();
  const text = String(request.text || '').trim();
  const sourceLang = request.sourceLang || 'auto';
  const targetLang = request.targetLang || 'en';
  if (!text) {
    return { success: false, errorCode: 'NO_TEXT', error: 'Empty title text.', originalText: text };
  }
  const apiKey = await ensureGeminiKeyLoaded();
  if (!apiKey) {
    return { success: false, errorCode: 'NO_API_KEY', error: 'Gemini API key is not configured.', originalText: text };
  }
  const retryAfterSec = getEndpointRetryAfterSec('gemini');
  if (retryAfterSec > 0) {
    return {
      success: false,
      errorCode: 'COOLDOWN',
      retryAfterSec,
      error: `Gemini AI is cooling down (${retryAfterSec}s).`,
      originalText: text
    };
  }
  try {
    const rawResult = await queueRequest(() => gemini.translateSingle(text, sourceLang, targetLang, false, 15000, true));
    setEngineHealth('online', 'gemini');
    const finalRes = finalizeTranslation(text, sourceLang, targetLang, rawResult, { fromGemini: true });
    return { ...finalRes, engine: 'gemini' };
  } catch (err) {
    const info = classifyError(err);
    return { success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message, originalText: text };
  }
}

// Debounced history persistence
let saveHistoryTimeout = null;
function debounceSaveHistory() {
  if (saveHistoryTimeout) return;
  saveHistoryTimeout = setTimeout(() => {
    chrome.storage.local.set({ chatHistory: chatHistoryBuffer })
      .catch((err) => console.warn('[TransChat] Failed to persist chat history:', err))
      .finally(() => { saveHistoryTimeout = null; });
  }, 2500);
}

let saveSCTimeout = null;
function debounceSaveSuperChat() {
  if (saveSCTimeout) return;
  saveSCTimeout = setTimeout(() => {
    chrome.storage.local.set({ superChatHistory: superChatBuffer })
      .catch((err) => console.warn('[TransChat] Failed to persist SC history:', err))
      .finally(() => { saveSCTimeout = null; });
  }, 2500);
}

// OCR Orchestration (Gemini Vision -> OCR.space fallback + Thumbnail OCR)
async function fetchOCRText(imageDataUrl, fastMode = false, hintLang = '', timeoutMsOverride = 0) {
  let customKey = '';
  try {
    const settings = await chrome.storage.local.get(['customOcrApiKey']);
    if (settings && typeof settings.customOcrApiKey === 'string') customKey = settings.customOcrApiKey.trim();
  } catch {}

  const apiKeys = customKey ? [customKey, ...C.OCR_FALLBACK_KEYS] : [...C.OCR_FALLBACK_KEYS];
  const uniqueKeys = Array.from(new Set(apiKeys));
  const now = Date.now();
  const healthyKeys = uniqueKeys.filter((k) => now >= (ocrKeyCooldowns.get(k) || 0));
  if (healthyKeys.length === 0) return { text: '', rateLimited: true };

  const hintMap = { KO: 'kor', JA: 'jpn', ZH: 'chs', RU: 'rus', EN: 'eng' };
  const mappedHint = hintMap[(hintLang || '').toUpperCase().slice(0, 2)] || '';

  const strategies = fastMode
    ? (mappedHint
        ? [{ engine: '1', lang: mappedHint, scale: 'true' }, { engine: '2', lang: 'auto', scale: 'true' }]
        : [{ engine: '2', lang: 'auto', scale: 'true' }, { engine: '1', lang: 'jpn', scale: 'true' }])
    : [
        ...(mappedHint ? [{ engine: '1', lang: mappedHint, scale: 'true' }] : []),
        { engine: '1', lang: 'jpn', scale: 'true' },
        { engine: '2', lang: 'auto', scale: 'true' },
        { engine: '1', lang: 'eng', scale: 'true' }
      ];

  const timeoutMs = timeoutMsOverride > 0 ? timeoutMsOverride : (fastMode ? 4500 : 15000);
  let sawRateLimit = false;

  for (const strat of strategies) {
    for (const key of healthyKeys) {
      if (Date.now() < (ocrKeyCooldowns.get(key) || 0)) continue;
      try {
        const formData = new FormData();
        formData.append('base64Image', imageDataUrl);
        if (strat.lang !== 'auto') formData.append('language', strat.lang);
        formData.append('isOverlayRequired', 'false');
        formData.append('OCREngine', strat.engine);
        if (strat.scale) formData.append('scale', strat.scale);

        const res = await C.fetchWithTimeout('https://api.ocr.space/parse/image', {
          method: 'POST',
          headers: { apikey: key },
          body: formData
        }, timeoutMs);

        if (res.status === 403 || res.status === 429) {
          ocrKeyCooldowns.set(key, Date.now() + C.OCR_KEY_COOLDOWN_MS);
          sawRateLimit = true;
          continue;
        }
        if (!res.ok) continue;

        const data = await res.json();
        const errText = Array.isArray(data?.ErrorMessage) ? data.ErrorMessage.join(' ') : String(data?.ErrorMessage || '');
        if (data?.IsErroredOnProcessing && /limit|exhausted|maximum|quota|apikey|key/i.test(errText)) {
          ocrKeyCooldowns.set(key, Date.now() + C.OCR_KEY_COOLDOWN_MS);
          sawRateLimit = true;
          continue;
        }

        if (data?.ParsedResults?.length > 0) {
          const extracted = (data.ParsedResults[0].ParsedText || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
          if (extracted.length > 0) return { text: extracted };
        }
        if (fastMode) break;
      } catch (e) {
        console.warn(`[TransChat OCR] Strategy E${strat.engine}-${strat.lang} failed:`, e);
      }
    }
  }

  const anyHealthyLeft = uniqueKeys.some((k) => Date.now() >= (ocrKeyCooldowns.get(k) || 0));
  return { text: '', rateLimited: sawRateLimit && !anyHealthyLeft };
}

async function handleSnipOCR(imageDataUrl, targetLang, fastMode = false, hintLang = '', needRomaji = true, timeoutMsOverride = 0) {
  await ensureInitialized();
  if (!imageDataUrl) {
    return { success: false, errorCode: 'IMAGE_ERROR', translation: 'No image frame captured.' };
  }

  try {
    const apiKey = await ensureGeminiKeyLoaded();
    let geminiError = '';
    let geminiErrorCode = '';
    let geminiRetryAfter = 0;

    if (apiKey && !isEndpointCoolingDown('gemini')) {
      const visionRes = await gemini.visionOcr(imageDataUrl, targetLang, fastMode, needRomaji, timeoutMsOverride);
      if (visionRes && visionRes.originalText) {
        let romaji = (visionRes.romaji || '').trim();
        if (needRomaji && !romaji) romaji = await gtx.fetchRomajiFallback(visionRes.originalText);
        return {
          success: true,
          engine: 'gemini',
          originalText: visionRes.originalText,
          romaji,
          translation: visionRes.translation,
          detectedSource: visionRes.detectedSource || 'AUTO'
        };
      }
      if (visionRes && visionRes.empty) {
        if (fastMode) return { success: true, engine: 'gemini', originalText: '', translation: '', detectedSource: 'AUTO' };
        return {
          success: true,
          engine: 'gemini',
          errorCode: 'NO_TEXT',
          originalText: 'No text detected in selected region',
          translation: 'No readable text found in the selected box.',
          detectedSource: 'AUTO'
        };
      }
      if (visionRes && visionRes.error) {
        geminiError = visionRes.error;
        geminiErrorCode = visionRes.errorCode || '';
        geminiRetryAfter = visionRes.retryAfterSec || 0;
      }
    }

    const textRes = await fetchOCRText(imageDataUrl, fastMode, hintLang, timeoutMsOverride);
    if (textRes && textRes.rateLimited) {
      return {
        success: false,
        rateLimited: true,
        errorCode: 'RATE_LIMITED',
        retryAfterSec: geminiRetryAfter || 60,
        engine: 'ocrspace',
        originalText: geminiError ? `Gemini error: ${geminiError}` : '',
        translation: geminiError
          ? `Gemini failed (${geminiError}) and OCR.space free limit was reached.`
          : 'OCR.space rate limit reached. Add a free Gemini API key in Settings for unlimited fast Live Watch.'
      };
    }

    const rawText = textRes?.text ? textRes.text.trim() : '';
    if (!rawText) {
      if (fastMode) return { success: true, engine: 'ocrspace', originalText: '', translation: '', detectedSource: 'AUTO' };
      return {
        success: true,
        engine: 'ocrspace',
        errorCode: geminiErrorCode === 'TIMEOUT' ? 'TIMEOUT' : 'NO_TEXT',
        originalText: 'No text detected in selected region',
        translation: 'Text was not recognized. Please drag a slightly wider box around the subtitle / dialogue.',
        detectedSource: 'AUTO'
      };
    }

    const tlRes = await performTranslation(rawText, 'auto', targetLang);
    let romaji = (tlRes.romaji || '').trim();
    if (needRomaji && !romaji) romaji = await gtx.fetchRomajiFallback(rawText);
    return {
      success: true,
      engine: 'ocrspace',
      originalText: rawText,
      romaji,
      translation: tlRes.translation || rawText,
      detectedSource: tlRes.detectedLang || 'AUTO'
    };
  } catch (err) {
    const info = classifyError(err);
    console.warn('[TransChat OCR] Recognition error:', info.message);
    return {
      success: false,
      errorCode: info.errorCode,
      retryAfterSec: info.retryAfterSec,
      originalText: '',
      translation: 'OCR processing error: ' + info.message
    };
  }
}

async function fetchImageAsBase64(url) {
  const res = await C.fetchWithTimeout(url, { credentials: 'omit' }, 6000);
  if (!res.ok) return null;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.startsWith('image/')) return null;
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 1024) return null;

  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  const mime = contentType.split(';')[0] || 'image/jpeg';
  return `data:${mime};base64,${btoa(binary)}`;
}

const inFlightOcr = new Map();

async function handleThumbnailOCR(request) {
  await ensureInitialized();
  const videoId = String(request.videoId || '').trim();
  const targetLang = request.targetLang || 'en';
  const forceGemini = Boolean(request.forceGemini);
  const fallbackUrl = String(request.fallbackUrl || '').trim();

  if (!videoId) {
    return { success: false, errorCode: 'IMAGE_ERROR', error: 'Missing videoId for thumbnail OCR.' };
  }

  if (forceGemini) {
    const apiKey = await ensureGeminiKeyLoaded();
    if (!apiKey) {
      return { success: false, errorCode: 'NO_API_KEY', error: 'Gemini API key is not configured.', videoId };
    }
    const retryAfterSec = getEndpointRetryAfterSec('gemini');
    if (retryAfterSec > 0) {
      return { success: false, errorCode: 'COOLDOWN', retryAfterSec, error: `Gemini AI is cooling down (${retryAfterSec}s).`, videoId };
    }
  } else {
    const cached = bgCache.getThumbOcr(videoId, targetLang);
    if (cached) {
      if (cached.success && (cached.translation || cached.originalText)) {
        updateWatchContextOcrSummary(videoId, cached.translation || cached.originalText);
      }
      return { ...cached, cached: true, videoId };
    }
  }

  const dedupKey = `${videoId}->${targetLang}:${forceGemini ? 'ai' : 'auto'}`;
  if (inFlightOcr.has(dedupKey)) return inFlightOcr.get(dedupKey);

  const work = (async () => {
    const candidates = [
      `https://i.ytimg.com/vi/${videoId}/hq720.jpg`,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    ];
    if (fallbackUrl && C.isAllowedYtImageUrl(fallbackUrl) && !candidates.includes(fallbackUrl)) {
      candidates.push(fallbackUrl);
    }

    let dataUrl = null;
    let sawTimeout = false;
    for (const url of candidates) {
      try {
        dataUrl = await fetchImageAsBase64(url);
        if (dataUrl) break;
      } catch (err) {
        if (err?.name === 'AbortError') sawTimeout = true;
      }
    }

    if (!dataUrl) {
      return {
        success: false,
        errorCode: sawTimeout ? 'TIMEOUT' : 'IMAGE_ERROR',
        error: sawTimeout ? 'Thumbnail download timed out.' : 'Could not download thumbnail image.',
        videoId
      };
    }

    const ocrRes = await handleSnipOCR(dataUrl, targetLang, false, '', true, 15000);
    const normalizedEngine = ocrRes?.engine === 'gemini' ? 'gemini' : 'ocr.space';
    const origText = String(ocrRes?.originalText || '');
    const romajiText = String(ocrRes?.romaji || '');
    const isNoText = !origText || origText === 'No text detected in selected region';
    const finalTl = isNoText
      ? String(ocrRes?.translation || '')
      : glossary.apply(origText, String(ocrRes?.translation || ''), romajiText, { fromGemini: normalizedEngine === 'gemini' });

    const result = {
      success: Boolean(ocrRes?.success) && !isNoText,
      engine: normalizedEngine,
      originalText: isNoText ? '' : origText,
      translation: finalTl,
      romaji: isNoText ? '' : romajiText,
      detectedSource: String(ocrRes?.detectedSource || 'AUTO'),
      rateLimited: Boolean(ocrRes?.rateLimited),
      errorCode: ocrRes?.errorCode || (isNoText ? 'NO_TEXT' : undefined),
      retryAfterSec: ocrRes?.retryAfterSec || 0,
      error: !ocrRes?.success ? String(ocrRes?.translation || ocrRes?.error || 'OCR failed') : (isNoText ? 'No readable text found in thumbnail.' : undefined),
      videoId
    };

    if (result.success && result.originalText) {
      incrementCounter(result.detectedSource.toLowerCase());
      bgCache.setThumbOcr(videoId, targetLang, result);
      updateWatchContextOcrSummary(videoId, result.translation || result.originalText);
    }
    return result;
  })().finally(() => inFlightOcr.delete(dedupKey));

  inFlightOcr.set(dedupKey, work);
  return work;
}

// Runtime Message Router
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'setWatchContext') {
    ensureInitialized()
      .then(() => {
        upsertWatchContext(sender?.tab?.id ?? null, request);
        sendResponse({ success: true });
      })
      .catch(() => sendResponse({ success: false }));
    return true;
  }

  if (request.action === 'translate') {
    const isLiveChat = Boolean(request.isLiveChat);
    const isComment = Boolean(request.isComment);
    performTranslation(request.text, request.sourceLang, request.targetLang, isLiveChat, {
      preferFreeBatch: Boolean(request.preferFreeBatch),
      bypassCache: Boolean(request.bypassCache),
      isDescription: Boolean(request.isDescription),
      needRomaji: request.needRomaji !== false,
      useWatchContext: isLiveChat || isComment,
      tabId: sender?.tab?.id ?? null,
      videoId: String(request.videoId || '').trim()
    })
      .then((result) => sendResponse(result))
      .catch((err) => {
        const info = classifyError(err);
        sendResponse({ success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message, originalText: request.text });
      });
    return true;
  }

  if (request.action === 'batchTranslate') {
    (async () => {
      await ensureInitialized();
      const items = Array.isArray(request.items) ? request.items : [];
      const results = await Promise.all(items.map((item) =>
        performTranslation(
          item?.text || '',
          item?.sourceLang || request.sourceLang || 'auto',
          item?.targetLang || request.targetLang || 'en',
          Boolean(item?.isLiveChat),
          {
            preferFreeBatch: Boolean(item?.preferFreeBatch ?? request.preferFreeBatch),
            bypassCache: Boolean(item?.bypassCache ?? request.bypassCache)
          }
        ).catch((err) => {
          const info = classifyError(err);
          return { success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message };
        })
      ));
      sendResponse({ success: true, results });
    })();
    return true;
  }

  if (request.action === 'retranslateTitle') {
    handleRetranslateTitle(request)
      .then((result) => sendResponse(result))
      .catch((err) => {
        const info = classifyError(err);
        sendResponse({ success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message, originalText: request.text });
      });
    return true;
  }

  if (request.action === 'ocrThumbnailUrl') {
    handleThumbnailOCR(request)
      .then((result) => sendResponse(result))
      .catch((err) => {
        const info = classifyError(err);
        sendResponse({ success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message || 'Thumbnail OCR failed' });
      });
    return true;
  }

  if (request.action === 'testGeminiKey') {
    (async () => {
      await ensureInitialized();
      const key = String(request?.apiKey ?? '').trim() || userGeminiApiKey;
      const result = await gemini.testApiKey(key);
      sendResponse(result);
    })().catch((err) => sendResponse({ ok: false, errorCode: 'NETWORK_ERROR', message: C.sanitizeErrorMessage(err?.message || 'Check failed') }));
    return true;
  }

  if (request.action === 'clearCache') {
    bgCache.clear();
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'getStats') {
    chrome.storage.local.get(['translatedCount'], (data) => {
      sendResponse({ count: (data.translatedCount || 0) + sessionCount });
    });
    return true;
  }

  if (request.action === 'getEngineHealth') {
    const coolingDown = Array.from(endpointCooldowns.entries())
      .filter(([, until]) => Date.now() < until)
      .map(([name]) => name);
    sendResponse({ ...engineHealth, cacheSize: bgCache.size(), coolingDown });
    return true;
  }

  if (request.action === 'getDetailedStats') {
    chrome.storage.local.get(['translatedCount', 'translationStats', 'customGlossary'], (data) => {
      sendResponse({
        totalCount: (data.translatedCount || 0) + sessionCount,
        cacheSize: bgCache.size(),
        glossarySize: Object.keys(data.customGlossary || {}).length,
        stats: data.translationStats || { langBreakdown: {}, glossaryHits: {}, dailyCounts: {} }
      });
    });
    return true;
  }

  if (request.action === 'resetStats') {
    const emptyStats = { langBreakdown: {}, glossaryHits: {}, dailyCounts: {} };
    chrome.storage.local.set({ translationStats: emptyStats, translatedCount: 0 }, () => {
      sessionCount = 0;
      sendResponse({ success: true });
    });
    return true;
  }

  if (request.action === 'contextTranslate') {
    (async () => {
      await ensureInitialized();
      const text = String(request.text || '').trim();
      const sourceLang = request.sourceLang || 'auto';
      const targetLang = request.targetLang || 'en';
      const needRomaji = request.needRomaji !== false;
      const tabId = sender?.tab?.id ?? null;
      const videoId = String(request.videoId || '').trim();
      const forceAI = Boolean(request.forceAI);

      if (!text) {
        sendResponse({ success: false, errorCode: 'NO_TEXT', error: 'Empty selection.', originalText: text });
        return;
      }

      if (forceAI) {
        const apiKey = await ensureGeminiKeyLoaded();
        if (!apiKey) {
          sendResponse({ success: false, errorCode: 'NO_API_KEY', error: 'Gemini API key is not configured.', originalText: text });
          return;
        }
        const retryAfterSec = getEndpointRetryAfterSec('gemini');
        if (retryAfterSec > 0) {
          sendResponse({ success: false, errorCode: 'COOLDOWN', retryAfterSec, error: `Gemini AI is cooling down (${retryAfterSec}s).`, originalText: text });
          return;
        }
        try {
          const watchContext = getWatchContextForRequest(tabId, videoId);
          const rawResult = await queueRequest(() =>
            gemini.translateSingle(text, sourceLang, targetLang, false, 15000, true, watchContext, { needRomaji })
          );
          setEngineHealth('online', 'gemini');
          const finalRes = finalizeTranslation(text, sourceLang, targetLang, rawResult, { fromGemini: true });
          sendResponse({ ...finalRes, engine: 'gemini' });
        } catch (err) {
          const info = classifyError(err);
          sendResponse({ success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message, originalText: text });
        }
        return;
      }

      try {
        const result = await performTranslation(text, sourceLang, targetLang, false, {
          needRomaji,
          bypassCache: Boolean(request.bypassCache),
          useWatchContext: true,
          tabId,
          videoId
        });
        sendResponse({ ...result, engine: result.engine || 'gtx' });
      } catch (err) {
        const info = classifyError(err);
        sendResponse({ success: false, errorCode: info.errorCode, retryAfterSec: info.retryAfterSec, error: info.message, originalText: text });
      }
    })();
    return true;
  }

  if (request.action === 'logChatHistoryBatch') {
    if (Array.isArray(request.items) && request.items.length > 0) {
      for (const entry of request.items) {
        if (!entry || !entry.translation) continue;
        chatHistoryBuffer.push({
          id: entry.id || Date.now() + Math.random().toString(36).slice(2, 6),
          author: entry.author || 'Anonymous',
          originalText: entry.originalText || '',
          translation: entry.translation || '',
          romaji: entry.romaji || '',
          platform: entry.platform || 'youtube',
          timestamp: entry.timestamp || Date.now()
        });
      }
      if (chatHistoryBuffer.length > C.MAX_CHAT_HISTORY) {
        chatHistoryBuffer = chatHistoryBuffer.slice(-C.MAX_CHAT_HISTORY);
      }
      debounceSaveHistory();
    }
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'logChatHistory') {
    if (request.item && request.item.translation) {
      chatHistoryBuffer.push({
        id: request.item.id || Date.now() + Math.random().toString(36).slice(2, 6),
        author: request.item.author || 'Anonymous',
        originalText: request.item.originalText || '',
        translation: request.item.translation || '',
        romaji: request.item.romaji || '',
        platform: request.item.platform || 'youtube',
        timestamp: request.item.timestamp || Date.now()
      });
      if (chatHistoryBuffer.length > C.MAX_CHAT_HISTORY) chatHistoryBuffer.shift();
      debounceSaveHistory();
    }
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'getChatHistory') {
    buffersReadyPromise.then(() => sendResponse({ history: chatHistoryBuffer }));
    return true;
  }

  if (request.action === 'clearChatHistory') {
    chatHistoryBuffer = [];
    chrome.storage.local.set({ chatHistory: [] }, () => sendResponse({ success: true }));
    return true;
  }

  if (request.action === 'logSuperChat') {
    if (request.item) {
      superChatBuffer.push({
        id: request.item.id || Date.now() + Math.random().toString(36).slice(2, 6),
        author: request.item.author || 'Viewer',
        amount: request.item.amount || '',
        badge: request.item.badge || '💎',
        avatar: request.item.avatar || '',
        originalText: request.item.originalText || '',
        translation: request.item.translation || '',
        platform: request.item.platform || 'youtube',
        timestamp: request.item.timestamp || Date.now()
      });
      if (superChatBuffer.length > C.MAX_SC_HISTORY) superChatBuffer.shift();
      debounceSaveSuperChat();
    }
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'getSuperChatHistory') {
    buffersReadyPromise.then(() => sendResponse({ superChats: superChatBuffer }));
    return true;
  }

  if (request.action === 'clearSuperChatHistory') {
    superChatBuffer = [];
    chrome.storage.local.set({ superChatHistory: [] }, () => sendResponse({ success: true }));
    return true;
  }

  if (request.action === 'addBookmark') {
    if (request.bookmark) {
      const curSec = typeof request.bookmark.seconds === 'number' ? request.bookmark.seconds : 0;
      const curText = (request.bookmark.originalText || '').trim();
      const curTitle = (request.bookmark.videoTitle || '').trim();
      const curTimeStr = (request.bookmark.timestampStr || '00:00').trim();

      const isDuplicate = bookmarksBuffer.some((b) => {
        const timeDiff = Math.abs((b.seconds || 0) - curSec);
        const textMatch = b.originalText === curText && curText !== '';
        const titleMatch = b.videoTitle === curTitle;
        const recentTime = Date.now() - (b.createdAt || 0) < 3500;
        return (titleMatch && timeDiff <= 2) || (recentTime && (textMatch || b.timestampStr === curTimeStr));
      });

      if (isDuplicate) {
        sendResponse({ success: true, bookmark: bookmarksBuffer[0], duplicate: true });
        return true;
      }

      const newBm = {
        id: request.bookmark.id || 'bm_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        timestampStr: curTimeStr,
        seconds: curSec,
        videoTitle: curTitle || 'Live Stream',
        channel: request.bookmark.channel || 'Streamer',
        originalText: curText,
        translation: request.bookmark.translation || '',
        note: request.bookmark.note || '',
        url: request.bookmark.url || '',
        platform: request.bookmark.platform || 'youtube',
        createdAt: Date.now()
      };
      bookmarksBuffer.unshift(newBm);
      if (bookmarksBuffer.length > 300) bookmarksBuffer.pop();
      chrome.storage.local.set({ streamBookmarks: bookmarksBuffer });
      sendResponse({ success: true, bookmark: newBm });
    } else {
      sendResponse({ success: false });
    }
    return true;
  }

  if (request.action === 'getBookmarks') {
    buffersReadyPromise.then(() => sendResponse({ bookmarks: bookmarksBuffer }));
    return true;
  }

  if (request.action === 'deleteBookmark') {
    bookmarksBuffer = bookmarksBuffer.filter((b) => b.id !== request.id);
    chrome.storage.local.set({ streamBookmarks: bookmarksBuffer }, () => sendResponse({ success: true }));
    return true;
  }

  if (request.action === 'clearBookmarks') {
    bookmarksBuffer = [];
    chrome.storage.local.set({ streamBookmarks: [] }, () => sendResponse({ success: true }));
    return true;
  }

  if (request.action === 'resetFactoryDefaults') {
    chrome.storage.local.clear(() => {
      chrome.storage.local.set(DEFAULT_SETTINGS, () => {
        chatHistoryBuffer = [];
        superChatBuffer = [];
        bookmarksBuffer = [];
        activeStreamsRegistry.clear();
        bgCache.clear();
        glossary.resetDefaults();
        userEnableSharedWatchContext = true;
        userGeminiApiKey = '';
        userGeminiKeyLoaded = true;
        userAiChatContext = false;
        gemini.resetModelDiscovery();
        endpointCooldowns.clear();
        ocrKeyCooldowns.clear();
        sendResponse({ success: true });
      });
    });
    return true;
  }

  if (request.action === 'registerStreamChannel') {
    const tabId = sender.tab?.id || ('stream_' + (request.channel || Date.now()));
    activeStreamsRegistry.set(tabId, {
      id: tabId,
      channel: request.channel || 'Live Streamer',
      videoTitle: request.videoTitle || 'Live Stream',
      platform: request.platform || 'youtube',
      url: request.url || sender.tab?.url || '',
      lastUpdated: Date.now(),
      feed: []
    });
    sendResponse({ success: true, tabId });
    return true;
  }

  if (request.action === 'getMultiStreamChannels') {
    const now = Date.now();
    for (const [id, stream] of activeStreamsRegistry.entries()) {
      if (now - stream.lastUpdated > 15 * 60 * 1000) activeStreamsRegistry.delete(id);
    }
    sendResponse({ streams: Array.from(activeStreamsRegistry.values()) });
    return true;
  }

  if (request.action === 'broadcastCollabMessage') {
    if (request.item) {
      const tabId = sender.tab?.id || 'main';
      const currentStream = activeStreamsRegistry.get(tabId);
      if (currentStream) {
        currentStream.lastUpdated = Date.now();
        currentStream.feed.unshift(request.item);
        if (currentStream.feed.length > 25) currentStream.feed.pop();
      }
    }
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'captureVisibleTab') {
    (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = Array.isArray(tabs) ? tabs[0] : null;
        if (!tab || !tab.id) {
          sendResponse({ dataUrl: null });
          return;
        }
        const dataUrl = await new Promise((resolve) => {
          let settled = false;
          const finish = (val) => {
            if (!settled) {
              settled = true;
              resolve(val || null);
            }
          };
          try {
            const ret = chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 92 }, (captured) => {
              if (chrome.runtime?.lastError) {
                finish(null);
                return;
              }
              finish(captured);
            });
            if (ret && typeof ret.then === 'function') {
              ret.then(finish).catch(() => finish(null));
            }
          } catch {
            finish(null);
          }
        });
        sendResponse({ dataUrl });
      } catch (err) {
        console.warn('[TransChat] captureVisibleTab failed:', err);
        sendResponse({ dataUrl: null });
      }
    })();
    return true;
  }

  if (request.action === 'processSnipOCR') {
    handleSnipOCR(
      request.imageDataUrl,
      request.targetLang || 'en',
      Boolean(request.fastMode),
      request.hintLang || '',
      request.needRomaji !== false
    )
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

// Context Menu Click Handler
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  await ensureInitialized();
  if (info.menuItemId === 'transchat-ocr-thumbnail' && tab && tab.id) {
    const videoId = C.extractVideoIdFromUrl(info.linkUrl) || C.extractVideoIdFromUrl(info.srcUrl) || '';
    chrome.tabs.sendMessage(tab.id, {
      action: 'showThumbnailOcr',
      videoId,
      fallbackUrl: info.srcUrl || ''
    }).catch(() => {});
    return;
  }

  if (info.menuItemId === 'transchat-translate-selection' && info.selectionText) {
    try {
      const settings = await chrome.storage.local.get(['sourceLang', 'targetLang']);
      const sLang = settings.sourceLang || 'auto';
      const tLang = settings.targetLang || 'en';
      const selectionText = info.selectionText.trim();
      const videoId = C.extractVideoIdFromUrl(tab?.url || '');

      if (tab && tab.id) {
        if (chrome.scripting?.executeScript) {
          try {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              files: ['lib/i18n.js', 'content-context.js']
            });
          } catch {}
        }

        chrome.tabs.sendMessage(tab.id, {
          action: 'startContextTranslation',
          selectionText,
          sourceLang: sLang,
          targetLang: tLang,
          videoId
        }).catch((err) => {
          console.warn('[TransChat] Could not send context translation trigger to tab:', err);
        });
      }
    } catch (err) {
      console.error('[TransChat] Context menu translation failed:', err);
    }
  }
});
