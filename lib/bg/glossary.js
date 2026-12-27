// lib/bg/glossary.js - Smart Glossary Engine (Token Protect, Fuzzy Restore, Latin Match & Auto-Learn)
(function (global) {
  'use strict';

  const C = global.TransChatBgConstants || (typeof require === 'function' ? require('./constants.js') : null);

  function dedupeGlossaryObject(glossaryObj) {
    if (!glossaryObj || typeof glossaryObj !== 'object') return { cleaned: {}, changed: false };
    const rawEntries = Object.entries(glossaryObj);
    const byNorm = new Map();
    let changed = false;
    for (const [rawKey, rawVal] of rawEntries) {
      const key = String(rawKey || '').trim().normalize('NFC');
      const val = typeof rawVal === 'string' ? rawVal.trim() : String(rawVal || '').trim();
      const norm = C.normalizeGlossaryKey(key);
      if (!norm || !val) {
        changed = true;
        continue;
      }
      if (key !== rawKey || val !== rawVal) changed = true;
      if (byNorm.has(norm)) {
        changed = true;
        byNorm.delete(norm);
      }
      byNorm.set(norm, [key, val]);
    }
    const cleaned = {};
    for (const [k, v] of byNorm.values()) {
      cleaned[k] = v;
    }
    return { cleaned, changed };
  }

  function getActivePresetEntries(enabledPacks, packMap) {
    const map = packMap || global.TransChatGlossaryPresets?.PACK_MAP || {};
    const merged = {};
    for (const packId of (Array.isArray(enabledPacks) ? enabledPacks : [])) {
      const pack = map[packId];
      if (pack && pack.entries) {
        for (const [k, v] of Object.entries(pack.entries)) {
          merged[k] = v;
        }
      }
    }
    return merged;
  }

  function compileGlossary(opts = {}) {
    const customObj = opts.customGlossary || {};
    const enabledPacks = Array.isArray(opts.enabledPacks) ? opts.enabledPacks : [];
    const enableAutoLearn = opts.enableAutoLearn !== false;
    const autoGlossary = opts.autoGlossary && typeof opts.autoGlossary === 'object' ? opts.autoGlossary : {};
    const autoBlocklist = Array.isArray(opts.autoBlocklist) ? opts.autoBlocklist : [];
    const packMap = opts.packMap;

    const compiledGlossary = [];
    const compiledNonLatinGlossary = [];
    let compiledLatinRegex = null;
    const compiledLatinLookup = new Map();

    const mergedByNorm = new Map();
    const blockSet = new Set(autoBlocklist.map(C.normalizeGlossaryKey));

    // 1. Curated Preset Packs (lowest priority)
    const presetEntries = getActivePresetEntries(enabledPacks, packMap);
    for (const [rawKey, rawVal] of Object.entries(presetEntries)) {
      const key = String(rawKey || '').trim().normalize('NFC');
      const val = String(rawVal || '').trim();
      const norm = C.normalizeGlossaryKey(key);
      if (norm && val) mergedByNorm.set(norm, { key, val });
    }

    // 2. Gemini Auto-Learned Terms (middle priority)
    if (enableAutoLearn) {
      for (const [rawKey, entry] of Object.entries(autoGlossary)) {
        const key = String(rawKey || '').trim().normalize('NFC');
        const val = typeof entry === 'string' ? entry.trim() : String(entry?.meaning || '').trim();
        const norm = C.normalizeGlossaryKey(key);
        if (!norm || !val || blockSet.has(norm)) continue;
        mergedByNorm.set(norm, { key, val });
      }
    }

    // 3. User Manual Custom Glossary (highest priority — always wins)
    if (customObj && typeof customObj === 'object') {
      for (const [rawKey, rawVal] of Object.entries(customObj)) {
        const key = String(rawKey || '').trim().normalize('NFC');
        const val = String(rawVal || '').trim();
        const norm = C.normalizeGlossaryKey(key);
        if (norm && val) mergedByNorm.set(norm, { key, val });
      }
    }

    const latinKeys = [];
    const seenLatinLower = new Set();

    for (const { key, val } of mergedByNorm.values()) {
      const keyClean = key.toLowerCase();
      const keyNorm = C.normalizeForComparison(key);
      if (!keyNorm) continue;
      const isNonLatin = C.countNonLatinChars(key) > 0;

      if (isNonLatin) {
        const extraRegexes = [];
        if (keyNorm === '漂泊者') {
          extraRegexes.push(/\b(drifter|drifters|wanderer|wanderers|vagrant|vagrants)\b/gi);
        }
        compiledNonLatinGlossary.push({
          key,
          keyClean,
          keyNorm,
          val,
          canPreSub: key.length >= 2,
          regex: new RegExp(C.escapeRegex(key), 'gi'),
          extraRegexes
        });
        compiledGlossary.push({ key, keyClean, keyNorm, val, isAsciiWord: false });
      } else {
        compiledGlossary.push({ key, keyClean, keyNorm, val, isAsciiWord: true });
        if (key.length < 2) continue;

        const variants = [key];
        const stripped = C.stripDiacritics(key);
        if (stripped && stripped.toLowerCase() !== keyClean) {
          variants.push(stripped);
        }
        for (const variant of variants) {
          const lower = variant.toLowerCase();
          compiledLatinLookup.set(lower, val);
          if (!seenLatinLower.has(lower)) {
            seenLatinLower.add(lower);
            latinKeys.push(variant);
          }
        }
      }
    }

    compiledNonLatinGlossary.sort((a, b) => b.key.length - a.key.length);
    if (latinKeys.length > 0) {
      latinKeys.sort((a, b) => b.length - a.length);
      const alternation = latinKeys.map(C.escapeRegex).join('|');
      compiledLatinRegex = new RegExp(`(?<![\\p{L}\\p{N}_])(${alternation})(?![\\p{L}\\p{N}_])`, 'giu');
    }

    return {
      compiledGlossary,
      compiledNonLatinGlossary,
      compiledLatinRegex,
      compiledLatinLookup
    };
  }

  function preSubstituteGlossary(text, compiledNonLatinGlossary) {
    if (!text || !Array.isArray(compiledNonLatinGlossary) || compiledNonLatinGlossary.length === 0) {
      return { text, tokens: [] };
    }
    let out = text;
    const tokens = [];
    for (const entry of compiledNonLatinGlossary) {
      if (!entry.canPreSub) continue;
      if (!out.includes(entry.key)) continue;
      const token = `⟦G${tokens.length}⟧`;
      out = out.split(entry.key).join(token);
      tokens.push({ token, val: entry.val });
    }
    return { text: out, tokens };
  }

  function restoreGlossaryTokens(text, tokens) {
    if (!text || !tokens || tokens.length === 0) return text;
    const restored = String(text).replace(/[⟦\[]\s*G\s*(\d+)\s*[⟧\]]/gi, (match, idxStr) => {
      const idx = Number(idxStr);
      if (!Number.isInteger(idx) || idx < 0 || idx >= tokens.length) return match;
      const entry = tokens[idx];
      return entry && entry.val ? ` ${entry.val} ` : match;
    });
    return restored
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([\]\)\}\!\?\.,;:])/g, '$1')
      .replace(/([\[\(\{])\s+/g, '$1')
      .replace(/#\s+(?=[A-Za-z0-9])/g, '#')
      .trim();
  }

  function getRelevantGlossaryHints(text, compiled, maxItems = 15) {
    if (!text || !compiled) return '';
    const { compiledNonLatinGlossary = [], compiledLatinRegex = null, compiledLatinLookup = new Map() } = compiled;
    const hints = [];
    const seen = new Set();

    for (const entry of compiledNonLatinGlossary) {
      if (hints.length >= maxItems) break;
      if (entry.key.length < 2) continue;
      if (text.includes(entry.key) && !seen.has(entry.keyNorm)) {
        seen.add(entry.keyNorm);
        hints.push(`${entry.key}=${entry.val}`);
      }
    }

    if (hints.length < maxItems && compiledLatinRegex) {
      compiledLatinRegex.lastIndex = 0;
      let m;
      while ((m = compiledLatinRegex.exec(text)) !== null && hints.length < maxItems) {
        const matched = m[1];
        const lower = matched.toLowerCase();
        const val = compiledLatinLookup.get(lower) ?? compiledLatinLookup.get(C.stripDiacritics(lower));
        if (val && !seen.has(lower)) {
          seen.add(lower);
          hints.push(`${matched}=${val}`);
        }
      }
      compiledLatinRegex.lastIndex = 0;
    }

    return hints.length > 0 ? `Preferred terminology: ${hints.join(', ')}\n` : '';
  }

  function applyCustomGlossary(text, fullTranslation, romaji, compiled, options = {}) {
    let finalTranslation = fullTranslation || text;
    if (!compiled) return finalTranslation;
    const {
      compiledGlossary = [],
      compiledNonLatinGlossary = [],
      compiledLatinRegex = null,
      compiledLatinLookup = new Map()
    } = compiled;

    if (compiledGlossary.length === 0 && compiledNonLatinGlossary.length === 0 && !compiledLatinRegex) {
      return finalTranslation;
    }

    const fromGemini = Boolean(options && options.fromGemini);
    const romajiNorm = C.normalizeForComparison(romaji);
    const rawNorm = C.normalizeForComparison(text);

    // 1. Exact standalone match
    for (const entry of compiledGlossary) {
      if (rawNorm === entry.keyNorm || (romajiNorm && romajiNorm === entry.keyNorm)) {
        return entry.val;
      }
    }

    // 2. Non-Latin fallback substring & source-triggered replacement (GTX/non-Gemini only)
    if (!fromGemini) {
      for (const entry of compiledNonLatinGlossary) {
        if (finalTranslation.includes(entry.key)) {
          finalTranslation = finalTranslation.replace(entry.regex, entry.val);
        }
        if (entry.extraRegexes && entry.extraRegexes.length > 0 && rawNorm.includes(entry.keyNorm)) {
          for (const re of entry.extraRegexes) {
            finalTranslation = finalTranslation.replace(re, entry.val);
          }
        }
      }
    }

    // 3. Output-side single-pass Unicode-safe Latin replacement
    if (compiledLatinRegex) {
      finalTranslation = finalTranslation.replace(compiledLatinRegex, (match) => {
        const lower = match.toLowerCase();
        return compiledLatinLookup.get(lower) ?? compiledLatinLookup.get(C.stripDiacritics(lower)) ?? match;
      });
    }

    return finalTranslation;
  }

  function checkInstantSlang(text, targetLang, compiledGlossary = []) {
    const clean = String(text || '').trim();
    const cleanLower = clean.toLowerCase();
    const rawNorm = C.normalizeForComparison(clean);

    for (const entry of compiledGlossary) {
      if (cleanLower === entry.keyClean || rawNorm === entry.keyNorm) {
        return entry.val;
      }
    }

    if (/^[wｗWＷ]{1,50}$/.test(clean)) {
      return targetLang === 'id' ? 'wkwkwk (lol)' : 'hahaha (lol)';
    }

    if (/^8{2,30}$/.test(clean)) {
      return targetLang === 'id' ? '👏👏👏 (Tepuk tangan)' : '👏👏👏 (Clapping / Applause)';
    }

    if (/^(lol|lmao|rofl|kusa|kekw)+$/i.test(clean)) {
      return targetLang === 'id' ? 'wkwk (tertawa)' : 'lol (laughing)';
    }

    const targetDict = C.SLANG_DICTIONARY.ja?.[targetLang];
    if (targetDict && targetDict[clean]) {
      return targetDict[clean];
    }

    return null;
  }

  function mergeAutoLearnedTerms(originalText, terms, state = {}) {
    const enableAutoLearn = state.enableAutoLearn !== false;
    if (!enableAutoLearn || !originalText || !Array.isArray(terms) || terms.length === 0) {
      return { updatedAutoGlossary: state.autoGlossary || {}, newlyAddedTerms: [] };
    }

    const blockSet = new Set((Array.isArray(state.autoBlocklist) ? state.autoBlocklist : []).map(C.normalizeGlossaryKey));
    const customSet = new Set(Object.keys(state.customGlossary || {}).map(C.normalizeGlossaryKey));
    const presetSet = new Set(Object.keys(state.presetEntries || {}).map(C.normalizeGlossaryKey));
    const nextAuto = { ...(state.autoGlossary || {}) };
    const existingAutoByNorm = new Map();
    for (const [k, v] of Object.entries(nextAuto)) {
      existingAutoByNorm.set(C.normalizeGlossaryKey(k), { key: k, entry: v });
    }

    const newlyAddedTerms = [];
    const now = state.now || Date.now();

    for (const item of terms.slice(0, 3)) {
      const s = String(item?.s || '').trim().normalize('NFC');
      const t = String(item?.t || '').trim();
      if (!s || !t) continue;
      if (s.length < 2 || s.length > 24) continue;
      if (C.countNonLatinChars(s) < 2) continue;
      if (!originalText.includes(s)) continue;
      if (t.length < 2 || t.length > 40) continue;
      if (t === s || /[\r\n]/.test(t)) continue;
      if (C.GENERIC_AUTO_STOPWORDS.has(t.toLowerCase())) continue;

      const norm = C.normalizeGlossaryKey(s);
      if (!norm || blockSet.has(norm) || customSet.has(norm) || presetSet.has(norm)) continue;

      const existing = existingAutoByNorm.get(norm);
      if (existing) {
        const prevMeaning = typeof existing.entry === 'string' ? existing.entry : existing.entry?.meaning;
        if (prevMeaning === t) continue;
        delete nextAuto[existing.key];
      }

      nextAuto[s] = { meaning: t, addedAt: now };
      existingAutoByNorm.set(norm, { key: s, entry: nextAuto[s] });
      newlyAddedTerms.push(s);
    }

    if (newlyAddedTerms.length === 0) {
      return { updatedAutoGlossary: state.autoGlossary || {}, newlyAddedTerms: [] };
    }

    const entries = Object.entries(nextAuto);
    let cappedAuto = nextAuto;
    if (entries.length > 150) {
      entries.sort((a, b) => (b[1]?.addedAt || 0) - (a[1]?.addedAt || 0));
      cappedAuto = Object.fromEntries(entries.slice(0, 150));
    }

    return { updatedAutoGlossary: cappedAuto, newlyAddedTerms };
  }

  function createGlossaryManager(deps = {}) {
    let customGlossary = { ...(deps.defaultCustomGlossary || C.DEFAULT_SETTINGS.customGlossary) };
    let enabledPacks = [...(deps.defaultEnabledPacks || C.DEFAULT_SETTINGS.enabledGlossaryPacks)];
    let enableAutoLearn = true;
    let autoGlossary = {};
    let autoBlocklist = [];
    let compiled = compileGlossary({
      customGlossary,
      enabledPacks,
      enableAutoLearn,
      autoGlossary,
      autoBlocklist,
      packMap: deps.getPackMap ? deps.getPackMap() : undefined
    });
    let persistTimer = null;

    function rebuild() {
      compiled = compileGlossary({
        customGlossary,
        enabledPacks,
        enableAutoLearn,
        autoGlossary,
        autoBlocklist,
        packMap: deps.getPackMap ? deps.getPackMap() : undefined
      });
      return compiled;
    }

    function scheduleAutoPersist() {
      if (typeof deps.onPersistAutoGlossary !== 'function') return;
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = setTimeout(() => {
        persistTimer = null;
        deps.onPersistAutoGlossary(autoGlossary);
      }, 800);
    }

    function recordAutoLearnedTerms(originalText, terms) {
      const presetEntries = getActivePresetEntries(enabledPacks, deps.getPackMap ? deps.getPackMap() : undefined);
      const { updatedAutoGlossary, newlyAddedTerms } = mergeAutoLearnedTerms(originalText, terms, {
        enableAutoLearn,
        autoGlossary,
        autoBlocklist,
        customGlossary,
        presetEntries
      });
      if (newlyAddedTerms.length === 0) return [];
      autoGlossary = updatedAutoGlossary;
      rebuild();
      if (typeof deps.onTermsAdded === 'function') {
        deps.onTermsAdded(newlyAddedTerms);
      }
      scheduleAutoPersist();
      return newlyAddedTerms;
    }

    return {
      rebuild,
      preSubstitute: (text) => preSubstituteGlossary(text, compiled.compiledNonLatinGlossary),
      restoreTokens: (text, tokens) => restoreGlossaryTokens(text, tokens),
      getHints: (text, maxItems = 15) => getRelevantGlossaryHints(text, compiled, maxItems),
      apply: (text, translation, romaji, options = {}) => applyCustomGlossary(text, translation, romaji, compiled, options),
      checkSlang: (text, targetLang) => checkInstantSlang(text, targetLang, compiled.compiledGlossary),
      recordAutoLearnedTerms,
      isAutoLearnEnabled: () => enableAutoLearn,
      setCustomGlossary(obj) {
        customGlossary = obj && typeof obj === 'object' ? obj : {};
      },
      setEnabledPacks(packs) {
        enabledPacks = Array.isArray(packs) ? packs : [];
      },
      setEnableAutoLearn(flag) {
        enableAutoLearn = flag !== false;
      },
      setAutoGlossary(obj) {
        autoGlossary = obj && typeof obj === 'object' ? obj : {};
      },
      setAutoBlocklist(list) {
        autoBlocklist = Array.isArray(list) ? list : [];
      },
      resetDefaults() {
        customGlossary = { ...C.DEFAULT_SETTINGS.customGlossary };
        enabledPacks = [...C.DEFAULT_SETTINGS.enabledGlossaryPacks];
        enableAutoLearn = true;
        autoGlossary = {};
        autoBlocklist = [];
        rebuild();
      }
    };
  }

  const api = {
    dedupeGlossaryObject,
    getActivePresetEntries,
    compileGlossary,
    preSubstituteGlossary,
    restoreGlossaryTokens,
    getRelevantGlossaryHints,
    applyCustomGlossary,
    checkInstantSlang,
    mergeAutoLearnedTerms,
    createGlossaryManager
  };

  global.TransChatBgGlossary = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
