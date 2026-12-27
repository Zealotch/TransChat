'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../lib/bg/glossary.js');

test('dedupeGlossaryObject trims, normalizes case, and drops empty entries', () => {
  const { cleaned, changed } = G.dedupeGlossaryObject({
    '  Narushio ': 'Wuthering Waves',
    'narushio': 'Wuthering Waves (WW)',
    '   ': 'EmptyKey',
    'Valid': ''
  });
  assert.equal(changed, true);
  assert.deepEqual(cleaned, { narushio: 'Wuthering Waves (WW)' });
});

test('compileGlossary enforces priority custom > auto > pack and respects blocklist', () => {
  const compiled = G.compileGlossary({
    customGlossary: { '鳴潮': 'Wuthering Waves (Manual)' },
    autoGlossary: {
      '鳴潮': 'WuWa Auto',
      '原神': 'Genshin Impact',
      '禁則': 'ShouldBeBlocked'
    },
    autoBlocklist: ['禁則'],
    enabledPacks: ['test_pack'],
    packMap: {
      test_pack: {
        entries: {
          '鳴潮': 'WuWa Pack',
          '原神': 'Genshin Pack',
          '配信': 'stream'
        }
      }
    },
    enableAutoLearn: true
  });

  const byKey = new Map(compiled.compiledGlossary.map((e) => [e.key, e.val]));
  assert.equal(byKey.get('鳴潮'), 'Wuthering Waves (Manual)');
  assert.equal(byKey.get('原神'), 'Genshin Impact');
  assert.equal(byKey.get('配信'), 'stream');
  assert.equal(byKey.has('禁則'), false);
});

test('preSubstituteGlossary protects non-Latin terms >=2 chars and restoreGlossaryTokens handles fuzzy spacing', () => {
  const compiled = G.compileGlossary({
    customGlossary: {
      '鳴潮': 'Wuthering Waves',
      '草': 'kusa',
      'Narushio': 'Wuthering Waves'
    }
  });

  const sub = G.preSubstituteGlossary('【鳴潮】とNarushio草', compiled.compiledNonLatinGlossary);
  assert.equal(sub.text, '【⟦G0⟧】とNarushio草');
  assert.equal(sub.tokens.length, 1);

  const restored = G.restoreGlossaryTokens('[ G 0 ] ! # WuWa', sub.tokens);
  assert.equal(restored, 'Wuthering Waves! #WuWa');
});

test('applyCustomGlossary handles exact match, non-Latin fallback, and single-pass Latin regex with diacritics', () => {
  const compiled = G.compileGlossary({
    customGlossary: {
      '鳴潮': 'Wuthering Waves',
      'Narushio': 'Wuthering Waves',
      'Hyōhaku-sha': 'Rover'
    }
  });

  // Exact standalone match
  assert.equal(G.applyCustomGlossary('鳴潮', 'Meicho', 'Meicho', compiled), 'Wuthering Waves');

  // Non-Latin fallback when fromGemini is false
  assert.equal(
    G.applyCustomGlossary('新鳴潮', 'Play 鳴潮 now', '', compiled, { fromGemini: false }),
    'Play Wuthering Waves now'
  );

  // Output-side Unicode-safe Latin replacement & diacritic-stripped variant
  assert.equal(
    G.applyCustomGlossary('タイトル', '[Narushio] New Hyohaku-sha Guide', '', compiled, { fromGemini: true }),
    '[Wuthering Waves] New Rover Guide'
  );

  // Does not corrupt partial word matches
  assert.equal(
    G.applyCustomGlossary('タイトル', 'SuperNarushioX', '', compiled, { fromGemini: true }),
    'SuperNarushioX'
  );
});
