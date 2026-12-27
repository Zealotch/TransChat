// lib/selectors.js - TransChat v2.0.2 Centralized YouTube DOM Selectors
(function (global) {
  'use strict';

  const FEED = {
    CARD_ROOTS: [
      'yt-lockup-view-model',
      'ytd-rich-item-renderer',
      'ytd-rich-grid-media',
      'ytd-video-renderer',
      'ytd-compact-video-renderer',
      'ytd-grid-video-renderer',
      'ytd-playlist-panel-video-renderer',
      'ytd-reel-item-renderer'
    ].join(', '),

    TITLES: [
      'h3.yt-lockup-metadata-view-model-wiz__title',
      'h3.yt-lockup-metadata-view-model__title',
      'yt-lockup-view-model h3',
      'yt-lockup-metadata-view-model h3',
      'ytd-rich-grid-media #video-title',
      'ytd-rich-item-renderer #video-title',
      'ytd-video-renderer #video-title',
      'ytd-compact-video-renderer #video-title',
      'ytd-grid-video-renderer #video-title',
      'ytd-playlist-panel-video-renderer #video-title',
      'ytd-reel-item-renderer #video-title',
      'a#video-title-link',
      'a#video-title',
      '#video-title'
    ].join(', '),

    CARD_CHANNEL_NAME: [
      'ytd-channel-name #text',
      'ytd-channel-name a',
      '.yt-content-metadata-view-model-wiz__metadata-text',
      '.yt-content-metadata-view-model__metadata-text'
    ].join(', '),

    CARD_CHANNEL_LINK: 'a[href^="/@"], a[href*="/channel/"], a[href*="/user/"]',

    PAGE_CHANNEL_HEADER_NAME: [
      'yt-page-header-renderer h1',
      'yt-dynamic-text-view-model h1',
      '#channel-header #channel-name #text',
      '#channel-header ytd-channel-name #text',
      'ytd-c4-tabbed-header-renderer #channel-name #text'
    ].join(', '),

    PAGE_CHANNEL_HEADER_HANDLE: [
      'yt-page-header-renderer [class*="metadata"] span',
      '#channel-header #channel-handle',
      'ytd-c4-tabbed-header-renderer #channel-handle'
    ].join(', '),

    VIDEO_LINK: 'a[href*="/watch?v="], a[href*="/shorts/"]'
  };

  const WATCH = {
    TITLE_H1: 'ytd-watch-metadata #title h1, #title.ytd-watch-metadata h1',
    OWNER_NAME: 'ytd-watch-metadata #owner ytd-channel-name a, ytd-watch-metadata #owner ytd-channel-name #text, #upload-info #channel-name a',
    OWNER_LINK: 'ytd-watch-metadata #owner a[href^="/@"], #upload-info a[href^="/@"]',
    DESCRIPTION_CONTAINER: 'ytd-watch-metadata #description-inline-expander, ytd-watch-metadata #description',
    DESCRIPTION_EXPANDER: 'ytd-watch-metadata ytd-text-inline-expander, ytd-watch-metadata #description-inline-expander, ytd-text-inline-expander',
    DESCRIPTION_EXPAND_BTN: 'tp-yt-paper-button#expand, #expand',
    DESCRIPTION_EXPANDED_TEXT: [
      'ytd-text-inline-expander #expanded yt-attributed-string',
      '#expanded #attributed-description-text',
      '#expanded #plain-description-text',
      '#expanded #description-text',
      '#expanded yt-formatted-string',
      '#expanded yt-attributed-string'
    ].join(', '),
    DESCRIPTION_FORBIDDEN_ANCESTORS: '#snippet, #snippet-text, #plain-snippet-text, #attributed-snippet-text, #info-container, #info, #always-shown-info',
    DESCRIPTION_NOISE: [
      '#snippet',
      '#snippet-text',
      '#plain-snippet-text',
      '#attributed-snippet-text',
      '#info-container',
      '#info',
      '#always-shown-info',
      '#tooltip',
      '#factoids',
      'ytd-factoid-renderer',
      '#structured-description',
      'ytd-structured-description-content-renderer',
      '#expand',
      '#collapse',
      'tp-yt-paper-button',
      'button',
      '.tc-desc-toolbar',
      '.tc-desc-box',
      '[hidden]'
    ].join(', ')
  };

  const SHORTS = {
    ACTIVE_REEL: 'ytd-reel-video-renderer[is-active]',
    TITLE: '#overlay #headline, #overlay h2.title, #overlay yt-formatted-string.title, .ytReelMetadataviewModelHostHeadline',
    CHANNEL_NAME: 'ytd-channel-name a, ytd-channel-name #text, a[href^="/@"]'
  };

  const THUMBNAIL = {
    CONTAINERS: [
      'yt-thumbnail-view-model',
      'ytd-thumbnail',
      'ytd-playlist-thumbnail',
      '[class*="content-image"]'
    ].join(', ')
  };

  const EXCLUSIONS = {
    FEED_CONTAINERS: [
      'ytd-channel-name',
      'ytd-video-owner-renderer',
      '#owner',
      '#channel-name',
      '#channel-header',
      'yt-avatar-shape',
      '#avatar',
      '#author-thumbnail',
      '#author-text',
      'ytd-comment-renderer',
      'ytd-comment-thread-renderer',
      'a[href^="/@"]',
      'a[href*="/channel/"]',
      'a[href*="/user/"]',
      'ytd-subscribe-button-renderer',
      'ytd-button-renderer',
      'button',
      '#chapters',
      '#macro-markers',
      'ytd-expandable-metadata-renderer',
      'ytd-rich-shelf-renderer #header',
      'ytd-reel-shelf-renderer',
      'ytd-watch-metadata #title h1'
    ].join(', ')
  };

  // Reserved slots for v2.1+ unification with content-comments.js & content-chat.js
  const COMMENTS = {
    THREAD: 'ytd-comment-thread-renderer',
    CONTENT_TEXT: '#content-text'
  };

  const CHAT = {
    MESSAGE_RENDERERS: 'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer',
    MESSAGE_TEXT: '#message'
  };

  global.TransChatSelectors = Object.freeze({
    FEED: Object.freeze(FEED),
    WATCH: Object.freeze(WATCH),
    SHORTS: Object.freeze(SHORTS),
    THUMBNAIL: Object.freeze(THUMBNAIL),
    EXCLUSIONS: Object.freeze(EXCLUSIONS),
    COMMENTS: Object.freeze(COMMENTS),
    CHAT: Object.freeze(CHAT)
  });
})(globalThis);
