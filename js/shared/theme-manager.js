/**
 * js/shared/theme-manager.js
 * QUẢN LÝ CHẾ ĐỘ SÁNG / TỐI TOÀN CỤC KIỂU DUOLINGO DARK (#131F24 / #1B2A32)
 * - Tự động nạp css/dark-theme.css ở mọi cấp thư mục
 * - Smart Color Normalizer: Tự động phát hiện nền trắng/kem và chữ đen trên mọi trang con
 *   để chuyển sang tông Duolingo Dark mượt mà, không loang lổ hay mất chữ.
 */

const THEME_STORAGE_KEY = 'ielts_theme_mode';
let themeObserver = null;
let normalizeTimer = null;

function resolveRootPrefix() {
  if (typeof window === 'undefined') return '';
  const scriptEl = Array.from(document.querySelectorAll('script[src]'))
    .find(s => (s.getAttribute('src') || '').includes('theme-manager.js'));
  if (scriptEl) {
    const src = scriptEl.getAttribute('src') || '';
    const idx = src.indexOf('js/shared/theme-manager.js');
    if (idx !== -1) return src.slice(0, idx);
  }
  const path = window.location.pathname || '';
  const subDirs = [
    '/curriculum-system/', '/diagnostic/', '/grammar/', '/listening/',
    '/pre-listening/', '/pre-reading/', '/pre-speaking/', '/pre-writing/',
    '/reading/', '/speaking/', '/vocab/', '/writing-task-1/', '/writing-task-2/'
  ];
  return subDirs.some(d => path.includes(d)) ? '../' : '';
}

function injectDarkThemeStylesheet() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('ieltsDarkThemeStylesheet')) return;
  const link = document.createElement('link');
  link.id = 'ieltsDarkThemeStylesheet';
  link.rel = 'stylesheet';
  link.href = resolveRootPrefix() + 'css/dark-theme.css';
  document.head?.appendChild(link);
}

function parseRgb(str) {
  const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/i);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] !== undefined ? Number(m[4]) : 1
  };
}

function getLuminance(rgb) {
  return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
}

function isNeutralLight(rgb) {
  if (!rgb || rgb.a < 0.25) return false;
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const min = Math.min(rgb.r, rgb.g, rgb.b);
  const lum = getLuminance(rgb);
  // Nền trắng, kem, xám nhạt (tránh đè các badge màu đậm/rực rỡ)
  return lum >= 224 && (max - min) <= 38;
}

function isDarkText(rgb) {
  if (!rgb || rgb.a < 0.2) return false;
  return getLuminance(rgb) <= 105;
}

function clearDarkAttributes() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-duo-dark-surface]').forEach(el => el.removeAttribute('data-duo-dark-surface'));
  document.querySelectorAll('[data-duo-dark-text]').forEach(el => el.removeAttribute('data-duo-dark-text'));
}

export function normalizeDarkThemeDOM() {
  if (typeof document === 'undefined' || !document.body) return;
  if (!document.body.classList.contains('dark-theme')) return;

  const elements = document.body.querySelectorAll('*');
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (!el || el.id === 'ieltsGlobalThemeToggleBtn') continue;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG' || tag === 'PATH' || tag === 'IMG' || tag === 'IFRAME' || tag === 'CANVAS') continue;

    const cs = window.getComputedStyle(el);
    const bg = parseRgb(cs.backgroundColor);
    const fg = parseRgb(cs.color);

    if (isNeutralLight(bg)) {
      const lum = getLuminance(bg);
      el.setAttribute('data-duo-dark-surface', lum >= 248 ? 'card' : 'sub');
    }

    // Nếu chữ tối mà nền hiện tại không phải màu sáng nổi (tức đang nằm trên nền tối) -> đổi chữ sang sáng
    if (isDarkText(fg)) {
      const hasExplicitBrightBg = bg && bg.a >= 0.4 && getLuminance(bg) >= 165 && !isNeutralLight(bg);
      if (!hasExplicitBrightBg) {
        const lum = getLuminance(fg);
        el.setAttribute('data-duo-dark-text', lum <= 60 ? 'main' : 'muted');
      }
    }
  }
}

function scheduleNormalize() {
  if (normalizeTimer) clearTimeout(normalizeTimer);
  normalizeTimer = setTimeout(() => {
    normalizeDarkThemeDOM();
  }, 60);
}

function startThemeObserver() {
  if (typeof MutationObserver === 'undefined' || !document.body || themeObserver) return;
  themeObserver = new MutationObserver(() => {
    if (document.body.classList.contains('dark-theme')) {
      scheduleNormalize();
    }
  });
  themeObserver.observe(document.body, { childList: true, subtree: true });
}

export function getSavedTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch (e) {
    return 'light';
  }
}

export function applyTheme(mode) {
  if (typeof document === 'undefined') return;
  const isDark = mode === 'dark';
  document.documentElement.classList.toggle('dark-theme', isDark);
  if (document.body) {
    document.body.classList.toggle('dark-theme', isDark);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  } catch (e) {}

  if (isDark) {
    scheduleNormalize();
  } else {
    clearDarkAttributes();
  }
  updateThemeButtonUI(isDark);
}

export function toggleTheme() {
  const next = getSavedTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

function updateThemeButtonUI(isDark) {
  const btn = document.getElementById('ieltsGlobalThemeToggleBtn');
  if (!btn) return;
  btn.innerHTML = isDark
    ? `<span>☀️</span><span class="theme-label-text">Chế độ sáng</span>`
    : `<span>🌙</span><span class="theme-label-text">Chế độ tối</span>`;
  btn.title = isDark ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối';
}

function injectFloatingThemeButton() {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('ieltsGlobalThemeToggleBtn')) {
    updateThemeButtonUI(getSavedTheme() === 'dark');
    return;
  }
  const btn = document.createElement('button');
  btn.id = 'ieltsGlobalThemeToggleBtn';
  btn.type = 'button';
  btn.onclick = () => toggleTheme();
  document.body.appendChild(btn);
  updateThemeButtonUI(getSavedTheme() === 'dark');
}

function initGlobalTheme() {
  injectDarkThemeStylesheet();
  const mode = getSavedTheme();
  applyTheme(mode);

  if (typeof document !== 'undefined') {
    const onReady = () => {
      applyTheme(getSavedTheme());
      injectFloatingThemeButton();
      startThemeObserver();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady);
    } else {
      onReady();
    }
  }
}

if (typeof window !== 'undefined') {
  window.toggleIeltsTheme = toggleTheme;
  window.applyIeltsTheme = applyTheme;
  window.normalizeDarkThemeDOM = normalizeDarkThemeDOM;
  initGlobalTheme();
}
