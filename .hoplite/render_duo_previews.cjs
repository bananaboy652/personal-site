const { chromium } = require('/tmp/hoplite/shots/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');

const FONTS_DIR = '/tmp/hoplite/shots/fonts';
const BASE_DIR = '/tmp/hoplite/shots/final';
const OUT_DIR = '/tmp/hoplite/shots/final-v3';
const VERIFY_DIR = '/tmp/verify/duo';
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(VERIFY_DIR, { recursive: true });

const ICONS = {
  phone: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#65f279"/><stop offset="100%" stop-color="#27c840"/></linearGradient></defs><rect width="120" height="120" fill="url(#g1)"/><path d="M40 31c-4 0-9 5-10 10-2 12 7 29 19 41s29 21 41 19c5-1 10-6 10-10l-1-10c0-3-3-5-6-6l-13-3c-3-1-6 0-8 2l-4 5c-9-5-17-13-22-22l5-4c2-2 3-5 2-8l-3-13c-1-3-3-6-6-6l-4 5z" fill="#fff"/></svg>`,
  facetime: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#65f279"/><stop offset="100%" stop-color="#22c53b"/></linearGradient></defs><rect width="120" height="120" fill="url(#g2)"/><rect x="24" y="38" width="48" height="44" rx="11" fill="#fff"/><path d="M76 52l20-12c2-1 4 0 4 3v34c0 3-2 4-4 3L76 68V52z" fill="#fff"/></svg>`,
  calendar: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><text x="60" y="38" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="600" fill="#ff3b30">WED</text><text x="60" y="96" text-anchor="middle" font-family="sans-serif" font-size="62" font-weight="300" fill="#1c1c1e">9</text></svg>`,
  camera: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e5e5ea"/><stop offset="100%" stop-color="#9a9aa0"/></linearGradient></defs><rect width="120" height="120" fill="url(#g3)"/><path d="M24 44h16l6-9h28l6 9h16c4 0 7 3 7 7v36c0 4-3 7-7 7H24c-4 0-7-3-7-7V51c0-4 3-7 7-7z" fill="#2c2c2e"/><circle cx="60" cy="68" r="18" fill="#141416" stroke="#c7c7cc" stroke-width="3"/><circle cx="60" cy="68" r="9" fill="#2c446e"/><circle cx="90" cy="54" r="3.5" fill="#ffd60a"/></svg>`,
  notes: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><rect width="120" height="34" fill="#ffcc00"/><line x1="0" y1="34" x2="120" y2="34" stroke="#d1d1d6" stroke-width="2" stroke-dasharray="4 4"/><line x1="16" y1="58" x2="104" y2="58" stroke="#e5e5ea" stroke-width="2.5"/><line x1="16" y1="78" x2="104" y2="78" stroke="#e5e5ea" stroke-width="2.5"/><line x1="16" y1="98" x2="104" y2="98" stroke="#e5e5ea" stroke-width="2.5"/></svg>`,
  photos: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/>` +
    [['#ff9500',0],['#ffcc00',45],['#34c759',90],['#30b0c7',135],['#007aff',180],['#5856d6',225],['#af52de',270],['#ff2d55',315]]
      .map(([c,a]) => `<rect x="50" y="16" width="20" height="38" rx="10" fill="${c}" opacity="0.86" transform="rotate(${a} 60 60)"/>`).join('') + `</svg>`,
  weather: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2c7be5"/><stop offset="100%" stop-color="#6db8ff"/></linearGradient></defs><rect width="120" height="120" fill="url(#g4)"/><circle cx="48" cy="48" r="20" fill="#ffd60a"/><path d="M40 86h44a16 16 0 0 0 2-32 22 22 0 0 0-42-5 15 15 0 0 0-4 37z" fill="#fff" opacity="0.96"/></svg>`,
  maps: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#f2f2f7"/><rect x="0" y="0" width="52" height="58" fill="#82e085"/><rect x="52" y="0" width="68" height="44" fill="#ffd86b"/><rect x="64" y="44" width="56" height="76" fill="#70b5ff"/><path d="M56 0v120M0 54h120" stroke="#fff" stroke-width="11"/><circle cx="72" cy="72" r="22" fill="#007aff" stroke="#fff" stroke-width="4"/><path d="M72 58l10 24-10-5-10 5z" fill="#fff"/></svg>`,
  appstore: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g5" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#35b5ff"/><stop offset="100%" stop-color="#0a66ff"/></linearGradient></defs><rect width="120" height="120" fill="url(#g5)"/><g stroke="#fff" stroke-width="9" stroke-linecap="round"><line x1="60" y1="26" x2="32" y2="86"/><line x1="60" y1="26" x2="88" y2="86"/><line x1="26" y1="72" x2="94" y2="72"/></g></svg>`,
  settings: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g6" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c4c4cc"/><stop offset="100%" stop-color="#76767e"/></linearGradient></defs><rect width="120" height="120" fill="url(#g6)"/><circle cx="60" cy="60" r="34" fill="none" stroke="#3a3a3c" stroke-width="10" stroke-dasharray="10 7.8"/><circle cx="60" cy="60" r="24" fill="none" stroke="#e5e5ea" stroke-width="6"/><circle cx="60" cy="60" r="10" fill="#48484a"/></svg>`,
  clock: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#1c1c1e"/><circle cx="60" cy="60" r="46" fill="#fff"/><line x1="60" y1="60" x2="60" y2="28" stroke="#1c1c1e" stroke-width="4.5" stroke-linecap="round"/><line x1="60" y1="60" x2="84" y2="66" stroke="#1c1c1e" stroke-width="4.5" stroke-linecap="round"/><line x1="60" y1="60" x2="40" y2="80" stroke="#ff9500" stroke-width="2.5" stroke-linecap="round"/><circle cx="60" cy="60" r="4" fill="#ff9500"/></svg>`,
  health: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><path d="M76 30c-9 0-15 6-16 10-1-4-7-10-16-10-10 0-18 8-18 19 0 19 34 39 34 39s34-20 34-39c0-11-8-19-18-19z" fill="#ff2d55"/></svg>`,
  reminders: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/>` +
    [['#007aff',36],['#ff3b30',60],['#ff9500',84]]
      .map(([c,y]) => `<circle cx="28" cy="${y}" r="8" fill="${c}"/><line x1="46" y1="${y}" x2="98" y2="${y}" stroke="#d1d1d6" stroke-width="5" stroke-linecap="round"/>`).join('') + `</svg>`,
  mail: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g7" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2b8aff"/><stop offset="100%" stop-color="#1ac6ff"/></linearGradient></defs><rect width="120" height="120" fill="url(#g7)"/><rect x="20" y="34" width="80" height="52" rx="8" fill="#fff"/><path d="M22 37l38 29 38-29" fill="none" stroke="#249cff" stroke-width="5" stroke-linejoin="round"/></svg>`,
  news: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><path d="M26 92V28h16l36 44V28h16v64H78L42 48v44H26z" fill="#fa2d48"/></svg>`,
  tv: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#141416"/><text x="60" y="74" text-anchor="middle" font-family="sans-serif" font-size="42" font-weight="600" fill="#fff">tv</text></svg>`,
  stocks: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#1c1c1e"/><polyline points="12,86 34,68 50,76 72,38 92,56 108,30" fill="none" stroke="#30d158" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  calc: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#1c1c1e"/><rect x="18" y="18" width="84" height="24" rx="5" fill="#2c2c2e"/><circle cx="30" cy="60" r="10" fill="#636366"/><circle cx="54" cy="60" r="10" fill="#636366"/><circle cx="88" cy="60" r="10" fill="#ff9f0a"/><circle cx="30" cy="88" r="10" fill="#636366"/><circle cx="54" cy="88" r="10" fill="#636366"/><circle cx="88" cy="88" r="10" fill="#ff9f0a"/></svg>`,
  books: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g8" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffb340"/><stop offset="100%" stop-color="#ff6b00"/></linearGradient></defs><rect width="120" height="120" fill="url(#g8)"/><path d="M24 36c14-3 28 0 36 8 8-8 22-11 36-8v52c-14-3-28 0-36 8-8-8-22-11-36-8V36z" fill="#fff"/></svg>`,
  findmy: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g9" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#58e56b"/><stop offset="100%" stop-color="#1ca638"/></linearGradient></defs><rect width="120" height="120" fill="url(#g9)"/><circle cx="60" cy="60" r="38" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="6"/><circle cx="60" cy="60" r="22" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="6"/><circle cx="60" cy="60" r="10" fill="#007aff" stroke="#fff" stroke-width="4"/></svg>`,
  contacts: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#e5e5ea"/><circle cx="54" cy="46" r="18" fill="#8e8e93"/><path d="M24 98c4-20 18-28 30-28s26 8 30 28" fill="#8e8e93"/><rect x="102" y="16" width="18" height="22" fill="#34c759"/><rect x="102" y="38" width="18" height="22" fill="#007aff"/><rect x="102" y="60" width="18" height="22" fill="#ff9500"/><rect x="102" y="82" width="18" height="22" fill="#ff3b30"/></svg>`,
  files: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><path d="M20 34h28l8 10h44c4 0 6 3 6 6v42c0 4-3 6-6 6H20c-4 0-6-3-6-6V40c0-4 3-6 6-6z" fill="#007aff"/></svg>`,
  passwords: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#1c1c1e"/><circle cx="42" cy="46" r="12" fill="none" stroke="#30d158" stroke-width="7"/><line x1="42" y1="58" x2="42" y2="90" stroke="#30d158" stroke-width="7" stroke-linecap="round"/><circle cx="76" cy="46" r="12" fill="none" stroke="#0a84ff" stroke-width="7"/><line x1="76" y1="58" x2="76" y2="90" stroke="#0a84ff" stroke-width="7" stroke-linecap="round"/></svg>`,
  messages: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g10" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#65f279"/><stop offset="100%" stop-color="#22c53b"/></linearGradient></defs><rect width="120" height="120" fill="url(#g10)"/><ellipse cx="60" cy="56" rx="36" ry="29" fill="#fff"/><path d="M36 74l-10 18 22-8z" fill="#fff"/></svg>`,
  safari: `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="#fff"/><defs><linearGradient id="sb" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#24b3ff"/><stop offset="100%" stop-color="#0066ff"/></linearGradient></defs><circle cx="60" cy="60" r="46" fill="url(#sb)"/><polygon points="60,24 69,60 60,96 51,60" fill="#fff" transform="rotate(42 60 60)"/><polygon points="60,24 69,60 60,60 51,60" fill="#ff3b30" transform="rotate(42 60 60)"/></svg>`,
  podcasts: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g11" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d46dff"/><stop offset="100%" stop-color="#7c2ae8"/></linearGradient></defs><rect width="120" height="120" fill="url(#g11)"/><circle cx="60" cy="52" r="30" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="6"/><circle cx="60" cy="52" r="18" fill="none" stroke="#fff" stroke-opacity="0.75" stroke-width="6"/><circle cx="60" cy="52" r="7" fill="#fff"/><rect x="54" y="64" width="12" height="28" rx="6" fill="#fff"/></svg>`,
  music: `<svg viewBox="0 0 120 120"><defs><linearGradient id="g12" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff4e6a"/><stop offset="100%" stop-color="#fa233b"/></linearGradient></defs><rect width="120" height="120" fill="url(#g12)"/><path d="M46 84V36l40-8v46" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="38" cy="84" r="11" fill="#fff"/><circle cx="78" cy="76" r="11" fill="#fff"/></svg>`,
};

const APP_PAGE_1 = [
  ['phone', 'Phone'], ['facetime', 'FaceTime'], ['calendar', 'Calendar'], ['camera', 'Camera'],
  ['notes', 'Notes'], ['photos', 'Photos'], ['news', 'News'], ['tv', 'TV'],
  ['reminders', 'Reminders'], ['clock', 'Clock'], ['health', 'Health'], ['settings', 'Settings'],
  ['appstore', 'App Store'], ['maps', 'Maps'], ['contacts', 'Contacts'], ['findmy', 'Find My'],
  ['weather', 'Weather'], ['stocks', 'Stocks'], ['calc', 'Calculator'], ['passwords', 'Passwords'],
  ['books', 'Books'], ['mail', 'Mail'], ['files', 'Files'],
];

const APP_PAGE_2 = [
  ['mail', 'Mail'], ['files', 'Files'], ['notes', 'Notes'], ['weather', 'Weather'],
  ['photos', 'Photos'], ['clock', 'Clock'], ['maps', 'Maps'], ['books', 'Books'],
  ['stocks', 'Stocks'], ['calc', 'Calculator'], ['health', 'Health'], ['news', 'News'],
  ['reminders', 'Reminders'], ['appstore', 'App Store'], ['tv', 'TV'], ['settings', 'Settings'],
  ['contacts', 'Contacts'], ['findmy', 'Find My'], ['passwords', 'Passwords'], ['camera', 'Camera'],
  ['phone', 'Phone'], ['facetime', 'FaceTime'], ['calendar', 'Calendar'],
];

const STATUS_RING_SVG = `<svg viewBox="0 0 84 84" class="status-ring">
  <path d="M 18 55 A 30 30 0 0 1 35 13" fill="none" stroke="#30d158" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M 49 13 A 30 30 0 0 1 66 55" fill="none" stroke="#30d158" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M 29 41 A 18 18 0 0 1 55 41" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M 34 48 A 11 11 0 0 1 50 48" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/>
  <circle cx="42" cy="55" r="3.2" fill="#fff"/>
  <circle cx="28" cy="67" r="3" fill="#fff"/>
  <circle cx="37" cy="71" r="3" fill="#fff"/>
  <circle cx="47" cy="71" r="3" fill="#fff"/>
  <circle cx="56" cy="67" r="3" fill="#fff" opacity="0.45"/>
</svg>`;

const FLASHLIGHT_SVG = `<svg viewBox="0 0 36 36" width="22" height="22"><path d="M12 6h12v4l-3 5v15h-6V15l-3-5V6zm4 11h4v4h-4v-4z" fill="#fff"/></svg>`;
const CAMERA_BTN_SVG = `<svg viewBox="0 0 36 36" width="22" height="22"><path d="M6 12h6l2-3h8l2 3h6a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2zm12 13a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z" fill="#fff"/></svg>`;
const SEARCH_SVG = `<svg viewBox="0 0 36 36" width="22" height="22"><circle cx="16" cy="16" r="8" fill="none" stroke="#fff" stroke-width="2.6"/><line x1="22" y1="22" x2="29" y2="29" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></svg>`;
const LOCK_SVG = `<svg viewBox="0 0 24 24" width="15" height="15"><rect x="5" y="10" width="14" height="10" rx="2.5" fill="#fff"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#fff" stroke-width="2.2"/></svg>`;

function b64(file) {
  return fs.readFileSync(file).toString('base64');
}

function buildWallpaperHtml(bgDataUri, variant) {
  const fontRegB64 = b64(path.join(FONTS_DIR, 'ClashGrotesk-Regular.ttf'));
  const fontMedB64 = b64(path.join(FONTS_DIR, 'ClashGrotesk-Medium.ttf'));
  const isLock = variant === 'lockscreen';
  // Lock Screen: 2 balanced lines matching the 9:41 clock width, 19.5px CSS (@3x = 58.5px native), dead-center at top 44.5%
  // Home Screen: single crisp line, 15.0px CSS (@3x = 45px native), dead-center vertically inside the 0..54px top margin (top 4.6%)
  const fontSize = isLock ? 19.5 : 15.0;
  const topPct = isLock ? 35.0 : 4.6;
  const bodyHtml = isLock
    ? `Stop overthinking it,<br/>have fun &amp; <span class="accent">keep climbing.</span>`
    : `Stop overthinking it, have fun &amp; <span class="accent">keep climbing.</span>`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  @font-face { font-family: 'Clash Grotesk'; src: url(data:font/ttf;base64,${fontRegB64}) format('truetype'); font-weight: 400; }
  @font-face { font-family: 'Clash Grotesk'; src: url(data:font/ttf;base64,${fontMedB64}) format('truetype'); font-weight: 500; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 890px; height: 626px; overflow: hidden; background: #000; }
  .wrap {
    position: relative; width: 890px; height: 626px;
    background-image: url(${bgDataUri});
    background-size: 100% 100%;
    image-rendering: pixelated;
  }
  .mantra {
    position: absolute;
    left: 50%;
    top: ${topPct}%;
    transform: translate(-50%, -50%);
    white-space: nowrap;
    text-align: center;
    font-family: 'Clash Grotesk', sans-serif;
    font-weight: 400;
    font-size: ${fontSize}px;
    line-height: 1.26;
    letter-spacing: -0.008em;
    color: rgba(241, 238, 231, 0.76);
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .mantra .accent {
    color: rgba(232, 121, 63, 0.95);
    font-weight: 400;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="mantra">${bodyHtml}</div>
  </div>
</body>
</html>`;
}

function buildUiHtml(bgDataUri, mode, folded, layoutVariant) {
  const W = folded ? 466 : 890;
  const H = folded ? 678 : 626;
  const appTile = ([key, name]) => `<div class="app"><div class="icon">${ICONS[key]}</div><div class="lbl">${name}</div></div>`;
  const dockHtml = `<div class="dock">${['messages','safari','podcasts','music'].map(k => `<div class="dock-icon">${ICONS[k]}</div>`).join('')}</div>`;
  const statusHtml = `<div class="status-rail">${folded ? '<div class="cam-hole"></div>' : ''}<div class="status-time">9:41</div>${STATUS_RING_SVG}</div>`;

  let uiHtml = '';
  if (mode === 'lockscreen') {
    uiHtml = `
      <div class="lock-top-right">
        ${folded
          ? `<div class="lock-cam-pill"><div class="cam-dot"></div>${LOCK_SVG}</div>`
          : `<div class="lock-badge">${LOCK_SVG}</div>`}
      </div>
      <div class="lock-header">
        <div class="lock-date">Wed Dec 9</div>
        <div class="lock-time">9:41</div>
      </div>
      <div class="lock-bottom-widgets">
        <div class="lw-weather"><div class="lw-w-top">&#9728; 14&deg;</div><div class="lw-w-sub">Clear<br/>Dublin</div></div>
        <div class="lw-ring">
          <svg viewBox="0 0 60 60" width="44" height="44">
            <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="5"/>
            <path d="M 30 6 A 24 24 0 1 1 11 45" fill="none" stroke="rgba(255,255,255,0.88)" stroke-width="5" stroke-linecap="round"/>
            <rect x="22" y="21" width="16" height="18" rx="3" fill="none" stroke="#fff" stroke-width="2.5"/>
          </svg>
        </div>
        <div class="lw-ring">
          <svg viewBox="0 0 60 60" width="44" height="44">
            <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="5"/>
            <circle cx="30" cy="30" r="16" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="5"/>
            <circle cx="30" cy="30" r="8" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="5"/>
            <path d="M 30 6 A 24 24 0 1 1 8 36" fill="none" stroke="rgba(255,255,255,0.82)" stroke-width="5" stroke-linecap="round"/>
          </svg>
        </div>
      </div>
      <div class="lock-right-btns">
        <div class="glass-circle">${FLASHLIGHT_SVG}</div>
        <div class="glass-circle">${CAMERA_BTN_SVG}</div>
      </div>
      <div class="home-bar"></div>`;
  } else if (folded) {
    uiHtml = `${statusHtml}<div class="grid-folded">${APP_PAGE_1.map(appTile).join('')}</div>${dockHtml}<div class="search-btn">${SEARCH_SVG}</div><div class="dots"><span class="on"></span><span></span><span></span><span></span></div>`;
  } else if (layoutVariant === 'widgets') {
    uiHtml = `${statusHtml}<div class="inner-spread">
      <div class="widgets-col">
        <div class="w-card w-weather">
          <div class="w-row"><span class="w-big">14&deg;</span><span class="w-loc">Dublin<br/>Clear Night</span></div>
          <div class="w-hrs"><span>10PM<br/>13&deg;</span><span>11PM<br/>12&deg;</span><span>12AM<br/>11&deg;</span><span>1AM<br/>11&deg;</span><span>2AM<br/>10&deg;</span></div>
        </div>
        <div class="w-pair">
          <div class="w-card w-sq w-cal">
            <div class="w-cal-day">WEDNESDAY</div><div class="w-cal-num">9</div><div class="w-cal-sub">No more events</div>
          </div>
          <div class="w-card w-sq w-bat">
            <div class="bat-grid"><div class="bat-ring">88%</div><div class="bat-ring">94%</div><div class="bat-ring">72%</div><div class="bat-ring">100%</div></div>
          </div>
        </div>
        <div class="w-card w-rem">
          <div class="w-rem-t">Reminders</div>
          <div class="w-rem-item">&bull; Ship site updates</div>
          <div class="w-rem-item">&bull; Keep climbing</div>
        </div>
      </div>
      <div class="grid-page">${APP_PAGE_1.map(appTile).join('')}</div>
    </div>${dockHtml}<div class="search-btn">${SEARCH_SVG}</div><div class="dots"><span class="on"></span><span></span><span></span><span></span></div>`;
  } else {
    uiHtml = `${statusHtml}<div class="inner-spread"><div class="grid-page">${APP_PAGE_1.map(appTile).join('')}</div><div class="grid-page">${APP_PAGE_2.map(appTile).join('')}</div></div>${dockHtml}<div class="search-btn">${SEARCH_SVG}</div><div class="dots"><span class="on"></span><span></span><span></span><span></span></div>`;
  }

  const radius = folded ? '6px 42px 42px 6px' : '38px';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W + 24}px; height: ${H + 24}px; overflow: hidden;
    background: #101013;
    display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", "FreeSans", "DejaVu Sans", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .bezel {
    width: ${W + 10}px; height: ${H + 10}px;
    padding: 5px;
    border-radius: ${folded ? '9px 47px 47px 9px' : '43px'};
    background: linear-gradient(145deg, #3c3e46, #18191e 50%, #2c2e36);
    box-shadow: 0 12px 30px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.16);
  }
  .screen {
    position: relative; width: ${W}px; height: ${H}px; overflow: hidden;
    border-radius: ${radius};
    background-image: url(${bgDataUri});
    background-size: cover;
    background-position: center center;
  }
  .status-rail {
    position: absolute; right: ${folded ? 14 : 18}px; top: ${folded ? 22 : 24}px; width: 52px;
    display: flex; flex-direction: column; align-items: center; gap: 4px; z-index: 20;
  }
  .cam-hole {
    width: 30px; height: 30px; border-radius: 50%; background: #050507; margin-bottom: 10px;
    box-shadow: inset 0 0 4px rgba(80,100,140,0.45);
  }
  .status-time { color: #fff; font-size: ${folded ? 14.5 : 14}px; font-weight: 600; letter-spacing: -0.02em; text-shadow: 0 1px 4px rgba(0,0,0,0.35); }
  .status-ring { width: ${folded ? 36 : 35}px; height: ${folded ? 36 : 35}px; filter: drop-shadow(0 1px 3px rgba(0,0,0,0.3)); }
  .dock {
    position: absolute; right: ${folded ? 12 : 16}px; top: 56%; transform: translateY(-50%); width: 58px;
    padding: 8px 6px; border-radius: 22px;
    background: rgba(255, 255, 255, 0.16);
    backdrop-filter: blur(22px) saturate(160%);
    border: 1px solid rgba(255, 255, 255, 0.34);
    box-shadow: 0 8px 24px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.42);
    display: flex; flex-direction: column; align-items: center; gap: 10px; z-index: 15;
  }
  .dock-icon { width: 44px; height: 44px; border-radius: 11px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.25); }
  .dock-icon svg { width: 100%; height: 100%; display: block; }
  .search-btn {
    position: absolute; right: ${folded ? 18 : 22}px; bottom: ${folded ? 22 : 18}px;
    width: 40px; height: 40px; border-radius: 50%;
    background: rgba(255,255,255,0.16); backdrop-filter: blur(18px) saturate(150%);
    border: 1px solid rgba(255,255,255,0.34);
    display: flex; align-items: center; justify-content: center;
  }
  .grid-folded {
    position: absolute; left: 24px; right: 86px; top: 56px; bottom: 44px;
    display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(6, 1fr);
    align-items: start; justify-items: center; row-gap: 4px; column-gap: 10px;
  }
  .inner-spread {
    position: absolute; left: 42px; right: 94px; top: 54px; bottom: 42px;
    display: grid; grid-template-columns: 1fr 1fr; column-gap: 44px;
  }
  .grid-page {
    display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(6, 1fr);
    align-items: start; justify-items: center; row-gap: 4px; column-gap: 10px;
  }
  .app { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .icon { width: ${folded ? 52 : 50}px; height: ${folded ? 52 : 50}px; border-radius: 12.5px; overflow: hidden; box-shadow: 0 3px 10px rgba(0,0,0,0.28); }
  .icon svg { width: 100%; height: 100%; display: block; }
  .lbl { color: #fff; font-size: 10.5px; font-weight: 500; text-shadow: 0 1px 3px rgba(0,0,0,0.55); white-space: nowrap; }
  .widgets-col { display: flex; flex-direction: column; gap: 18px; padding-top: 2px; }
  .w-card {
    border-radius: 22px; padding: 14px 16px; color: #fff;
    background: rgba(28, 32, 44, 0.42); backdrop-filter: blur(22px) saturate(150%);
    border: 1px solid rgba(255,255,255,0.22); box-shadow: 0 8px 24px rgba(0,0,0,0.25);
  }
  .w-weather { background: linear-gradient(155deg, rgba(28,100,210,0.78), rgba(55,148,242,0.68)); }
  .w-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
  .w-big { font-size: 38px; font-weight: 300; letter-spacing: -0.03em; }
  .w-loc { font-size: 12px; text-align: right; line-height: 1.35; opacity: 0.92; }
  .w-hrs { display: flex; justify-content: space-between; font-size: 10.5px; text-align: center; opacity: 0.9; line-height: 1.4; }
  .w-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .w-sq { aspect-ratio: 1 / 1; display: flex; flex-direction: column; justify-content: space-between; }
  .w-cal { background: rgba(255,255,255,0.92); color: #1c1c1e; }
  .w-cal-day { color: #ff3b30; font-size: 10px; font-weight: 700; letter-spacing: 0.04em; }
  .w-cal-num { font-size: 40px; font-weight: 300; line-height: 1; }
  .w-cal-sub { font-size: 11px; color: #636366; }
  .bat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: auto; }
  .bat-ring { width: 48px; height: 48px; border-radius: 50%; border: 4px solid #30d158; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; }
  .w-rem-t { font-size: 13px; font-weight: 600; margin-bottom: 8px; color: #ff9f0a; }
  .w-rem-item { font-size: 12px; opacity: 0.88; line-height: 1.6; }
  .dots { position: absolute; bottom: 16px; left: ${folded ? '42%' : '46.5%'}; transform: translateX(-50%); display: flex; gap: 7px; }
  .dots span { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.38); }
  .dots span.on { background: #fff; }
  .lock-top-right { position: absolute; right: ${folded ? 16 : 22}px; top: 20px; z-index: 20; }
  .lock-badge { width: 30px; height: 30px; border-radius: 50%; background: rgba(20,22,28,0.55); backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center; }
  .lock-cam-pill { width: 28px; height: 64px; border-radius: 14px; background: #060608; display: flex; flex-direction: column; align-items: center; justify-content: space-between; padding: 7px 0 8px; }
  .cam-dot { width: 12px; height: 12px; border-radius: 50%; background: #1c2438; }
  .lock-header { position: absolute; left: 0; right: 0; top: 40px; display: flex; flex-direction: column; align-items: center; z-index: 15; }
  .lock-date { color: rgba(255,255,255,0.92); font-size: 19px; font-weight: 500; letter-spacing: -0.01em; margin-bottom: 2px; }
  .lock-time {
    font-size: ${folded ? 142 : 134}px; font-weight: 500; line-height: 0.92; letter-spacing: -0.055em;
    transform: scaleX(0.76) scaleY(1.16); transform-origin: center top;
    color: rgba(242, 246, 255, 0.72); -webkit-text-stroke: 1.2px rgba(255, 255, 255, 0.42);
    filter: drop-shadow(0 6px 20px rgba(0, 0, 0, 0.18));
  }
  .lock-bottom-widgets { position: absolute; left: 0; right: 0; bottom: ${folded ? 40 : 34}px; display: flex; align-items: center; justify-content: center; gap: 30px; color: rgba(255,255,255,0.88); z-index: 15; }
  .lw-weather { font-size: 12px; line-height: 1.3; }
  .lw-w-top { font-weight: 600; font-size: 13px; }
  .lw-w-sub { opacity: 0.8; }
  .lw-ring { display: flex; align-items: center; justify-content: center; }
  .lock-right-btns { position: absolute; right: ${folded ? 16 : 22}px; bottom: ${folded ? 48 : 40}px; display: flex; flex-direction: column; gap: 14px; z-index: 15; }
  .glass-circle { width: 44px; height: 44px; border-radius: 50%; background: rgba(28,30,38,0.44); backdrop-filter: blur(18px) saturate(140%); border: 1px solid rgba(255,255,255,0.28); display: flex; align-items: center; justify-content: center; }
  .home-bar { position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); width: ${folded ? 148 : 186}px; height: 4.5px; border-radius: 3px; background: rgba(255,255,255,0.85); }
</style>
</head>
<body>
  <div class="bezel"><div class="screen">${uiHtml}</div></div>
</body>
</html>`;
}

(async () => {
  const browser = await chromium.launch({
    executablePath: '/usr/local/bin/google-chrome',
    args: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const worlds = ['overlook', 'switchback', 'relay'];
    const wpCtx = await browser.newContext({ viewport: { width: 890, height: 626 }, deviceScaleFactor: 3 });
    const wpPage = await wpCtx.newPage();

    for (const w of worlds) {
      const bgUri = 'data:image/png;base64,' + b64(path.join(BASE_DIR, `${w}-unfolded-2670x1878.png`));
      for (const variant of ['lockscreen', 'homescreen']) {
        await wpPage.setContent(buildWallpaperHtml(bgUri, variant), { waitUntil: 'load' });
        await wpPage.evaluate(() => document.fonts.ready);
        const outPath = path.join(OUT_DIR, `${w}-${variant}-2670x1878.png`);
        await wpPage.screenshot({ path: outPath, type: 'png' });
        console.log('WP', outPath);
      }
    }
    await wpCtx.close();

    const uiCtxOpen = await browser.newContext({ viewport: { width: 914, height: 650 }, deviceScaleFactor: 2 });
    const uiPageOpen = await uiCtxOpen.newPage();
    const uiCtxFold = await browser.newContext({ viewport: { width: 490, height: 702 }, deviceScaleFactor: 2 });
    const uiPageFold = await uiCtxFold.newPage();

    for (const w of worlds) {
      const lkUri = 'data:image/png;base64,' + b64(path.join(OUT_DIR, `${w}-lockscreen-2670x1878.png`));
      const hmUri = 'data:image/png;base64,' + b64(path.join(OUT_DIR, `${w}-homescreen-2670x1878.png`));

      await uiPageOpen.setContent(buildUiHtml(lkUri, 'lockscreen', false, 'pages'), { waitUntil: 'load' });
      await uiPageOpen.screenshot({ path: path.join(OUT_DIR, `ui-${w}-lock-open.png`) });
      await uiPageFold.setContent(buildUiHtml(lkUri, 'lockscreen', true, 'pages'), { waitUntil: 'load' });
      await uiPageFold.screenshot({ path: path.join(OUT_DIR, `ui-${w}-lock-fold.png`) });

      await uiPageOpen.setContent(buildUiHtml(hmUri, 'homescreen', false, w === 'overlook' ? 'widgets' : 'pages'), { waitUntil: 'load' });
      await uiPageOpen.screenshot({ path: path.join(OUT_DIR, `ui-${w}-home-open.png`) });
      await uiPageFold.setContent(buildUiHtml(hmUri, 'homescreen', true, 'pages'), { waitUntil: 'load' });
      await uiPageFold.screenshot({ path: path.join(OUT_DIR, `ui-${w}-home-fold.png`) });

      console.log('UI', w);
    }
    await uiCtxOpen.close();
    await uiCtxFold.close();
  } finally {
    await browser.close();
  }
})();
