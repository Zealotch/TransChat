# Changelog

## [2.0.0]

### Architecture & Cross-Browser Support
- Modularized background engine into zero-dependency testable modules under `lib/bg/` (`constants.js`, `cache.js`, `glossary.js`, `gtx.js`, `gemini.js`).
- Modularized YouTube Feed logic into `lib/feed/` (`helpers.js`, `watch-title.js`, `ocr.js`) with a thin `content-feed.js` orchestrator.
- Added zero-dependency dual-manifest build script (`scripts/build.js`) generating clean `dist/edge/` and `dist/firefox/` packages.
- Added Firefox MV3 Event Page compatibility and `@supports (-moz-appearance: none)` slim scrollbar parity.

### Security & Compliance
- Eliminated all `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, and `new Function` usage across runtime scripts (100% Pure DOM API for Firefox AMO compliance).
- Minimized permissions to `storage`, `contextMenus`, `activeTab`, and `scripting`.
- Moved Gemini API key transmission from URL query strings to the `x-goog-api-key` HTTP header.

### Features
- Live Chat UI overhaul with adaptive SuperChat contrast, streamlined toolbar, overlay pickers, and role badge cleanup.
- Full YouTube Shorts comment parity with flat native control bar and scoped auto-translate observer.
- On-demand Watch Title manual translate button with dedicated SPA observer and bounded retries.
- Selection / Context Menu translation popover built in Shadow DOM with dynamic target switch and AI upgrade.
- Zero-Kanji Smart Glossary (`⟦G0⟧` non-Latin protection + single-pass Unicode-safe Latin output matching + preset packs + auto-learn).
- Shared Watch Context ("Satu Otak") linking `/watch` metadata with Live Chat and Comments translations.
- Unified 5-language i18n (`en`, `id`, `ja`, `ko`, `zh`) and dynamic global accent theme (`--tc-accent`).

### Testing & CI
- Added zero-dependency `node:test` suite under `tests/` covering glossary, LRU cache, background engines, feed helpers, i18n parity, security sinks, and dual-manifest builds.
- Added GitHub Actions workflows for CI (`.github/workflows/ci.yml`) and tagged releases (`.github/workflows/release.yml`).
