// lib/bg/gtx.js - Google Translate GTX & MyMemory Client (Single, Batch & Binary Split)
(function (global) {
  'use strict';

  const C = global.TransChatBgConstants || (typeof require === 'function' ? require('./constants.js') : null);

  function parseGoogleGtxResponse(data, fallbackLang) {
    let fullTranslation = '';
    let romaji = '';
    if (data && data[0] && Array.isArray(data[0])) {
      for (const segment of data[0]) {
        if (segment[0]) fullTranslation += segment[0];
      }
      const lastElem = data[0][data[0].length - 1];
      if (lastElem && lastElem[3]) romaji = lastElem[3];
    }
    if (!fullTranslation) throw new Error('Google GTX empty response');
    return { translation: fullTranslation, romaji, detectedLang: data[2] || fallbackLang };
  }

  async function fetchGoogleEndpoint(name, host, text, sourceLang, targetLang, needRomaji = true, deps = {}) {
    const q = encodeURIComponent(text);
    const sl = encodeURIComponent(sourceLang);
    const tl = encodeURIComponent(targetLang);
    const rmParam = needRomaji ? '&dt=rm' : '';
    const url = `https://${host}/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t${rmParam}&q=${q}`;
    const res = await C.fetchWithTimeout(url, { redirect: 'manual' }, deps.timeoutMs || 8000, deps.fetchImpl);
    if (res.type === 'opaqueredirect' || res.status === 0 || res.status === 429) {
      if (typeof deps.markEndpointRateLimited === 'function') {
        deps.markEndpointRateLimited(name);
      }
      throw new Error(`Rate limited by ${name} (${res.status || 'redirect'})`);
    }
    if (!res.ok) throw new Error(`${name} HTTP ${res.status}`);
    const data = await res.json();
    const parsed = parseGoogleGtxResponse(data, sourceLang);
    if (!needRomaji) parsed.romaji = '';
    return parsed;
  }

  async function fetchMyMemory(text, sourceLang, targetLang, deps = {}) {
    const srcLang = (sourceLang === 'auto' || !sourceLang) ? 'ja' : sourceLang;
    const q = encodeURIComponent(text);
    const url = `https://api.mymemory.translated.net/get?q=${q}&langpair=${encodeURIComponent(srcLang + '|' + targetLang)}`;
    const res = await C.fetchWithTimeout(url, {}, deps.timeoutMs || 8000, deps.fetchImpl);
    if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
    const data = await res.json();
    if (data.responseStatus !== 200) throw new Error('MyMemory: ' + data.responseMessage);
    const translation = data.responseData?.translatedText || '';
    if (!translation || translation.toUpperCase() === text.toUpperCase()) {
      throw new Error('MyMemory returned unchanged text');
    }
    return { translation, romaji: '', detectedLang: srcLang };
  }

  function createGtxClient(deps = {}) {
    const queueRequest = deps.queueRequest || ((fn) => fn());
    const isEndpointCoolingDown = deps.isEndpointCoolingDown || (() => false);
    const markEndpointRateLimited = deps.markEndpointRateLimited || (() => {});
    const setEngineHealth = deps.setEngineHealth || (() => {});
    const preSubstitute = deps.preSubstitute || ((t) => ({ text: t, tokens: [] }));
    const restoreTokens = deps.restoreTokens || ((t) => t);
    const finalizeTranslation = deps.finalizeTranslation || ((text, sl, tl, raw) => ({
      success: true,
      translation: raw.translation,
      romaji: raw.romaji || '',
      detectedLang: raw.detectedLang || sl,
      engine: 'gtx',
      originalText: text
    }));
    const fetchImpl = deps.fetchImpl || null;

    async function fetchBatchGoogle(joinedText, sourceLang, targetLang, needRomaji = true) {
      return queueRequest(async () => {
        let lastError = null;
        for (const ep of C.GOOGLE_ENDPOINTS) {
          if (isEndpointCoolingDown(ep.name)) continue;
          try {
            const res = await fetchGoogleEndpoint(ep.name, ep.host, joinedText, sourceLang, targetLang, needRomaji, {
              markEndpointRateLimited,
              fetchImpl
            });
            setEngineHealth(ep.name === 'googleapis' ? 'online' : 'fallback', ep.name);
            return res;
          } catch (err) {
            console.warn(`[TransChat] Batch ${ep.name} failed, trying next:`, err.message);
            lastError = err;
          }
        }
        throw new Error(`Batch Google failed: ${lastError?.message}`);
      });
    }

    async function runGoogleBatchWithBinarySplit(items, sourceLang, targetLang, needRomaji = true) {
      const fixedLang = sourceLang !== 'auto' ? sourceLang.split('-')[0] : '';
      if (items.length === 1) {
        const item = items[0];
        let lastError = null;
        for (const ep of C.GOOGLE_ENDPOINTS) {
          if (isEndpointCoolingDown(ep.name)) continue;
          try {
            const sub = preSubstitute(item.text);
            const raw = await queueRequest(() =>
              fetchGoogleEndpoint(ep.name, ep.host, sub.text, sourceLang, targetLang, needRomaji, {
                markEndpointRateLimited,
                fetchImpl
              })
            );
            if (sub.tokens.length > 0) {
              raw.translation = restoreTokens(raw.translation, sub.tokens);
            }
            if (fixedLang) raw.detectedLang = fixedLang;
            setEngineHealth(ep.name === 'googleapis' ? 'online' : 'fallback', ep.name);
            item.resolve(finalizeTranslation(item.text, sourceLang, targetLang, raw));
            return;
          } catch (err) {
            lastError = err;
          }
        }
        item.reject(lastError || new Error('Google GTX single failed'));
        return;
      }

      const hasCollision = items.some((i) => i.text.includes('⟦TC_B⟧'));
      const sep = hasCollision ? C.BATCH_DELIMITER_ALT : C.BATCH_DELIMITER;
      const splitRegex = hasCollision ? /\s*⟨TC_S⟩\s*/ : /\s*⟦TC_B⟧\s*/;
      const subs = items.map((i) => preSubstitute(i.text));
      const joined = subs.map((s) => s.text).join(sep);

      try {
        const raw = await fetchBatchGoogle(joined, sourceLang, targetLang, needRomaji);
        const parts = raw.translation.split(splitRegex);
        if (parts.length !== items.length) {
          const mid = Math.ceil(items.length / 2);
          await runGoogleBatchWithBinarySplit(items.slice(0, mid), sourceLang, targetLang, needRomaji);
          await runGoogleBatchWithBinarySplit(items.slice(mid), sourceLang, targetLang, needRomaji);
          return;
        }
        const romajiParts = (needRomaji && raw.romaji) ? raw.romaji.split(splitRegex) : [];
        items.forEach((item, idx) => {
          const romaji = (needRomaji && romajiParts.length === items.length) ? romajiParts[idx].trim() : '';
          const rawPart = parts[idx].trim();
          const restored = subs[idx].tokens.length > 0 ? restoreTokens(rawPart, subs[idx].tokens) : rawPart;
          item.resolve(finalizeTranslation(item.text, sourceLang, targetLang, {
            translation: restored,
            romaji,
            detectedLang: fixedLang || raw.detectedLang
          }));
        });
      } catch (err) {
        if (C.isRateOrNetworkError(err)) {
          items.forEach((item) => item.reject(err));
          return;
        }
        items.forEach((item) => item.reject(err));
      }
    }

    async function fetchSingle(text, sourceLang, targetLang, options = {}) {
      const needRomaji = options.needRomaji !== false;
      let lastError = null;
      for (const ep of C.GOOGLE_ENDPOINTS) {
        if (isEndpointCoolingDown(ep.name)) continue;
        try {
          const sub = preSubstitute(text);
          const rawResult = await fetchGoogleEndpoint(ep.name, ep.host, sub.text, sourceLang, targetLang, needRomaji, {
            markEndpointRateLimited,
            fetchImpl
          });
          if (sub.tokens.length > 0) {
            rawResult.translation = restoreTokens(rawResult.translation, sub.tokens);
          }
          if (!needRomaji) rawResult.romaji = '';
          if (sourceLang !== 'auto') rawResult.detectedLang = sourceLang.split('-')[0];
          setEngineHealth(ep.name === 'googleapis' ? 'online' : 'fallback', ep.name);
          return rawResult;
        } catch (err) {
          console.warn(`[TransChat] ${ep.name} failed, trying next:`, err.message);
          lastError = err;
        }
      }
      throw lastError || new Error('Google GTX endpoints failed');
    }

    async function fetchRomajiFallback(text) {
      if (!text || !/[^\u0000-\u024F]/.test(text)) return '';
      for (const ep of C.GOOGLE_ENDPOINTS) {
        if (isEndpointCoolingDown(ep.name)) continue;
        try {
          const q = encodeURIComponent(text);
          const url = `https://${ep.host}/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&dt=rm&q=${q}`;
          const res = await C.fetchWithTimeout(url, { redirect: 'manual' }, 2500, fetchImpl);
          if (!res.ok) continue;
          const data = await res.json();
          const parsed = parseGoogleGtxResponse(data, 'auto');
          const r = (parsed.romaji || '').trim();
          return r && r.toLowerCase() !== text.trim().toLowerCase() ? r : '';
        } catch {
          return '';
        }
      }
      return '';
    }

    return {
      fetchSingle,
      fetchBatchGoogle,
      runGoogleBatchWithBinarySplit,
      fetchMyMemory: (text, sl, tl) => fetchMyMemory(text, sl, tl, { fetchImpl }),
      fetchRomajiFallback
    };
  }

  const api = {
    parseGoogleGtxResponse,
    fetchGoogleEndpoint,
    fetchMyMemory,
    createGtxClient
  };

  global.TransChatBgGtx = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
