/**
 * js/shared/theme-manager.js
 * QUẢN LÝ CHẾ ĐỘ SÁNG / TỐI TOÀN CỤC (GLOBAL DARK MODE)
 * - Tự động nạp css/dark-theme.css ở mọi cấp thư mục
 * - Đồng bộ trạng thái qua localStorage ('ielts_theme_mode')
 * - Tự động gắn nút bật/tắt nổi (🌙 / ☀️) trên tất cả các trang web
 */

const THEME_STORAGE_KEY = 'ielts_theme_mode';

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
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        applyTheme(getSavedTheme());
        injectFloatingThemeButton();
      });
    } else {
      injectFloatingThemeButton();
    }
  }
}

if (typeof window !== 'undefined') {
  window.toggleIeltsTheme = toggleTheme;
  window.applyIeltsTheme = applyTheme;
  initGlobalTheme();
}
