#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

// Strict runtime allowlist (never copies .git, dist, scripts, tests, docs, or legacy dead files)
const ROOT_FILES = [
  'background.js',
  'content-chat.js',
  'content-comments.js',
  'content-context.js',
  'content-feed.js'
];

const RUNTIME_DIRS = ['lib', 'popup', 'styles', 'icons'];

const EXCLUDED_REL_PATHS = new Set([
  'lib/cache.js',
  'lib/dictionary.js',
  'styles/injected-twitch.css'
]);

const EXCLUDED_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  '.gitignore',
  'node_modules'
]);

// Must match importScripts(...) order in background.js exactly
const FIREFOX_BACKGROUND_SCRIPTS = [
  'lib/glossary-presets.js',
  'lib/bg/constants.js',
  'lib/bg/cache.js',
  'lib/bg/glossary.js',
  'lib/bg/gtx.js',
  'lib/bg/gemini.js',
  'background.js'
];

const GECKO_SETTINGS = {
  id: 'transchat@zealotch.dev',
  strict_min_version: '121.0',
      data_collection_permissions: { required: ['websiteContent'] }
};

function parseTargetArg(argv) {
  const flag = argv.find((a) => a.startsWith('--target='));
  if (!flag) return 'all';
  const val = flag.slice('--target='.length).trim().toLowerCase();
  if (val !== 'edge' && val !== 'firefox' && val !== 'all') {
    throw new Error(`Invalid --target value "${val}". Expected: edge | firefox | all`);
  }
  return val;
}

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function copyDirFiltered(srcDir, destDir, relBase) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (EXCLUDED_NAMES.has(entry.name)) continue;
    if (entry.name.endsWith('.md') || entry.name.endsWith('.zip')) continue;

    const relPath = toPosix(path.join(relBase, entry.name));
    if (EXCLUDED_REL_PATHS.has(relPath)) continue;

    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      count += copyDirFiltered(srcPath, destPath, relPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

function buildEdgeManifest(baseManifest) {
  const manifest = JSON.parse(JSON.stringify(baseManifest));
  manifest.background = { service_worker: 'background.js' };
  delete manifest.browser_specific_settings;
  return manifest;
}

function buildFirefoxManifest(baseManifest) {
  const manifest = JSON.parse(JSON.stringify(baseManifest));
  manifest.background = { scripts: [...FIREFOX_BACKGROUND_SCRIPTS] };
  manifest.browser_specific_settings = {
    gecko: { ...GECKO_SETTINGS }
  };
  return manifest;
}

function collectManifestAssetPaths(manifest) {
  const refs = new Set();

  if (manifest.background?.service_worker) {
    refs.add(manifest.background.service_worker);
  }
  if (Array.isArray(manifest.background?.scripts)) {
    for (const s of manifest.background.scripts) refs.add(s);
  }
  if (Array.isArray(manifest.content_scripts)) {
    for (const cs of manifest.content_scripts) {
      if (Array.isArray(cs.js)) cs.js.forEach((f) => refs.add(f));
      if (Array.isArray(cs.css)) cs.css.forEach((f) => refs.add(f));
    }
  }
  if (manifest.action?.default_popup) {
    refs.add(manifest.action.default_popup);
  }
  const iconMaps = [manifest.icons, manifest.action?.default_icon];
  for (const map of iconMaps) {
    if (map && typeof map === 'object') {
      for (const p of Object.values(map)) {
        if (typeof p === 'string') refs.add(p);
      }
    }
  }
  return Array.from(refs);
}

function verifyDistManifest(targetDir, manifest, targetName) {
  const missing = [];
  for (const relPath of collectManifestAssetPaths(manifest)) {
    const absPath = path.join(targetDir, relPath);
    if (!fs.existsSync(absPath)) {
      missing.push(relPath);
    }
  }
  if (missing.length > 0) {
    throw new Error(`[${targetName}] Manifest references missing files in dist/${targetName}: ${missing.join(', ')}`);
  }
}

function buildTarget(targetName, baseManifest) {
  const targetDir = path.join(DIST_DIR, targetName);
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });

  let copiedFiles = 0;

  for (const file of ROOT_FILES) {
    const src = path.join(ROOT_DIR, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Required runtime file missing: ${file}`);
    }
    fs.copyFileSync(src, path.join(targetDir, file));
    copiedFiles++;
  }

  for (const dir of RUNTIME_DIRS) {
    copiedFiles += copyDirFiltered(path.join(ROOT_DIR, dir), path.join(targetDir, dir), dir);
  }

  const outManifest = targetName === 'firefox'
    ? buildFirefoxManifest(baseManifest)
    : buildEdgeManifest(baseManifest);

  fs.writeFileSync(
    path.join(targetDir, 'manifest.json'),
    JSON.stringify(outManifest, null, 2) + '\n',
    'utf8'
  );
  copiedFiles++;

  verifyDistManifest(targetDir, outManifest, targetName);

  console.log(`[TransChat Build] dist/${targetName} ready (${copiedFiles} files, v${outManifest.version})`);
}

function main() {
  const target = parseTargetArg(process.argv.slice(2));
  const manifestPath = path.join(ROOT_DIR, 'manifest.json');
  const baseManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const targets = target === 'all' ? ['edge', 'firefox'] : [target];
  for (const t of targets) {
    buildTarget(t, baseManifest);
  }
}

try {
  main();
} catch (err) {
  console.error('[TransChat Build] FAILED:', err.message);
  process.exit(1);
}
