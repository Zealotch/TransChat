'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['tests', 'scripts', 'dist', 'node_modules', '.git']);
const UNSAFE_DOM_RE = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b|\beval\s*\(|new\s+Function\s*\(/;

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      collectJsFiles(path.join(dir, entry.name), out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

test('lib/i18n.js has 100% key parity across en, id, ja, ko, zh with non-empty values', () => {
  require('../lib/i18n.js');
  const dict = globalThis.TransChatI18n.DICT;
  const enKeys = Object.keys(dict.en);
  assert.ok(enKeys.length > 0, 'en dictionary must not be empty');

  for (const locale of ['id', 'ja', 'ko', 'zh']) {
    assert.ok(dict[locale], `missing locale: ${locale}`);
    const missing = [];
    const empty = [];
    for (const key of enKeys) {
      if (!(key in dict[locale])) {
        missing.push(key);
      } else if (typeof dict[locale][key] !== 'string' || dict[locale][key].trim() === '') {
        empty.push(key);
      }
    }
    assert.deepEqual(missing, [], `locale ${locale} missing keys`);
    assert.deepEqual(empty, [], `locale ${locale} has empty values`);
  }
});

test('runtime JS files contain zero unsafe DOM or dynamic code execution sinks', () => {
  const files = collectJsFiles(ROOT);
  const violations = [];

  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/^\s*\/\//.test(line)) return;
      if (UNSAFE_DOM_RE.test(line)) {
        violations.push(`${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }

  assert.deepEqual(violations, [], `Unsafe DOM/eval patterns found:\n${violations.join('\n')}`);
});

test('manifest.json and dual-manifest build produce clean v2.0.0 Edge and Firefox packages', () => {
  const rootManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(rootManifest.version, '2.0.0');

  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build.js'), '--target=all'], {
    cwd: ROOT,
    stdio: 'pipe'
  });

  const edgeDir = path.join(ROOT, 'dist', 'edge');
  const firefoxDir = path.join(ROOT, 'dist', 'firefox');

  const edgeManifest = JSON.parse(fs.readFileSync(path.join(edgeDir, 'manifest.json'), 'utf8'));
  assert.equal(edgeManifest.version, '2.0.0');
  assert.equal(edgeManifest.background.service_worker, 'background.js');
  assert.equal(edgeManifest.browser_specific_settings, undefined);

  const ffManifest = JSON.parse(fs.readFileSync(path.join(firefoxDir, 'manifest.json'), 'utf8'));
  assert.equal(ffManifest.version, '2.0.0');
  assert.ok(Array.isArray(ffManifest.background.scripts));
  assert.equal(ffManifest.background.scripts[ffManifest.background.scripts.length - 1], 'background.js');
  assert.ok(ffManifest.browser_specific_settings?.gecko?.id);

  for (const dir of [edgeDir, firefoxDir]) {
    for (const forbidden of ['tests', '.github', 'README.md', 'docs', 'scripts']) {
      assert.equal(fs.existsSync(path.join(dir, forbidden)), false, `${path.basename(dir)} must not include ${forbidden}`);
    }
  }
});
