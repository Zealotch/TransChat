'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../lib/bg/cache.js');

test('createCache handles get/set, cache miss, LRU refresh, and eviction', () => {
  const cache = C.createCache({ maxCacheSize: 3, storage: null });

  assert.equal(cache.get('ja', 'en', 'missing'), null);

  cache.set('ja', 'en', 'a', { translation: 'A' });
  cache.set('ja', 'en', 'b', { translation: 'B' });
  cache.set('ja', 'en', 'c', { translation: 'C' });
  assert.equal(cache.size(), 3);

  // Access 'a' to refresh its LRU position; 'b' becomes oldest
  assert.deepEqual(cache.get('ja', 'en', 'a'), { translation: 'A' });

  cache.set('ja', 'en', 'd', { translation: 'D' });
  assert.equal(cache.size(), 3);
  assert.equal(cache.get('ja', 'en', 'b'), null);
  assert.deepEqual(cache.get('ja', 'en', 'a'), { translation: 'A' });
  assert.deepEqual(cache.get('ja', 'en', 'd'), { translation: 'D' });
});

test('createCache thumbOcr stores text-only fields and evicts on capacity', () => {
  const cache = C.createCache({ maxThumbOcrCache: 2, storage: null });

  cache.setThumbOcr('vid11111111', 'en', {
    success: true,
    engine: 'gemini',
    originalText: '鳴潮',
    translation: 'Wuthering Waves',
    romaji: 'Meicho',
    detectedSource: 'JA',
    imageBase64: 'SHOULD_NOT_BE_STORED'
  });
  cache.setThumbOcr('vid22222222', 'en', {
    success: true,
    originalText: '原神',
    translation: 'Genshin Impact'
  });

  const saved = cache.getThumbOcr('vid11111111', 'en');
  assert.equal(saved.translation, 'Wuthering Waves');
  assert.equal('imageBase64' in saved, false);

  cache.setThumbOcr('vid33333333', 'en', {
    success: true,
    originalText: 'スタレ',
    translation: 'Star Rail'
  });
  assert.equal(cache.getThumbOcr('vid22222222', 'en'), null);
  assert.equal(cache.getThumbOcr('vid33333333', 'en').translation, 'Star Rail');
});

test('evictMatching clears matching entries from main cache and thumbOcrCache', () => {
  const cache = C.createCache({ storage: null });
  cache.set('ja', 'en', '鳴潮配信', { translation: 'Narushio stream' });
  cache.set('ja', 'en', '雑談', { translation: 'Chatting' });
  cache.setThumbOcr('vidAAAAAAAA', 'en', {
    success: true,
    originalText: '鳴潮 Ver 2.0',
    translation: 'Narushio Ver 2.0'
  });

  const removed = cache.evictMatching('narushio');
  assert.equal(removed, 2);
  assert.equal(cache.get('ja', 'en', '鳴潮配信'), null);
  assert.equal(cache.getThumbOcr('vidAAAAAAAA', 'en'), null);
  assert.deepEqual(cache.get('ja', 'en', '雑談'), { translation: 'Chatting' });
});

test('trimEntriesToByteCap trims oversized arrays and clear resets size', () => {
  const entries = Array.from({ length: 20 }, (_, i) => [`k${i}`, { translation: 'x'.repeat(50) }]);
  const trimmed = C.trimEntriesToByteCap(entries, 400);
  assert.ok(trimmed.length > 0 && trimmed.length < entries.length);
  assert.ok(C.estimateJsonBytes(trimmed) <= 400);

  const cache = C.createCache({ storage: null });
  cache.set('ja', 'en', 'hello', { translation: 'hi' });
  cache.setThumbOcr('vidBBBBBBBB', 'en', { success: true, translation: 'thumb' });
  assert.equal(cache.size(), 2);
  cache.clear();
  assert.equal(cache.size(), 0);
});
