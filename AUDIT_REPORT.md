# Báo Cáo Đánh Giá Mã Nguồn (Code Audit) — IELTS Test 12 Platform

> [!NOTE]
> Báo cáo này **chỉ phân tích phần mã nguồn vận hành** (HTML, CSS, JS) dựa trên dữ liệu quét thực tế từ **143 file code vận hành** (~52.677 dòng code). Toàn bộ **923 file JSON dữ liệu bài tập** được giữ nguyên, không đề xuất thay đổi nội dung.

---

## 1. Tổng Quan Hệ Thống (Project Overview)

* **Kiến trúc công nghệ:** Static Web App thuần (**Vanilla JS + HTML5 + CSS3**), không sử dụng framework (React/Vue) và chưa có công cụ build/bundler (`package.json`, Vite/Webpack đều chưa có).
* **Quy mô mã nguồn vận hành:**
  * **94 file JavaScript** (~33.952 dòng)
  * **24 file HTML** (~10.370 dòng)
  * **23 file CSS** (~8.355 dòng)
  * **2 file Markdown** (tài liệu)
* **Backend / Cloud:** Giao tiếp trực tiếp từ trình duyệt tới **Google Apps Script (GAS)** thông qua `fetch()` (97 lời gọi) để lưu lịch sử làm bài, đồng bộ Google Sheets/Drive và gọi Trợ giảng AI (Gemini).

### Điểm mạnh hiện tại
1. **Không phụ thuộc thư viện nặng (Zero-dependency):** Tải nhanh, không dùng jQuery (`0` lần), đa phần đã dùng cú pháp JS hiện đại (`let`/`const` 3.969 lần so với chỉ 13 `var`; `async/await` 477 lần; `try/catch` 299 lần).
2. **Đã có tư duy tách module theo kỹ năng:** Có sẵn `ARCHITECTURE.md` và `js/config.js` làm cấu hình trung tâm cho hệ thống.
3. **Tính năng rất phong phú:** Bao phủ đủ 4 kỹ năng IELTS, Pre-skills, Grammar, Vocab, Diagnostic Test, Lộ trình học (`curriculum-system`), Báo cáo phụ huynh, Bug Reporter, Lịch học (`calendar-system.js` 92.3 KB).

---

## 2. Đánh Giá Kiến Trúc (Architecture Assessment)

### Vấn đề 1: Tài liệu `ARCHITECTURE.md` không còn khớp với thực tế
* `ARCHITECTURE.md` mô tả hệ thống chỉ có `index.html`, `css/`, `js/` và `tests/`.
* Thực tế dự án đã mở rộng thành **hệ sinh thái đa phân hệ** (`reading/`, `listening/`, `speaking/`, `writing task 1/`, `writing task 2/`, `pre-*`, `diagnostic/`, `curriculum-system/`, `grammar/`, `vocab/`), khiến kiến trúc ban đầu bị "phình" ra ngoài tầm kiểm soát.

### Vấn đề 2: Tên thư mục chứa khoảng trắng
* Hai thư mục `writing task 1/` và `writing task 2/` có dấu cách trong tên.
* **Tác hại:** Dễ gây lỗi đường dẫn `%20` trên URL, lỗi khi chạy script tự động hoặc triển khai lên Linux/CDN.
* **Giải pháp:** Đổi thành `writing-task-1/` và `writing-task-2/`.

### Vấn đề 3: "Phình to" file đơn lẻ (God Files)
Nhiều file đang ôm quá nhiều trách nhiệm (vừa xử lý dữ liệu, vừa render giao diện, vừa gọi API):
* `js/calendar-system.js`: **92.3 KB**
* `index.html`: **81.9 KB**
* `curriculum-system/ui-modules/ui-roadmap-render.js`: **55.6 KB**
* `theory-studio.html`: **53.1 KB**
* `listening/runner-listening.html`: **47.5 KB**

---

## 3. Chất Lượng Code & Tình Trạng Lặp Code (Code Quality & DRY Violations)

Đây là **điểm yếu lớn nhất** cản trở việc phát triển chuyên nghiệp. Khi muốn sửa 1 tính năng nhỏ, bạn phải sửa ở nhiều nơi khác nhau.

### 3.1. Lặp URL cấu hình ở 15+ file thay vì dùng `js/config.js`
Dù `js/config.js` đã khai báo `CONFIG.DRIVE_STORAGE_URL`, chuỗi URL Google Apps Script (`https://script.google.com/macros/s/AKfycbyNEr.../exec`) vẫn bị **copy-paste cứng** vào ít nhất 15 file khác nhau:
* `js/auth-lock.js`, `js/bug-system/bug-storage.js`
* `curriculum-system/ui-modules/ui-schedule-tuition.js`
* `diagnostic/js-diag/engine-diag/diag-snapshot-sync.js`, `ft-scoring-cloud.js`
* `grammar/js/state-g.js`, `pre-listening/db-pl.js`, `pre-reading/db-pr.js`
* `pre-speaking/js/speaking-ps.js`, `pre-writing/js/app-pwt1.js`, `app-pwt2.js`
* `speaking/speaking.js`, `vocab/js-v/evaluator-v.js`, `storage-v.js`
* `writing task 1/js/app-t1.js`, `writing task 2/js/app-t2.js`

**Cách khắc phục:** Tất cả các file chỉ `import { CONFIG } from '../../js/config.js'` và dùng `CONFIG.DRIVE_STORAGE_URL`. Nếu sau này đổi link Google Script, chỉ cần sửa **1 dòng duy nhất** trong `js/config.js`.

### 3.2. Nhân bản toàn bộ module giữa các kỹ năng
Hệ thống đang có nhiều cặp file gần như giống hệt nhau:
* **Pre-Listening vs Pre-Reading:** `app-pl.js` (6.1 KB) ↔ `app-pr.js` (6.2 KB); `export-pl.js` (1.8 KB) ↔ `export-pr.js` (1.8 KB); `modal-pl.js` (9.2 KB) ↔ `modal-pr.js` (9.2 KB).
* **Writing Task 1 vs Task 2:** `app-t1.js` (32 KB) ↔ `app-t2.js` (30.8 KB); `app-pwt1.js` (28.6 KB) ↔ `app-pwt2.js` (23.7 KB).
* **Evaluator & App:** `js/evaluator.js`, `listening/js-l/evaluator-l.js`, `reading/js-r/evaluator-r.js` lặp lại logic chấm điểm và đẩy dữ liệu lên Cloud.

**Ví dụ gộp logic dùng chung:**
```javascript
// js/shared/cloud-sync.js
import { CONFIG } from '../config.js';

export async function submitToCloud(payload) {
  const res = await fetch(CONFIG.DRIVE_STORAGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`Cloud sync failed: ${res.status}`);
  return res.json();
}
```

### 3.3. Trộn lẫn ES Module và Script thường + Inline Script
* Nhiều trang HTML trộn lẫn `<script type="module">` và `<script src="...">` thường (ví dụ `speaking/index-s.html`, `writing task 1/index-t1.html`), đồng thời còn **16 khối `<script>` viết thẳng trong HTML** và **136 `console.log`** chưa dọn.

---

## 4. Bảo Mật (Security Issues)

> [!CAUTION]
> **Mức độ nghiêm trọng: CAO.** Cần xử lý ngay nếu có ý định thương mại hóa hoặc cho nhiều học viên dùng chung.

### 4.1. Lộ mật khẩu Admin & Danh sách Email ngay trong code Client
* Trong `js/auth-lock.js` (dòng 12) và `js/theory-video-engine.js` (dòng 795) chứa thẳng chuỗi:
  ```javascript
  ADMIN_SECRET: 'phuc_tramielts'
  ```
* Trong `js/config.js` và `js/auth-lock.js` chứa danh sách `ADMIN_EMAILS` công khai.
* **Rủi ro:** Bất kỳ ai mở DevTools (`F12`) trên trình duyệt đều có thể đọc được mật khẩu này và truy cập quyền Admin (sửa lộ trình, xem báo cáo, mở khóa nội dung).
* **Giải pháp:** Không bao giờ lưu mật khẩu Admin ở Frontend. Việc xác thực Admin phải gửi lên **Google Apps Script / Backend** để kiểm tra và trả về token phiên làm việc.

### 4.2. Nguy cơ XSS từ `innerHTML` (392 lần) và `document.write` (4 lần)
* Toàn bộ dự án dùng `.innerHTML` **392 lần** (nhiều nhất ở `app-t1.js`, `app-t2.js`, `lesson-renderer-g.js`, `app-pwt1.js`, `calendar-system.js`) và `document.write` **4 lần** (`export-pl.js`, `export-pr.js`, `app-pwt1.js`, `app-pwt2.js`), trong khi chỉ có duy nhất 1 file (`ai-service-system.js`) có hàm `sanitizeSafeText`.
* **Rủi ro:** Nếu dữ liệu từ AI, ghi chú học viên, hoặc phản hồi người dùng có chứa thẻ `<script>` hoặc `<img onerror=...>`, trình duyệt sẽ thực thi mã độc.
* **Giải pháp:**
  1. Dùng `textContent` khi chỉ chèn chữ thuần túy.
  2. Khi cần render HTML từ dữ liệu động/AI, lọc qua thư viện **DOMPurify** hoặc hàm escape HTML dùng chung:
  ```javascript
  export function escapeHtml(str = '') {
    return String(str).replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }
  ```
  3. Thay `document.write()` khi xuất/in bài bằng `window.open()` + DOM API hoặc tạo file Blob tải về.

---

## 5. Hiệu Năng & Trải Nghiệm Người Dùng (Performance & UX)

### 5.1. Chưa có Build Pipeline / Minification
* Trình duyệt phải tải từng file JS/CSS rời rạc chưa nén (ví dụ `calendar-system.js` 92 KB, `index.html` 82 KB).
* Khi người dùng truy cập bằng 4G hoặc mạng yếu, thời gian tải trang đầu sẽ chậm và tốn băng thông.
* **Giải pháp:** Tích hợp **Vite** (rất nhẹ, phù hợp cả với multi-page HTML hiện tại) để tự động nén (minify), gộp bundle và tạo hash chống lỗi cache trình duyệt khi bạn cập nhật code mới.

### 5.2. Lạm dụng `alert()` (90 lần)
* Toàn hệ thống có **90 lời gọi `alert()`** (riêng `calendar-system.js` có 14 lần, `app-v.js` và `ui-roadmap-render.js` mỗi file 8 lần).
* **Tác hại:** `alert()` làm đơ toàn bộ tab trình duyệt, giao diện thô sơ (giống web thập niên 2000), không chuyên nghiệp trên điện thoại.
* **Giải pháp:** Viết 1 component **Toast Notification** dùng chung (~30 dòng code) thay thế toàn bộ `alert()`.

### 5.3. Lạm dụng Inline CSS (`style="..."` xuất hiện 1.023 lần)
* 24 file HTML chứa tới **1.023 thuộc tính `style=`** viết thẳng vào thẻ HTML.
* **Tác hại:** Rất khó làm Dark Mode đồng bộ, khó chỉnh sửa giao diện hàng loạt và làm file HTML phình to (như `index.html` 81.9 KB).

---

## 6. Khả Năng Bảo Trì & Mở Rộng (Maintainability & Scalability)

* **Phân mảnh `localStorage`:** Các module tự ý đọc/ghi `localStorage` rải rác (`auth-lock.js`, `calendar-system.js`, `app-t1.js`, `app-t2.js`, `speaking.js`, `diag-engine.js`, `ui-admin-gate.js`...), không đi qua hết `js/state.js`. Khi học viên bấm "Đăng xuất" hoặc "Xóa dữ liệu", rất dễ sót dữ liệu cũ.
* **Thiếu kiểm tra tự động cho 923 file JSON:** Hiện tại bạn đang tạo thêm nhiều file JSON bằng AI. Nếu 1 file JSON bị thiếu dấu phẩy hoặc sai tên trường (`correctIndex` vs `answer`), web chỉ báo lỗi lúc người dùng bấm vào đúng bài đó.
* **Đề xuất:** Thêm 1 script kiểm tra JSON tự động (JSON Schema Validator) chạy 1 giây trước khi đưa lên GitHub/deploy để đảm bảo 100% file JSON hợp lệ.

---

## 7. Lộ Trình Khắc Phục Ưu Tiên (Action Plan)

| Mức độ | Hạng mục | Tác động | Độ khó |
| :--- | :--- | :--- | :--- |
| 🔴 **HIGH** | **Gỡ `ADMIN_SECRET` khỏi code frontend** (`auth-lock.js`, `theory-video-engine.js`), chuyển xác thực lên Google Apps Script. | Chặn rò rỉ quyền Admin. | Trung bình |
| 🔴 **HIGH** | **Tập trung hóa `CLOUD_SCRIPT_URL`** về `js/config.js` (xóa bản copy ở 15+ file). | Tránh lỗi khi đổi API/server. | Dễ |
| 🔴 **HIGH** | **Thêm hàm `escapeHtml` / `DOMPurify`** cho các chỗ dùng `innerHTML` với dữ liệu động và thay thế 4 chỗ `document.write`. | Chống lỗi vỡ giao diện & XSS. | Trung bình |
| 🟡 **MEDIUM** | **Thay 90 `alert()` bằng Toast Notification** dùng chung (`js/ui/toast.js`). | Nâng tầm UX chuyên nghiệp ngay lập tức. | Dễ |
| 🟡 **MEDIUM** | **Gộp các module bị nhân bản** (`pre-listening` + `pre-reading`, `writing task 1` + `2`, `evaluator`). | Giảm ~30–40% lượng code thừa, dễ nâng cấp. | Trung bình |
| 🟡 **MEDIUM** | **Chuẩn hóa `localStorage`** đi qua duy nhất `js/state.js` và đổi tên folder bỏ khoảng trắng (`writing-task-1`). | Tránh xung đột dữ liệu học viên. | Dễ |
| 🟢 **LOW** | **Thiết lập Vite + ESLint + Script check JSON** cho dự án. | Chuyên nghiệp hóa quy trình dev & deploy, nén code tự động. | Trung bình |
