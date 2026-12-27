# Privacy Policy — TransChat

**Effective Date:** Version 2.0.0

TransChat is a client-side browser extension designed with a strict local-first architecture.

## Data Collection
- **No backend servers:** TransChat does not operate any developer-owned server or database.
- **No analytics or telemetry:** TransChat does not collect usage metrics, crash reports, or browsing history.
- **No tracking:** TransChat does not sell, share, or transmit personal data to third-party advertisers or brokers.

## Third-Party API Requests
Translation and OCR requests are sent **directly from your browser** only to services enabled or triggered by you:
- **Google Translate GTX** (`translate.googleapis.com`, `clients1.google.com`, `clients5.google.com`) for fast text translation and romaji.
- **MyMemory API** (`api.mymemory.translated.net`) as an optional fallback when primary endpoints are unavailable.
- **OCR.space** (`api.ocr.space`) for optical character recognition when no Gemini API key is configured.
- **Google Gemini API** (`generativelanguage.googleapis.com`) **only** when you voluntarily provide your own Bring-Your-Own-Key (BYOK) Gemini API key. Your key is sent exclusively to Google's API via the `x-goog-api-key` HTTP header.

## Local Storage
All settings, custom glossaries, preset packs, channel exclusions, bookmarks, and text-only translation/OCR caches are stored locally in your browser using `chrome.storage.local`. Thumbnail images are never stored in cache.

## Permissions Justification
| Permission | Purpose |
| :--- | :--- |
| `storage` | Persist user settings, glossaries, bookmarks, and local translation cache. |
| `contextMenus` | Add a right-click menu entry to translate selected text or thumbnails. |
| `activeTab` | Capture the visible video region for on-demand Video Snip OCR. |
| `scripting` | Inject content helpers on demand when required for user-triggered actions. |
| `host_permissions` | Communicate with YouTube (`*.youtube.com`, `i.ytimg.com`) and direct translation/OCR API endpoints listed above. |
