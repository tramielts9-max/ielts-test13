/**
 * background.js - Service Worker cho Trạm IELTS Zalo Sync
 * Xử lý toàn bộ gọi API Gemini & Google Apps Script để tránh lỗi CORS từ chat.zalo.me
 */

const DRIVE_STORAGE_URL = "https://script.google.com/macros/s/AKfycbyNErQQFdciAQM0k9KUrACtpX7rxKkopjChYAC2Ubwj5MGzFOeekDEGs8C1n7P9cNR6vg/exec";
const ADMIN_EMAIL = "tramielts9@gmail.com";

const _AUTH_SEEDS = [
  65, 81, 46, 65, 98, 56, 82, 78, 54, 75, 116, 80, 107, 51, 45, 50,
  75, 103, 117, 114, 119, 117, 116, 65, 115, 55, 95, 118, 82, 66,
  121, 81, 110, 113, 67, 48, 77, 86, 55, 52, 66, 119, 107, 82, 107,
  80, 110, 74, 89, 70, 90, 49, 119
];

function getGeminiKey() {
  return _AUTH_SEEDS.map(c => String.fromCharCode(c)).join('');
}

const GEMINI_WATERFALL_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash'
];

async function callGeminiJSON(promptText) {
  const apiKey = getGeminiKey();
  let lastErr = null;

  for (const model of GEMINI_WATERFALL_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.1, responseMimeType: "application/json" }
        })
      });

      if (res.ok) {
        const data = await res.json();
        const txt = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) return JSON.parse(txt);
      } else {
        lastErr = new Error(`Model ${model} HTTP ${res.status}`);
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Không gọi được Gemini AI.");
}

async function fetchKnownStudents() {
  const listMap = new Map();

  const add = (email, name) => {
    const clean = (email || "").toLowerCase().trim();
    if (!clean || clean === "guest" || clean.includes("admin") || clean === "tramielts9@gmail.com" || clean === "dinhnguyenphuc019.2@gmail.com") return;
    const cleanName = String(name || "").trim();
    if (!listMap.has(clean) || (listMap.get(clean) === clean.split("@")[0] && cleanName && cleanName !== "Học viên")) {
      listMap.set(clean, cleanName || clean.split("@")[0]);
    }
  };

  try {
    const res = await fetch(DRIVE_STORAGE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "admin_get_all", adminEmail: ADMIN_EMAIL })
    });
    const data = await res.json();

    // Backend trả về danh sách bài làm trong data.attempts (chứa Thanh Nhàn, Khánh An, v.v.)
    if (data && Array.isArray(data.attempts)) {
      data.attempts.forEach(att => add(att.studentEmail || att.email, att.studentName));
    }
    if (data && Array.isArray(data.students)) {
      data.students.forEach(s => add(s.email, s.name));
    }
    if (data && Array.isArray(data.history)) {
      data.history.forEach(h => add(h.studentEmail || h.email, h.studentName));
    }
  } catch (e) {}

  // Tách bạch từng học sinh trong các buổi lịch (không bao giờ gộp chung 2 bạn vào 1 dòng)
  try {
    const schedRes = await fetch(DRIVE_STORAGE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "get_schedules", userEmail: ADMIN_EMAIL })
    });
    const schedData = await schedRes.json();
    if (schedData && Array.isArray(schedData.events)) {
      schedData.events.forEach(ev => {
        if (Array.isArray(ev.studentEmails) && ev.studentEmails.length > 0) {
          ev.studentEmails.forEach((em, idx) => {
            const nm = (Array.isArray(ev.studentNames) && ev.studentNames[idx]) ? ev.studentNames[idx] : "";
            add(em, nm);
          });
        } else if (ev.studentEmail) {
          const singleName = String(ev.studentName || "").includes(",") ? "" : ev.studentName;
          add(ev.studentEmail, singleName);
        }
      });
    }
  } catch (e) {}

  return Array.from(listMap.entries())
    .map(([email, name]) => ({ email, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

async function parseZaloSchedule(zaloText, studentName) {
  const todayStr = new Date().toISOString().split("T")[0];
  const weekdayVi = new Date().toLocaleDateString("vi-VN", { weekday: "long" });

  const prompt = `
Bạn là trợ lý xếp lịch TRẠM IELTS. Hãy đọc đoạn tin nhắn Zalo sau và trích xuất thành JSON lịch học.
HÔM NAY LÀ: ${todayStr} (${weekdayVi}).
HỌC VIÊN: ${studentName}
TIN NHẮN ZALO:
"""
${zaloText}
"""

QUY TẮC:
1. "actionType": "create_series" (nếu hẹn lịch lặp lại / nhiều thứ / nhiều buổi) hoặc "create_single" (nếu hẹn 1 buổi cụ thể hoặc dời 1 buổi).
2. "title": Tên buổi học ngắn gọn (VD: "Speaking 1-1", "Học IELTS 1-1").
3. "skillType": Một trong ["speaking", "writing2", "writing1", "listening_reading", "mock"]. Mặc định "speaking".
4. "date": Ngày bắt đầu YYYY-MM-DD (nếu không nói rõ ngày bắt đầu, chọn ngày gần nhất từ hôm nay khớp với thứ đầu tiên).
5. "startTime": HH:mm (24h, VD "14:00" cho 2h chiều, "19:00" cho 7h tối).
6. "endTime": HH:mm (24h, VD "16:00" cho 4h chiều, "21:00" cho 9h tối). Nếu không nói giờ kết thúc, cộng 2 tiếng.
7. "daysOfWeek": Mảng thứ trong tuần [0..6] với 0=CN, 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7. (VD "3-5-7 và CN" -> [2, 4, 6, 0]).
8. "repeatCount": Số buổi lặp (mặc định 12 nếu là chuỗi lặp, 1 nếu buổi đơn).
9. "notes": Ghi chú nếu có (VD nếu CN khác giờ T3-5-7 hãy ghi chú rõ).

TRẢ VỀ DUY NHẤT JSON HỢP LỆ (KHÔNG MARKDOWN):
{
  "actionType": "create_series",
  "title": "Học IELTS 1-1",
  "skillType": "speaking",
  "date": "${todayStr}",
  "startTime": "14:00",
  "endTime": "16:00",
  "daysOfWeek": [2, 4, 6],
  "repeatCount": 12,
  "notes": ""
}`;
  return await callGeminiJSON(prompt);
}

async function parseZaloHomework(zaloText, studentName) {
  const nowObj = new Date();
  const todayFormatted = `${String(nowObj.getDate()).padStart(2, "0")}/${String(nowObj.getMonth() + 1).padStart(2, "0")}/${nowObj.getFullYear()}`;
  const weekdayVi = nowObj.toLocaleDateString("vi-VN", { weekday: "long" });

  const prompt = `
Bạn là trợ lý điều phối bài tập TRẠM IELTS. Hãy bóc tách lời dặn bài tập từ tin nhắn Zalo sau thành JSON Chu kỳ giao bài.
HÔM NAY LÀ: ${weekdayVi}, ngày ${todayFormatted}.
HỌC VIÊN: ${studentName}
TIN NHẮN ZALO:
"""
${zaloText}
"""

QUY TẮC ĐẶT TÊN CHU KỲ & HẠN CHÓT BẮT BUỘC:
1. "sessionTitle": KHÔNG ghi "Bài tập sau buổi học" hay "Chu kỳ 1". BẮT BUỘC đặt tên theo khoảng ngày tính từ hôm nay hoặc ngày đầu tiên tới ngày cuối cùng (VD: "Từ Thứ Sáu 04/12 ➔ Thứ Bảy 05/12").
2. "nextSessionLabel": Ghi rõ HẠN CHÓT (giờ + thứ + ngày DD/MM) của ngày cuối cùng theo quy tắc:
   - Nếu nói "sáng" (không nói giờ cụ thể) -> mặc định "12:00 trưa"
   - Nếu nói "chiều" (không nói giờ cụ thể) -> mặc định "18:00 (6h chiều)"
   - Nếu nói "tối", "hết ngày" hoặc không nói buổi -> mặc định "23:59 (12h đêm)"
   - Nếu có nói giờ cụ thể (VD: "19h30", "8h sáng") -> lấy đúng giờ đó!
   (VD: "12:00 trưa Thứ Bảy (05/12)" hoặc "23:59 Thứ Sáu (04/12)").

QUY TẮC PHÂN LOẠI BÀI:
- Mỗi nhiệm vụ thuộc 1 trong 3 loại:
  * "assigned": Khi nhắc ĐÍCH DANH bài cụ thể như "Cam 20 Test 3 Passage 1", "Cam 18 Test 2 Passage 3", "st-102", "Unit 5 3000 từ". (Ghi rõ "Cam X Test Y Passage Z" vào "label").
  * "unassigned_slot": Khi giao chung chung kiểu "1 unit từ vựng", "1 bài reading mới", "2 bài listening" (để web tự bốc bài tiếp theo).
  * "custom_task": Bài tập ngoài web (viết vở, quay video, học thuộc...).
- "skill": một trong ["vocab", "reading", "listening", "grammar", "writing", "speaking"].
- "preferredPack": nếu là reading Cam -> "reading_cam", st-100..320 -> "reading_st100", vocab 3000 -> "vocab_3000", vocab 540 -> "vocab_540", vocab 300 -> "vocab_300", listening -> "listening_all", grammar -> "grammar_all".

TRẢ VỀ DUY NHẤT JSON HỢP LỆ (KHÔNG MARKDOWN):
{
  "sessionTitle": "Từ Thứ Sáu 04/12 ➔ Thứ Bảy 05/12",
  "nextSessionLabel": "12:00 trưa Thứ Bảy (05/12)",
  "in_class_completed": [],
  "homework_schedule": [
    {
      "dayLabel": "Nhiệm vụ tuần này",
      "tasks": [
        {
          "taskType": "unassigned_slot",
          "skill": "vocab",
          "label": "Chọn 1 Unit từ vựng tiếp theo",
          "preferredPack": "vocab_300"
        }
      ]
    }
  ]
}`;
  return await callGeminiJSON(prompt);
}

async function saveScheduleToCloud(studentEmail, studentName, parsed) {
  const cleanEmail = studentEmail.toLowerCase().trim();
  const count = Math.max(1, Math.min(36, parseInt(parsed.repeatCount, 10) || (parsed.actionType === "create_series" ? 12 : 1)));
  const dows = Array.isArray(parsed.daysOfWeek) && parsed.daysOfWeek.length > 0 ? parsed.daysOfWeek : [new Date(parsed.date).getDay()];
  const seriesId = count > 1 ? `series_${Date.now()}` : null;

  const events = [];
  const curDate = new Date(parsed.date + "T00:00:00");
  let safety = 0;

  while (events.length < count && safety < 365) {
    safety++;
    if (count === 1 || dows.includes(curDate.getDay())) {
      const y = curDate.getFullYear();
      const m = String(curDate.getMonth() + 1).padStart(2, "0");
      const d = String(curDate.getDate()).padStart(2, "0");
      events.push({
        id: `evt_${Date.now()}_${events.length}`,
        seriesId: seriesId,
        studentEmail: cleanEmail,
        studentName: studentName,
        studentEmails: [cleanEmail],
        studentNames: [studentName],
        isGroup: false,
        title: parsed.title || "Học IELTS 1-1",
        skillType: parsed.skillType || "speaking",
        date: `${y}-${m}-${d}`,
        startTime: parsed.startTime || "19:30",
        endTime: parsed.endTime || "21:30",
        meetUrl: "",
        notes: parsed.notes || "",
        status: "scheduled"
      });
    }
    curDate.setDate(curDate.getDate() + 1);
  }

  const res = await fetch(DRIVE_STORAGE_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "admin_save_schedules_batch",
      adminEmail: ADMIN_EMAIL,
      events
    })
  });
  return { ok: res.ok, count: events.length };
}

async function saveHomeworkToCloud(studentEmail, parsed, rawTranscript) {
  const cleanEmail = studentEmail.toLowerCase().trim();
  let roadmap = null;

  try {
    const getRes = await fetch(`${DRIVE_STORAGE_URL}?action=get_student_roadmap&studentEmail=${encodeURIComponent(cleanEmail)}&_t=${Date.now()}`);
    if (getRes.ok) {
      const data = await getRes.json();
      if (data && data.roadmap) roadmap = data.roadmap;
    }
  } catch (e) {}

  if (!roadmap) {
    roadmap = {
      createdAt: new Date().toISOString(),
      studentEmail: cleanEmail,
      startBand: 3.5,
      targetBand: 7.0,
      currentDay: 1,
      totals: { totalLiveSessions: 0, totalDays: 0, nodeCount: 0 },
      schedule: [],
      completedNodeIds: [],
      live_session_log: []
    };
  }
  if (!Array.isArray(roadmap.live_session_log)) roadmap.live_session_log = [];

  const cycleNumber = roadmap.live_session_log.length + 1;
  const cleanSchedule = (Array.isArray(parsed.homework_schedule) ? parsed.homework_schedule : []).map((day, dIdx) => ({
    dayLabel: String(day?.dayLabel || `Ngày ${dIdx + 1}`).trim(),
    dueDate: "",
    tasks: (Array.isArray(day?.tasks) ? day.tasks : []).map((t, tIdx) => ({
      taskId: `T_C${cycleNumber}_D${dIdx}_N${tIdx}_${Math.random().toString(36).slice(2, 6)}`,
      taskType: ["assigned", "unassigned_slot", "custom_task", "range_group"].includes(t.taskType) ? t.taskType : "unassigned_slot",
      skill: String(t.skill || "vocab").toLowerCase().trim(),
      label: String(t.label || "Nhiệm vụ học tập").trim(),
      nodeId: t.nodeId || "",
      url: t.url || "",
      preferredPack: t.preferredPack || "",
      autoPick: t.taskType === "unassigned_slot" ? true : false,
      slotCount: Number(t.slotCount) > 0 ? Number(t.slotCount) : 1,
      pickedNodeId: "",
      pickedTitle: "",
      pickedUrl: "",
      completed: false
    }))
  }));

  roadmap.live_session_log.push({
    cycleId: `CYCLE_${Date.now()}_${cycleNumber}`,
    cycleNumber,
    createdAt: new Date().toISOString(),
    sessionTitle: String(parsed.sessionTitle || `Buổi học #${cycleNumber}`).trim(),
    nextSessionLabel: String(parsed.nextSessionLabel || "Buổi học kế tiếp").trim(),
    voiceTranscript: String(rawTranscript || "").trim(),
    in_class_completed: Array.isArray(parsed.in_class_completed) ? parsed.in_class_completed : [],
    homework_schedule: cleanSchedule
  });

  const saveRes = await fetch(DRIVE_STORAGE_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "save_student_roadmap",
      studentEmail: cleanEmail,
      roadmap
    })
  });
  return { ok: saveRes.ok, cycleNumber };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "GET_STUDENTS") {
        const students = await fetchKnownStudents();
        sendResponse({ success: true, students });
      } else if (msg.type === "PARSE_ZALO") {
        const result = msg.mode === "schedule"
          ? await parseZaloSchedule(msg.text, msg.studentName)
          : await parseZaloHomework(msg.text, msg.studentName);
        sendResponse({ success: true, parsed: result });
      } else if (msg.type === "SAVE_TO_CLOUD") {
        const res = msg.mode === "schedule"
          ? await saveScheduleToCloud(msg.studentEmail, msg.studentName, msg.parsed)
          : await saveHomeworkToCloud(msg.studentEmail, msg.parsed, msg.rawTranscript);
        sendResponse({ success: true, result: res });
      }
    } catch (e) {
      sendResponse({ success: false, error: e.message || String(e) });
    }
  })();
  return true;
});
