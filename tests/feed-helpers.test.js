'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../lib/feed/helpers.js');

test('shouldTranslateText respects non-latin and all-foreign modes', () => {
  assert.equal(H.shouldTranslateText('鳴潮 配信', { feedScriptFilter: 'non-latin', targetLang: 'en' }), true);
  assert.equal(H.shouldTranslateText('안녕하세요', { feedScriptFilter: 'non-latin', targetLang: 'en' }), true);
  assert.equal(H.shouldTranslateText('English Title', { feedScriptFilter: 'non-latin', targetLang: 'en' }), false);

  assert.equal(H.shouldTranslateText('Hola amigos', { feedScriptFilter: 'all-foreign', targetLang: 'en' }), true);
  assert.equal(H.shouldTranslateText('日本語タイトル', { feedScriptFilter: 'all-foreign', targetLang: 'ja' }), false);
});

test('extractVideoIdFromUrl parses watch, shorts, and thumbnail URLs', () => {
  assert.equal(H.extractVideoIdFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(H.extractVideoIdFromUrl('/shorts/abcDEF12345'), 'abcDEF12345');
  assert.equal(H.extractVideoIdFromUrl('https://i.ytimg.com/vi/xyz98765432/hq720.jpg'), 'xyz98765432');
  assert.equal(H.extractVideoIdFromUrl('https://example.com/no-video'), '');
});

test('isChannelExcludedInList normalizes case and @ handle prefix', () => {
  const list = ['@SampleChannel', 'Excluded Name'];
  assert.equal(H.isChannelExcludedInList(list, '', 'samplechannel'), true);
  assert.equal(H.isChannelExcludedInList(list, 'excluded name', ''), true);
  assert.equal(H.isChannelExcludedInList(list, 'Other Channel', '@other'), false);
});

test('clampPopoverPosition keeps popover within viewport margins', () => {
  const posRight = H.clampPopoverPosition(
    { left: 1200, right: 1260, top: 680, bottom: 710, width: 60, height: 30 },
    1280,
    720,
    310,
    180,
    10,
    12
  );
  assert.ok(posRight.left >= 12 && posRight.left <= 1280 - 310 - 12);
  assert.ok(posRight.top >= 12 && posRight.top <= 720 - 180 - 12);

  const posLeft = H.clampPopoverPosition(
    { left: 2, right: 50, top: 2, bottom: 30, width: 48, height: 28 },
    800,
    600
  );
  assert.ok(posLeft.left >= 12 && posLeft.top >= 12);
});

test('cleanDescriptionText strips metadata noise and collapses blank lines', () => {
  const raw = [
    '1,532 watching now',
    'Started streaming 5 minutes ago',
    '',
    'Line one',
    '',
    '',
    '',
    'Line two',
    'Show transcript',
    '...more'
  ].join('\n');

  assert.equal(H.cleanDescriptionText(raw), 'Line one\n\nLine two');
});
