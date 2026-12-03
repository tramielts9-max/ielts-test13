/**
 * content.js - Chạy trên chat.zalo.me
 * Tự động đọc tên học sinh & tin nhắn (kèm tin nhắn ghim) -> Bóc AI -> Đẩy thẳng lên Cloud Trạm IELTS
 */

(function () {
  if (window.__tramIeltsZaloLoaded) return;
  window.__tramIeltsZaloLoaded = true;

  let currentMode = "schedule"; // "schedule" | "homework"
  let cachedStudents = [];
  let currentParsed = null;

  function getActiveZaloContactName() {
    const selectors = [
      "#header .header-title",
      ".header-title",
      "[data-id='txt_Main_HeaderName']",
      "#chatViewContainer header .truncate",
      ".main-header .truncate"
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const txt = el?.innerText?.trim();
      if (txt && txt.length > 0 && txt.length < 80) {
        return txt.split("\n")[0].trim();
      }
    }
    return "";
  }

  function extractRecentZaloMessages() {
    const lines = [];
    const seen = new Set();

    const addLine = (prefix, raw) => {
      const clean = String(raw || "").replace(/\s+/g, " ").trim();
      if (!clean || clean.length < 2 || seen.has(clean)) return;
      seen.add(clean);
      lines.push(prefix ? `${prefix}: ${clean}` : clean);
    };

    // 1. Tin nhắn ghim (nếu có)
    const pinSelectors = [
      "[class*='pin-message']",
      "[class*='pinned']",
      "[data-id*='PinMsg']"
    ];
    pinSelectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => {
        const t = el.innerText?.trim();
        if (t && !t.includes("Tin nhắn\n") && t.length < 300) {
          addLine("📌 Ghim", t);
        } else if (t) {
          const parts = t.split("\n").map(s => s.trim()).filter(Boolean);
          const lastPart = parts[parts.length - 1];
          if (lastPart && lastPart !== "Tin nhắn") addLine("📌 Ghim", lastPart);
        }
      });
    });

    // 2. Tin nhắn gần nhất trong khung chat
    const msgSelectors = [
      "[data-id='div_ReceivedMsg_Text']",
      "[data-id='div_SentMsg_Text']",
      ".text-message__container",
      ".card--text .text"
    ];
    const msgEls = document.querySelectorAll(msgSelectors.join(","));
    const recent = Array.from(msgEls).slice(-8);
    recent.forEach(el => {
      const txt = el.innerText?.trim();
      if (txt) addLine("", txt);
    });

    return lines.join("\n");
  }

  function injectUI() {
    if (!document.body) return;
    if (!document.getElementById("tramIeltsZaloBar")) {
      const bar = document.createElement("div");
      bar.id = "tramIeltsZaloBar";
      bar.innerHTML = `
        <button type="button" class="ti-zalo-btn ti-zalo-btn-schedule" id="tiBtnOpenSchedule">📅 Chốt Lịch</button>
        <button type="button" class="ti-zalo-btn ti-zalo-btn-homework" id="tiBtnOpenHomework">📝 Giao Bài</button>
      `;
      document.body.appendChild(bar);

      document.getElementById("tiBtnOpenSchedule").addEventListener("click", () => openModal("schedule"));
      document.getElementById("tiBtnOpenHomework").addEventListener("click", () => openModal("homework"));
    }

    if (!document.getElementById("tramIeltsZaloModal")) {
      const modal = document.createElement("div");
      modal.id = "tramIeltsZaloModal";
      modal.innerHTML = `
        <div class="ti-modal-card">
          <div class="ti-modal-header">
            <b id="tiModalTitle" style="font-size:16px; color:#0369A1;">📅 ĐẨY LỊCH TỪ ZALO LÊN TRẠM IELTS</b>
            <button type="button" class="ti-modal-close" id="tiModalClose">✕</button>
          </div>

          <div style="margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <label class="ti-field-label" style="margin:0;">👤 Học viên trên Zalo: <span id="tiZaloContactBadge" style="color:#8B1518;">...</span></label>
              <button type="button" id="tiBtnReloadStudents" style="background:#EFF6FF; color:#1D4ED8; border:1px solid #BFDBFE; border-radius:6px; padding:2px 8px; font-size:11px; font-weight:800; cursor:pointer;">🔄 Tải lại DS</button>
            </div>
            <select id="tiStudentSelect" class="ti-select">
              <option value="">⏳ Đang tải danh sách học viên...</option>
            </select>
          </div>

          <div style="margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <label class="ti-field-label" style="margin:0;">💬 Nội dung trích từ Zalo (có thể sửa thêm):</label>
              <button type="button" id="tiBtnMic" style="background:#FEF2F2; color:#DC2626; border:1px solid #FECACA; border-radius:6px; padding:3px 8px; font-size:11.5px; font-weight:800; cursor:pointer;">🎙️ Nói thêm</button>
            </div>
            <textarea id="tiZaloText" class="ti-textarea" placeholder="Chưa thấy tin nhắn chữ gần đây, thầy có thể dán hoặc bấm Mic nói..."></textarea>
          </div>

          <button type="button" id="tiBtnAnalyze" style="width:100%; background:#059669; color:#FFF; border:none; border-bottom:4px solid #047857; border-radius:10px; padding:10px; font-weight:900; font-size:13.5px; cursor:pointer;">
            ⚡ AI Bóc Tách Xem Trước
          </button>

          <div id="tiPreviewMount"></div>
        </div>
      `;
      document.body.appendChild(modal);

      document.getElementById("tiModalClose").addEventListener("click", closeModal);
      document.getElementById("tiBtnAnalyze").addEventListener("click", handleAnalyze);
      document.getElementById("tiBtnMic").addEventListener("click", toggleQuickMic);
      document.getElementById("tiStudentSelect").addEventListener("change", saveMappingForCurrentContact);
      document.getElementById("tiBtnReloadStudents").addEventListener("click", async () => {
        cachedStudents = [];
        const zaloName = document.getElementById("tiZaloContactBadge")?.innerText || "";
        await loadStudentsDropdown(zaloName);
      });
    }
  }

  function closeModal() {
    const m = document.getElementById("tramIeltsZaloModal");
    if (m) m.style.display = "none";
  }

  function normalizeStr(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  async function saveMappingForCurrentContact() {
    const zaloName = document.getElementById("tiZaloContactBadge")?.innerText?.trim();
    const email = document.getElementById("tiStudentSelect")?.value;
    if (!zaloName || !email) return;
    const data = await chrome.storage.local.get(["zaloEmailMap"]);
    const map = data.zaloEmailMap || {};
    map[normalizeStr(zaloName)] = email;
    await chrome.storage.local.set({ zaloEmailMap: map });
  }

  async function loadStudentsDropdown(zaloName) {
    const sel = document.getElementById("tiStudentSelect");
    if (!sel) return;

    if (cachedStudents.length === 0) {
      const resp = await chrome.runtime.sendMessage({ type: "GET_STUDENTS" });
      if (resp?.success && Array.isArray(resp.students)) {
        cachedStudents = resp.students;
      }
    }

    const storage = await chrome.storage.local.get(["zaloEmailMap"]);
    const savedMap = storage.zaloEmailMap || {};
    const normZalo = normalizeStr(zaloName);
    const mappedEmail = savedMap[normZalo] || "";

    sel.innerHTML = `<option value="">-- Chọn email học viên (${cachedStudents.length}) --</option>` +
      cachedStudents.map(st => `<option value="${st.email}">${st.name} (${st.email})</option>`).join("");

    if (mappedEmail) {
      sel.value = mappedEmail;
    } else if (normZalo) {
      const match = cachedStudents.find(st => {
        const n = normalizeStr(st.name);
        return n.includes(normZalo) || normZalo.includes(n);
      });
      if (match) sel.value = match.email;
    }
  }

  async function openModal(mode) {
    currentMode = mode;
    currentParsed = null;
    const modal = document.getElementById("tramIeltsZaloModal");
    const titleEl = document.getElementById("tiModalTitle");
    const badgeEl = document.getElementById("tiZaloContactBadge");
    const textEl = document.getElementById("tiZaloText");
    const previewEl = document.getElementById("tiPreviewMount");

    if (!modal) return;
    titleEl.innerText = mode === "schedule"
      ? "📅 CHỐT LỊCH HỌC TỪ ZALO -> CLOUD (v1.0.1)"
      : "📝 GIAO BÀI TẬP TỪ ZALO -> CLOUD (v1.0.1)";
    titleEl.style.color = mode === "schedule" ? "#0369A1" : "#8B1518";

    const zaloName = getActiveZaloContactName() || "Chưa rõ tên";
    badgeEl.innerText = zaloName;
    textEl.value = extractRecentZaloMessages();
    previewEl.innerHTML = "";
    modal.style.display = "flex";

    await loadStudentsDropdown(zaloName);
  }

  let rec = null;
  function toggleQuickMic() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return alert("Trình duyệt không hỗ trợ Mic.");
    if (rec) {
      rec.stop();
      rec = null;
      document.getElementById("tiBtnMic").innerText = "🎙️ Nói thêm";
      return;
    }
    rec = new SpeechRec();
    rec.lang = "vi-VN";
    rec.continuous = true;
    rec.onresult = (ev) => {
      let str = "";
      for (let i = 0; i < ev.results.length; i++) str += ev.results[i][0].transcript + " ";
      const box = document.getElementById("tiZaloText");
      if (box) box.value = str.trim();
    };
    rec.onend = () => {
      rec = null;
      const btn = document.getElementById("tiBtnMic");
      if (btn) btn.innerText = "🎙️ Nói thêm";
    };
    rec.start();
    document.getElementById("tiBtnMic").innerText = "⏹️ Dừng nói";
  }

  async function handleAnalyze() {
    const email = document.getElementById("tiStudentSelect")?.value;
    const text = document.getElementById("tiZaloText")?.value?.trim();
    const previewEl = document.getElementById("tiPreviewMount");
    const btn = document.getElementById("tiBtnAnalyze");

    if (!email) return alert("Vui lòng chọn đúng email học viên trước!");
    if (!text) return alert("Chưa có nội dung tin nhắn hoặc giọng nói!");

    const stObj = cachedStudents.find(s => s.email === email);
    const studentName = stObj?.name || document.getElementById("tiZaloContactBadge")?.innerText || email;

    btn.disabled = true;
    btn.innerText = "⏳ AI đang phân tích...";
    previewEl.innerHTML = "";

    try {
      const resp = await chrome.runtime.sendMessage({
        type: "PARSE_ZALO",
        mode: currentMode,
        text,
        studentName
      });

      if (!resp?.success) throw new Error(resp?.error || "Lỗi AI");
      currentParsed = resp.parsed;
      renderPreview(email, studentName);
    } catch (e) {
      previewEl.innerHTML = `<div class="ti-preview-box" style="border-color:#FCA5A5; color:#DC2626;">❌ Lỗi: ${e.message}</div>`;
    } finally {
      btn.disabled = false;
      btn.innerText = "⚡ AI Bóc Tách Xem Trước";
    }
  }

  function renderPreview(email, studentName) {
    const previewEl = document.getElementById("tiPreviewMount");
    if (!previewEl || !currentParsed) return;

    if (currentMode === "schedule") {
      const p = currentParsed;
      const dowNames = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
      const dows = (p.daysOfWeek || []).map(d => dowNames[d] || d).join(", ");
      previewEl.innerHTML = `
        <div class="ti-preview-box">
          <b style="color:#0369A1;">📅 Xem trước Lịch Học (${studentName})</b>
          <div style="margin-top:6px; line-height:1.5;">
            • Buổi học: <b>${p.title || "Học IELTS 1-1"}</b><br>
            • Bắt đầu từ: <b>${p.date}</b> | Giờ: <b>${p.startTime} - ${p.endTime}</b><br>
            • Các thứ: <b>${dows || "1 buổi"}</b> • Số buổi: <b>${p.repeatCount || 1} buổi</b>
            ${p.notes ? `<br>• Ghi chú: <i>${p.notes}</i>` : ""}
          </div>
          <button type="button" id="tiBtnConfirmSave" style="margin-top:10px; width:100%; background:#0284C7; color:#FFF; border:none; border-bottom:4px solid #0369A1; border-radius:10px; padding:10px; font-weight:900; cursor:pointer;">
            🚀 Lưu Lịch Lên Cloud Cho ${studentName}
          </button>
        </div>
      `;
    } else {
      const p = currentParsed;
      const days = p.homework_schedule || [];
      previewEl.innerHTML = `
        <div class="ti-preview-box">
          <b style="color:#8B1518;">📝 Xem trước Chu Kỳ Bài Tập (${studentName})</b>
          <div style="margin-top:6px; font-size:12.5px;">
            <b>${p.sessionTitle || "Chu kỳ mới"}</b> (Hạn: ${p.nextSessionLabel || "Buổi sau"})
            ${days.map(d => `
              <div style="margin-top:6px; background:#FFF; padding:6px 8px; border-radius:8px; border:1px solid #E2E8F0;">
                <b>📅 ${d.dayLabel}</b>
                ${(d.tasks || []).map(t => `<div>• [${t.skill}] ${t.label}</div>`).join("")}
              </div>
            `).join("")}
          </div>
          <button type="button" id="tiBtnConfirmSave" style="margin-top:10px; width:100%; background:#16A34A; color:#FFF; border:none; border-bottom:4px solid #15803D; border-radius:10px; padding:10px; font-weight:900; cursor:pointer;">
            🚀 Giao Chu Kỳ Bài Tập Lên Cloud
          </button>
        </div>
      `;
    }

    document.getElementById("tiBtnConfirmSave").addEventListener("click", async () => {
      const saveBtn = document.getElementById("tiBtnConfirmSave");
      saveBtn.disabled = true;
      saveBtn.innerText = "⏳ Đang lưu lên Cloud...";

      const rawTranscript = document.getElementById("tiZaloText")?.value || "";
      const resp = await chrome.runtime.sendMessage({
        type: "SAVE_TO_CLOUD",
        mode: currentMode,
        studentEmail: email,
        studentName,
        parsed: currentParsed,
        rawTranscript
      });

      if (resp?.success) {
        alert(currentMode === "schedule"
          ? `✅ Đã tạo xong ${resp.result?.count || 1} buổi học cho ${studentName}!`
          : `✅ Đã giao Chu kỳ #${resp.result?.cycleNumber || ""} cho ${studentName}!`);
        closeModal();
      } else {
        alert("❌ Lỗi lưu Cloud: " + (resp?.error || "Không rõ"));
        saveBtn.disabled = false;
        saveBtn.innerText = "🚀 Thử Lưu Lại";
      }
    });
  }

  injectUI();
  setInterval(injectUI, 2500);
})();
