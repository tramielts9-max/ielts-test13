/**
 * js/shared/ui-toast.js - Hệ thống Toast Notification dùng chung thay thế alert()
 */

const TOAST_STYLE_ID = 'ielts-shared-toast-styles';
const TOAST_CONTAINER_ID = 'ielts-shared-toast-container';

const TYPE_CONFIG = {
  info: { bg: '#1e293b', border: '#3b82f6', icon: 'ℹ️' },
  success: { bg: '#064e3b', border: '#10b981', icon: '✅' },
  warning: { bg: '#78350f', border: '#f59e0b', icon: '⚠️' },
  error: { bg: '#7f1d1d', border: '#ef4444', icon: '❌' }
};

function ensureToastStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(TOAST_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = TOAST_STYLE_ID;
  style.textContent = `
    #${TOAST_CONTAINER_ID} {
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 999999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: min(400px, calc(100vw - 32px));
      pointer-events: none;
    }
    .ielts-toast {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 16px;
      border-radius: 12px;
      color: #f8fafc;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.45;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 4px 10px -2px rgba(0, 0, 0, 0.15);
      border-left: 4px solid #3b82f6;
      opacity: 0;
      transform: translateX(24px);
      transition: opacity 0.22s ease, transform 0.22s ease;
      word-break: break-word;
      white-space: pre-line;
    }
    .ielts-toast.is-visible {
      opacity: 1;
      transform: translateX(0);
    }
    .ielts-toast-icon {
      flex-shrink: 0;
      font-size: 16px;
      line-height: 1.3;
    }
    .ielts-toast-msg {
      flex: 1;
    }
    .ielts-toast-close {
      background: transparent;
      border: none;
      color: rgba(248, 250, 252, 0.7);
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      padding: 0 2px;
      flex-shrink: 0;
    }
    .ielts-toast-close:hover {
      color: #ffffff;
    }
    @media (max-width: 640px) {
      #${TOAST_CONTAINER_ID} {
        top: 12px;
        right: 12px;
        left: 12px;
        max-width: none;
      }
    }
  `;
  document.head.appendChild(style);
}

function getToastContainer() {
  ensureToastStyles();
  let container = document.getElementById(TOAST_CONTAINER_ID);
  if (!container) {
    container = document.createElement('div');
    container.id = TOAST_CONTAINER_ID;
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'false');
    document.body.appendChild(container);
  }
  return container;
}

function inferToastType(message) {
  const text = String(message || '').toLowerCase();
  if (/^(❌|lỗi|error|không thể|thất bại|vui lòng nhập|chưa|thiếu)/.test(text) || /(lỗi|thất bại|không hợp lệ|error|failed)/.test(text)) {
    return 'error';
  }
  if (/^(✅|thành công|đã lưu|đã gửi|đã xóa|hoàn thành)/.test(text) || /(thành công|đã lưu|hoàn tất)/.test(text)) {
    return 'success';
  }
  if (/^(⚠️|cảnh báo|chú ý|lưu ý)/.test(text) || /(cảnh báo|warning)/.test(text)) {
    return 'warning';
  }
  return 'info';
}

/**
 * Hiển thị thông báo dạng Toast thay cho alert()
 * @param {string} message - Nội dung thông báo
 * @param {'info'|'success'|'warning'|'error'} [type] - Loại thông báo (tự suy đoán nếu bỏ trống)
 * @param {number} [duration=4200] - Thời gian tự đóng (ms), <= 0 để không tự đóng
 */
export function showToast(message, type, duration = 4200) {
  if (typeof document === 'undefined' || !document.body) {
    console.info('[Toast]', message);
    return;
  }

  const resolvedType = TYPE_CONFIG[type] ? type : inferToastType(message);
  const cfg = TYPE_CONFIG[resolvedType];
  const container = getToastContainer();

  const toast = document.createElement('div');
  toast.className = 'ielts-toast';
  toast.style.background = cfg.bg;
  toast.style.borderLeftColor = cfg.border;
  toast.setAttribute('role', 'status');

  const iconEl = document.createElement('span');
  iconEl.className = 'ielts-toast-icon';
  iconEl.textContent = cfg.icon;

  const msgEl = document.createElement('div');
  msgEl.className = 'ielts-toast-msg';
  msgEl.textContent = String(message ?? '');

  const closeBtn = document.createElement('button');
  closeBtn.className = 'ielts-toast-close';
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Đóng thông báo');
  closeBtn.textContent = '×';

  const dismiss = () => {
    toast.classList.remove('is-visible');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 220);
  };

  closeBtn.addEventListener('click', dismiss);

  toast.appendChild(iconEl);
  toast.appendChild(msgEl);
  toast.appendChild(closeBtn);
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('is-visible');
  });

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }
}

if (typeof window !== 'undefined') {
  window.showToast = showToast;
}
