# Tiến Độ Refactor & Nâng Cấp Mã Nguồn — IELTS Test 12 Platform

> **Nguyên tắc:** Tuyệt đối giữ nguyên toàn bộ các file `.json` dữ liệu bài tập. Chỉ thao tác trên mã nguồn vận hành (HTML/CSS/JS).

---

## ✅ Đợt 1: Dọn nền & UX an toàn (Đã hoàn thành)

### 1. Tập trung hóa `CLOUD_SCRIPT_URL` về `js/config.js`
- Cập nhật `js/config.js` (bổ sung bridge `window.IELTS_CONFIG = CONFIG`).
- Gỡ bỏ toàn bộ chuỗi URL Google Apps Script hardcode tại **18 file** và chuyển sang dùng `CONFIG.DRIVE_STORAGE_URL`:
  - `curriculum-system/ui-modules/ui-admin-gate.js`
  - `curriculum-system/ui-modules/ui-schedule-tuition.js`
  - `curriculum-system/ui-system.js`
  - `diagnostic/js-diag/engine-diag/diag-snapshot-sync.js`
  - `diagnostic/js-diag/fulltest-core/ft-scoring-cloud.js`
  - `grammar/js/state-g.js`
  - `js/auth-lock.js`
  - `js/bug-system/bug-storage.js`
  - `pre-listening/db-pl.js`
  - `pre-reading/db-pr.js`
  - `pre-speaking/js/speaking-ps.js` (chuyển `<script type="module">` trong `pre-speaking/index-ps.html`)
  - `pre-writing/js/app-pwt1.js`
  - `pre-writing/js/app-pwt2.js`
  - `speaking/speaking.js` (chuyển `<script type="module">` trong `speaking/index-s.html`)
  - `vocab/js-v/evaluator-v.js`
  - `vocab/js-v/storage-v.js`
  - `writing task 1/js/app-t1.js`
  - `writing task 2/js/app-t2.js`

### 2. Tạo bộ helper dùng chung trong `js/shared/`
- **`js/shared/ui-toast.js`**: Hệ thống Toast Notification thay thế `alert()`, tự inject style, tự nhận diện loại thông báo (`info`, `success`, `warning`, `error`), hỗ trợ đóng thủ công & responsive trên mobile, gắn thêm `window.showToast`.
- **`js/shared/sanitize.js`**: Cung cấp `escapeHtml()` và `sanitizeHtml()` (lọc `<script>`, `<iframe>`, `on*`, `javascript:`), gắn thêm `window.escapeHtml` và `window.sanitizeHtml`.

### 3. Thay thế `alert()`, `document.write()` & gia cố chống XSS
- Thay thế toàn bộ **107 lời gọi `alert()`** bằng `showToast(...)` trên **30 file JS** và **6 file HTML** (`index.html`, `error-notebook.html`, `netflix-advisor.html`, `theory-studio.html`, `diagnostic/index-diag.html`, `listening/runner-listening.html`).
- Thay thế toàn bộ **4 chỗ `document.write()`** bằng Blob URL (`URL.createObjectURL`) kèm `escapeHtml()` / `sanitizeHtml()`:
  - `pre-listening/export-pl.js`
  - `pre-reading/export-pr.js`
  - `pre-writing/js/app-pwt1.js`
  - `pre-writing/js/app-pwt2.js`
- Bọc `escapeHtml()` và `sanitizeHtml()` cho dữ liệu người dùng / AI / thông báo lỗi trong khung chat AI của `writing task 1/js/app-t1.js` và `writing task 2/js/app-t2.js`.

### 4. Kiểm tra chéo sau Đợt 1
- Quét toàn bộ dự án: không còn `script.google.com/macros/s/` bên ngoài `js/config.js`, không còn `alert()` (ngoài comment trong `ui-toast.js`), không còn `document.write()`.
- Tất cả đường dẫn `import` mới thêm đều hợp lệ.

---

## ✅ Đợt 2: Tái cấu trúc & Giảm lặp code (Đã hoàn thành)

### 1. Đổi tên thư mục bỏ khoảng trắng & cập nhật đường dẫn liên đới
- Đổi tên:
  - `writing task 1` ➔ `writing-task-1`
  - `writing task 2` ➔ `writing-task-2`
- Đã quét và cập nhật toàn bộ đường dẫn liên quan trong:
  - `index.html`
  - `curriculum-system/engine-core/engine-phase-scheduler.js`
  - `curriculum-system/manifest-s3-s4-system.js`
  - `curriculum-system/manifest-system.js`
  - `diagnostic/js-diag/fulltest-core/ft-prod-section.js`
  - `writing-task-1/js/app-t1.js`
  - `writing-task-2/js/app-t2.js`
  - `js/state.js` (hỗ trợ phân giải module type cho cả `writing-task-1/2` và `writing task 1/2`)

### 2. Gộp logic trùng lặp & tạo module dùng chung
- Tạo module dùng chung `js/shared/cloud-sync.js` (`syncAttemptToCloud`, `postToCloud`) để đồng bộ dữ liệu tập trung lên Google Apps Script.
- Tích hợp `syncAttemptToCloud` vào các phân hệ:
  - `pre-listening/db-pl.js`
  - `pre-reading/db-pr.js`
  - `pre-speaking/js/speaking-ps.js`
  - `grammar/js/state-g.js`
  - `speaking/speaking.js`
  - `writing-task-1/js/app-t1.js`
  - `writing-task-2/js/app-t2.js`
  - `js/evaluator.js`
  - `reading/js-r/evaluator-r.js`
  - `listening/js-l/evaluator-l.js`
  - `pre-writing/js/app-pwt1.js`
  - `pre-writing/js/app-pwt2.js`

---

## ✅ Đợt 3: Chuẩn hóa dữ liệu & Bảo mật Admin (Đã hoàn thành)

### 1. Chuẩn hóa thao tác `localStorage` qua `js/state.js`
- Nâng cấp `js/state.js` với các helper an toàn dùng chung: `getItem()`, `setItem()`, `removeItem()`, `getJson()`, `setJson()`, `clearStudentSession()`, và gắn `window.stateManager`.
- Chuẩn hóa đọc/ghi `ielts_local_history`, `ielts_student_name`, `ielts_student_email` đi qua `stateManager` (`saveAttempt`, `getLocalHistory`, `getUser`) tại:
  - `js/auth-lock.js`
  - `js/evaluator.js`
  - `listening/js-l/evaluator-l.js`
  - `grammar/js/state-g.js`
  - `pre-listening/db-pl.js`
  - `pre-reading/db-pr.js`
  - `pre-speaking/js/speaking-ps.js`
  - `speaking/speaking.js`
  - `writing-task-1/js/app-t1.js`
  - `writing-task-2/js/app-t2.js`
  - `pre-writing/js/app-pwt1.js`
  - `pre-writing/js/app-pwt2.js`

### 2. Gỡ `ADMIN_SECRET` lộ thiên khỏi Frontend
- Xóa `ADMIN_SECRET: 'phuc_tramielts'` khỏi `js/auth-lock.js`.
- Xóa `adminSecret: "phuc_tramielts"` khỏi `js/theory-video-engine.js`, thay bằng gửi `adminEmail` + `adminPin` (từ `sessionStorage`) để Google Apps Script xác thực phía server.
- Kiểm tra toàn bộ mã nguồn: không còn `ADMIN_SECRET` hay `phuc_tramielts` ở Frontend, 0 broken imports.
