<div align="center">

<img src="icons/icon128.png" alt="TransChat" width="96" height="96" />

# TransChat

[![Release](https://img.shields.io/badge/release-v2.0.0-38bdf8?style=flat-square)](https://github.com/Zealotch/TransChat/releases/latest)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-27272a?style=flat-square)](#how-to-install)
[![Zero-Dependency](https://img.shields.io/badge/dependencies-zero-0ea5e9?style=flat-square)](#privacy--under-the-hood)
[![MIT License](https://img.shields.io/badge/license-MIT-10b981?style=flat-square)](LICENSE)

[Features](#features) • [Showcase](#showcase) • [Install](#how-to-install) • [FAQ](#faq) • [Privacy](#privacy--under-the-hood)

<br />

All-in-one YouTube translator & OCR extension for Live Chat, Feed Titles, Descriptions, Comments, Shorts, and On-Screen Text.  
Built to stay fast, native, and private — **zero dependencies, zero tracking, with optional Gemini AI (BYOK).**

</div>

<br />

## Features

- **YouTube Live Chat Overhaul:** Real-time Bilingual & Compact modes, adaptive SuperChat & Membership contrast, split SuperChats & Members drawer, Stream Pins, Quick Macros, and an instant Reply Language Picker.
- **Feed, Watch & Shorts Parity:** Translate Home/Sidebar/Search titles, Watch Main Titles (Auto or standalone 1-click icon button), On-Demand Video Descriptions (compact icon-only toolbar with Channel Exclude), Watch Comments, and YouTube Shorts Comments.
- **Context Menu Shadow DOM Popover:** Highlight any text and right-click for a clean Shadow DOM popup with Quick Target Switch, 1-click `✦ AI` upgrade, and contextual `+ Glossary`.
- **Thumbnail OCR & Video Snip OCR (`Alt+X`):** Capture text straight from video thumbnails or any region on the player without leaving YouTube.
- **Smart Glossary & Shared Watch Context:** Protect proper nouns with `⟦G0⟧` tokens, Auto-Learn recurring terms, toggle curated Preset Packs, and share active `/watch` title & channel context with Gemini AI (BYOK).
- **5 UI Languages & Global Accent:** Localized in `English`, `Bahasa Indonesia`, `日本語`, `한국어`, and `简体中文` with dynamic accent color sync across Popup, Feed, Comments, Live Chat, and Context Menu.
- **100% Pure DOM API:** Zero `innerHTML`, zero `eval`, zero bundlers — built cleanly for Chromium/Edge and Firefox AMO.

## Why TransChat?

| Default YouTube Experience | With TransChat |
| :--- | :--- |
| **Manual copy-pasting** live chat, descriptions, and comments | Inline real-time translation with Bilingual/Compact display and 1-click Reply translation. |
| **Unreadable foreign titles & thumbnails** across your feed | Auto feed translation plus standalone icon-only Watch Title & Description buttons and Thumbnail/Snip OCR (`Alt+X`). |
| **Broken proper nouns & slang** in machine translation | `⟦G0⟧` Smart Glossary protection, Preset Packs, and optional Gemini AI (BYOK) with Shared Watch Context. |
| **Cluttered, mismatched overlays** | Unified dark UI, adaptive SuperChat contrast, global accent theme, and 5 UI languages. |

## Showcase

<table align="center">
  <tr>
    <td align="center" valign="top" width="33%">
      <img src="docs/screenshots/Extensions_Overview.png" width="260" alt="TransChat Popup UI and Controls" />
      <br />
      <sub><strong>Popup UI &amp; Controls</strong><br />Clean tabbed interface with global accent sync.</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="docs/screenshots/LiveChat_Preview.png" width="260" alt="YouTube Live Chat Translation and Overlays" />
      <br />
      <sub><strong>YouTube Live Chat</strong><br />Adaptive SuperChat contrast, Stream Pins &amp; Reply Picker.</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <img src="docs/screenshots/Short_Comment.png" width="260" alt="YouTube Shorts Comments Parity" />
      <br />
      <sub><strong>YouTube Shorts Comments</strong><br />Native header controls, Auto/Manual toggle &amp; lazy replies.</sub>
    </td>
  </tr>
</table>

<table align="center">
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="docs/screenshots/Feed_Preview.png" width="420" alt="Home and Sidebar Feed Translation" />
      <br />
      <sub><strong>Feed Title Translation</strong> — Bilingual or replace badges with 1-click ✦ AI upgrade.</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <img src="docs/screenshots/Deskripsi_VIdeo.png" width="420" alt="On-Demand Video Description Translation" />
      <br />
      <sub><strong>On-Demand Description Translation</strong> — Auto-expand &amp; compact icon-only toolbar.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" colspan="2">
      <img src="docs/screenshots/Comment_Preview.png" width="640" alt="Watch Page Comments Translation" />
      <br />
      <sub><strong>Watch Page Comments</strong> — Native inline translation and revamped Reply Language Picker.</sub>
    </td>
  </tr>
</table>

## How to Install

<table align="center">
  <tr>
    <td align="center" width="33%">
      <strong>Firefox</strong>
      <br />
      <sub>Firefox Add-ons (AMO)<br /><em>(Coming Soon)</em></sub>
    </td>
    <td align="center" width="33%">
      <strong>Microsoft Edge</strong>
      <br />
      <sub>Edge Add-ons Store<br /><em>(Coming Soon)</em></sub>
    </td>
    <td align="center" width="33%">
      <a href="https://github.com/Zealotch/TransChat/releases/latest">
        <strong>Chrome / Brave / Vivaldi / Opera</strong>
      </a>
      <br />
      <sub>Manual .zip • GitHub Releases</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>Manual Installation for Chrome, Brave, Vivaldi &amp; Opera (.zip)</strong></summary>

<br />

1. Download the latest **`TransChat`** `.zip` archive from [**GitHub Releases**](https://github.com/Zealotch/TransChat/releases/latest).
2. Extract the `.zip` into a permanent folder (for example `Documents/TransChat`).
3. Open `chrome://extensions/` and turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder.

</details>

<details>
<summary><strong>Build from Source (Edge &amp; Firefox Dual-Manifest)</strong></summary>

<br />

```bash
node scripts/build.js --target=all
node --test
```

Outputs clean, store-ready packages to `dist/edge/` and `dist/firefox/` with zero `npm install` dependencies.

</details>

## FAQ

<details>
<summary><strong>Is TransChat free? Do I need a Gemini API key?</strong></summary>

Yes, TransChat works out of the box for free using public translation endpoints. Adding your own Gemini API key (BYOK) in **Settings** is completely optional and unlocks AI upgrades, context-aware translations, and Gemini Vision OCR.

</details>

<details>
<summary><strong>Do the Watch Title and Description translate buttons work when Feed Module is OFF?</strong></summary>

Yes. Both the Watch Title manual button and the compact icon-only Description toolbar work standalone whenever Master Power is active.

</details>

<details>
<summary><strong>How do I translate text inside a video or thumbnail?</strong></summary>

Press `Alt+X` to snip any region of a video player for instant OCR, or hover over a thumbnail and trigger Thumbnail OCR.

</details>

## Privacy & Under the Hood

TransChat runs locally in your browser with **no developer servers, no analytics, and no tracking**. Read the full [Privacy Policy](PRIVACY.md).

- **Strict Safe DOM Architecture:** Pure DOM APIs across all runtime scripts (`0 innerHTML`, `0 eval`, `0 new Function`), verified by `node --test`.
- **Cross-Browser Manifest V3:** Zero-dependency vanilla JS/CSS/HTML built via `scripts/build.js` for both Chromium/Edge (`service_worker`) and Firefox Gecko (`background.scripts`).
- **Links:** [Privacy Policy](PRIVACY.md) • [Changelog](CHANGELOG.md) • [MIT License](LICENSE) • [Releases](https://github.com/Zealotch/TransChat/releases/latest)
