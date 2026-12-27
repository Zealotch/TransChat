// content-chat.js - TransChat v2.3.2 Live Chat Engine, Complete Overlay Polish & Quick Features
(function () {
  'use strict';

  console.log('[TransChat] Live Chat Content Script loaded.');

  const {
    isExtensionValid,
    safeSendMessage,
    formatTime,
    QUICK_LANGUAGES,
    showToast,
    parseSlashCommand
  } = window.TransChatCore;

  // Inline Lucide monochrome SVG library (Pure DOM createElementNS, zero OS emojis / flags)
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SVG_SHAPES = {
    filter: [{ tag: 'polygon', points: '22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3' }],
    more: [
      { tag: 'circle', cx: '12', cy: '12', r: '1.5' },
      { tag: 'circle', cx: '19', cy: '12', r: '1.5' },
      { tag: 'circle', cx: '5', cy: '12', r: '1.5' }
    ],
    gem: [
      { tag: 'path', d: 'M6 3h12l4 6-10 13L2 9z' },
      { tag: 'path', d: 'M11 3 8 9l4 13 4-13-3-6' },
      { tag: 'path', d: 'M2 9h20' }
    ],
    pin: [
      { tag: 'path', d: 'M12 17v5' },
      { tag: 'path', d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' }
    ],
    x: [
      { tag: 'line', x1: '18', y1: '6', x2: '6', y2: '18' },
      { tag: 'line', x1: '6', y1: '6', x2: '18', y2: '18' }
    ],
    msg: [{ tag: 'path', d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' }],
    chevronDown: [{ tag: 'polyline', points: '6 9 12 15 18 9' }],
    arrowRight: [
      { tag: 'line', x1: '5', y1: '12', x2: '19', y2: '12' },
      { tag: 'polyline', points: '12 5 19 12 12 19' }
    ],
    star: [{ tag: 'polygon', points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }],
    copy: [
      { tag: 'rect', x: '9', y: '9', width: '13', height: '13', rx: '2' },
      { tag: 'path', d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }
    ],
    check: [{ tag: 'polyline', points: '20 6 9 17 4 12' }],
    search: [
      { tag: 'circle', cx: '11', cy: '11', r: '8' },
      { tag: 'line', x1: '21', y1: '21', x2: '16.65', y2: '16.65' }
    ],
    plus: [
      { tag: 'line', x1: '12', y1: '5', x2: '12', y2: '19' },
      { tag: 'line', x1: '5', y1: '12', x2: '19', y2: '12' }
    ],
    trash: [
      { tag: 'polyline', points: '3 6 5 6 21 6' },
      { tag: 'path', d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }
    ],
    play: [{ tag: 'polygon', points: '6 4 20 12 6 20 6 4' }],
    link: [
      { tag: 'path', d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' },
      { tag: 'path', d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }
    ],
    crown: [{ tag: 'path', d: 'm2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14' }],
    shield: [{ tag: 'path', d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }],
    user: [
      { tag: 'path', d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' },
      { tag: 'circle', cx: '12', cy: '7', r: '4' }
    ],
    languages: [
      { tag: 'path', d: 'm5 8 6 6' },
      { tag: 'path', d: 'm4 14 6-6 2-3' },
      { tag: 'path', d: 'M2 5h12' },
      { tag: 'path', d: 'M7 2h1' },
      { tag: 'path', d: 'm22 22-5-10-5 10' },
      { tag: 'path', d: 'M14 18h6' }
    ],
    compact: [
      { tag: 'line', x1: '3', y1: '6', x2: '21', y2: '6' },
      { tag: 'line', x1: '3', y1: '12', x2: '15', y2: '12' },
      { tag: 'line', x1: '3', y1: '18', x2: '18', y2: '18' }
    ],
    eyeOff: [
      { tag: 'path', d: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94' },
      { tag: 'path', d: 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19' },
      { tag: 'line', x1: '1', y1: '1', x2: '23', y2: '23' }
    ]
  };

  function createSvgEl(name, size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const def of SVG_SHAPES[name] || []) {
      const { tag, ...attrs } = def;
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.appendChild(el);
    }
    return svg;
  }

  function safeStorageSet(obj) {
    if (!isExtensionValid()) return;
    try { chrome.storage.local.set(obj); } catch (e) {}
  }

  let settings = {
    targetLang: 'en',
    sourceLang: 'auto',
    uiLanguage: 'auto',
    enableLiveChat: true,
    bilingualDisplay: true,
    hideEmojiSpam: false,
    chatCompactMode: false,
    displayContent: 'both',
    romajiMode: 'ja', // 'off' | 'ja' | 'all'
    fontSize: '13',
    textColor: '#38bdf8',
    enableBotFilter: true,
    enableVipHighlight: true,
    enableLangFilter: true,
    enableSuperChatDrawer: true,
    enableSnipOCR: true,
    reverseTargetLang: 'ja',
    enableQuickMacros: true,
    customMacros: [],
    enableAutoPauseScroll: false,
    enableMentionHighlight: false,
    mentionKeywords: ''
  };
  let quickBarGlobalListenersBound = false;

  function t(key, params = null) {
    const i18n = window.TransChatI18n;
    if (i18n && typeof i18n.t === 'function') {
      return i18n.t(key, settings.uiLanguage || 'auto', params);
    }
    return key;
  }

  // Batched chat history IPC buffer (flush every 5s or 20 items)
  const HISTORY_FLUSH_MS = 5000;
  const HISTORY_FLUSH_SIZE = 20;
  let chatHistoryPending = [];
  let chatHistoryFlushTimer = null;

  function queueChatHistoryItem(item) {
    chatHistoryPending.push(item);
    if (chatHistoryPending.length >= HISTORY_FLUSH_SIZE) {
      flushChatHistoryBatch();
    } else if (!chatHistoryFlushTimer) {
      chatHistoryFlushTimer = setTimeout(flushChatHistoryBatch, HISTORY_FLUSH_MS);
    }
  }

  function flushChatHistoryBatch() {
    if (chatHistoryFlushTimer) {
      clearTimeout(chatHistoryFlushTimer);
      chatHistoryFlushTimer = null;
    }
    if (chatHistoryPending.length === 0) return;
    const items = chatHistoryPending;
    chatHistoryPending = [];
    safeSendMessage({ action: 'logChatHistoryBatch', items });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushChatHistoryBatch();
  });

  // State management
  let activeLangFilter = 'all';
  let activeScTab = 'superchat'; // 'superchat' | 'member'
  let superChatItems = [];
  let memberChatItems = [];
  const MAX_SUPERCHAT_ITEMS = 100;
  const MAX_MEMBER_ITEMS = 60;
  let lastTranslatedQuote = null;
  let activeSCDrawer = null;
  let isFilterBarVisible = false;
  let parentStreamContext = { channelName: '', videoId: '', videoTitle: '', url: '' };

  function needsRomajiForText(text) {
    if (settings.displayContent === 'trans_only') return false;
    const mode = settings.romajiMode || 'ja';
    if (mode === 'off') return false;
    if (mode === 'all') return true;
    return /[\u3040-\u30FF\u4E00-\u9FFF]/.test(text);
  }

  // Load and apply settings
  chrome.storage.local.get(
    [
      'targetLang',
      'sourceLang',
      'uiLanguage',
      'enableLiveChat',
      'bilingualDisplay',
      'hideEmojiSpam',
      'chatCompactMode',
      'displayContent',
      'romajiMode',
      'fontSize',
      'textColor',
      'enableBotFilter',
      'enableVipHighlight',
      'enableLangFilter',
      'enableSuperChatDrawer',
      'enableSnipOCR',
      'reverseTargetLang',
      'enableQuickMacros',
      'customMacros',
      'enableAutoPauseScroll',
      'enableMentionHighlight',
      'mentionKeywords'
    ],
    (data) => {
      const migratedRomaji = data.romajiMode !== undefined
        ? data.romajiMode
        : (data.displayContent === 'trans_only' ? 'off' : 'ja');
      settings = { ...settings, ...data, romajiMode: migratedRomaji };
      applyThemeStyles();
      initLiveChatEngine();
      injectQuickBar();
      injectFilterTabs();
      injectReverseChatButton();
      initHoverScrollPause();
      initPopoverListeners();
      loadStreamBookmarks();
    }
  );

  // Listen for real-time setting updates from popup or other views
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      let shouldReapplyTheme = false;
      let shouldRecheckDisplay = false;
      let shouldRetranslate = false;
      let shouldRefreshI18n = false;

      for (const [key, { newValue }] of Object.entries(changes)) {
        if (settings[key] !== undefined) {
          settings[key] = newValue;
        }
        if (key === 'fontSize' || key === 'textColor') {
          shouldReapplyTheme = true;
        }
        if (
          key === 'bilingualDisplay' ||
          key === 'enableLiveChat' ||
          key === 'displayContent' ||
          key === 'hideEmojiSpam' ||
          key === 'chatCompactMode'
        ) {
          shouldRecheckDisplay = true;
        }
        if (key === 'targetLang' || key === 'sourceLang' || key === 'romajiMode') {
          shouldRetranslate = true;
        }
        if (key === 'uiLanguage') {
          shouldRefreshI18n = true;
        }
        if (key === 'reverseTargetLang') {
          updateReverseButtonLabel();
        }
        if (key === 'enableQuickMacros') {
          updateMacroButtonVisibility();
        }
        if (key === 'enableAutoPauseScroll' && newValue === true) {
          initHoverScrollPause();
        }
        if (key === 'customMacros' && activeMacroPalette) {
          const badgeCountEl = activeMacroPalette.querySelector('.macro-badge-count');
          if (badgeCountEl) badgeCountEl.textContent = String(Array.isArray(newValue) ? newValue.length : 0);
        }
        if (key === 'streamBookmarks') {
          streamBookmarksList = Array.isArray(newValue) ? newValue : [];
          updatePinBadge();
          if (activePinDrawer) renderPinDrawerBody();
        }
      }

      if (shouldReapplyTheme) applyThemeStyles();
      if (shouldRecheckDisplay) {
        updateDisplayState();
        if (settings.hideEmojiSpam) tagEmojiOnlyMessages();
      }
      if (shouldRetranslate) retranslateVisibleMessages();
      updateQuickBarUI();
      if (shouldRefreshI18n) refreshLiveChatI18n();
    }
  });

  function applyThemeStyles() {
    const raw = String(settings.textColor || '').trim();
    const accent = /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#38bdf8';
    const r = parseInt(accent.slice(1, 3), 16);
    const g = parseInt(accent.slice(3, 5), 16);
    const b = parseInt(accent.slice(5, 7), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    document.documentElement.style.setProperty('--transchat-font-size', `${settings.fontSize || 13}px`);
    document.documentElement.style.setProperty('--tc-accent', accent);
    document.documentElement.style.setProperty('--tc-switch-thumb-active', lum > 0.68 ? '#0e1015' : '#ffffff');
    document.documentElement.style.setProperty('--transchat-accent', accent);
    document.documentElement.style.setProperty('--transchat-color', accent);
    updateDisplayState();
  }

  function updateDisplayState() {
    const mode = settings.displayContent || 'both';
    const hideEmoji = Boolean(settings.hideEmojiSpam);
    const compact = Boolean(settings.chatCompactMode);
    const isBilingual = settings.bilingualDisplay !== false;

    document.documentElement.setAttribute('data-transchat-mode', mode);
    document.documentElement.setAttribute('data-tc-hide-emoji', hideEmoji ? 'true' : 'false');
    document.documentElement.setAttribute('data-tc-compact', compact ? 'true' : 'false');

    if (document.body) {
      document.body.setAttribute('data-transchat-mode', mode);
      document.body.setAttribute('data-tc-hide-emoji', hideEmoji ? 'true' : 'false');
      document.body.setAttribute('data-tc-compact', compact ? 'true' : 'false');
      document.body.classList.toggle('transchat-hide-original', !isBilingual);
    }

    const peekTip = !isBilingual ? t('chatPeekTip') : '';
    document.querySelectorAll('.transchat-live-box').forEach((box) => {
      box.style.display = settings.enableLiveChat ? 'block' : 'none';
      if (box.closest('yt-live-chat-text-message-renderer.tc-has-translation')) {
        if (peekTip) box.title = peekTip;
        else box.removeAttribute('title');
      }
    });

    // Sync Tools popover switch rows if rendered
    const biRow = document.getElementById('transchatBtnBilingualSwitch');
    if (biRow) biRow.setAttribute('aria-pressed', String(isBilingual));
    const cmpRow = document.getElementById('transchatBtnCompactSwitch');
    if (cmpRow) cmpRow.setAttribute('aria-pressed', String(compact));

    // Sync No Emoji chip in Filter Bar
    const noEmojiBtn = document.getElementById('transchatFilterNoEmoji');
    if (noEmojiBtn) {
      noEmojiBtn.classList.toggle('active', hideEmoji);
      noEmojiBtn.setAttribute('aria-pressed', String(hideEmoji));
    }
  }

  function refreshLiveChatI18n() {
    // 1. Toolbar tooltips
    const btnToggle = document.getElementById('transchatBtnToggle');
    if (btnToggle) btnToggle.title = t('chatToggleTip');
    const btnSwap = document.getElementById('transchatBtnSwap');
    if (btnSwap) btnSwap.title = t('chatTargetLangTip');
    const btnFilter = document.getElementById('transchatBtnFilterToggle');
    if (btnFilter) btnFilter.title = t('chatFilterTip');
    const btnTools = document.getElementById('transchatBtnToolsMenu');
    if (btnTools) btnTools.title = t('chatToolsTip');

    // 2. Tools popover labels
    const scLabel = document.getElementById('tcToolLabelSC');
    if (scLabel) scLabel.textContent = t('chatToolSuperChats');
    const memLabel = document.getElementById('tcToolLabelMembers');
    if (memLabel) memLabel.textContent = t('toolsMembers');
    const pinLabel = document.getElementById('tcToolLabelPins');
    if (pinLabel) pinLabel.textContent = t('chatToolStreamPins');
    const biLabel = document.getElementById('tcToolLabelBilingual');
    if (biLabel) biLabel.textContent = t('chatToolBilingual');
    const cmpLabel = document.getElementById('tcToolLabelCompact');
    if (cmpLabel) cmpLabel.textContent = t('chatToolCompact');

    // 3. Filter bar labels
    const filterTitle = document.querySelector('#transchat-filterbar-container .filterbar-title');
    if (filterTitle) filterTitle.textContent = t('chatFilterLabel');
    const allPill = document.querySelector('#transchat-filterbar-container .transchat-filter-pill[data-filter="all"]');
    if (allPill) allPill.textContent = t('chatFilterAll');
    const vipPill = document.querySelector('#transchat-filterbar-container .transchat-filter-pill[data-filter="vip"]');
    if (vipPill) vipPill.textContent = t('chatFilterVipSc');
    const noEmojiBtn = document.getElementById('transchatFilterNoEmoji');
    if (noEmojiBtn) {
      noEmojiBtn.title = t('chatFilterNoEmojiTip');
      const sp = noEmojiBtn.querySelector('.tc-no-emoji-label');
      if (sp) sp.textContent = t('chatFilterNoEmoji');
    }
    const filterClose = document.querySelector('#transchat-filterbar-container .transchat-filterbar-close-btn');
    if (filterClose) filterClose.title = t('chatFilterCloseTip');

    // 4. Reverse button & macro tooltip
    updateReverseButtonLabel();
    const macroBtn = document.getElementById('transchat-btn-macro-palette');
    if (macroBtn) macroBtn.title = t('chatQuickMacrosTip');

    // 5. Peek tooltips on bubbles
    updateDisplayState();

    // 6. Open overlays refresh live without reload
    if (activeChatPicker && lastPickerContext) {
      openChatLanguagePicker(lastPickerContext.anchorBtn, lastPickerContext.onSelected, lastPickerContext.options);
    }
    if (activePinDrawer) {
      updatePinDrawerChromeText();
      renderPinDrawerBody();
    }
    if (activeSCDrawer) {
      updateSuperChatDrawerChromeText();
      renderSuperChatDrawerBody();
    }
  }

  function retranslateVisibleMessages() {
    const visibleItems = document.querySelectorAll(
      'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer, yt-live-chat-membership-item-renderer'
    );
    visibleItems.forEach((item) => {
      delete item.dataset.transchatState;
      delete item.dataset.transchatRetries;
      item.classList.remove('tc-has-translation', 'tc-peek-original');
      const existingBox = item.querySelector('.transchat-live-box');
      if (existingBox) existingBox.remove();
    });
    scanUnprocessedMessages();
  }

  /**
   * In-Chat Quick Bar Component (Slim 4-Control Dark Toolbar — DO NOT add 5th button)
   */
  function injectQuickBar() {
    if (document.getElementById('transchat-quickbar-container')) return;

    const targetHeader =
      document.querySelector('yt-live-chat-header-renderer') ||
      document.querySelector('#header') ||
      document.querySelector('#primary-content');

    if (!targetHeader) {
      setTimeout(injectQuickBar, 1000);
      return;
    }

    const bar = document.createElement('div');
    bar.id = 'transchat-quickbar-container';
    bar.className = 'transchat-quickbar';

    const controls = document.createElement('div');
    controls.className = 'transchat-quickbar-controls';

    const btnToggle = document.createElement('button');
    btnToggle.type = 'button';
    btnToggle.className = `transchat-quick-btn transchat-quick-power ${settings.enableLiveChat ? 'active' : 'off'}`;
    btnToggle.id = 'transchatBtnToggle';
    btnToggle.title = t('chatToggleTip');
    const dotSpan = document.createElement('span');
    dotSpan.className = 'tc-status-dot';
    const toggleIconSpan = document.createElement('span');
    toggleIconSpan.id = 'transchatToggleIcon';
    toggleIconSpan.textContent = settings.enableLiveChat ? 'ON' : 'OFF';
    btnToggle.append(dotSpan, toggleIconSpan);

    const btnSwap = document.createElement('button');
    btnSwap.type = 'button';
    btnSwap.className = 'transchat-quick-btn transchat-quick-swap';
    btnSwap.id = 'transchatBtnSwap';
    btnSwap.title = t('chatTargetLangTip');
    const langLabelSpan = document.createElement('span');
    langLabelSpan.id = 'transchatLangLabel';
    langLabelSpan.textContent = settings.targetLang.toUpperCase();
    btnSwap.appendChild(langLabelSpan);

    const btnFilter = document.createElement('button');
    btnFilter.type = 'button';
    btnFilter.className = `transchat-quick-btn transchat-quick-icon-btn transchat-quick-filter ${isFilterBarVisible ? 'active' : ''}`;
    btnFilter.id = 'transchatBtnFilterToggle';
    btnFilter.title = t('chatFilterTip');
    btnFilter.appendChild(createSvgEl('filter', 13));

    const btnToolsMenu = document.createElement('button');
    btnToolsMenu.type = 'button';
    btnToolsMenu.className = 'transchat-quick-btn transchat-quick-icon-btn transchat-quick-tools';
    btnToolsMenu.id = 'transchatBtnToolsMenu';
    btnToolsMenu.title = t('chatToolsTip');
    btnToolsMenu.appendChild(createSvgEl('more', 15));

    controls.append(btnToggle, btnSwap, btnFilter, btnToolsMenu);
    bar.appendChild(controls);

    targetHeader.insertAdjacentElement('afterend', bar);

    const oldPopover = document.getElementById('transchat-tools-popover');
    if (oldPopover) oldPopover.remove();

    const isBilingual = settings.bilingualDisplay !== false;
    const isCompact = Boolean(settings.chatCompactMode);

    const toolsPopover = document.createElement('div');
    toolsPopover.id = 'transchat-tools-popover';
    toolsPopover.className = 'transchat-tools-popover';
    toolsPopover.style.display = 'none';

    const makeToolRowBtn = (id, cls, iconName, labelId, labelText, badgeId, badgeCls, count) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.id = id;
      const lbl = document.createElement('span');
      lbl.id = labelId;
      lbl.textContent = labelText;
      const badge = document.createElement('span');
      badge.id = badgeId;
      badge.className = badgeCls;
      badge.textContent = String(count);
      b.append(createSvgEl(iconName, 14), lbl, badge);
      return b;
    };

    const makeToolSwitchRow = (id, iconName, labelId, labelText, pressed) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tc-tools-switch-row';
      b.id = id;
      b.setAttribute('aria-pressed', String(pressed));
      const left = document.createElement('span');
      left.className = 'tc-tools-row-left';
      const lbl = document.createElement('span');
      lbl.id = labelId;
      lbl.textContent = labelText;
      left.append(createSvgEl(iconName, 14), lbl);
      const sw = document.createElement('span');
      sw.className = 'tc-mini-switch';
      sw.setAttribute('aria-hidden', 'true');
      const th = document.createElement('span');
      th.className = 'tc-mini-thumb';
      sw.appendChild(th);
      b.append(left, sw);
      return b;
    };

    const btnSC = makeToolRowBtn(
      'transchatBtnSCDrawer',
      `transchat-quick-btn transchat-quick-sc${superChatItems.length > 0 ? ' has-items' : ''}`,
      'gem',
      'tcToolLabelSC',
      t('chatToolSuperChats'),
      'transchatSCCount',
      `sc-badge-count badge-sc${superChatItems.length > 0 ? ' has-items' : ''}`,
      superChatItems.length
    );
    const btnMembers = makeToolRowBtn(
      'transchatBtnMembersDrawer',
      `transchat-quick-btn transchat-quick-members${memberChatItems.length > 0 ? ' has-items' : ''}`,
      'star',
      'tcToolLabelMembers',
      t('toolsMembers'),
      'transchatMemberCount',
      `sc-badge-count badge-member${memberChatItems.length > 0 ? ' has-items' : ''}`,
      memberChatItems.length
    );
    const btnPin = makeToolRowBtn(
      'transchatBtnPinDrawer',
      'transchat-quick-btn transchat-quick-pin',
      'pin',
      'tcToolLabelPins',
      t('chatToolStreamPins'),
      'transchatPinCount',
      'sc-badge-count',
      streamBookmarksList.length
    );
    const dividerEl = document.createElement('div');
    dividerEl.className = 'tc-tools-divider';
    const btnBi = makeToolSwitchRow('transchatBtnBilingualSwitch', 'languages', 'tcToolLabelBilingual', t('chatToolBilingual'), isBilingual);
    const btnCompact = makeToolSwitchRow('transchatBtnCompactSwitch', 'compact', 'tcToolLabelCompact', t('chatToolCompact'), isCompact);

    toolsPopover.append(btnSC, btnMembers, btnPin, dividerEl, btnBi, btnCompact);
    document.body.appendChild(toolsPopover);

    function closeToolsPopover() {
      toolsPopover.style.display = 'none';
      if (btnToolsMenu) btnToolsMenu.classList.remove('active');
    }

    if (btnToolsMenu) {
      btnToolsMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = toolsPopover.style.display !== 'none';
        if (isOpen) {
          closeToolsPopover();
        } else {
          updateToolsCounters();
          const rect = btnToolsMenu.getBoundingClientRect();
          const popW = 204;
          const popH = 186;
          const left = Math.min(Math.max(8, rect.right - popW), window.innerWidth - popW - 8);
          const top = (rect.bottom + popH + 10 > window.innerHeight)
            ? Math.max(8, rect.top - popH - 6)
            : rect.bottom + 6;
          toolsPopover.style.top = `${top}px`;
          toolsPopover.style.left = `${left}px`;
          toolsPopover.style.display = 'flex';
          btnToolsMenu.classList.add('active');
        }
      });
    }

    if (!quickBarGlobalListenersBound) {
      quickBarGlobalListenersBound = true;
      document.addEventListener('click', (e) => {
        const pop = document.getElementById('transchat-tools-popover');
        const btn = document.getElementById('transchatBtnToolsMenu');
        if (pop && pop.style.display !== 'none' && !pop.contains(e.target) && !e.target.closest('#transchatBtnToolsMenu')) {
          pop.style.display = 'none';
          if (btn) btn.classList.remove('active');
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const pop = document.getElementById('transchat-tools-popover');
          const btn = document.getElementById('transchatBtnToolsMenu');
          if (pop && pop.style.display !== 'none') {
            pop.style.display = 'none';
            if (btn) btn.classList.remove('active');
          }
          closeChatQuickPicker();
          closeSuperChatDrawer();
          closePinDrawer();
          closeChatMacroPalette();
        }
      });
    }

    btnToggle.addEventListener('click', () => {
      const newState = !settings.enableLiveChat;
      safeStorageSet({ enableLiveChat: newState });
    });

    btnFilter.addEventListener('click', () => {
      toggleFilterBar();
    });

    btnSC.addEventListener('click', (e) => {
      e.stopPropagation();
      closeToolsPopover();
      openSuperChatDrawer('superchat');
    });

    btnMembers.addEventListener('click', (e) => {
      e.stopPropagation();
      closeToolsPopover();
      openSuperChatDrawer('member');
    });

    btnPin.addEventListener('click', () => {
      closeToolsPopover();
      openPinDrawer(btnPin);
    });

    btnBi.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextVal = !(settings.bilingualDisplay !== false);
      settings.bilingualDisplay = nextVal;
      safeStorageSet({ bilingualDisplay: nextVal });
      updateDisplayState();
    });

    btnCompact.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextVal = !Boolean(settings.chatCompactMode);
      settings.chatCompactMode = nextVal;
      safeStorageSet({ chatCompactMode: nextVal });
      updateDisplayState();
    });

    btnSwap.addEventListener('click', (e) => {
      e.stopPropagation();
      openChatLanguagePicker(btnSwap, null, {
        storageKey: 'targetLang',
        titleKey: 'chatPickerTargetTitle'
      });
    });
  }

  function updateToolsCounters() {
    const scBtn = document.getElementById('transchatBtnSCDrawer');
    const scCountSpan = document.getElementById('transchatSCCount');
    const hasSc = superChatItems.length > 0;
    if (scCountSpan) {
      scCountSpan.textContent = String(superChatItems.length);
      scCountSpan.classList.toggle('has-items', hasSc);
    }
    if (scBtn) scBtn.classList.toggle('has-items', hasSc);

    const memBtn = document.getElementById('transchatBtnMembersDrawer');
    const memCountSpan = document.getElementById('transchatMemberCount');
    const hasMem = memberChatItems.length > 0;
    if (memCountSpan) {
      memCountSpan.textContent = String(memberChatItems.length);
      memCountSpan.classList.toggle('has-items', hasMem);
    }
    if (memBtn) memBtn.classList.toggle('has-items', hasMem);
  }

  function updateQuickBarUI() {
    const btnToggle = document.getElementById('transchatBtnToggle');
    const toggleIcon = document.getElementById('transchatToggleIcon');
    const langLabel = document.getElementById('transchatLangLabel');
    const btnFilter = document.getElementById('transchatBtnFilterToggle');

    if (btnToggle && toggleIcon) {
      if (settings.enableLiveChat) {
        btnToggle.className = 'transchat-quick-btn transchat-quick-power active';
        toggleIcon.textContent = 'ON';
      } else {
        btnToggle.className = 'transchat-quick-btn transchat-quick-power off';
        toggleIcon.textContent = 'OFF';
      }
    }

    if (btnFilter) {
      btnFilter.className = `transchat-quick-btn transchat-quick-icon-btn transchat-quick-filter ${isFilterBarVisible ? 'active' : ''}`;
    }

    updateToolsCounters();
    updatePinBadge();

    if (langLabel) {
      langLabel.textContent = settings.targetLang.toUpperCase();
    }
  }

  /**
   * Check if message is a bot command
   */
  function isBotCommand(text, authorName = '') {
    if (!settings.enableBotFilter) return false;

    const trimmed = text.trim();
    if (/^[!/$?.#]\w+/i.test(trimmed)) return true;

    const botNames = ['nightbot', 'streamelements', 'moobot', 'streamlabs', 'kofi'];
    if (botNames.some((b) => authorName.toLowerCase().includes(b))) {
      return true;
    }

    return false;
  }

  /**
   * Guardrail: Never hide SuperChat, Membership, Owner, or Moderator messages as emoji spam
   */
  function isExemptFromEmojiSpam(renderer) {
    if (!renderer) return true;
    const tag = renderer.tagName ? renderer.tagName.toLowerCase() : '';
    if (
      tag === 'yt-live-chat-paid-message-renderer' ||
      tag === 'yt-live-chat-membership-item-renderer' ||
      tag === 'yt-live-chat-paid-sticker-renderer'
    ) {
      return true;
    }
    const authorType = (renderer.getAttribute('author-type') || '').toLowerCase();
    if (authorType === 'owner' || authorType === 'moderator') return true;
    const badges = renderer.querySelectorAll('yt-live-chat-author-badge-renderer');
    for (const badge of badges) {
      const bType = (badge.getAttribute('type') || '').toLowerCase();
      if (bType.includes('owner') || bType.includes('moderator')) return true;
    }
    return false;
  }

  /**
   * Extract author role (Owner, Moderator, Member, Superchat)
   * Member no longer displays redundant [MEMBER] pill — keeps green left accent bar only.
   */
  function getAuthorRole(renderer) {
    if (!settings.enableVipHighlight) return null;

    const tag = renderer.tagName.toLowerCase();
    if (tag === 'yt-live-chat-paid-message-renderer' || tag === 'yt-live-chat-paid-sticker-renderer') {
      return { type: 'superchat', label: 'SUPERCHAT', class: 'box-superchat badge-superchat', showBadge: false, icon: '' };
    }

    if (tag === 'yt-live-chat-membership-item-renderer') {
      return { type: 'member', label: 'MEMBER', class: 'box-member badge-member', showBadge: false, icon: '' };
    }

    const authorType = renderer.getAttribute('author-type') || '';
    if (authorType === 'owner') {
      return { type: 'owner', label: 'OWNER', class: 'box-owner badge-owner', showBadge: true, icon: 'crown' };
    }
    if (authorType === 'moderator') {
      return { type: 'mod', label: 'MOD', class: 'box-mod badge-mod', showBadge: true, icon: 'shield' };
    }
    if (authorType === 'member') {
      return { type: 'member', label: 'MEMBER', class: 'box-member badge-member', showBadge: false, icon: '' };
    }

    const badges = renderer.querySelectorAll('yt-live-chat-author-badge-renderer');
    for (const badge of badges) {
      const type = badge.getAttribute('type') || '';
      if (type.includes('owner')) return { type: 'owner', label: 'OWNER', class: 'box-owner badge-owner', showBadge: true, icon: 'crown' };
      if (type.includes('moderator')) return { type: 'mod', label: 'MOD', class: 'box-mod badge-mod', showBadge: true, icon: 'shield' };
      if (type.includes('member')) return { type: 'member', label: 'MEMBER', class: 'box-member badge-member', showBadge: false, icon: '' };
    }

    return null;
  }

  /**
   * Extract text from live chat message element (strips YouTube emoji <img> and 4-byte Unicode emojis
   * so Google GTX never corrupts surrogate pairs into replacement boxes)
   */
  function extractMessageText(messageEl) {
    if (!messageEl) return '';

    let text = '';
    for (const node of messageEl.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName.toLowerCase() === 'img') {
          continue;
        }
        text += node.textContent;
      }
    }
    return text
      .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Returns true if the message element contains ONLY emote images with no real text.
   */
  function isEmoteOnlyMessage(messageEl) {
    if (!messageEl) return false;
    let hasRealText = false;
    let hasEmote = false;

    for (const node of messageEl.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent.trim().length > 0) {
          hasRealText = true;
          break;
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName.toLowerCase() === 'img') {
          hasEmote = true;
        } else if (node.textContent.trim().length > 0) {
          hasRealText = true;
          break;
        }
      }
    }

    return hasEmote && !hasRealText;
  }

  function evaluateEmojiOnlyTag(renderer, messageEl, rawText) {
    if (!renderer || renderer.tagName.toLowerCase() !== 'yt-live-chat-text-message-renderer') return false;
    if (isExemptFromEmojiSpam(renderer)) return false;
    const isEmojiSpam = isEmoteOnlyMessage(messageEl) || !rawText || !/[\p{L}\p{N}]/u.test(rawText);
    if (isEmojiSpam) {
      renderer.dataset.transchatEmojiOnly = 'true';
    }
    return isEmojiSpam;
  }

  function tagEmojiOnlyMessages() {
    document.querySelectorAll('yt-live-chat-text-message-renderer:not([data-transchat-emoji-only])').forEach((renderer) => {
      if (isExemptFromEmojiSpam(renderer)) return;
      const msgEl = renderer.querySelector('#message');
      if (!msgEl) return;
      const rawText = extractMessageText(msgEl);
      evaluateEmojiOnlyTag(renderer, msgEl, rawText);
    });
  }

  /**
   * Strict session bucket classification:
   * - 'superchat': ONLY paid messages & paid stickers
   * - 'member': ONLY member text messages (author-type="member") & membership milestones
   */
  function classifyChatSessionBucket(renderer) {
    if (!renderer || !renderer.tagName) return null;
    const tag = renderer.tagName.toLowerCase();
    if (tag === 'yt-live-chat-paid-message-renderer' || tag === 'yt-live-chat-paid-sticker-renderer') {
      return 'superchat';
    }
    if (tag === 'yt-live-chat-membership-item-renderer') {
      return 'member';
    }
    if (tag === 'yt-live-chat-text-message-renderer') {
      const authorType = (renderer.getAttribute('author-type') || '').toLowerCase();
      if (authorType === 'member') return 'member';
    }
    return null;
  }

  function pushSuperChatItem(item) {
    superChatItems.unshift(item);
    if (superChatItems.length > MAX_SUPERCHAT_ITEMS) {
      superChatItems.length = MAX_SUPERCHAT_ITEMS;
    }
  }

  function pushMemberChatItem(item) {
    memberChatItems.unshift(item);
    if (memberChatItems.length > MAX_MEMBER_ITEMS) {
      memberChatItems.length = MAX_MEMBER_ITEMS;
    }
  }

  function recordSessionSpecialMessage(renderer, rawText = '', translation = '') {
    if (!renderer || renderer.dataset.transchatRecorded === 'true') return;
    const bucket = classifyChatSessionBucket(renderer);
    if (!bucket) return;

    renderer.dataset.transchatRecorded = 'true';
    const tag = renderer.tagName.toLowerCase();
    const authorText =
      (renderer.querySelector('#author-name') || renderer.querySelector('yt-live-chat-author-chip #author-name') || {}).textContent?.trim() ||
      'Viewer';
    const avatarImg = renderer.querySelector('#author-photo img, yt-img-shadow img');
    const avatarUrl = avatarImg ? avatarImg.src : '';

    let amountText = '';
    if (bucket === 'superchat') {
      amountText =
        renderer.querySelector('#purchase-amount-chip')?.textContent?.trim() ||
        renderer.querySelector('#purchase-amount')?.textContent?.trim() ||
        (tag === 'yt-live-chat-paid-sticker-renderer' ? 'Super Sticker' : 'SuperChat');
    } else {
      amountText = renderer.querySelector('#header-subtext')?.textContent?.trim() || 'Member';
    }

    const fallbackOrig = !rawText && tag === 'yt-live-chat-membership-item-renderer'
      ? (renderer.querySelector('#header-subtext')?.textContent?.trim() || '')
      : rawText;

    const record = {
      id: (bucket === 'superchat' ? 'sc_' : 'mem_') + Date.now() + Math.random().toString(36).slice(2, 5),
      type: bucket,
      author: authorText,
      amount: amountText,
      badge: bucket === 'superchat' ? 'SUPERCHAT' : 'MEMBER',
      avatar: avatarUrl,
      originalText: fallbackOrig,
      translation: translation || '',
      timestamp: Date.now()
    };

    if (bucket === 'superchat') {
      pushSuperChatItem(record);
    } else {
      pushMemberChatItem(record);
    }

    updateToolsCounters();

    if (activeSCDrawer) {
      renderSuperChatDrawerBody();
    }

    if (bucket === 'superchat') {
      safeSendMessage({
        action: 'logSuperChat',
        item: record
      });
    }
  }

  /**
   * Process a single live chat message renderer element
   */
  async function processChatMessage(renderer) {
    if (!settings.enableLiveChat) return;

    const tag = renderer.tagName ? renderer.tagName.toLowerCase() : '';
    if (tag === 'yt-live-chat-paid-sticker-renderer') {
      renderer.dataset.transchatState = 'done';
      renderer.dataset.transchatVip = 'true';
      recordSessionSpecialMessage(renderer, '', '');
      applyFilterToItem(renderer);
      return;
    }

    const messageEl = renderer.querySelector('#message');
    if (!messageEl) {
      if (tag === 'yt-live-chat-paid-message-renderer' || tag === 'yt-live-chat-membership-item-renderer') {
        renderer.dataset.transchatState = 'done';
        renderer.dataset.transchatVip = 'true';
        recordSessionSpecialMessage(renderer, '', '');
        applyFilterToItem(renderer);
      }
      return;
    }

    const rawText = extractMessageText(messageEl);

    // Tag emoji/emote-only spam on regular viewer messages (Owner/Mod/SuperChat exempt)
    if (evaluateEmojiOnlyTag(renderer, messageEl, rawText)) {
      renderer.dataset.transchatState = 'done';
      return;
    }

    if (isEmoteOnlyMessage(messageEl) || !rawText || !/[\p{L}\p{N}]/u.test(rawText)) {
      renderer.dataset.transchatState = 'done';
      if (tag === 'yt-live-chat-paid-message-renderer' || tag === 'yt-live-chat-membership-item-renderer') {
        recordSessionSpecialMessage(renderer, rawText, '');
      }
      return;
    }

    // Check Bot Filter
    const authorName = renderer.querySelector('#author-name')?.textContent || '';
    if (isBotCommand(rawText, authorName)) {
      renderer.dataset.transchatState = 'done';
      return;
    }

    // Check Mention Highlight
    if (settings.enableMentionHighlight) {
      const myUsername = (document.querySelector('yt-live-chat-message-input-renderer #author-name')?.textContent || '').trim().toLowerCase();
      let keywords = [];
      if (myUsername) keywords.push(myUsername);
      if (settings.mentionKeywords) {
        keywords = keywords.concat(settings.mentionKeywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean));
      }

      const msgLower = rawText.toLowerCase();
      const isMyOwnMessage = myUsername && authorName.trim().toLowerCase() === myUsername;

      if (!isMyOwnMessage && keywords.length > 0 && keywords.some((k) => msgLower.includes(k))) {
        renderer.classList.add('transchat-mention-highlight');
      }
    }

    // Send translation request
    try {
      let chatVideoId = new URLSearchParams(window.location.search).get('v') || '';
      if (!chatVideoId && document.referrer) {
        try { chatVideoId = new URL(document.referrer).searchParams.get('v') || ''; } catch {}
      }
      const needRomaji = needsRomajiForText(rawText);
      const response = await safeSendMessage({
        action: 'translate',
        text: rawText,
        sourceLang: settings.sourceLang,
        targetLang: settings.targetLang,
        isLiveChat: true,
        needRomaji,
        videoId: chatVideoId
      });

      if (!response || !response.success) {
        const retries = Number(renderer.dataset.transchatRetries || 0);
        const canRetry = retries < 1 && response?.errorCode !== 'COOLDOWN' && response?.errorCode !== 'RATE_LIMITED';
        if (canRetry && renderer.isConnected) {
          renderer.dataset.transchatState = 'failed';
          renderer.dataset.transchatRetries = String(retries + 1);
          setTimeout(() => {
            if (settings.enableLiveChat && renderer.isConnected && renderer.dataset.transchatState === 'failed') {
              renderer.dataset.transchatState = 'pending';
              messageQueue.push(renderer);
              scheduleQueueProcessing();
            }
          }, 1500);
        } else {
          renderer.dataset.transchatState = 'failed';
        }
        return;
      }

      renderer.dataset.transchatState = 'done';

      if (response.isTrivial || (response.translation.trim().toLowerCase() === rawText.toLowerCase() && !response.romaji)) {
        recordSessionSpecialMessage(renderer, rawText, '');
        return;
      }

      const role = getAuthorRole(renderer);

      let box = renderer.querySelector('.transchat-live-box');
      if (!box) {
        box = document.createElement('div');
        box.className = `transchat-live-box ${role ? role.class.split(' ')[0] : ''}`;

        const contentWrapper = renderer.querySelector('#content') || messageEl.parentElement || renderer;
        if (messageEl.nextSibling) {
          contentWrapper.insertBefore(box, messageEl.nextSibling);
        } else {
          contentWrapper.appendChild(box);
        }
      }

      // Mark message as translated so Replace mode hides ONLY translated messages
      renderer.classList.add('tc-has-translation');
      if (settings.bilingualDisplay === false) {
        box.title = t('chatPeekTip');
      }

      const langLabel = settings.targetLang.toUpperCase();
      const srcCode = response.detectedLang && response.detectedLang.toLowerCase() !== 'auto'
        ? response.detectedLang.toUpperCase()
        : '';
      const pillLabel = srcCode && srcCode !== langLabel ? `${srcCode} → ${langLabel}` : langLabel;
      const hasRomaji = Boolean(response.romaji && response.romaji !== response.translation);
      box.classList.toggle('transchat-has-romaji', hasRomaji);

      const boxChildren = [];
      if (role && role.showBadge) {
        const roleSpan = document.createElement('span');
        roleSpan.className = `transchat-role-badge ${role.class.split(' ')[1]}`;
        if (role.icon) roleSpan.appendChild(createSvgEl(role.icon, 11));
        const roleTxt = document.createElement('span');
        roleTxt.textContent = role.label;
        roleSpan.appendChild(roleTxt);
        boxChildren.push(roleSpan);
      }

      const transSection = document.createElement('div');
      transSection.className = 'transchat-trans-section';
      const pillSpan = document.createElement('span');
      pillSpan.className = 'transchat-lang-pill';
      pillSpan.textContent = pillLabel;
      const liveTextSpan = document.createElement('span');
      liveTextSpan.className = 'transchat-live-text';
      liveTextSpan.textContent = response.translation;
      transSection.append(pillSpan, liveTextSpan);
      boxChildren.push(transSection);

      if (hasRomaji) {
        const romSection = document.createElement('div');
        romSection.className = 'transchat-romaji-section';
        const romWrap = document.createElement('span');
        romWrap.className = 'transchat-romaji';
        romWrap.title = t('chatCopyReadingTip');
        const romText = document.createElement('span');
        romText.className = 'transchat-romaji-text';
        romText.textContent = response.romaji;
        romWrap.appendChild(romText);
        romSection.appendChild(romWrap);
        boxChildren.push(romSection);
      }

      const actionsGroup = document.createElement('div');
      actionsGroup.className = 'transchat-actions-group';
      const copyTransBtn = document.createElement('button');
      copyTransBtn.type = 'button';
      copyTransBtn.className = 'transchat-action-btn btn-copy-trans';
      copyTransBtn.title = `${t('chatCopy')} (${langLabel})`;
      copyTransBtn.textContent = t('chatCopy');
      const copyRawBtn = document.createElement('button');
      copyRawBtn.type = 'button';
      copyRawBtn.className = 'transchat-action-btn btn-copy-raw';
      copyRawBtn.title = t('chatOrig');
      copyRawBtn.textContent = t('chatOrig');
      actionsGroup.append(copyTransBtn, copyRawBtn);
      boxChildren.push(actionsGroup);

      box.replaceChildren(...boxChildren);
      box.style.display = settings.enableLiveChat ? 'block' : 'none';

      // Click-to-Peek original text in Replace mode
      if (!box.dataset.tcPeekBound) {
        box.dataset.tcPeekBound = 'true';
        box.addEventListener('click', (e) => {
          if (settings.bilingualDisplay !== false) return;
          if (e.target.closest('.transchat-action-btn') || e.target.closest('.transchat-romaji')) return;
          renderer.classList.toggle('tc-peek-original');
        });
      }

      // Attach Copy Event Listeners
      const btnCopyTrans = box.querySelector('.btn-copy-trans');
      if (btnCopyTrans) {
        btnCopyTrans.addEventListener('click', (e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(response.translation).then(() => {
            btnCopyTrans.textContent = t('chatCopied');
            setTimeout(() => {
              btnCopyTrans.textContent = t('chatCopy');
            }, 1200);
          }).catch(() => {});
        });
      }

      const btnCopyRaw = box.querySelector('.btn-copy-raw');
      if (btnCopyRaw) {
        btnCopyRaw.addEventListener('click', (e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(rawText).then(() => {
            btnCopyRaw.textContent = t('chatCopied');
            setTimeout(() => {
              btnCopyRaw.textContent = t('chatOrig');
            }, 1200);
          }).catch(() => {});
        });
      }

      const romajiEl = box.querySelector('.transchat-romaji');
      if (romajiEl) {
        romajiEl.addEventListener('click', (e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(response.romaji).then(() => {
            const textSpan = romajiEl.querySelector('.transchat-romaji-text');
            if (textSpan) {
              textSpan.textContent = t('chatCopied');
              setTimeout(() => {
                textSpan.textContent = response.romaji;
              }, 1200);
            }
          }).catch(() => {});
        });
      }

      // Language Filter Tagging & VIP Attribute
      const detectedCode = (response.detectedLang || 'other').toLowerCase();
      renderer.dataset.transchatLang = detectedCode;
      if (role) {
        renderer.dataset.transchatVip = 'true';
      }
      applyFilterToItem(renderer);

      // Batched Chat History Logging & Latest Quote Tracking
      const authorText = authorName || (renderer.querySelector('#author-name') || renderer.querySelector('yt-live-chat-author-chip #author-name') || {}).textContent?.trim() || 'Viewer';
      lastTranslatedQuote = {
        text: rawText,
        translation: response.translation,
        author: authorText,
        timestamp: Date.now()
      };

      queueChatHistoryItem({
        author: authorText,
        originalText: rawText,
        translation: response.translation,
        romaji: response.romaji || '',
        platform: 'youtube',
        timestamp: Date.now()
      });

      // Independent SuperChats (paid) & Members session capture
      recordSessionSpecialMessage(renderer, rawText, response.translation);

      // Broadcast to Parent Page for Floating PiP Subtitle Companion Bar
      window.parent.postMessage({
        source: 'transchat-chat-iframe',
        action: 'liveChatTranslated',
        item: {
          author: authorText,
          original: rawText,
          translation: response.translation,
          romaji: response.romaji || '',
          role: role ? role.type : '',
          roleLabel: role ? role.label : '',
          detectedLang: response.detectedLang || ''
        }
      }, '*');
    } catch (err) {
      renderer.dataset.transchatState = 'failed';
      if (!err.message?.includes('Extension context invalidated')) {
        console.warn('[TransChat] Live chat translate error:', err);
      }
    }
  }

  // Batch queue
  let messageQueue = [];
  let isProcessingQueue = false;

  function scheduleQueueProcessing() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    requestAnimationFrame(() => {
      const currentBatch = messageQueue.splice(0, 25);
      currentBatch.forEach((el) => processChatMessage(el));
      isProcessingQueue = false;

      if (messageQueue.length > 0) {
        scheduleQueueProcessing();
      }
    });
  }

  const CHAT_RENDERER_SELECTOR = `
    yt-live-chat-text-message-renderer:not([data-transchat-state]),
    yt-live-chat-paid-message-renderer:not([data-transchat-state]),
    yt-live-chat-paid-sticker-renderer:not([data-transchat-state]),
    yt-live-chat-membership-item-renderer:not([data-transchat-state])
  `;

  function scanUnprocessedMessages() {
    if (!settings.enableLiveChat) return;

    const unprocessed = document.querySelectorAll(CHAT_RENDERER_SELECTOR);
    if (unprocessed && unprocessed.length > 0) {
      unprocessed.forEach((el) => {
        el.dataset.transchatState = 'pending';
        messageQueue.push(el);
      });
      scheduleQueueProcessing();
    }
  }

  function initLiveChatEngine() {
    scanUnprocessedMessages();

    const observer = new MutationObserver((mutations) => {
      if (!settings.enableLiveChat) return;

      let foundNew = false;
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (
                node.matches &&
                (node.matches('yt-live-chat-text-message-renderer') ||
                  node.matches('yt-live-chat-paid-message-renderer') ||
                  node.matches('yt-live-chat-paid-sticker-renderer') ||
                  node.matches('yt-live-chat-membership-item-renderer'))
              ) {
                if (!node.dataset.transchatState) {
                  node.dataset.transchatState = 'pending';
                  messageQueue.push(node);
                  foundNew = true;
                }
              } else if (node.querySelectorAll) {
                const nested = node.querySelectorAll(CHAT_RENDERER_SELECTOR);
                if (nested.length > 0) {
                  nested.forEach((item) => {
                    item.dataset.transchatState = 'pending';
                    messageQueue.push(item);
                  });
                  foundNew = true;
                }
              }
            }
          }
        }
      }

      if (foundNew) {
        scheduleQueueProcessing();
      }
    });

    observer.observe(document.documentElement || document.body, {
      childList: true,
      subtree: true
    });

    // Listen for streamer info from content-comments.js
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'TRANSCHAT_STREAMER_INFO') {
        const channelName = e.data.channelName || '';
        parentStreamContext = {
          channelName,
          videoId: e.data.videoId || '',
          videoTitle: e.data.videoTitle || '',
          url: e.data.url || ''
        };
        if (activePinDrawer) renderPinDrawerBody();

        if (channelName && isExtensionValid()) {
          chrome.storage.local.get(['streamerProfiles'], (data) => {
            const profiles = data.streamerProfiles || {};
            if (profiles[channelName]) {
              let langChanged = false;
              let modeChanged = false;
              if (profiles[channelName].targetLang && profiles[channelName].targetLang !== settings.targetLang) {
                settings.targetLang = profiles[channelName].targetLang;
                langChanged = true;
              }
              if (profiles[channelName].displayContent && profiles[channelName].displayContent !== settings.displayContent) {
                settings.displayContent = profiles[channelName].displayContent;
                modeChanged = true;
              }
              if (modeChanged) updateDisplayState();
              if (langChanged) {
                updateQuickBarUI();
                retranslateVisibleMessages();
              }
            }
          });
        }
      }
    });

    try {
      window.parent.postMessage({ type: 'TRANSCHAT_REQUEST_STREAM_INFO' }, '*');
    } catch (e) {}

    document.addEventListener('click', (e) => {
      const isMenuClick = e.target.closest(
        'tp-yt-paper-item, tp-yt-paper-listbox, yt-dropdown-menu, #trigger, #label, yt-live-chat-header-renderer'
      );
      if (isMenuClick) {
        setTimeout(scanUnprocessedMessages, 150);
        setTimeout(scanUnprocessedMessages, 500);
        setTimeout(scanUnprocessedMessages, 1200);
      }
    }, true);

    setInterval(() => {
      if (!document.hidden && settings.enableLiveChat) scanUnprocessedMessages();
    }, 1000);
    setInterval(() => {
      if (document.hidden) return;
      injectQuickBar();
      injectReverseChatButton();
    }, 2500);

    console.log('[TransChat] Global Live Chat Engine active with QuickBar & Reverse Chat.');
  }

  // ==========================================================================
  // Reverse Quick-Chat Translator & Overhauled Quick Language Picker
  // ==========================================================================
  let activeChatPicker = null;
  let activePickerAnchor = null;
  let lastPickerContext = null;

  function closeChatQuickPicker() {
    if (activeChatPicker) {
      activeChatPicker.remove();
      activeChatPicker = null;
    }
    if (activePickerAnchor) {
      activePickerAnchor.classList.remove('tc-active');
      activePickerAnchor = null;
    }
    lastPickerContext = null;
  }

  document.addEventListener('click', (e) => {
    if (
      activeChatPicker &&
      !activeChatPicker.contains(e.target) &&
      !e.target.closest('.transchat-reverse-tl-btn') &&
      !e.target.closest('#transchatBtnSwap')
    ) {
      closeChatQuickPicker();
    }
  });

  function openChatLanguagePicker(anchorBtn, onSelected, options = {}) {
    closeChatQuickPicker();
    lastPickerContext = { anchorBtn, onSelected, options };
    if (anchorBtn) {
      activePickerAnchor = anchorBtn;
      anchorBtn.classList.add('tc-active');
    }

    const picker = document.createElement('div');
    picker.className = 'transchat-quick-lang-picker';

    const storageKey = options.storageKey || 'reverseTargetLang';
    const currentLang = settings[storageKey] || (storageKey === 'targetLang' ? 'en' : 'ja');
    const titleKey = options.titleKey || (storageKey === 'targetLang' ? 'chatPickerTargetTitle' : 'chatPickerReplyTitle');

    const headerEl = document.createElement('div');
    headerEl.className = 'transchat-picker-header';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'transchat-picker-title';
    titleSpan.textContent = t(titleKey);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'transchat-picker-close-btn';
    closeBtn.title = t('chatPickerCloseTip');
    closeBtn.setAttribute('aria-label', t('chatPickerCloseTip'));
    closeBtn.appendChild(createSvgEl('x', 14));
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeChatQuickPicker();
    });
    headerEl.append(titleSpan, closeBtn);

    const searchWrap = document.createElement('div');
    searchWrap.className = 'transchat-picker-search';
    const searchIcon = document.createElement('span');
    searchIcon.className = 'tc-search-icon';
    searchIcon.appendChild(createSvgEl('search', 14));
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.placeholder = t('chatPickerSearchPh');
    searchInput.className = 'transchat-picker-input';
    searchInput.autocomplete = 'off';
    searchInput.spellcheck = false;
    searchWrap.append(searchIcon, searchInput);

    const listEl = document.createElement('div');
    listEl.className = 'transchat-picker-list';

    picker.append(headerEl, searchWrap, listEl);

    function renderList(filter = '') {
      listEl.replaceChildren();
      const q = filter.trim().toLowerCase();
      const filtered = QUICK_LANGUAGES.filter(
        (l) => !q || l.name.toLowerCase().includes(q) || l.code.toLowerCase().includes(q)
      );

      if (filtered.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'transchat-picker-empty';
        emptyDiv.textContent = t('chatPickerNoMatch');
        listEl.appendChild(emptyDiv);
        return;
      }

      filtered.forEach((lang) => {
        const isActive = lang.code === currentLang;
        const item = document.createElement('div');
        item.className = `transchat-picker-item${isActive ? ' active' : ''}`;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'picker-name';
        nameSpan.textContent = lang.name;

        const rightSpan = document.createElement('span');
        rightSpan.className = 'picker-right';
        const codeSpan = document.createElement('span');
        codeSpan.className = 'picker-code';
        codeSpan.textContent = lang.code.toUpperCase();
        rightSpan.appendChild(codeSpan);

        if (isActive) {
          const checkSpan = document.createElement('span');
          checkSpan.className = 'picker-check';
          checkSpan.appendChild(createSvgEl('check', 13));
          rightSpan.appendChild(checkSpan);
        }

        item.append(nameSpan, rightSpan);

        item.addEventListener('click', (e) => {
          e.stopPropagation();
          safeStorageSet({ [storageKey]: lang.code });
          settings[storageKey] = lang.code;
          if (storageKey === 'reverseTargetLang') {
            updateReverseButtonLabel();
          } else if (storageKey === 'targetLang') {
            updateQuickBarUI();
          }
          closeChatQuickPicker();
          if (onSelected) onSelected(lang.code);
        });

        listEl.appendChild(item);
      });
    }

    renderList();

    searchInput.addEventListener('input', (e) => {
      renderList(e.target.value);
    });
    searchInput.addEventListener('click', (e) => e.stopPropagation());

    document.body.appendChild(picker);
    const rect = anchorBtn.getBoundingClientRect();
    const pickerHeight = Math.min(312, window.innerHeight - 20);
    const pickerWidth = 268;

    let topPos = rect.top - pickerHeight - 6;
    if (topPos < 8 || rect.top < pickerHeight + 12) {
      topPos = Math.min(rect.bottom + 6, window.innerHeight - pickerHeight - 8);
    }

    let leftPos = rect.left + (rect.width / 2) - (pickerWidth / 2);
    leftPos = Math.max(8, Math.min(leftPos, window.innerWidth - pickerWidth - 8));

    picker.style.top = `${Math.max(8, topPos)}px`;
    picker.style.left = `${leftPos}px`;

    activeChatPicker = picker;
    setTimeout(() => searchInput.focus(), 40);
  }

  let activeMacroPalette = null;

  function closeChatMacroPalette() {
    if (activeMacroPalette) {
      activeMacroPalette.remove();
      activeMacroPalette = null;
    }
  }

  document.addEventListener('click', (e) => {
    if (
      activeMacroPalette &&
      !activeMacroPalette.contains(e.target) &&
      !e.target.closest('#transchat-btn-macro-palette')
    ) {
      closeChatMacroPalette();
    }
  });

  function insertTextToLiveChatInput(text) {
    const editableInput = document.querySelector(
      'div#input[contenteditable="true"], yt-live-chat-text-input-field-renderer #input'
    );
    if (!editableInput) return;

    editableInput.focus();
    const currentText = editableInput.innerText || editableInput.textContent || '';

    if (currentText.trim()) {
      editableInput.innerText = `${currentText.trim()} ${text}`;
    } else {
      editableInput.innerText = text;
    }

    editableInput.dispatchEvent(new Event('input', { bubbles: true }));
    editableInput.dispatchEvent(new Event('change', { bubbles: true }));

    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(editableInput);
    range.collapse(false);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  function openChatMacroPalette(anchorBtn) {
    closeChatQuickPicker();
    closeChatMacroPalette();

    const palette = document.createElement('div');
    palette.className = 'transchat-macro-palette';

    const macros = Array.isArray(settings.customMacros) ? settings.customMacros : [];

    const macroHdr = document.createElement('div');
    macroHdr.className = 'transchat-macro-header';

    const hdrTitle = document.createElement('div');
    hdrTitle.className = 'transchat-macro-header-title';
    const hdrLabel = document.createElement('span');
    hdrLabel.textContent = t('chatQuickMacrosTip');
    const badgeCount = document.createElement('span');
    badgeCount.className = 'macro-badge-count';
    badgeCount.textContent = String(macros.length);
    hdrTitle.append(createSvgEl('msg', 14), hdrLabel, badgeCount);

    const hdrActions = document.createElement('div');
    hdrActions.className = 'transchat-macro-header-actions';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'transchat-macro-add-btn';
    addBtn.id = 'transchatQuickAddMacroBtn';
    addBtn.textContent = '+ Add';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'transchat-macro-close-btn';
    closeBtn.id = 'transchatMacroCloseBtn';
    closeBtn.title = t('chatPickerCloseTip');
    closeBtn.appendChild(createSvgEl('x', 14));
    hdrActions.append(addBtn, closeBtn);
    macroHdr.append(hdrTitle, hdrActions);

    const macroSearch = document.createElement('div');
    macroSearch.className = 'transchat-macro-search';
    const macroSearchIcon = document.createElement('span');
    macroSearchIcon.className = 'tc-search-icon';
    macroSearchIcon.appendChild(createSvgEl('search', 13));
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.placeholder = 'Filter greetings, reactions...';
    searchInput.className = 'transchat-macro-search-input';
    macroSearch.append(macroSearchIcon, searchInput);

    const gridEl = document.createElement('div');
    gridEl.className = 'transchat-macro-grid';
    gridEl.id = 'transchatMacroGrid';

    palette.append(macroHdr, macroSearch, gridEl);

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeChatMacroPalette();
    });

    addBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const editableInput = document.querySelector(
        'div#input[contenteditable="true"], yt-live-chat-text-input-field-renderer #input'
      );
      const currentText = (editableInput?.innerText || editableInput?.textContent || '').trim();
      const label = prompt('Enter a short button label (e.g. Hello):', currentText.slice(0, 12) || 'My Macro');
      if (!label) return;

      const textToSend = prompt('Enter text to send into chat:', currentText || label);
      if (!textToSend) return;

      const newMacro = {
        id: `m_${Date.now()}`,
        label,
        text: textToSend,
        meaning: 'Custom user macro'
      };

      const currentMacrosList = Array.isArray(settings.customMacros) ? settings.customMacros : [];
      const updated = [...currentMacrosList, newMacro];
      settings.customMacros = updated;
      safeStorageSet({ customMacros: updated });
      badgeCount.textContent = String(updated.length);
      renderGrid();
    });

    function renderGrid(filter = '') {
      gridEl.replaceChildren();
      const currentList = Array.isArray(settings.customMacros) ? settings.customMacros : [];
      const q = filter.trim().toLowerCase();
      const filtered = currentList.filter(
        (m) =>
          !q ||
          (m.label || '').toLowerCase().includes(q) ||
          (m.text || '').toLowerCase().includes(q) ||
          (m.meaning || '').toLowerCase().includes(q)
      );

      if (filtered.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'transchat-macro-empty';
        emptyDiv.textContent = 'No matching macros found.';
        gridEl.appendChild(emptyDiv);
        return;
      }

      filtered.forEach((macro) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'transchat-macro-chip';
        const lbl = document.createElement('span');
        lbl.className = 'macro-chip-label';
        lbl.textContent = macro.label || '';
        const txt = document.createElement('span');
        txt.className = 'macro-chip-text';
        txt.textContent = macro.text || '';
        chip.append(lbl, txt);
        if (macro.meaning) {
          const sub = document.createElement('span');
          sub.className = 'macro-chip-sub';
          sub.textContent = macro.meaning;
          chip.appendChild(sub);
        }

        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          insertTextToLiveChatInput(macro.text);
          closeChatMacroPalette();
        });

        gridEl.appendChild(chip);
      });
    }

    renderGrid();

    searchInput.addEventListener('input', (e) => {
      renderGrid(e.target.value);
    });

    document.body.appendChild(palette);

    const rect = anchorBtn.getBoundingClientRect();
    const pickerHeight = 280;
    const topPos = rect.top - pickerHeight - 8;
    let leftPos = rect.left;
    if (leftPos + 316 > window.innerWidth - 8) leftPos = window.innerWidth - 324;
    if (leftPos < 8) leftPos = 8;

    palette.style.top = `${topPos > 8 ? topPos : Math.min(rect.bottom + 8, window.innerHeight - pickerHeight - 8)}px`;
    palette.style.left = `${leftPos}px`;

    activeMacroPalette = palette;
    setTimeout(() => searchInput.focus(), 40);
  }

  let hoverScrollPauseRetries = 0;
  function initHoverScrollPause() {
    if (!settings.enableAutoPauseScroll) return;

    const chatContainer = document.querySelector('#item-scroller') ||
                          document.querySelector('#items.yt-live-chat-item-list-renderer') ||
                          document.querySelector('.chat-scrollable-area__message-container');

    if (!chatContainer) {
      if (hoverScrollPauseRetries < 15) {
        hoverScrollPauseRetries++;
        setTimeout(initHoverScrollPause, 2000);
      }
      return;
    }
    hoverScrollPauseRetries = 0;

    if (chatContainer.dataset.transchatScrollHovered === 'true') return;
    chatContainer.dataset.transchatScrollHovered = 'true';

    chatContainer.addEventListener('mouseenter', () => {
      if (!settings.enableAutoPauseScroll) return;

      const isAtBottom = Math.abs((chatContainer.scrollHeight - chatContainer.scrollTop) - chatContainer.clientHeight) < 10;
      if (isAtBottom) {
        chatContainer.dataset.wasAtBottom = 'true';
        chatContainer.scrollTop = chatContainer.scrollTop - 2;
      } else {
        chatContainer.dataset.wasAtBottom = 'false';
      }
    });

    chatContainer.addEventListener('mouseleave', () => {
      if (!settings.enableAutoPauseScroll) return;
      if (chatContainer.dataset.wasAtBottom === 'true') {
        chatContainer.scrollTop = chatContainer.scrollHeight;
      }
    });
  }

  function injectReverseChatButton() {
    if (document.getElementById('transchat-btn-reverse-tl')) return;

    const inputButtons =
      document.querySelector('yt-live-chat-message-input-renderer #buttons') ||
      document.querySelector('#input-container') ||
      document.querySelector('yt-live-chat-message-input-renderer #input-card');

    if (!inputButtons) return;

    const targetLang = String(settings.reverseTargetLang || 'ja').toUpperCase();

    const btn = document.createElement('button');
    btn.id = 'transchat-btn-reverse-tl';
    btn.className = 'transchat-reverse-tl-btn';
    btn.type = 'button';
    btn.title = t('chatReverseTip', { lang: targetLang });
    renderReverseButtonContent(btn, targetLang);

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.target.closest('.transchat-btn-arrow')) {
        if (activeChatPicker && activePickerAnchor === btn) {
          closeChatQuickPicker();
          return;
        }
        openChatLanguagePicker(btn, () => triggerReverseTranslate(), {
          storageKey: 'reverseTargetLang',
          titleKey: 'chatPickerReplyTitle'
        });
        return;
      }

      triggerReverseTranslate();
    });

    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openChatLanguagePicker(btn, null, {
        storageKey: 'reverseTargetLang',
        titleKey: 'chatPickerReplyTitle'
      });
    });

    const macroBtn = document.createElement('button');
    macroBtn.id = 'transchat-btn-macro-palette';
    macroBtn.className = 'transchat-macro-btn';
    macroBtn.type = 'button';
    macroBtn.title = t('chatQuickMacrosTip');
    macroBtn.appendChild(createSvgEl('msg', 13));
    macroBtn.style.display = settings.enableQuickMacros !== false ? 'inline-flex' : 'none';

    macroBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeMacroPalette) {
        closeChatMacroPalette();
      } else {
        openChatMacroPalette(macroBtn);
      }
    });

    inputButtons.prepend(macroBtn, btn);

    const editableInput = document.querySelector(
      'div#input[contenteditable="true"], yt-live-chat-text-input-field-renderer #input'
    );
    if (editableInput && !editableInput.dataset.transchatHooked) {
      editableInput.dataset.transchatHooked = 'true';
      editableInput.addEventListener('keydown', (e) => {
        if (e.altKey && e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          triggerReverseTranslate();
        }
      });
    }
  }

  function updateMacroButtonVisibility() {
    const macroBtn = document.getElementById('transchat-btn-macro-palette');
    if (macroBtn) {
      macroBtn.style.display = settings.enableQuickMacros !== false ? 'inline-flex' : 'none';
    }
  }

  function renderReverseButtonContent(btn, targetLang) {
    const dirSpan = document.createElement('span');
    dirSpan.className = 'transchat-btn-dir';
    dirSpan.appendChild(createSvgEl('arrowRight', 11));

    const langSpan = document.createElement('span');
    langSpan.className = 'transchat-btn-lang';
    langSpan.textContent = targetLang;

    const arrowSpan = document.createElement('span');
    arrowSpan.className = 'transchat-btn-arrow';
    arrowSpan.title = t('chatPickerReplyTitle');
    arrowSpan.appendChild(createSvgEl('chevronDown', 11));

    btn.replaceChildren(dirSpan, langSpan, arrowSpan);
  }

  function updateReverseButtonLabel() {
    const btn = document.getElementById('transchat-btn-reverse-tl');
    const targetLang = String(settings.reverseTargetLang || 'ja').toUpperCase();
    if (btn) {
      btn.title = t('chatReverseTip', { lang: targetLang });
      renderReverseButtonContent(btn, targetLang);
    }
  }

  async function triggerReverseTranslate() {
    const editableInput = document.querySelector(
      'div#input[contenteditable="true"], yt-live-chat-text-input-field-renderer #input'
    );
    if (!editableInput) return;

    let originalText = editableInput.innerText || editableInput.textContent || '';
    if (!originalText.trim()) return;

    let targetLanguage = settings.reverseTargetLang || 'ja';

    const slashParsed = parseSlashCommand(originalText.trim());
    if (slashParsed) {
      targetLanguage = slashParsed.targetLang;
      originalText = slashParsed.text;
    }

    const btn = document.getElementById('transchat-btn-reverse-tl');
    if (btn) {
      const langSpan = btn.querySelector('.transchat-btn-lang');
      if (langSpan) langSpan.textContent = t('chatTranslating');
      else {
        const sp = document.createElement('span');
        sp.textContent = t('chatTranslating');
        btn.replaceChildren(sp);
      }
    }

    try {
      const res = await safeSendMessage({
        action: 'translate',
        text: originalText.trim(),
        sourceLang: 'auto',
        targetLang: targetLanguage
      });

      if (res && res.translation) {
        editableInput.focus();
        editableInput.innerText = res.translation;
        editableInput.dispatchEvent(new Event('input', { bubbles: true }));
        editableInput.dispatchEvent(new Event('change', { bubbles: true }));

        const range = document.createRange();
        const sel = window.getSelection();
        range.selectNodeContents(editableInput);
        range.collapse(false);
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    } catch (err) {
      console.warn('[TransChat] Reverse translate failed:', err);
    } finally {
      updateReverseButtonLabel();
    }
  }

  // ==========================================================================
  // Live Chat Language Filter Tabs + Hide Emoji-Only Spam Chip
  // ==========================================================================
  const FILTER_OPTIONS = [
    { id: 'all', i18nKey: 'chatFilterAll' },
    { id: 'ja', label: 'JP' },
    { id: 'en', label: 'EN' },
    { id: 'id', label: 'ID' },
    { id: 'ko', label: 'KR' },
    { id: 'vip', i18nKey: 'chatFilterVipSc' }
  ];

  function injectFilterTabs() {
    if (document.getElementById('transchat-filterbar-container')) return;

    const targetHeader =
      document.getElementById('transchat-quickbar-container') ||
      document.querySelector('yt-live-chat-header-renderer') ||
      document.querySelector('#header');

    if (!targetHeader) return;

    const filterBar = document.createElement('div');
    filterBar.id = 'transchat-filterbar-container';
    filterBar.className = 'transchat-filterbar';
    filterBar.style.display = isFilterBarVisible ? 'flex' : 'none';

    const filterTitle = document.createElement('div');
    filterTitle.className = 'filterbar-title';
    filterTitle.textContent = t('chatFilterLabel');

    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'filterbar-pills';

    FILTER_OPTIONS.forEach((opt) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `transchat-filter-pill${activeLangFilter === opt.id ? ' active' : ''}`;
      pill.dataset.filter = opt.id;
      pill.textContent = opt.i18nKey ? t(opt.i18nKey) : opt.label;
      pill.addEventListener('click', () => setLangFilter(opt.id));
      pillsWrap.appendChild(pill);
    });

    const sep = document.createElement('span');
    sep.className = 'filterbar-sep';
    sep.setAttribute('aria-hidden', 'true');
    pillsWrap.appendChild(sep);

    const hideEmoji = Boolean(settings.hideEmojiSpam);
    const noEmojiBtn = document.createElement('button');
    noEmojiBtn.type = 'button';
    noEmojiBtn.id = 'transchatFilterNoEmoji';
    noEmojiBtn.className = `transchat-filter-pill pill-no-emoji${hideEmoji ? ' active' : ''}`;
    noEmojiBtn.setAttribute('aria-pressed', String(hideEmoji));
    noEmojiBtn.title = t('chatFilterNoEmojiTip');
    const noEmojiLabel = document.createElement('span');
    noEmojiLabel.className = 'tc-no-emoji-label';
    noEmojiLabel.textContent = t('chatFilterNoEmoji');
    noEmojiBtn.append(createSvgEl('eyeOff', 11), noEmojiLabel);
    noEmojiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextVal = !Boolean(settings.hideEmojiSpam);
      settings.hideEmojiSpam = nextVal;
      safeStorageSet({ hideEmojiSpam: nextVal });
      if (nextVal) tagEmojiOnlyMessages();
      updateDisplayState();
    });
    pillsWrap.appendChild(noEmojiBtn);

    const filterCloseBtn = document.createElement('button');
    filterCloseBtn.type = 'button';
    filterCloseBtn.className = 'transchat-filterbar-close-btn';
    filterCloseBtn.title = t('chatFilterCloseTip');
    filterCloseBtn.appendChild(createSvgEl('x', 12));
    filterCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFilterBar();
    });

    filterBar.append(filterTitle, pillsWrap, filterCloseBtn);
    targetHeader.insertAdjacentElement('afterend', filterBar);
  }

  function toggleFilterBar() {
    isFilterBarVisible = !isFilterBarVisible;
    const bar = document.getElementById('transchat-filterbar-container');
    if (!bar && isFilterBarVisible) {
      injectFilterTabs();
    } else if (bar) {
      bar.style.display = isFilterBarVisible ? 'flex' : 'none';
    }
    const btnFilter = document.getElementById('transchatBtnFilterToggle');
    if (btnFilter) {
      btnFilter.className = `transchat-quick-btn transchat-quick-icon-btn transchat-quick-filter ${isFilterBarVisible ? 'active' : ''}`;
    }
  }

  function setLangFilter(filterKey) {
    activeLangFilter = filterKey;
    const bar = document.getElementById('transchat-filterbar-container');
    if (bar) {
      bar.querySelectorAll('.transchat-filter-pill[data-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.filter === filterKey);
      });
    }

    const allItems = document.querySelectorAll(
      'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer, yt-live-chat-membership-item-renderer, yt-live-chat-paid-sticker-renderer'
    );
    allItems.forEach((item) => applyFilterToItem(item));
  }

  function applyFilterToItem(renderer) {
    if (activeLangFilter === 'all') {
      renderer.style.display = '';
      return;
    }

    if (activeLangFilter === 'vip') {
      const isVip = renderer.dataset.transchatVip === 'true' || getAuthorRole(renderer) !== null;
      renderer.style.display = isVip ? '' : 'none';
      return;
    }

    const itemLang = (renderer.dataset.transchatLang || '').toLowerCase();
    renderer.style.display = itemLang === activeLangFilter ? '' : 'none';
  }

  // ==========================================================================
  // ==========================================================================
  // SuperChats & Members Drawer (2 Explicit Tabs + Independent Clear Footer)
  // ==========================================================================
  function updateSuperChatDrawerChromeText() {
    if (!activeSCDrawer) return;
    const titleEl = activeSCDrawer.querySelector('.sc-drawer-title-text');
    if (titleEl) titleEl.textContent = t('chatScTitle');
    const closeBtn = activeSCDrawer.querySelector('#transchatSCCloseBtn');
    if (closeBtn) closeBtn.title = t('chatPickerCloseTip');
    const tabScLabel = activeSCDrawer.querySelector('#transchatSCTabLabel');
    if (tabScLabel) tabScLabel.textContent = t('chatScFilterSuperChats');
    const tabMemLabel = activeSCDrawer.querySelector('#transchatMemberTabLabel');
    if (tabMemLabel) tabMemLabel.textContent = t('toolsMembers');
    const clearLabel = activeSCDrawer.querySelector('#transchatSCClearLabel');
    if (clearLabel) {
      clearLabel.textContent = activeScTab === 'superchat'
        ? t('drawerClearSuperChats')
        : t('drawerClearMembers');
    }
  }

  function renderSuperChatDrawerBody() {
    if (!activeSCDrawer) return;
    const body = activeSCDrawer.querySelector('#transchatSCDrawerBody');
    const totalBadge = activeSCDrawer.querySelector('#transchatSCDrawerTotal');
    const titleIcon = activeSCDrawer.querySelector('#transchatSCDrawerIcon');
    const footer = activeSCDrawer.querySelector('#transchatSCDrawerFooter');
    const clearLabel = activeSCDrawer.querySelector('#transchatSCClearLabel');
    const scTabCount = activeSCDrawer.querySelector('#transchatSCTabCount');
    const memTabCount = activeSCDrawer.querySelector('#transchatMemberTabCount');
    if (!body) return;

    const isSuperChatTab = activeScTab === 'superchat';
    const activeList = isSuperChatTab ? superChatItems : memberChatItems;

    if (scTabCount) scTabCount.textContent = `(${superChatItems.length})`;
    if (memTabCount) memTabCount.textContent = `(${memberChatItems.length})`;

    activeSCDrawer.querySelectorAll('.sc-filter-pill[data-sc-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scTab === activeScTab);
    });

    if (titleIcon) {
      titleIcon.replaceChildren(createSvgEl(isSuperChatTab ? 'gem' : 'star', 15));
      titleIcon.classList.toggle('is-sc', isSuperChatTab);
      titleIcon.classList.toggle('is-member', !isSuperChatTab);
    }

    if (totalBadge) {
      totalBadge.textContent = String(activeList.length);
      totalBadge.classList.toggle('is-sc', isSuperChatTab);
      totalBadge.classList.toggle('is-member', !isSuperChatTab);
    }

    if (clearLabel) {
      clearLabel.textContent = isSuperChatTab
        ? t('drawerClearSuperChats')
        : t('drawerClearMembers');
    }

    if (footer) {
      footer.style.display = activeList.length > 0 ? 'flex' : 'none';
    }

    body.replaceChildren();

    if (activeList.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'sc-empty-state';
      const emptyIconSpan = document.createElement('span');
      emptyIconSpan.className = 'empty-icon';
      emptyIconSpan.appendChild(createSvgEl(isSuperChatTab ? 'gem' : 'star', 24));
      const emptyP = document.createElement('p');
      emptyP.textContent = isSuperChatTab ? t('drawerEmptySuperChats') : t('drawerEmptyMembers');
      emptyState.append(emptyIconSpan, emptyP);
      body.appendChild(emptyState);
      return;
    }

    activeList.forEach((sc) => {
      const isPaid = sc.type === 'superchat';
      const timeStr = new Date(sc.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const copyPayload = sc.translation || sc.originalText || '';

      const card = document.createElement('div');
      card.className = 'sc-card-item';

      const hdr = document.createElement('div');
      hdr.className = 'sc-card-header';

      const userInfo = document.createElement('div');
      userInfo.className = 'sc-user-info';
      if (sc.avatar) {
        const img = document.createElement('img');
        img.src = sc.avatar;
        img.className = 'sc-avatar';
        img.alt = '';
        userInfo.appendChild(img);
      } else {
        const placeholder = document.createElement('span');
        placeholder.className = 'sc-avatar-placeholder';
        placeholder.appendChild(createSvgEl('user', 11));
        userInfo.appendChild(placeholder);
      }
      const authorSpan = document.createElement('span');
      authorSpan.className = 'sc-author';
      authorSpan.textContent = sc.author || '';
      const timeSpan = document.createElement('span');
      timeSpan.className = 'sc-time';
      timeSpan.textContent = timeStr;
      userInfo.append(authorSpan, timeSpan);

      const hdrRight = document.createElement('div');
      hdrRight.className = 'sc-header-right';
      const badgeSpan = document.createElement('span');
      badgeSpan.className = isPaid ? 'sc-amount-badge' : 'sc-member-badge';
      badgeSpan.textContent = isPaid ? (sc.amount || 'SuperChat') : t('chatScMemberBadge');
      hdrRight.appendChild(badgeSpan);

      if (copyPayload) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'sc-copy-btn';
        copyBtn.title = t('chatCopy');
        const copyTxt = document.createElement('span');
        copyTxt.textContent = t('chatCopy');
        copyBtn.append(createSvgEl('copy', 11), copyTxt);
        copyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          navigator.clipboard.writeText(copyPayload).then(() => {
            copyBtn.classList.add('is-copied');
            const okTxt = document.createElement('span');
            okTxt.textContent = t('chatCopied');
            copyBtn.replaceChildren(createSvgEl('check', 11), okTxt);
            setTimeout(() => {
              copyBtn.classList.remove('is-copied');
              const resetTxt = document.createElement('span');
              resetTxt.textContent = t('chatCopy');
              copyBtn.replaceChildren(createSvgEl('copy', 11), resetTxt);
            }, 1200);
          }).catch(() => {});
        });
        hdrRight.appendChild(copyBtn);
      }

      hdr.append(userInfo, hdrRight);
      card.appendChild(hdr);

      if (sc.originalText) {
        const origDiv = document.createElement('div');
        origDiv.className = 'sc-text-orig';
        origDiv.textContent = sc.originalText;
        card.appendChild(origDiv);
      }
      if (sc.translation) {
        const tlDiv = document.createElement('div');
        tlDiv.className = 'sc-text-tl';
        tlDiv.textContent = sc.translation;
        card.appendChild(tlDiv);
      }

      body.appendChild(card);
    });
  }

  function openSuperChatDrawer(initialTab = 'superchat') {
    const targetTab = initialTab === 'member' ? 'member' : 'superchat';
    if (activeSCDrawer) {
      if (activeScTab === targetTab) {
        closeSuperChatDrawer();
        return;
      }
      activeScTab = targetTab;
      renderSuperChatDrawerBody();
      return;
    }
    closePinDrawer();
    closeChatQuickPicker();
    activeScTab = targetTab;

    const isSuperChatTab = activeScTab === 'superchat';
    const activeCount = isSuperChatTab ? superChatItems.length : memberChatItems.length;

    const drawer = document.createElement('div');
    drawer.id = 'transchat-sc-drawer';
    drawer.className = 'transchat-sc-drawer';

    const drawerHdr = document.createElement('div');
    drawerHdr.className = 'sc-drawer-header';

    const drawerTitle = document.createElement('div');
    drawerTitle.className = 'sc-drawer-title';
    const titleIcon = document.createElement('span');
    titleIcon.className = `sc-drawer-title-icon ${isSuperChatTab ? 'is-sc' : 'is-member'}`;
    titleIcon.id = 'transchatSCDrawerIcon';
    titleIcon.appendChild(createSvgEl(isSuperChatTab ? 'gem' : 'star', 15));
    const titleText = document.createElement('span');
    titleText.className = 'sc-drawer-title-text';
    titleText.textContent = t('chatScTitle');
    const totalBadge = document.createElement('span');
    totalBadge.className = `sc-badge-total ${isSuperChatTab ? 'is-sc' : 'is-member'}`;
    totalBadge.id = 'transchatSCDrawerTotal';
    totalBadge.textContent = String(activeCount);
    drawerTitle.append(titleIcon, titleText, totalBadge);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sc-drawer-close';
    closeBtn.id = 'transchatSCCloseBtn';
    closeBtn.title = t('chatPickerCloseTip');
    closeBtn.appendChild(createSvgEl('x', 14));
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSuperChatDrawer();
    });
    drawerHdr.append(drawerTitle, closeBtn);

    const filterBar = document.createElement('div');
    filterBar.className = 'sc-filter-bar';
    filterBar.setAttribute('role', 'tablist');

    const makeTabBtn = (tabKey, extraCls, active, labelId, labelText, countId, count) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.className = `sc-filter-pill ${extraCls}${active ? ' active' : ''}`;
      b.dataset.scTab = tabKey;
      const lbl = document.createElement('span');
      lbl.id = labelId;
      lbl.textContent = labelText;
      const cnt = document.createElement('span');
      cnt.className = 'sc-tab-count';
      cnt.id = countId;
      cnt.textContent = `(${count})`;
      b.append(lbl, cnt);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        activeScTab = tabKey === 'member' ? 'member' : 'superchat';
        renderSuperChatDrawerBody();
      });
      return b;
    };

    filterBar.append(
      makeTabBtn('superchat', 'tab-sc', isSuperChatTab, 'transchatSCTabLabel', t('chatScFilterSuperChats'), 'transchatSCTabCount', superChatItems.length),
      makeTabBtn('member', 'tab-member', !isSuperChatTab, 'transchatMemberTabLabel', t('toolsMembers'), 'transchatMemberTabCount', memberChatItems.length)
    );

    const drawerBody = document.createElement('div');
    drawerBody.className = 'sc-drawer-body';
    drawerBody.id = 'transchatSCDrawerBody';

    const drawerFooter = document.createElement('div');
    drawerFooter.className = 'sc-drawer-footer';
    drawerFooter.id = 'transchatSCDrawerFooter';
    drawerFooter.style.display = activeCount > 0 ? 'flex' : 'none';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.id = 'transchatSCClearBtn';
    clearBtn.className = 'sc-btn-clear';
    const clearLbl = document.createElement('span');
    clearLbl.id = 'transchatSCClearLabel';
    clearLbl.textContent = isSuperChatTab ? t('drawerClearSuperChats') : t('drawerClearMembers');
    clearBtn.append(createSvgEl('trash', 13), clearLbl);
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeScTab === 'superchat') {
        superChatItems = [];
      } else {
        memberChatItems = [];
      }
      updateToolsCounters();
      renderSuperChatDrawerBody();
    });
    drawerFooter.appendChild(clearBtn);

    drawer.append(drawerHdr, filterBar, drawerBody, drawerFooter);

    document.body.appendChild(drawer);
    activeSCDrawer = drawer;
    renderSuperChatDrawerBody();
  }

  function closeSuperChatDrawer() {
    if (activeSCDrawer) {
      activeSCDrawer.remove();
      activeSCDrawer = null;
    }
  }

  // ==========================================================================
  // Stream Timestamp Pins Drawer & Interactive Video Seeking
  // ==========================================================================
  let activePinDrawer = null;
  let streamBookmarksList = [];
  let currentPinFilterScope = 'current'; // 'current' or 'all'

  function loadStreamBookmarks() {
    safeSendMessage({ action: 'getBookmarks' }).then((res) => {
      if (res && Array.isArray(res.bookmarks)) {
        streamBookmarksList = res.bookmarks;
        updatePinBadge();
        if (activePinDrawer) renderPinDrawerBody();
      }
    });
  }

  function updatePinBadge() {
    const badge = document.getElementById('transchatPinCount');
    if (badge) {
      badge.textContent = String(streamBookmarksList.length);
    }
  }

  function updatePinDrawerChromeText() {
    if (!activePinDrawer) return;
    const titleEl = activePinDrawer.querySelector('.sc-drawer-title-text');
    if (titleEl) titleEl.textContent = t('chatPinsTitle');
    const addBtn = activePinDrawer.querySelector('#transchatPinBtnAddNow');
    if (addBtn) {
      addBtn.title = t('chatPinNowTip');
      const sp = addBtn.querySelector('.tc-pin-now-label');
      if (sp) sp.textContent = t('chatPinNow');
    }
    const closeBtn = activePinDrawer.querySelector('#transchatPinCloseBtn');
    if (closeBtn) closeBtn.title = t('chatPickerCloseTip');
    const clearLabel = activePinDrawer.querySelector('#transchatPinClearLabel');
    if (clearLabel) clearLabel.textContent = t('chatPinsClearAll');
  }

  function openPinDrawer() {
    if (activePinDrawer) {
      closePinDrawer();
      return;
    }
    closeSuperChatDrawer();
    closeChatQuickPicker();

    const drawer = document.createElement('div');
    drawer.id = 'transchat-pin-drawer';
    drawer.className = 'transchat-sc-drawer transchat-pin-drawer';

    const pinHdr = document.createElement('div');
    pinHdr.className = 'sc-drawer-header';

    const pinTitle = document.createElement('div');
    pinTitle.className = 'sc-drawer-title';
    const pinIcon = document.createElement('span');
    pinIcon.className = 'sc-drawer-title-icon';
    pinIcon.appendChild(createSvgEl('pin', 15));
    const pinTitleTxt = document.createElement('span');
    pinTitleTxt.className = 'sc-drawer-title-text';
    pinTitleTxt.textContent = t('chatPinsTitle');
    const pinTotal = document.createElement('span');
    pinTotal.className = 'sc-badge-total';
    pinTotal.id = 'transchatPinDrawerTotal';
    pinTotal.textContent = String(streamBookmarksList.length);
    pinTitle.append(pinIcon, pinTitleTxt, pinTotal);

    const pinHdrActions = document.createElement('div');
    pinHdrActions.className = 'pin-header-actions';
    const addNowBtn = document.createElement('button');
    addNowBtn.type = 'button';
    addNowBtn.className = 'pin-btn-add-now';
    addNowBtn.id = 'transchatPinBtnAddNow';
    addNowBtn.title = t('chatPinNowTip');
    const addNowLbl = document.createElement('span');
    addNowLbl.className = 'tc-pin-now-label';
    addNowLbl.textContent = t('chatPinNow');
    addNowBtn.append(createSvgEl('plus', 12), addNowLbl);
    addNowBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerStreamBookmark();
    });

    const pinCloseBtn = document.createElement('button');
    pinCloseBtn.type = 'button';
    pinCloseBtn.className = 'sc-drawer-close';
    pinCloseBtn.id = 'transchatPinCloseBtn';
    pinCloseBtn.title = t('chatPickerCloseTip');
    pinCloseBtn.appendChild(createSvgEl('x', 14));
    pinCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closePinDrawer();
    });
    pinHdrActions.append(addNowBtn, pinCloseBtn);
    pinHdr.append(pinTitle, pinHdrActions);

    const pinBody = document.createElement('div');
    pinBody.className = 'sc-drawer-body';
    pinBody.id = 'transchatPinDrawerBody';

    const pinFooter = document.createElement('div');
    pinFooter.className = 'sc-drawer-footer';
    pinFooter.id = 'transchatPinDrawerFooter';
    pinFooter.style.display = streamBookmarksList.length > 0 ? 'flex' : 'none';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.id = 'transchatPinClearBtn';
    clearBtn.className = 'sc-btn-clear';
    const clearLbl = document.createElement('span');
    clearLbl.id = 'transchatPinClearLabel';
    clearLbl.textContent = t('chatPinsClearAll');
    clearBtn.append(createSvgEl('trash', 13), clearLbl);
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm(t('chatPinsClearConfirm'))) {
        safeSendMessage({ action: 'clearBookmarks' }).then(() => {
          streamBookmarksList = [];
          updatePinBadge();
          renderPinDrawerBody();
        });
      }
    });
    pinFooter.appendChild(clearBtn);

    drawer.append(pinHdr, pinBody, pinFooter);

    document.body.appendChild(drawer);
    activePinDrawer = drawer;
    renderPinDrawerBody();

    // Load fresh bookmarks before finalizing render
    safeSendMessage({ action: 'getBookmarks' }).then((res) => {
      if (res && Array.isArray(res.bookmarks)) {
        streamBookmarksList = res.bookmarks;
        updatePinBadge();
        renderPinDrawerBody();
      }
    });
  }

  function getStreamContextId() {
    if (parentStreamContext.videoId) return parentStreamContext.videoId;
    try {
      if (window.location.search) {
        const urlParams = new URLSearchParams(window.location.search);
        const v = urlParams.get('v');
        if (v) return v;
      }
      if (parentStreamContext.videoTitle) return parentStreamContext.videoTitle;
      const docTitle = (document.title || '').replace(/ - YouTube$/, '').trim();
      if (docTitle && docTitle !== 'YouTube') return docTitle;
    } catch (e) {}
    return '';
  }

  function isPinMatchingCurrentStream(bm) {
    if (parentStreamContext.videoId && bm.url && bm.url.includes(parentStreamContext.videoId)) return true;
    if (parentStreamContext.videoTitle && bm.videoTitle && parentStreamContext.videoTitle.includes(bm.videoTitle)) return true;
    const currentVid = getStreamContextId();
    if (!currentVid) return true;
    if (bm.url && bm.url.includes(currentVid)) return true;
    if (bm.videoTitle && document.title && document.title.includes(bm.videoTitle)) return true;
    return false;
  }

  function renderPinDrawerBody() {
    if (!activePinDrawer) return;
    const body = activePinDrawer.querySelector('#transchatPinDrawerBody');
    const totalBadge = activePinDrawer.querySelector('#transchatPinDrawerTotal');
    const footer = activePinDrawer.querySelector('#transchatPinDrawerFooter');
    if (totalBadge) totalBadge.textContent = String(streamBookmarksList.length);
    if (footer) footer.style.display = streamBookmarksList.length > 0 ? 'flex' : 'none';
    if (!body) return;

    const currentStreamPins = streamBookmarksList.filter(isPinMatchingCurrentStream);
    const displayPins = currentPinFilterScope === 'current' ? currentStreamPins : streamBookmarksList;

    body.replaceChildren();

    if (streamBookmarksList.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sc-empty-state';
      const iconSpan = document.createElement('span');
      iconSpan.className = 'empty-icon';
      iconSpan.appendChild(createSvgEl('pin', 24));
      const p = document.createElement('p');
      p.textContent = t('chatPinsEmptyTitle');
      const sub = document.createElement('span');
      sub.className = 'empty-sub';
      const parts = t('chatPinsEmptyDesc', { kbd: '__KBD__' }).split('__KBD__');
      parts.forEach((part, idx) => {
        if (part) sub.appendChild(document.createTextNode(part));
        if (idx < parts.length - 1) {
          const kbd = document.createElement('kbd');
          kbd.className = 'tc-kbd';
          kbd.textContent = 'Alt+B';
          sub.appendChild(kbd);
        }
      });
      empty.append(iconSpan, p, sub);
      body.appendChild(empty);
      return;
    }

    const tabsEl = document.createElement('div');
    tabsEl.className = 'pin-scope-tabs';
    const makeScopeBtn = (scope, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pin-scope-btn${currentPinFilterScope === scope ? ' active' : ''}`;
      b.dataset.scope = scope;
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        currentPinFilterScope = scope;
        renderPinDrawerBody();
      });
      return b;
    };
    tabsEl.append(
      makeScopeBtn('current', t('chatPinsThisStream', { n: currentStreamPins.length })),
      makeScopeBtn('all', t('chatPinsAllStreams', { n: streamBookmarksList.length }))
    );
    body.appendChild(tabsEl);

    if (displayPins.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sc-empty-state';
      const iconSpan = document.createElement('span');
      iconSpan.className = 'empty-icon';
      iconSpan.appendChild(createSvgEl('pin', 24));
      const p = document.createElement('p');
      p.textContent = t('chatPinsStreamEmptyTitle');
      const sub = document.createElement('span');
      sub.className = 'empty-sub';
      sub.textContent = t('chatPinsStreamEmptyDesc');
      empty.append(iconSpan, p, sub);
      body.appendChild(empty);
      return;
    }

    const listWrap = document.createElement('div');
    listWrap.className = 'pin-cards-list';

    displayPins.forEach((bm) => {
      const timeStr = bm.timestampStr || '00:00';
      const titleShort = bm.videoTitle
        ? (bm.videoTitle.length > 26 ? bm.videoTitle.substring(0, 26) + '…' : bm.videoTitle)
        : 'Live Stream';

      const card = document.createElement('div');
      card.className = 'sc-card-item pin-card-item';

      const hdr = document.createElement('div');
      hdr.className = 'sc-card-header';

      const userInfo = document.createElement('div');
      userInfo.className = 'sc-user-info';
      const seekBtn = document.createElement('button');
      seekBtn.type = 'button';
      seekBtn.className = 'pin-seek-pill';
      seekBtn.title = t('chatPinSeekTip', { time: timeStr });
      const seekLbl = document.createElement('span');
      seekLbl.textContent = timeStr;
      seekBtn.append(createSvgEl('play', 10), seekLbl);
      seekBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        seekStreamVideo(parseFloat(bm.seconds) || 0);
      });

      const authorEl = document.createElement('span');
      authorEl.className = 'sc-author';
      authorEl.textContent = bm.author || 'Stream Moment';
      userInfo.append(seekBtn, authorEl);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'pin-delete-btn';
      delBtn.title = t('chatPinDeleteTip');
      delBtn.appendChild(createSvgEl('x', 12));
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (bm.id) {
          safeSendMessage({ action: 'deleteBookmark', id: bm.id }).then(() => {
            streamBookmarksList = streamBookmarksList.filter((b) => b.id !== bm.id);
            updatePinBadge();
            renderPinDrawerBody();
          });
        }
      });

      hdr.append(userInfo, delBtn);
      card.appendChild(hdr);

      if (bm.originalText) {
        const origDiv = document.createElement('div');
        origDiv.className = 'sc-text-orig';
        origDiv.textContent = bm.originalText;
        card.appendChild(origDiv);
      }
      if (bm.translation) {
        const tlDiv = document.createElement('div');
        tlDiv.className = 'sc-text-tl';
        tlDiv.textContent = bm.translation;
        card.appendChild(tlDiv);
      }

      const meta = document.createElement('div');
      meta.className = 'pin-card-meta';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'sc-time';
      titleSpan.textContent = titleShort;

      const copyLinkBtn = document.createElement('button');
      copyLinkBtn.type = 'button';
      copyLinkBtn.className = 'sc-copy-btn pin-copy-link-btn';
      const copyLinkLbl = document.createElement('span');
      copyLinkLbl.textContent = t('chatPinCopyLink');
      copyLinkBtn.append(createSvgEl('link', 11), copyLinkLbl);
      copyLinkBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = bm.url || '';
        if (!url) return;
        navigator.clipboard.writeText(url).then(() => {
          copyLinkBtn.classList.add('is-copied');
          const okLbl = document.createElement('span');
          okLbl.textContent = t('chatCopied');
          copyLinkBtn.replaceChildren(createSvgEl('check', 11), okLbl);
          setTimeout(() => {
            copyLinkBtn.classList.remove('is-copied');
            const resetLbl = document.createElement('span');
            resetLbl.textContent = t('chatPinCopyLink');
            copyLinkBtn.replaceChildren(createSvgEl('link', 11), resetLbl);
          }, 1200);
        }).catch(() => {});
      });

      meta.append(titleSpan, copyLinkBtn);
      card.appendChild(meta);
      listWrap.appendChild(card);
    });

    body.appendChild(listWrap);
  }

  function seekStreamVideo(seconds) {
    try {
      window.parent.postMessage({ type: 'TRANSCHAT_SEEK_VIDEO', seconds }, '*');
    } catch (e) {}

    safeSendMessage({
      action: 'seekVideo',
      seconds
    });

    showToast(t('chatJumpedToast', { time: formatTime(seconds) }));
  }

  function closePinDrawer() {
    if (activePinDrawer) {
      activePinDrawer.remove();
      activePinDrawer = null;
    }
  }

  function initPopoverListeners() {
    document.addEventListener('click', (e) => {
      const path = e.composedPath ? e.composedPath() : [];

      if (activeSCDrawer) {
        const inSC = (e.target.closest && e.target.closest('#transchat-sc-drawer')) || path.includes(activeSCDrawer) || (e.target.closest && (e.target.closest('#transchatBtnSCDrawer') || e.target.closest('#transchatBtnMembersDrawer')));
        if (!inSC) closeSuperChatDrawer();
      }

      if (activePinDrawer) {
        const inPin = (e.target.closest && e.target.closest('#transchat-pin-drawer')) || path.includes(activePinDrawer) || (e.target.closest && e.target.closest('#transchatBtnPinDrawer'));
        if (!inPin) closePinDrawer();
      }
    });
  }

  // ==========================================================================
  // Stream Timestamp & Quote Bookmarker
  // ==========================================================================
  function getVideoCurrentTime() {
    let video = document.querySelector('video');
    if (!video) {
      try {
        if (window.parent && window.parent.document) {
          video = window.parent.document.querySelector('video');
        }
      } catch (e) {}
    }
    return video ? video.currentTime : 0;
  }

  function triggerStreamBookmark() {
    const curSeconds = getVideoCurrentTime();
    const timeStr = formatTime(curSeconds);

    const quotePayload = lastTranslatedQuote ? {
      originalText: lastTranslatedQuote.text,
      translation: lastTranslatedQuote.translation,
      author: lastTranslatedQuote.author
    } : null;

    try {
      window.parent.postMessage({ type: 'TRANSCHAT_ADD_PIN', quote: quotePayload }, '*');
    } catch (e) {}

    showToast(t('chatPinnedToast', { time: timeStr }));
  }

  // ==========================================================================
  // Video Screen Snip & OCR Translation Trigger
  // ==========================================================================
  function triggerSnipOCR() {
    try {
      window.parent.postMessage({ type: 'TRANSCHAT_START_SNIP', targetLang: settings.targetLang }, '*');
    } catch (e) {}
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'triggerBookmark') {
      triggerStreamBookmark();
      sendResponse({ success: true });
    }
    if (request.action === 'triggerSnipOCR') {
      triggerSnipOCR();
      sendResponse({ success: true });
    }
  });
})();
