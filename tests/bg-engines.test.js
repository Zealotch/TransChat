'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lib/bg/constants.js');
const Gtx = require('../lib/bg/gtx.js');
const Gemini = require('../lib/bg/gemini.js');

test('splitLongTextIntoChunks keeps short text single and splits long paragraphs cleanly', () => {
  const shortRes = C.splitLongTextIntoChunks('Hello world', 100);
  assert.deepEqual(shortRes.chunks, ['Hello world']);

  const longText = [
    'A'.repeat(40),
    'B'.repeat(40),
    'C'.repeat(40)
  ].join('\n\n');
  const res = C.splitLongTextIntoChunks(longText, 50);
  assert.equal(res.chunks.length, 3);
  assert.equal(res.chunks.join('\n\n'), longText);
});

test('detectScriptBucket classifies major scripts accurately', () => {
  assert.equal(C.detectScriptBucket('こんにちは'), 'ja');
  assert.equal(C.detectScriptBucket('안녕하세요'), 'ko');
  assert.equal(C.detectScriptBucket('Привет мир'), 'ru');
  assert.equal(C.detectScriptBucket('你好世界'), 'zh-CN');
  assert.equal(C.detectScriptBucket('สวัสดี'), 'th');
  assert.equal(C.detectScriptBucket('مرحبا'), 'ar');
  assert.equal(C.detectScriptBucket('Hello world'), 'auto');
});

test('looksLikeRawJsonLeak flags leaked JSON and ignores normal text', () => {
  assert.equal(C.looksLikeRawJsonLeak('{"t":"truncated output...'), true);
  assert.equal(C.looksLikeRawJsonLeak('```json\n{"t":"hi"}'), true);
  assert.equal(C.looksLikeRawJsonLeak('This is a normal translation.'), false);
});

test('parseGoogleGtxResponse joins segments, extracts romaji and language, throws on empty', () => {
  const data = [
    [
      ['Hello ', 'こんにちは', null, null],
      ['world', '世界', null, 'Konnichiwa sekai']
    ],
    null,
    'ja'
  ];
  const parsed = Gtx.parseGoogleGtxResponse(data, 'auto');
  assert.equal(parsed.translation, 'Hello world');
  assert.equal(parsed.romaji, 'Konnichiwa sekai');
  assert.equal(parsed.detectedLang, 'ja');

  assert.throws(() => Gtx.parseGoogleGtxResponse([[]], 'auto'), /empty/i);
});

test('buildWatchContextBlock formats metadata and returns empty when missing', () => {
  assert.equal(Gemini.buildWatchContextBlock(null), '');
  assert.equal(Gemini.buildWatchContextBlock({}), '');

  const block = Gemini.buildWatchContextBlock({
    title: 'WuWa Ver 2.0',
    channelName: 'SampleCH',
    ocrSummary: 'New Update'
  });
  assert.match(block, /Title: "WuWa Ver 2.0"/);
  assert.match(block, /Channel: "SampleCH"/);
  assert.match(block, /Thumbnail: "New Update"/);
});
