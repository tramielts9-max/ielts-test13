/**
 * pre-listening/export-pl.js
 * XUẤT BÁO CÁO TIẾN ĐỘ PRE-LISTENING CHI TIẾT TOÀN BỘ CÁC LẦN NỘP
 */

import { getAllSubmissions } from './db-pl.js';
import { showToast } from '../js/shared/ui-toast.js';
import { escapeHtml } from '../js/shared/sanitize.js';

export async function exportReport() {
  const subs = await getAllSubmissions();
  if (subs.length === 0) {
    showToast("Chưa có bài tập nào được nộp để xuất báo cáo!", "warning");
    return;
  }

  let text = `📋 BÁO CÁO TIẾN ĐỘ PRE-LISTENING (ELLLO)\n`;
  text += `Thời gian xuất: ${new Date().toLocaleString("vi-VN")}\n`;
  text += `Tổng số bài đã hoàn thành: ${subs.length}\n`;
  text += `--------------------------------------------------\n\n`;

  subs.forEach((s, idx) => {
    text += `${idx + 1}. [PRE-LISTENING - ${s.level}] ID: ${s.id} - ${s.title || ''}\n`;
    const attempts = s.attempts && s.attempts.length > 0 ? s.attempts : [s];

    attempts.forEach(att => {
      const pct = att.total > 0 ? Math.round((att.correct / att.total) * 100) : 0;
      text += `   ✦ [LẦN ${att.attemptNum || 1}]:\n`;
      text += `      - Điểm số: ${att.correct}/${att.total} (${pct}%)\n`;
      text += `      - Câu sai: ${att.wrongNotes || 'Không có'}\n`;
      text += `      - Ảnh chi tiết câu sai: ${att.wrongProofs ? att.wrongProofs.length : 0} ảnh\n`;
      text += `      - Ảnh Full bài làm: ${att.fullProof ? 'Đã lưu' : 'Chưa có'}\n`;
      text += `      - Thời gian nộp: ${att.timestamp}\n`;
    });
    text += `\n`;
  });

  const html = `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><title>Báo Cáo Pre-Listening</title></head>
  <body style="font-family: monospace; padding: 24px; white-space: pre-wrap; background: #f8fafc; font-size: 13.5px; line-height: 1.5;">${escapeHtml(text)}</body>
</html>`;
  const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const win = window.open(blobUrl, "_blank");
  if (!win) {
    showToast("Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép Pop-up để xem báo cáo.", "warning");
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}
