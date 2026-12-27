#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const SCREENSHOTS_DIR = path.join(ROOT_DIR, 'docs', 'screenshots');
const OUT_DIR = path.join(ROOT_DIR, 'docs', 'Store_Preview');
const ICON_PATH = path.join(ROOT_DIR, 'icons', 'icon128.png');

function findBrowserExecutable() {
  const candidates = [
    process.env.TRANSCHAT_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Headless Edge/Chrome executable not found. Set TRANSCHAT_BROWSER env var.');
}

function toDataUri(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required image asset not found: ${filePath}`);
  }
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase() === '.jpg' ? 'jpeg' : 'png';
  return `data:image/${ext};base64,${buf.toString('base64')}`;
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) {
    throw new Error(`Invalid PNG generated: ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

function loadAssets() {
  return {
    icon: toDataUri(ICON_PATH),
    overview: toDataUri(path.join(SCREENSHOTS_DIR, 'Extensions_Overview.png')),
    livechat: toDataUri(path.join(SCREENSHOTS_DIR, 'LiveChat_Preview.png')),
    feed: toDataUri(path.join(SCREENSHOTS_DIR, 'Feed_Preview.png')),
    desc: toDataUri(path.join(SCREENSHOTS_DIR, 'Deskripsi_VIdeo.png')),
    comments: toDataUri(path.join(SCREENSHOTS_DIR, 'Comment_Preview.png')),
    shorts: toDataUri(path.join(SCREENSHOTS_DIR, 'Short_Comment.png'))
  };
}

function baseCss(width, height) {
  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background: #0b0f19;
      color: #f8fafc;
      font-family: "Segoe UI", Inter, system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }
    .canvas {
      position: relative;
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background:
        radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.16), transparent 46%),
        radial-gradient(circle at 86% 78%, rgba(236, 72, 153, 0.14), transparent 48%),
        radial-gradient(circle at 72% 16%, rgba(99, 102, 241, 0.16), transparent 44%),
        linear-gradient(145deg, #0b0f19 0%, #0d1322 52%, #090d16 100%);
    }
    .dot-grid {
      position: absolute;
      inset: 0;
      background-image: radial-gradient(rgba(148, 163, 184, 0.12) 1px, transparent 1px);
      background-size: 24px 24px;
      mask-image: radial-gradient(ellipse at center, rgba(0,0,0,0.85) 25%, transparent 92%);
      -webkit-mask-image: radial-gradient(ellipse at center, rgba(0,0,0,0.85) 25%, transparent 92%);
      pointer-events: none;
    }
    .vignette {
      position: absolute;
      inset: 0;
      background: radial-gradient(ellipse at 50% 45%, transparent 45%, rgba(4, 7, 15, 0.62) 100%);
      pointer-events: none;
    }
    .brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 13px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.84);
      border: 1px solid rgba(148, 163, 184, 0.22);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 0.01em;
      color: #e2e8f0;
    }
    .brand-pill img {
      width: 18px;
      height: 18px;
      border-radius: 4px;
    }
    .brand-pill .sep {
      color: #475569;
    }
    .brand-pill .tag {
      color: #38bdf8;
      font-weight: 600;
    }
    .grad {
      background: linear-gradient(100deg, #38bdf8 0%, #818cf8 55%, #f472b6 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .window {
      position: absolute;
      border-radius: 14px;
      background: #0f131c;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow:
        0 28px 70px rgba(0, 0, 0, 0.72),
        0 8px 24px rgba(0, 0, 0, 0.45),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .win-bar {
      height: 28px;
      flex: 0 0 28px;
      background: linear-gradient(180deg, #171d2b 0%, #121722 100%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      display: flex;
      align-items: center;
      padding: 0 12px;
      position: relative;
    }
    .win-dots {
      display: flex;
      gap: 6px;
    }
    .win-dots span {
      width: 8.5px;
      height: 8.5px;
      border-radius: 50%;
      opacity: 0.82;
    }
    .win-dots .r { background: #ef4444; }
    .win-dots .y { background: #f59e0b; }
    .win-dots .g { background: #10b981; }
    .win-title {
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      font-size: 11px;
      font-weight: 600;
      color: #94a3b8;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .win-body {
      flex: 1 1 auto;
      position: relative;
      overflow: hidden;
      background: #0d1017;
    }
    .win-body img {
      display: block;
      width: 100%;
      height: 100%;
    }
    .pill-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.2);
      font-size: 13.5px;
      font-weight: 600;
      color: #e2e8f0;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28);
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }
    .dot.sky { background: #38bdf8; box-shadow: 0 0 8px rgba(56, 189, 248, 0.7); }
    .dot.purple { background: #a855f7; box-shadow: 0 0 8px rgba(168, 85, 247, 0.7); }
    .dot.emerald { background: #10b981; box-shadow: 0 0 8px rgba(16, 185, 129, 0.7); }
    .dot.pink { background: #ec4899; box-shadow: 0 0 8px rgba(236, 72, 153, 0.7); }
    .slide-header {
      position: absolute;
      top: 34px;
      left: 56px;
      right: 56px;
      z-index: 5;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .slide-header-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .slide-h1 {
      font-size: 36px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.12;
      color: #f8fafc;
    }
    .slide-sub {
      font-size: 16.5px;
      color: #94a3b8;
      font-weight: 450;
      line-height: 1.4;
    }
    .info-card {
      background: rgba(15, 23, 42, 0.76);
      border: 1px solid rgba(148, 163, 184, 0.16);
      border-radius: 14px;
      padding: 18px 20px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    }
    .info-card-title {
      font-size: 15.5px;
      font-weight: 700;
      color: #f1f5f9;
      margin-bottom: 5px;
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .info-card-desc {
      font-size: 13.5px;
      line-height: 1.48;
      color: #94a3b8;
    }
    .badge-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      flex: 0 0 28px;
    }
    .badge-sky { background: rgba(56, 189, 248, 0.16); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.32); }
    .badge-purple { background: rgba(168, 85, 247, 0.16); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.32); }
    .badge-emerald { background: rgba(16, 185, 129, 0.16); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.32); }
    .badge-pink { background: rgba(236, 72, 153, 0.16); color: #f472b6; border: 1px solid rgba(236, 72, 153, 0.32); }
  `;
}

function wrapHtml(width, height, extraCss, bodyHtml) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    ${baseCss(width, height)}
    ${extraCss}
  </style>
</head>
<body>
  <div class="canvas">
    <div class="dot-grid"></div>
    <div class="vignette"></div>
    ${bodyHtml}
  </div>
</body>
</html>`;
}

function buildSlides(assets) {
  return [
    {
      name: '01_hero_livechat.png',
      width: 1280,
      height: 800,
      html: wrapHtml(
        1280,
        800,
        `
        .left-col {
          position: absolute;
          left: 56px;
          top: 0;
          bottom: 0;
          width: 530px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 22px;
          z-index: 4;
        }
        .brand-row {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .brand-icon {
          width: 54px;
          height: 54px;
          border-radius: 13px;
          box-shadow: 0 12px 28px rgba(56, 189, 248, 0.28);
        }
        .brand-name {
          font-size: 24px;
          font-weight: 800;
          letter-spacing: -0.02em;
        }
        .ver-chip {
          font-size: 12px;
          font-weight: 700;
          color: #38bdf8;
          background: rgba(56, 189, 248, 0.14);
          border: 1px solid rgba(56, 189, 248, 0.34);
          padding: 4px 10px;
          border-radius: 999px;
        }
        .hero-h1 {
          font-size: 46px;
          font-weight: 800;
          line-height: 1.09;
          letter-spacing: -0.032em;
        }
        .hero-sub {
          font-size: 18px;
          line-height: 1.52;
          color: #94a3b8;
        }
        .meta-line {
          font-size: 13px;
          color: #64748b;
          font-weight: 600;
          letter-spacing: 0.015em;
          margin-top: 6px;
        }
        .hero-glow {
          position: absolute;
          right: 120px;
          top: 140px;
          width: 520px;
          height: 520px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(56, 189, 248, 0.22) 0%, rgba(99, 102, 241, 0.12) 45%, transparent 72%);
          filter: blur(28px);
          pointer-events: none;
        }
        .chat-win {
          left: 616px;
          top: 44px;
          width: 344px;
          height: 712px;
          z-index: 4;
        }
        .chat-win img {
          object-fit: cover;
          object-position: top center;
        }
        .popup-win {
          right: 44px;
          top: 168px;
          width: 286px;
          height: 444px;
          z-index: 5;
          border-color: rgba(56, 189, 248, 0.28);
        }
        .popup-win img {
          object-fit: cover;
          object-position: top center;
        }
        `,
        `
        <div class="hero-glow"></div>
        <div class="left-col">
          <div class="brand-row">
            <img class="brand-icon" src="${assets.icon}" alt="TransChat" />
            <span class="brand-name">TransChat</span>
            <span class="ver-chip">v2.0.0</span>
          </div>
          <h1 class="hero-h1">Real-Time YouTube<br /><span class="grad">Live Chat Translator</span></h1>
          <p class="hero-sub">Bilingual mode, SuperChats &amp; Members split, Stream Pins &amp; Quick Macros — fast, native, and private.</p>
          <div class="pill-row">
            <div class="pill"><span class="dot sky"></span>Google Translate</div>
            <div class="pill"><span class="dot purple"></span>Gemini AI (BYOK)</div>
            <div class="pill"><span class="dot emerald"></span>Smart Glossary</div>
          </div>
          <div class="meta-line">Manifest V3 &bull; Zero Dependencies &bull; Chrome, Edge &amp; Firefox</div>
        </div>
        <div class="window chat-win">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">YouTube Live Chat</div>
          </div>
          <div class="win-body"><img src="${assets.livechat}" alt="Live Chat Preview" /></div>
        </div>
        <div class="window popup-win">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">TransChat Popup</div>
          </div>
          <div class="win-body"><img src="${assets.overview}" alt="Popup Controls" /></div>
        </div>
        `
      )
    },
    {
      name: '02_feed_watch.png',
      width: 1280,
      height: 800,
      html: wrapHtml(
        1280,
        800,
        `
        .feed-win {
          left: 56px;
          top: 170px;
          width: 714px;
          height: 326px;
          z-index: 4;
        }
        .feed-win img {
          object-fit: cover;
          object-position: center;
        }
        .feed-side {
          position: absolute;
          left: 792px;
          right: 56px;
          top: 170px;
          height: 326px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 14px;
          z-index: 4;
        }
        .desc-side {
          position: absolute;
          left: 56px;
          top: 514px;
          width: 400px;
          height: 248px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 14px;
          z-index: 4;
        }
        .desc-win {
          right: 56px;
          top: 514px;
          width: 746px;
          height: 248px;
          z-index: 4;
        }
        .desc-win img {
          object-fit: cover;
          object-position: top left;
        }
        .info-card.compact {
          padding: 15px 18px;
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        `,
        `
        <div class="slide-header">
          <div class="slide-header-top">
            <div class="brand-pill"><img src="${assets.icon}" alt="" /><span>TransChat</span><span class="sep">/</span><span class="tag">Feed &amp; Watch</span></div>
            <div class="pill" style="padding: 6px 13px; font-size: 12.5px;"><span class="dot sky"></span>Home &bull; Sidebar &bull; Search &bull; Watch</div>
          </div>
          <div class="slide-h1">Translate YouTube Feeds &amp; <span class="grad">Video Descriptions</span></div>
          <div class="slide-sub">Auto-translate foreign titles on Home/Sidebar, plus standalone icon-only Description translator.</div>
        </div>

        <div class="window feed-win">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">Home &amp; Sidebar Feed Titles</div>
          </div>
          <div class="win-body"><img src="${assets.feed}" alt="Feed Preview" /></div>
        </div>

        <div class="feed-side">
          <div class="info-card compact">
            <div class="info-card-title"><span class="badge-icon badge-sky">&#127760;</span>Bilingual or Replace Badges</div>
            <div class="info-card-desc">Instantly translates Japanese, Korean, and Chinese titles across Home, Sidebar, and Search feeds.</div>
          </div>
          <div class="info-card compact">
            <div class="info-card-title"><span class="badge-icon badge-purple">&#10022;</span>1-Click AI Upgrade &amp; Snip OCR</div>
            <div class="info-card-desc">Refine any title with Gemini AI (BYOK) or press <strong>Alt+X</strong> to OCR text directly from thumbnails &amp; video.</div>
          </div>
        </div>

        <div class="desc-side">
          <div class="info-card compact">
            <div class="info-card-title"><span class="badge-icon badge-emerald">&#128196;</span>Standalone Icon Toolbar</div>
            <div class="info-card-desc">Compact 1-click translate &amp; channel-exclude icons work independently even when Feed auto-translate is off.</div>
          </div>
          <div class="info-card compact">
            <div class="info-card-title"><span class="badge-icon badge-pink">&#9889;</span>Auto-Expand Descriptions</div>
            <div class="info-card-desc">Preserves clickable timestamps, hashtags, and links cleanly alongside the original text.</div>
          </div>
        </div>

        <div class="window desc-win">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">On-Demand Video Description Translation</div>
          </div>
          <div class="win-body"><img src="${assets.desc}" alt="Video Description Preview" /></div>
        </div>
        `
      )
    },
    {
      name: '03_comments_shorts.png',
      width: 1280,
      height: 800,
      html: wrapHtml(
        1280,
        800,
        `
        .watch-win {
          left: 56px;
          top: 174px;
          width: 782px;
          height: 580px;
          z-index: 4;
        }
        .watch-win .win-body {
          background: #0f0f0f;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .watch-win img {
          object-fit: contain;
          object-position: center;
        }
        .shorts-win {
          right: 56px;
          top: 174px;
          width: 362px;
          height: 580px;
          z-index: 4;
          border-color: rgba(56, 189, 248, 0.24);
        }
        .shorts-win img {
          object-fit: cover;
          object-position: top center;
        }
        `,
        `
        <div class="slide-header">
          <div class="slide-header-top">
            <div class="brand-pill"><img src="${assets.icon}" alt="" /><span>TransChat</span><span class="sep">/</span><span class="tag">Comments &amp; Shorts</span></div>
            <div class="pill-row">
              <div class="pill" style="padding: 6px 12px; font-size: 12.5px;"><span class="dot sky"></span>Auto / Manual Toggle</div>
              <div class="pill" style="padding: 6px 12px; font-size: 12.5px;"><span class="dot emerald"></span>Lazy Reply Translation</div>
            </div>
          </div>
          <div class="slide-h1">Native <span class="grad">Comments &amp; Shorts</span> Parity</div>
          <div class="slide-sub">Seamless monochrome controls that blend natively with YouTube Watch &amp; Shorts panels.</div>
        </div>

        <div class="window watch-win">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">YouTube Watch Page Comments</div>
          </div>
          <div class="win-body"><img src="${assets.comments}" alt="Watch Page Comments" /></div>
        </div>

        <div class="window shorts-win">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">YouTube Shorts Comments</div>
          </div>
          <div class="win-body"><img src="${assets.shorts}" alt="Shorts Comments" /></div>
        </div>
        `
      )
    },
    {
      name: '04_popup_control.png',
      width: 1280,
      height: 800,
      html: wrapHtml(
        1280,
        800,
        `
        .left-stack {
          position: absolute;
          left: 56px;
          top: 52px;
          bottom: 52px;
          width: 654px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 18px;
          z-index: 4;
        }
        .cards {
          display: flex;
          flex-direction: column;
          gap: 14px;
          margin-top: 8px;
        }
        .popup-glow {
          position: absolute;
          right: 60px;
          top: 120px;
          width: 480px;
          height: 540px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(56, 189, 248, 0.24) 0%, rgba(99, 102, 241, 0.14) 50%, transparent 74%);
          filter: blur(26px);
          pointer-events: none;
        }
        .popup-hero {
          right: 68px;
          top: 62px;
          width: 446px;
          height: 676px;
          z-index: 4;
          border-color: rgba(56, 189, 248, 0.3);
        }
        .popup-hero img {
          object-fit: cover;
          object-position: top center;
        }
        `,
        `
        <div class="popup-glow"></div>
        <div class="left-stack">
          <div>
            <div class="brand-pill" style="margin-bottom: 16px;"><img src="${assets.icon}" alt="" /><span>TransChat</span><span class="sep">/</span><span class="tag">Popup &amp; Privacy</span></div>
            <div class="slide-h1" style="font-size: 40px; margin-bottom: 10px;">Full Control, <span class="grad">5 Languages</span> &amp; Custom Accent</div>
            <div class="slide-sub">Zero-config default, custom glossary packs, 5 UI languages, and 100% local privacy.</div>
          </div>
          <div class="cards">
            <div class="info-card">
              <div class="info-card-title"><span class="badge-icon badge-sky">&#128218;</span>Smart Glossary &amp; Preset Packs</div>
              <div class="info-card-desc">Protect VTuber names, game terms, and slang using <code>&#10647;G0&#10648;</code> tokens with Auto-Learn &amp; one-click presets.</div>
            </div>
            <div class="info-card">
              <div class="info-card-title"><span class="badge-icon badge-purple">&#127912;</span>5 UI Languages &amp; Global Accent Sync</div>
              <div class="info-card-desc">Full localization in English, Bahasa Indonesia, &#26085;&#26412;&#35486;, &#54620;&#44397;&#50612;, and &#31616;&#20307;&#20013;&#25991; with synced accent themes everywhere.</div>
            </div>
            <div class="info-card">
              <div class="info-card-title"><span class="badge-icon badge-emerald">&#128274;</span>100% Local Privacy &amp; Pure DOM API</div>
              <div class="info-card-desc">Zero tracking, zero developer servers, zero dependencies &mdash; works free out of the box with optional Gemini AI (BYOK).</div>
            </div>
          </div>
        </div>

        <div class="window popup-hero">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">TransChat Extension Popup</div>
          </div>
          <div class="win-body"><img src="${assets.overview}" alt="TransChat Popup UI" /></div>
        </div>
        `
      )
    },
    {
      name: 'promo_tile_440x280.png',
      width: 440,
      height: 280,
      html: wrapHtml(
        440,
        280,
        `
        .tile-frame {
          position: absolute;
          inset: 10px;
          border-radius: 14px;
          border: 1px solid rgba(148, 163, 184, 0.16);
          background: rgba(15, 23, 42, 0.34);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 20px 26px;
          gap: 11px;
          z-index: 3;
        }
        .tile-icon {
          width: 64px;
          height: 64px;
          border-radius: 16px;
          box-shadow: 0 12px 28px rgba(56, 189, 248, 0.35);
        }
        .tile-title {
          font-size: 32px;
          font-weight: 800;
          letter-spacing: -0.03em;
          line-height: 1.05;
          color: #f8fafc;
        }
        .tile-tag {
          font-size: 13.5px;
          line-height: 1.38;
          color: #cbd5e1;
          max-width: 320px;
          font-weight: 500;
        }
        .tile-chip {
          margin-top: 2px;
          padding: 4px 11px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
          color: #38bdf8;
          background: rgba(56, 189, 248, 0.12);
          border: 1px solid rgba(56, 189, 248, 0.3);
          letter-spacing: 0.02em;
        }
        `,
        `
        <div class="tile-frame">
          <img class="tile-icon" src="${assets.icon}" alt="TransChat" />
          <div class="tile-title">TransChat</div>
          <div class="tile-tag">YouTube Live Chat, Feed &amp; Comments Translator</div>
          <div class="tile-chip">Manifest V3 &bull; Free &amp; Private</div>
        </div>
        `
      )
    },
    {
      name: 'github_banner_1280x640.png',
      width: 1280,
      height: 640,
      html: wrapHtml(
        1280,
        640,
        `
        .banner-left {
          position: absolute;
          left: 56px;
          top: 0;
          bottom: 0;
          width: 530px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 18px;
          z-index: 4;
        }
        .banner-brand {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .banner-icon {
          width: 56px;
          height: 56px;
          border-radius: 14px;
          box-shadow: 0 12px 30px rgba(56, 189, 248, 0.3);
        }
        .banner-name {
          font-size: 28px;
          font-weight: 800;
          letter-spacing: -0.025em;
        }
        .banner-ver {
          font-size: 12px;
          font-weight: 700;
          color: #38bdf8;
          background: rgba(56, 189, 248, 0.14);
          border: 1px solid rgba(56, 189, 248, 0.34);
          padding: 4px 10px;
          border-radius: 999px;
        }
        .banner-h1 {
          font-size: 40px;
          font-weight: 800;
          line-height: 1.12;
          letter-spacing: -0.03em;
        }
        .banner-sub {
          font-size: 16.5px;
          line-height: 1.5;
          color: #94a3b8;
        }
        .banner-meta {
          font-size: 12.5px;
          font-weight: 600;
          color: #64748b;
          margin-top: 2px;
        }
        .b-chat {
          left: 622px;
          top: 40px;
          width: 280px;
          height: 560px;
          z-index: 4;
        }
        .b-chat img { object-fit: cover; object-position: top center; }
        .b-feed {
          left: 920px;
          top: 40px;
          width: 312px;
          height: 158px;
          z-index: 4;
        }
        .b-feed img { object-fit: cover; object-position: center; }
        .b-popup {
          left: 920px;
          top: 214px;
          width: 312px;
          height: 386px;
          z-index: 4;
          border-color: rgba(56, 189, 248, 0.28);
        }
        .b-popup img { object-fit: cover; object-position: top center; }
        `,
        `
        <div class="banner-left">
          <div class="banner-brand">
            <img class="banner-icon" src="${assets.icon}" alt="TransChat" />
            <span class="banner-name">TransChat</span>
            <span class="banner-ver">v2.0.0</span>
          </div>
          <h1 class="banner-h1">All-in-One YouTube<br /><span class="grad">Translator &amp; OCR</span></h1>
          <p class="banner-sub">Fast, native, and private inline translation for Live Chat, Feed Titles, Descriptions, Comments, Shorts &amp; On-Screen Text.</p>
          <div class="pill-row">
            <div class="pill" style="padding: 7px 12px; font-size: 13px;"><span class="dot sky"></span>Live Chat</div>
            <div class="pill" style="padding: 7px 12px; font-size: 13px;"><span class="dot purple"></span>Feeds &amp; Descriptions</div>
            <div class="pill" style="padding: 7px 12px; font-size: 13px;"><span class="dot emerald"></span>Comments &amp; Shorts</div>
            <div class="pill" style="padding: 7px 12px; font-size: 13px;"><span class="dot pink"></span>Snip OCR &amp; Gemini AI</div>
          </div>
          <div class="banner-meta">Zero Dependencies &bull; 100% Pure DOM API &bull; Chrome, Edge &amp; Firefox MV3</div>
        </div>

        <div class="window b-chat">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">Live Chat</div>
          </div>
          <div class="win-body"><img src="${assets.livechat}" alt="Live Chat" /></div>
        </div>

        <div class="window b-feed">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">Feed Translation</div>
          </div>
          <div class="win-body"><img src="${assets.feed}" alt="Feed Translation" /></div>
        </div>

        <div class="window b-popup">
          <div class="win-bar">
            <div class="win-dots"><span class="r"></span><span class="y"></span><span class="g"></span></div>
            <div class="win-title">Popup Controls</div>
          </div>
          <div class="win-body"><img src="${assets.overview}" alt="Popup Controls" /></div>
        </div>
        `
      )
    }
  ];
}

function capturePng(browserPath, htmlPath, outPath, winW, winH, profileDir) {
  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--force-device-scale-factor=1',
    `--user-data-dir=${profileDir}`,
    `--window-size=${winW},${winH}`,
    `--screenshot=${outPath}`,
    fileUrl
  ];
  execFileSync(browserPath, args, { stdio: 'pipe', timeout: 30000 });
  return readPngDimensions(outPath);
}

function renderSlide(browserPath, slide, tmpDir) {
  const htmlPath = path.join(tmpDir, `${slide.name}.html`);
  const outPath = path.join(OUT_DIR, slide.name);
  const profileDir = path.join(tmpDir, `profile_${slide.name.replace(/\W+/g, '_')}`);
  fs.writeFileSync(htmlPath, slide.html, 'utf8');

  let dims = capturePng(browserPath, htmlPath, outPath, slide.width, slide.height, profileDir);
  if (dims.width !== slide.width || dims.height !== slide.height) {
    const adjW = slide.width + (slide.width - dims.width);
    const adjH = slide.height + (slide.height - dims.height);
    dims = capturePng(browserPath, htmlPath, outPath, adjW, adjH, profileDir);
  }
  if (dims.width !== slide.width || dims.height !== slide.height) {
    throw new Error(`Dimension mismatch for ${slide.name}: expected ${slide.width}x${slide.height}, got ${dims.width}x${dims.height}`);
  }
  return dims;
}

function main() {
  const browserPath = findBrowserExecutable();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const assets = loadAssets();
  const slides = buildSlides(assets);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'transchat-store-'));

  try {
    console.log(`[Store Assets] Renderer: ${browserPath}`);
    for (const slide of slides) {
      const dims = renderSlide(browserPath, slide, tmpDir);
      const kb = (fs.statSync(path.join(OUT_DIR, slide.name)).size / 1024).toFixed(1);
      console.log(`  OK ${slide.name} (${dims.width}x${dims.height}, ${kb} KB)`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (err) {
  console.error('[Store Assets] FAILED:', err.message);
  process.exit(1);
}
