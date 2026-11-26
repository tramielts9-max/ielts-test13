/**
 * js/shared/sanitize.js - Helper chống XSS cho dữ liệu động trước khi đưa vào innerHTML
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/**
 * Escape các ký tự đặc biệt HTML thành HTML entities an toàn.
 * Dùng khi chèn plain text động vào template literal của innerHTML.
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str = '') {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Lọc HTML cơ bản khi cần giữ lại các thẻ định dạng (như <b>, <i>, <br>, <p>, <ul>, <li>, <span>...)
 * nhưng loại bỏ <script>, <iframe>, <object>, <embed>, inline event handlers (on*) và javascript: URLs.
 * @param {string} html
 * @returns {string}
 */
export function sanitizeHtml(html = '') {
  if (html === null || html === undefined) return '';
  const raw = String(html);
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(raw);
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const blockedTags = doc.querySelectorAll('script, iframe, object, embed, link, style, meta, base, form');
  blockedTags.forEach((el) => el.remove());

  const allElements = doc.body.querySelectorAll('*');
  allElements.forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src' || name === 'xlink:href') && val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    }
  });

  return doc.body.innerHTML;
}

if (typeof window !== 'undefined') {
  window.escapeHtml = escapeHtml;
  window.sanitizeHtml = sanitizeHtml;
}
