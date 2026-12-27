// lib/core.js - TransChat Shared Core Utilities
(function (global) {
  'use strict';

  const contextInvalidatedCallbacks = new Set();
  let contextInvalidatedNotified = false;

  function notifyContextInvalidated() {
    if (contextInvalidatedNotified) return;
    contextInvalidatedNotified = true;
    for (const cb of contextInvalidatedCallbacks) {
      try { cb(); } catch {}
    }
    contextInvalidatedCallbacks.clear();
  }

  function onContextInvalidated(cb) {
    if (typeof cb !== 'function') return () => {};
    if (contextInvalidatedNotified || !isExtensionValid()) {
      try { cb(); } catch {}
      return () => {};
    }
    contextInvalidatedCallbacks.add(cb);
    return () => contextInvalidatedCallbacks.delete(cb);
  }

  function isExtensionValid() {
    try {
      const ok = typeof chrome !== 'undefined' && Boolean(chrome && chrome.runtime && chrome.runtime.id);
      if (!ok) notifyContextInvalidated();
      return ok;
    } catch (e) {
      notifyContextInvalidated();
      return false;
    }
  }

  function safeSendMessage(payload, timeoutMs = 20000) {
    if (!isExtensionValid()) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(val);
      };
      const timer = timeoutMs > 0
        ? setTimeout(() => done({ success: false, errorCode: 'TIMEOUT', error: 'Request timed out.' }), timeoutMs)
        : null;
      try {
        const p = chrome.runtime.sendMessage(payload);
        if (p && typeof p.then === 'function') {
          p.then((res) => done(res)).catch((err) => {
            const msg = String(err?.message || err || '');
            if (/Extension context invalidated|receiving end does not exist/i.test(msg)) {
              if (/Extension context invalidated/i.test(msg)) notifyContextInvalidated();
            }
            done(null);
          });
        } else {
          done(null);
        }
      } catch (e) {
        const msg = String(e?.message || e || '');
        if (/Extension context invalidated/i.test(msg)) notifyContextInvalidated();
        done(null);
      }
    });
  }

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatTime(seconds) {
    const s = Math.floor(seconds || 0);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function showToast(message, id = 'transchat-toast-pin') {
    const existing = document.getElementById(id);
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = id;
    toast.className = 'transchat-toast-pin';
    toast.textContent = message;
    if (document.body) {
      document.body.appendChild(toast);
    }

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 400);
    }, 2800);
  }

  const QUICK_LANGUAGES = [
    { code: 'ja', flag: '🇯🇵', name: 'Japanese (日本語)' },
    { code: 'en', flag: '🇺🇸', name: 'English' },
    { code: 'id', flag: '🇮🇩', name: 'Indonesian (Bahasa Indonesia)' },
    { code: 'ko', flag: '🇰🇷', name: 'Korean (한국어)' },
    { code: 'zh-CN', flag: '🇨🇳', name: 'Chinese Simp (简体中文)' },
    { code: 'zh-TW', flag: '🇹🇼', name: 'Chinese Trad (繁體中文)' },
    { code: 'es', flag: '🇪🇸', name: 'Spanish (Español)' },
    { code: 'fr', flag: '🇫🇷', name: 'French (Français)' },
    { code: 'de', flag: '🇩🇪', name: 'German (Deutsch)' },
    { code: 'ru', flag: '🇷🇺', name: 'Russian (Русский)' },
    { code: 'pt', flag: '🇧🇷', name: 'Portuguese (Português)' },
    { code: 'it', flag: '🇮🇹', name: 'Italian (Italiano)' },
    { code: 'ar', flag: '🇸🇦', name: 'Arabic (العربية)' },
    { code: 'th', flag: '🇹🇭', name: 'Thai (ไทย)' },
    { code: 'vi', flag: '🇻🇳', name: 'Vietnamese (Tiếng Việt)' },
    { code: 'ms', flag: '🇲🇾', name: 'Malay (Bahasa Melayu)' },
    { code: 'tl', flag: '🇵🇭', name: 'Tagalog (Filipino)' },
    { code: 'hi', flag: '🇮🇳', name: 'Hindi (हिन्दी)' },
    { code: 'tr', flag: '🇹🇷', name: 'Turkish (Türkçe)' },
    { code: 'pl', flag: '🇵🇱', name: 'Polish (Polski)' },
    { code: 'nl', flag: '🇳🇱', name: 'Dutch (Nederlands)' },
    { code: 'sv', flag: '🇸🇪', name: 'Swedish (Svenska)' },
    { code: 'uk', flag: '🇺🇦', name: 'Ukrainian (Українська)' }
  ];

  function parseSlashCommand(text) {
    const match = String(text || '').match(/^\/([a-zA-Z\-]{2,5})\s+([\s\S]+)$/);
    if (!match) return null;

    const rawCode = match[1].toLowerCase();
    const cleanText = match[2].trim();
    const aliasMap = { zh: 'zh-CN', jp: 'ja', kr: 'ko', in: 'id', indo: 'id' };
    const targetCode = aliasMap[rawCode] || rawCode;
    const isValid = QUICK_LANGUAGES.some((l) => l.code.toLowerCase() === targetCode.toLowerCase());
    return isValid && cleanText ? { targetLang: targetCode, text: cleanText } : null;
  }

  global.TransChatCore = {
    isExtensionValid,
    onContextInvalidated,
    safeSendMessage,
    escapeHTML,
    formatTime,
    showToast,
    QUICK_LANGUAGES,
    parseSlashCommand
  };
})(window);
