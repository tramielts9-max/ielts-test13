/**
 * js/shared/doc-reader-editor.js
 * TRÌNH ĐỌC & CHỈNH SỬA / HIGHLIGHT BẢN RIÊNG CHO HỌC SINH (DÙNG CHUNG CHO KHO TÀI LIỆU & MÀN HÌNH SONG SONG)
 * - Bản gốc của Thầy luôn được bảo vệ tuyệt đối.
 * - Học sinh bấm "Chỉnh sửa / Highlight bản riêng" -> lưu tự động thành bản riêng theo email trên Firebase Firestore.
 * - Hỗ trợ phóng to ảnh biểu đồ (click-to-zoom) và khôi phục bản gốc 1 chạm.
 */

import { studyDocsEngine } from '../docs-engine.js?v=20261214';
import { showToast } from './ui-toast.js';

let stylesInjected = false;

function ensureStyles() {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.id = 'tram-doc-reader-styles';
  style.textContent = `
    .doc-viewer-shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      background: #FFFFFF;
      border-radius: 18px;
      overflow: hidden;
    }
    .doc-viewer-header {
      padding: 12px 14px;
      background: #FAF7F2;
      border-bottom: 2px solid #E8E2D8;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .doc-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 999px;
    }
    .doc-status-original {
      background: #EFF6FF;
      color: #1D4ED8;
      border: 1px solid #BFDBFE;
    }
    .doc-status-personal {
      background: #FEF3C7;
      color: #92400E;
      border: 1px solid #FCD34D;
    }
    .doc-toolbar {
      display: none;
      padding: 8px 12px;
      background: #FFFBEB;
      border-bottom: 2px solid #FDE68A;
      gap: 6px;
      flex-wrap: wrap;
      align-items: center;
    }
    .doc-toolbar.is-open {
      display: flex;
    }
    .doc-tb-btn {
      border: 1.5px solid #E2E8F0;
      background: #FFFFFF;
      color: #1E293B;
      border-radius: 8px;
      padding: 4px 8px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-family: inherit;
    }
    .doc-tb-btn:hover { border-color: #D97706; background: #FFFBEB; }
    .doc-tb-swatch {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      border: 1.5px solid rgba(15,23,42,0.2);
      cursor: pointer;
      padding: 0;
    }
    .doc-tb-swatch:hover { transform: scale(1.1); }
    .doc-tb-sep {
      width: 1px;
      height: 20px;
      background: #E2E8F0;
      margin: 0 2px;
    }
    .doc-canvas-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 18px 22px 32px 22px;
      background: #FFFFFF;
      min-height: 0;
    }
    .doc-canvas {
      color: #1E293B;
      font-size: 14.5px;
      line-height: 1.72;
      outline: none;
      word-break: break-word;
    }
    .doc-canvas.is-editing {
      box-shadow: inset 0 0 0 2px #F59E0B;
      border-radius: 12px;
      padding: 14px 16px;
      background: #FFFDF7;
    }
    .doc-canvas h2 {
      font-size: 19px;
      font-weight: 900;
      color: #8B1518;
      margin: 18px 0 10px 0;
      border-bottom: 2px solid #F3E8E8;
      padding-bottom: 5px;
    }
    .doc-canvas h3 {
      font-size: 16.5px;
      font-weight: 900;
      color: #1E1B4B;
      margin: 16px 0 8px 0;
    }
    .doc-canvas h4 {
      font-size: 15px;
      font-weight: 800;
      color: #0F172A;
      margin: 14px 0 6px 0;
    }
    .doc-canvas p {
      margin: 0 0 10px 0;
    }
    .doc-canvas ul, .doc-canvas ol {
      margin: 6px 0 12px 0;
      padding-left: 22px;
    }
    .doc-canvas li {
      margin-bottom: 6px;
    }
    .doc-canvas .doc-figure {
      margin: 14px 0;
      text-align: center;
      background: #F8FAFC;
      border: 1.5px solid #E2E8F0;
      border-radius: 14px;
      padding: 10px;
    }
    .doc-canvas .doc-figure img {
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      cursor: zoom-in;
      display: block;
      margin: 0 auto;
    }
    .doc-canvas .doc-table-wrap {
      overflow-x: auto;
      margin: 12px 0;
    }
    .doc-canvas .doc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
    }
    .doc-canvas .doc-table td, .doc-canvas .doc-table th {
      border: 1.5px solid #CBD5E1;
      padding: 8px 10px;
      vertical-align: top;
    }
    .doc-student-note-box {
      background: #FEF9C3;
      border-left: 4px solid #EAB308;
      border-radius: 8px;
      padding: 8px 12px;
      margin: 10px 0;
      font-size: 13.5px;
      color: #713F12;
    }
    .doc-img-lightbox {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: rgba(15, 23, 42, 0.88);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      cursor: zoom-out;
    }
    .doc-img-lightbox img {
      max-width: 96vw;
      max-height: 92vh;
      border-radius: 12px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.5);
      background: #FFFFFF;
    }
  `;
  document.head.appendChild(style);
}

function openImageLightbox(src) {
  const overlay = document.createElement('div');
  overlay.className = 'doc-img-lightbox';
  overlay.innerHTML = `<img src="${src}" alt="Phóng to hình ảnh">`;
  overlay.onclick = () => overlay.remove();
  document.body.appendChild(overlay);
}

export class DocReaderEditor {
  constructor(mountEl, options = {}) {
    ensureStyles();
    this.mountEl = mountEl;
    this.options = options;
    this.currentDoc = null;
    this.isEditing = false;
    this.hasPersonalCopy = false;
    this._saveTimer = null;
    this._renderSkeleton();
  }

  _renderSkeleton() {
    this.mountEl.innerHTML = `
      <div class="doc-viewer-shell">
        <div class="doc-viewer-header">
          <div style="min-width: 0; flex: 1;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:2px;">
              <span class="doc-status-pill doc-status-original" data-role="statusPill">📖 Bản gốc của Thầy</span>
              <span data-role="saveIndicator" style="font-size:11px; font-weight:700; color:#64748B;"></span>
            </div>
            <div data-role="docTitle" style="font-size:14.5px; font-weight:900; color:#1E1B4B; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              Chọn một tài liệu để xem...
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <button type="button" class="doc-tb-btn" data-role="btnToggleEdit" style="background:#FFFBEB; border-color:#F59E0B; color:#92400E;">
              ✏️ Sửa / Highlight bản riêng
            </button>
            <button type="button" class="doc-tb-btn" data-role="btnSaveNow" style="display:none; background:#16A34A; border-color:#15803D; color:#FFFFFF;">
              💾 Lưu bản riêng
            </button>
            <button type="button" class="doc-tb-btn" data-role="btnResetOriginal" style="display:none; background:#FEF2F2; border-color:#FCA5A5; color:#B91C1C;" title="Xóa bản ghi chú riêng và quay lại bản gốc của Thầy">
              🔄 Bản gốc
            </button>
          </div>
        </div>

        <div class="doc-toolbar" data-role="toolbar">
          <span style="font-size:11px; font-weight:900; color:#92400E;">Highlight:</span>
          <button type="button" class="doc-tb-swatch" data-cmd="hiliteColor" data-val="#FEF08A" style="background:#FEF08A;" title="Highlight Vàng"></button>
          <button type="button" class="doc-tb-swatch" data-cmd="hiliteColor" data-val="#BBF7D0" style="background:#BBF7D0;" title="Highlight Xanh lá"></button>
          <button type="button" class="doc-tb-swatch" data-cmd="hiliteColor" data-val="#BAE6FD" style="background:#BAE6FD;" title="Highlight Xanh dương"></button>
          <button type="button" class="doc-tb-swatch" data-cmd="hiliteColor" data-val="#FBCFE8" style="background:#FBCFE8;" title="Highlight Hồng"></button>
          <button type="button" class="doc-tb-btn" data-cmd="hiliteColor" data-val="transparent" title="Xóa màu highlight">🧹 Bỏ màu</button>
          <span class="doc-tb-sep"></span>
          <button type="button" class="doc-tb-btn" data-cmd="bold" title="In đậm"><b>B</b></button>
          <button type="button" class="doc-tb-btn" data-cmd="italic" title="In nghiêng"><i>I</i></button>
          <button type="button" class="doc-tb-btn" data-cmd="underline" title="Gạch chân"><u>U</u></button>
          <button type="button" class="doc-tb-btn" data-cmd="foreColor" data-val="#DC2626" style="color:#DC2626;" title="Chữ đỏ">A</button>
          <button type="button" class="doc-tb-btn" data-cmd="foreColor" data-val="#0284C7" style="color:#0284C7;" title="Chữ xanh">A</button>
          <button type="button" class="doc-tb-btn" data-cmd="foreColor" data-val="#1E293B" style="color:#1E293B;" title="Chữ đen">A</button>
          <span class="doc-tb-sep"></span>
          <button type="button" class="doc-tb-btn" data-role="btnInsertNote" style="background:#FEF9C3; border-color:#EAB308; color:#854D0E;">
            📌 Chèn ghi chú
          </button>
        </div>

        <div class="doc-canvas-scroll" data-role="scrollBox">
          <div class="doc-canvas" data-role="canvas">
            <div style="text-align:center; padding:40px 16px; color:#64748B; font-weight:700;">
              📄 Chọn một tài liệu để bắt đầu đọc & ghi chú nhé!
            </div>
          </div>
        </div>
      </div>
    `;

    this.elStatusPill = this.mountEl.querySelector('[data-role="statusPill"]');
    this.elSaveIndicator = this.mountEl.querySelector('[data-role="saveIndicator"]');
    this.elDocTitle = this.mountEl.querySelector('[data-role="docTitle"]');
    this.elToolbar = this.mountEl.querySelector('[data-role="toolbar"]');
    this.elCanvas = this.mountEl.querySelector('[data-role="canvas"]');
    this.elScrollBox = this.mountEl.querySelector('[data-role="scrollBox"]');
    this.btnToggleEdit = this.mountEl.querySelector('[data-role="btnToggleEdit"]');
    this.btnSaveNow = this.mountEl.querySelector('[data-role="btnSaveNow"]');
    this.btnResetOriginal = this.mountEl.querySelector('[data-role="btnResetOriginal"]');
    this.btnInsertNote = this.mountEl.querySelector('[data-role="btnInsertNote"]');

    this.btnToggleEdit.addEventListener('click', () => this.toggleEditMode());
    this.btnSaveNow.addEventListener('click', () => this.saveNow(true));
    this.btnResetOriginal.addEventListener('click', () => this.resetToOriginal());
    this.btnInsertNote.addEventListener('click', () => this.insertNoteBox());

    this.elToolbar.querySelectorAll('[data-cmd]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault()); // Giữ nguyên vùng bôi đen chữ
      btn.addEventListener('click', () => {
        if (!this.isEditing) return;
        const cmd = btn.getAttribute('data-cmd');
        const val = btn.getAttribute('data-val') || null;
        this.elCanvas.focus();
        try {
          document.execCommand(cmd, false, val);
        } catch (err) {}
        this._scheduleAutoSave();
      });
    });

    this.elCanvas.addEventListener('input', () => {
      if (this.isEditing) this._scheduleAutoSave();
    });

    this.elCanvas.addEventListener('click', (e) => {
      if (!this.isEditing && e.target?.tagName === 'IMG') {
        openImageLightbox(e.target.src);
      }
    });
  }

  _updateStatusUI() {
    if (this.hasPersonalCopy || this.isEditing) {
      this.elStatusPill.className = 'doc-status-pill doc-status-personal';
      this.elStatusPill.textContent = this.isEditing
        ? '✏️ Đang sửa bản riêng của em'
        : '📝 Bản ghi chú riêng của em';
    } else {
      this.elStatusPill.className = 'doc-status-pill doc-status-original';
      this.elStatusPill.textContent = '📖 Bản gốc của Thầy';
    }

    this.btnToggleEdit.innerHTML = this.isEditing
      ? '✅ Xong (Chế độ đọc)'
      : '✏️ Sửa / Highlight bản riêng';
    this.btnSaveNow.style.display = this.isEditing ? 'inline-flex' : 'none';
    this.btnResetOriginal.style.display = (this.hasPersonalCopy || this.isEditing) ? 'inline-flex' : 'none';
    this.elToolbar.classList.toggle('is-open', this.isEditing);
    this.elCanvas.contentEditable = this.isEditing ? 'true' : 'false';
    this.elCanvas.classList.toggle('is-editing', this.isEditing);
  }

  async loadDoc(docItem) {
    if (!docItem) return;
    if (this.isEditing && this.currentDoc) {
      await this.saveNow(false);
    }

    this.currentDoc = docItem;
    this.isEditing = false;
    this.elDocTitle.textContent = docItem.title;
    this.elDocTitle.title = docItem.title;
    this.elSaveIndicator.textContent = '⏳ Đang tải tài liệu...';
    this.elCanvas.innerHTML = `<div style="text-align:center; padding:40px 16px; color:#64748B; font-weight:700;">⏳ Đang mở tài liệu...</div>`;

    try {
      const [origHtml, studentCopy] = await Promise.all([
        studyDocsEngine.loadOriginalContent(docItem),
        studyDocsEngine.loadStudentCopy(docItem.id)
      ]);

      if (studentCopy && studentCopy.html) {
        this.hasPersonalCopy = true;
        this.elCanvas.innerHTML = studentCopy.html;
        this.elSaveIndicator.textContent = '✓ Đã nạp bản ghi chú riêng';
      } else {
        this.hasPersonalCopy = false;
        this.elCanvas.innerHTML = origHtml || '<p style="color:#64748B;">Tài liệu chưa có nội dung.</p>';
        this.elSaveIndicator.textContent = '';
      }

      this._updateStatusUI();
      if (this.elScrollBox) this.elScrollBox.scrollTop = 0;
    } catch (err) {
      this.elCanvas.innerHTML = `<div style="padding:20px; color:#DC2626; font-weight:800;">❌ Không thể tải tài liệu: ${err?.message || err}</div>`;
      this.elSaveIndicator.textContent = '';
    }
  }

  toggleEditMode() {
    if (!this.currentDoc) return;
    if (this.isEditing) {
      this.saveNow(false);
      this.isEditing = false;
    } else {
      this.isEditing = true;
      showToast("✏️ Bật chế độ sửa & highlight bản riêng! Bản gốc của Thầy vẫn được giữ nguyên.");
    }
    this._updateStatusUI();
  }

  insertNoteBox() {
    if (!this.isEditing) return;
    this.elCanvas.focus();
    const noteHtml = `<div class="doc-student-note-box"><strong>📌 Ghi chú của em:</strong> Gõ ghi chú tại đây...</div><p><br></p>`;
    try {
      document.execCommand('insertHTML', false, noteHtml);
    } catch (e) {
      this.elCanvas.insertAdjacentHTML('beforeend', noteHtml);
    }
    this._scheduleAutoSave();
  }

  _scheduleAutoSave() {
    this.elSaveIndicator.textContent = '⏳ Đang chờ lưu...';
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.saveNow(false), 1600);
  }

  async saveNow(showSuccessToast = true) {
    if (!this.currentDoc) return;
    clearTimeout(this._saveTimer);
    this.elSaveIndicator.textContent = '💾 Đang lưu...';
    const html = this.elCanvas.innerHTML;
    const res = await studyDocsEngine.saveStudentCopy(this.currentDoc.id, html);
    this.hasPersonalCopy = true;
    this._updateStatusUI();
    this.elSaveIndicator.textContent = res.syncedCloud
      ? '☁️ Đã lưu bản riêng (Cloud)'
      : '💾 Đã lưu bản riêng trên máy';
    if (showSuccessToast) {
      showToast(res.syncedCloud
        ? "✅ Đã lưu bản ghi chú riêng của em lên Cloud!"
        : "✅ Đã lưu bản ghi chú riêng trên máy!");
    }
    if (typeof this.options.onCopyChanged === 'function') {
      this.options.onCopyChanged(this.currentDoc.id, true);
    }
  }

  async resetToOriginal() {
    if (!this.currentDoc) return;
    if (!confirm("Em có chắc muốn xóa bản chỉnh sửa/highlight riêng này và quay về bản gốc của Thầy không?")) {
      return;
    }
    clearTimeout(this._saveTimer);
    await studyDocsEngine.resetStudentCopy(this.currentDoc.id);
    const origHtml = await studyDocsEngine.loadOriginalContent(this.currentDoc);
    this.hasPersonalCopy = false;
    this.isEditing = false;
    this.elCanvas.innerHTML = origHtml || '';
    this._updateStatusUI();
    this.elSaveIndicator.textContent = '🔄 Đã khôi phục bản gốc';
    showToast("🔄 Đã khôi phục về bản tài liệu gốc của Thầy!");
    if (typeof this.options.onCopyChanged === 'function') {
      this.options.onCopyChanged(this.currentDoc.id, false);
    }
  }
}
