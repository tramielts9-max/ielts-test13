/**
 * curriculum-system/ui-modules/ui-roadmap-render.js
 * MODULE GIAO DIỆN LỘ TRÌNH 5 CHẶNG & ĐIỀU PHỐI AI GEMINI (BẢN FULL ĐẦY ĐỦ 100%)
 * ĐÃ TÍCH HỢP BÓC TÁCH TRỌN GÓI HỒ SƠ ONBOARDING INTAKE 11 CÂU HỎI VÀ ĐỒNG BỘ GIAO DIỆN
 * - 1-CLICK AUTO EXTRACT: Bóc tách toàn bộ tiền sử học thuật, điểm thi cũ, mục tiêu học sinh đã chọn
 * - ĐỒNG BỘ DROPDOWN: Tự động gán Target Band học sinh chọn vào ô điều khiển của Giáo viên
 * - BẮT BUỘC LẤY ĐÚNG START BAND & TARGET BAND (CẤM AI TỰ Ý THAY ĐỔI CON SỐ CỐT LÕI)
 * - HỘP CÁT DRAFT SANDBOX: Bấm "Soạn lại" không bị mất lộ trình cũ, có nút HỦY BỎ an toàn
 * - NÚT XUẤT PDF / IN LỘ TRÌNH: Chuẩn hóa xuất file PDF gửi phụ huynh học sinh
 * - Render 4 thẻ thống kê 3D Duolingo & Danh sách nhiệm vụ học hôm nay
 * - Hiển thị Đốt Video Lý thuyết có Popup xem YouTube trực tiếp
 * - Bộ lọc đối soát lịch sử phân biệt tuyệt đối giữa Full Passage vs Skill Mode
 */

import { curriculumEngineSystem } from '../engine-system.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { MASTER_CURRICULUM_SYSTEM } from '../manifest-system.js';
import { analyzeStudentDiagnostic } from '../ai-service-system.js';
import { stateManager } from '../../js/state.js';
import { theoryVideoEngine } from '../../js/theory-video-engine.js';

let diagRecognition = null;
let isDiagRecording = false;

export class UIRoadmapRenderer {
  constructor(contextUI) {
    this.context = contextUI;
    this._cloudSyncedEmails = new Set();
    this.isMasterTasksExpanded = false;
    this.initSpeechSTT();
    this.injectTheoryModalToDOM();
  }

  toggleMasterDailyTasks(taskCount = 0) {
    this.isMasterTasksExpanded = !this.isMasterTasksExpanded;
    const mount = document.getElementById('masterDailyTasksMount');
    const btn = document.getElementById('btnToggleMasterTasks');
    if (mount) mount.style.display = this.isMasterTasksExpanded ? 'block' : 'none';
    if (btn) {
      btn.innerHTML = this.isMasterTasksExpanded
        ? '🔼 Thu gọn bài tập lộ trình gốc'
        : `👁️ Xem bài tập lộ trình gốc hôm nay (${taskCount} bài)`;
    }
  }

  // =========================================================================
  // 0. NHÚNG POPUP MODAL XEM VIDEO YOUTUBE TRỰC TIẾP TRÊN LỘ TRÌNH
  // =========================================================================
  injectTheoryModalToDOM() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('roadmapTheoryVideoModal')) return;

    const modalDiv = document.createElement('div');
    modalDiv.id = 'roadmapTheoryVideoModal';
    modalDiv.style.cssText = 'position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(15,23,42,0.8); z-index:99999; display:none; align-items:center; justify-content:center; padding:16px; backdrop-filter:blur(4px);';

    modalDiv.innerHTML = `
      <div style="background:#FFFFFF; border-radius:24px; border:3px solid #E8E2D8; border-bottom:7px solid #D3CBC0; width:100%; max-width:800px; padding:20px; box-shadow:0 25px 50px rgba(0,0,0,0.3); position:relative; font-family:'Plus Jakarta Sans', system-ui, sans-serif;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px; gap:10px;">
          <div>
            <span id="rmTheoryModalBadge" style="background:#FEF3C7; color:#B45309; border:1px solid #FCD34D; font-size:11px; font-weight:900; padding:2px 8px; border-radius:6px; text-transform:uppercase;">
              BÀI GIẢNG CHIẾN THUẬT
            </span>
            <h3 id="rmTheoryModalTitle" style="margin:6px 0 0 0; font-size:17px; font-weight:900; color:#1E1B4B; line-height:1.35;">
              Đang tải bài giảng...
            </h3>
          </div>
          <button type="button" onclick="window.closeRoadmapTheoryModal()" style="border:none; background:#F1F5F9; border-radius:50%; width:36px; height:36px; font-size:18px; cursor:pointer; font-weight:900; color:#64748B; display:flex; align-items:center; justify-content:center;">✕</button>
        </div>

        <div style="position:relative; width:100%; padding-top:56.25%; background:#000; border-radius:16px; overflow:hidden; margin-bottom:14px;">
          <iframe id="rmTheoryModalIframe" style="position:absolute; top:0; left:0; width:100%; height:100%; border:none;" allow="autoplay; encrypted-media" allowfullscreen></iframe>
        </div>

        <p id="rmTheoryModalDesc" style="font-size:13px; color:#475569; background:#FAF7F2; border:1.5px solid #E8E2D8; padding:10px 14px; border-radius:12px; margin:0 0 14px 0; line-height:1.5; font-weight:600;"></p>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <a id="rmTheoryModalStudioLink" href="theory-studio.html" target="_blank" style="font-size:12.5px; font-weight:800; color:#0284C7; text-decoration:none;">
            📂 Mở trong Phòng Bài Giảng Đầy Đủ &rarr;
          </a>
          <button type="button" id="rmTheoryModalBtnDone" onclick="window.confirmRoadmapTheoryCompleted()" style="background:#16A34A; color:white; border:none; padding:10px 20px; border-radius:12px; font-weight:900; font-size:13.5px; cursor:pointer; box-shadow:0 3px 0 #15803D;">
            ✓ Tôi Đã Xem Xong Bài Giảng Này
          </button>
        </div>
      </div>
    `;

    if (document.body) document.body.appendChild(modalDiv);
    else document.addEventListener('DOMContentLoaded', () => document.body?.appendChild(modalDiv));

    window.activeModalVideoId = null;
    window.openRoadmapTheoryModal = (youtubeId, title, desc, videoId, catBadge) => {
      window.activeModalVideoId = videoId;
      const modal = document.getElementById('roadmapTheoryVideoModal');
      const iframe = document.getElementById('rmTheoryModalIframe');
      const titleEl = document.getElementById('rmTheoryModalTitle');
      const descEl = document.getElementById('rmTheoryModalDesc');
      const badgeEl = document.getElementById('rmTheoryModalBadge');
      const linkEl = document.getElementById('rmTheoryModalStudioLink');

      if (titleEl) titleEl.innerText = title || "Bài giảng lý thuyết";
      if (descEl) descEl.innerText = desc || "Hãy ghi chú lại các cấu trúc và bẫy đề thi quan trọng nhé!";
      if (badgeEl) badgeEl.innerText = catBadge || "BÀI GIẢNG CHIẾN THUẬT";
      if (linkEl) linkEl.href = `theory-studio.html?id=${videoId}`;
      if (iframe) iframe.src = `https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`;

      if (modal) modal.style.display = 'flex';
    };

    window.closeRoadmapTheoryModal = () => {
      const modal = document.getElementById('roadmapTheoryVideoModal');
      const iframe = document.getElementById('rmTheoryModalIframe');
      if (iframe) iframe.src = '';
      if (modal) modal.style.display = 'none';
      window.activeModalVideoId = null;
    };

    window.confirmRoadmapTheoryCompleted = () => {
      if (window.activeModalVideoId && typeof theoryVideoEngine !== 'undefined') {
        theoryVideoEngine.toggleCompleted(window.activeModalVideoId);
      }
      window.closeRoadmapTheoryModal();
      this.context.render();
    };
  }

  // =========================================================================
  // 1. NHẬN DIỆN GIỌNG NÓI WEB SPEECH API (STT TỰ THUẬT TRÌNH ĐỘ)
  // =========================================================================
  initSpeechSTT() {
    if (typeof window === 'undefined') return;
    window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.SpeechRecognition) return;

    diagRecognition = new window.SpeechRecognition();
    diagRecognition.continuous = true;
    diagRecognition.interimResults = true;
    diagRecognition.lang = 'vi-VN';

    diagRecognition.onresult = (event) => {
      let interim = '';
      let final = '';
      for (let i = 0; i < event.results.length; ++i) {
        if (event.results[i].isFinal) final += event.results[i][0].transcript + ' ';
        else interim += event.results[i][0].transcript;
      }
      const area = document.getElementById('diagTextInput');
      if (area) area.value = (final + interim).trim();
    };

    diagRecognition.onerror = (e) => console.warn("STT Lỗi:", e.error);
  }

  toggleMicrophone() {
    if (!diagRecognition) {
      showToast("⚠️ Trình duyệt không hỗ trợ nhận diện giọng nói. Em hãy gõ trực tiếp nhé!");
      return;
    }
    const btn = document.getElementById('btnDiagMic');
    const status = document.getElementById('diagMicStatus');

    if (!isDiagRecording) {
      try {
        diagRecognition.start();
        isDiagRecording = true;
        btn?.classList?.add('recording');
        if (btn) btn.innerHTML = `<i class="fa-solid fa-stop"></i> Đang nghe... Bấm để Dừng`;
        if (status) status.innerText = "🔴 Đang lắng nghe giọng nói...";
      } catch (e) {}
    } else {
      try {
        diagRecognition.stop();
        isDiagRecording = false;
        btn?.classList?.remove('recording');
        if (btn) btn.innerHTML = `<i class="fa-solid fa-microphone"></i> Bấm để nói tự thuật trình độ`;
        if (status) status.innerText = "✅ Đã nhận diện xong!";
      } catch (e) {}
    }
  }

  handleFileUpload(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const area = document.getElementById('diagTextInput');
      if (area) area.value = e.target.result;
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // 2. TỰ ĐỘNG HÓA 1-CLICK: BÓC TÁCH TRỌN GÓI HỒ SƠ INTAKE 11 CÂU HỎI VÀ ĐỒNG BỘ
  // =========================================================================
  async autoGenerateFromLatestDiagnostic(studentEmail) {
    const targetEmail = (studentEmail || this.context.getActiveWorkingEmail()).toLowerCase().trim();
    const recentDiag = this.findRecentDiagnosticAttempt(targetEmail);

    if (!recentDiag) {
      showToast(`⚠️ Không tìm thấy bài thi chẩn đoán (Diagnostic) nào của học viên [${targetEmail}] trên hệ thống!\nHãy cho học sinh làm bài thi đầu vào trước hoặc dán báo cáo điểm vào ô bên dưới.`);
      return;
    }

    const det = recentDiag.details || {};
    const blueprint = det.blueprintProfile || {};

    // 🔴 1. BÓC TÁCH TOÀN BỘ HỒ SƠ ONBOARDING INTAKE ĐÃ ĐƯỢC ĐÓNG GÓI TRONG BÀI THI
    const intake = det.intakeProfile || recentDiag.intakeProfile || {};

    // 🔴 2. KHÓA CHẶT ĐIỂM START BAND THẬT: Lấy chuẩn xác từ kết quả thi của học sinh
    let extractedStartBand = "3.5";
    if (recentDiag.score) {
      const m = String(recentDiag.score).match(/Band\s*([0-9.]+)/i) || String(recentDiag.score).match(/([0-9.]+)/);
      if (m && parseFloat(m[1]) > 0) extractedStartBand = m[1];
    } else if (det.officialBand && parseFloat(det.officialBand) > 0) {
      extractedStartBand = String(det.officialBand);
    } else if (det.potentialBand && parseFloat(det.potentialBand) > 0) {
      extractedStartBand = String(det.potentialBand);
    }

    // 🔴 3. LẤY TARGET BAND TỪ HỌC SINH ĐÃ CHỌN & ĐỒNG BỘ LÊN DROPDOWN TRÊN MÀN HÌNH
    const targetBandChosen = intake.targetBand || recentDiag.targetBand || "7.0";
    const targetSelectEl = document.getElementById('matrixTargetBandSelect');
    if (targetSelectEl) {
      targetSelectEl.value = targetBandChosen;
    }
    const startSelectEl = document.getElementById('matrixStartBandSelect');
    if (startSelectEl) {
      startSelectEl.value = extractedStartBand;
    }

    // 🔴 4. TỔNG HỢP TOÀN BỘ DỮ LIỆU INTAKE THÀNH BẢN HỒ SƠ HỌC THUẬT SIÊU CHI TIẾT
    const summaryLines = [
      `[HỒ SƠ TIỀN SỬ HỌC THUẬT & KỲ VỌNG MỤC TIÊU - 1-CLICK AUTO EXTRACT]`,
      `- Học viên: ${targetEmail}`,
      `- Start Band: ${extractedStartBand} (Điểm thật từ bài test Diagnostic)`,
      `- Target Band: ${targetBandChosen} (MỤC TIÊU HỌC SINH TỰ CHỌN - BẮT BUỘC PHẢI KHÓA)`,
      `- Đối tượng học viên: ${intake.studentRole || 'Học sinh Cấp 3'}`,
      `- Trường đang theo học: ${intake.schoolType || 'Công lập thường'}`,
      `- ĐTB môn Tiếng Anh: ${intake.schoolEnglishGpa || '6.5 - 7.9'}${intake.schoolExamScore ? ` (Điểm thi chuyển cấp: ${intake.schoolExamScore})` : ''}`,
      `- Tiền sử thi IELTS: ${intake.priorTesting || 'Chưa từng thi'}`
    ];

    // Bổ sung chi tiết điểm cũ nếu học sinh có điền
    if (intake.priorScores && (intake.priorScores.overall || intake.priorScores.listening)) {
      const p = intake.priorScores;
      summaryLines.push(`  + Điểm thi cũ đã đạt: Overall ${p.overall || 'N/A'} (L: ${p.listening || 'N/A'}, R: ${p.reading || 'N/A'}, W: ${p.writing || 'N/A'}, S: ${p.speaking || 'N/A'})`);
    }

    summaryLines.push(
      `- Kinh nghiệm học IELTS: ${intake.ieltsExperience || 'Mới bắt đầu tìm hiểu'}`,
      `- Mục đích lấy bằng IELTS: ${intake.purpose || 'Xét tuyển Đại học Top đầu'}`,
      `- Hạn chót cần bằng (Deadline): ${intake.deadline || '4 - 6 tháng (Chuẩn)'}`,
      `- Kỹ năng tự ti / sợ nhất: ${intake.fearedSkill || 'Writing (Bí ý tưởng, sợ viết)'}`,
      `- Quỹ thời gian tự cày BTVN: ${intake.dailyStudyHours || '1.5 tiếng/ngày'}`,
      `- Bài thi gốc đã làm: ${recentDiag.testTitle || 'Diagnostic Test 1'} (Thời gian làm: ${recentDiag.timeSpent || 'N/A'})`,
      `- Điểm số chi tiết: Ngữ pháp ${det.gScore || 'N/A'}, Nghe ${det.lScore || 'N/A'}, Đọc ${det.rScore || 'N/A'}, Viết Band ${det.wBand || 'N/A'}, Nói Band ${det.sBand || 'N/A'}`,
      `- Điểm tổng hợp chẩn đoán: ${recentDiag.score || det.overallScore || 'N/A'}`
    );

    if (Array.isArray(det.gWrongList) && det.gWrongList.length > 0) {
      summaryLines.push(`- Lỗi sai Ngữ pháp: ${det.gWrongList.map(w => `Câu ${w.num} (${w.explanation || w.topic || ''})`).join('; ')}`);
    }

    if (Array.isArray(blueprint.failedReadingSkills) && blueprint.failedReadingSkills.length > 0) {
      summaryLines.push(`- Lỗ hổng Reading: ${blueprint.failedReadingSkills.join(', ')}`);
    }

    if (Array.isArray(blueprint.failedListeningSkills) && blueprint.failedListeningSkills.length > 0) {
      summaryLines.push(`- Lỗ hổng Listening: ${blueprint.failedListeningSkills.join(', ')}`);
    }

    if (det.wt1Text) {
      summaryLines.push(`- Bài viết Task 1: ${det.wt1Text}`);
    }
    if (det.wt2Text) {
      summaryLines.push(`- Bài viết Task 2: ${det.wt2Text}`);
    } else {
      summaryLines.push(`- Bài viết Task 2: (Học sinh bỏ trắng hoàn toàn 0 từ - Cần đặc trị tâm lý sợ viết)`);
    }

    const synthesizedPrompt = summaryLines.join('\n');

    // Tự động điền vào khung văn bản chẩn đoán
    const area = document.getElementById('diagTextInput');
    if (area) {
      area.value = synthesizedPrompt;
      area.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // Tự động kích hoạt AI phân tích ngay lập tức
    await this.runAIDiagnostic();
  }

  // =========================================================================
  // 3. CHẨN ĐOÁN & BĂM LỘ TRÌNH 5 CHẶNG BẰNG AI GEMINI (KHÓA CHẾT ĐIỂM THI THẬT)
  // =========================================================================
  async runAIDiagnostic() {
    const text = document.getElementById('diagTextInput')?.value?.trim();
    if (!text) {
      showToast("⚠️ Em vui lòng nói vào micro, bấm nút tự động rút trích hoặc dán báo cáo trước khi chẩn đoán nhé!");
      return;
    }
    const btn = document.getElementById('btnStartAIAnalyze');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `⏳ AI Gemini đang băm lộ trình 5 chặng & khóa hạn ngạch đề thật...`;
    }

    try {
      const result = await analyzeStudentDiagnostic(text);
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `⚡ Chẩn đoán lại`;
      }

      const resBox = document.getElementById('diagAIResultContainer');
      if (!resBox) return;
      resBox.style.display = 'block';

      // 🔴 KHÓA CHẾT START BAND: Ưu tiên số 1 lấy từ text đầu vào/bài thi thật, CẤM AI tự ý nâng lên 5.5
      let startB = 3.5;
      const textMatch = text.match(/Start\s*Band[:\s]*([0-9.]+)/i) || text.match(/Band\s*([0-9.]+)/i);
      if (textMatch && parseFloat(textMatch[1]) > 0) {
        startB = parseFloat(textMatch[1]);
      } else if (!isNaN(parseFloat(result.estimated_band)) && parseFloat(result.estimated_band) > 0) {
        startB = parseFloat(result.estimated_band);
      }

      // 🔴 KHÓA CHẾT TARGET BAND: Ưu tiên số 1 lấy từ hồ sơ học sinh chọn hoặc dropdown Giáo viên
      let targetB = 7.0;
      const targetMatch = text.match(/Target\s*Band[:\s]*([0-9.]+)/i);
      const dropdownTarget = document.getElementById('matrixTargetBandSelect')?.value;
      if (targetMatch && parseFloat(targetMatch[1]) > 0) {
        targetB = Math.min(7.5, parseFloat(targetMatch[1]));
      } else if (dropdownTarget && parseFloat(dropdownTarget) > 0) {
        targetB = Math.min(7.5, parseFloat(dropdownTarget));
      } else if (!isNaN(parseFloat(result.target_band)) && parseFloat(result.target_band) > 0) {
        targetB = Math.min(7.5, parseFloat(result.target_band));
      }

      // Cập nhật lại vào object result để các module đồng bộ con số thật
      result.estimated_band = startB;
      result.target_band = targetB;

      const pruned = curriculumEngineSystem.pruneCurriculumByBands(startB, targetB, result);
      const savedCount = MASTER_CURRICULUM_SYSTEM.length - pruned.length;
      const stats = curriculumEngineSystem.calculateSessionsByBands(startB, targetB);

      const targetEmail = this.context.getActiveWorkingEmail();
      const isAdmin = this.context.checkIsAdmin();
      const quota = result.quota_policy || {};

      let badgesHtml = '';
      if (result.schedule_mode === 'SEQUENTIAL_PHASES') {
        badgesHtml += `<span style="background:#dbeafe; color:#1d4ed8; padding:4px 10px; border-radius:8px; font-weight:900; font-size:12px;">📚 LỘ TRÌNH 5 CHẶNG TUẦN TỰ</span> `;
      }
      if (result.vocab_requirement === 'FULL_100_PERCENT') {
        badgesHtml += `<span style="background:#dcfce7; color:#15803d; padding:4px 10px; border-radius:8px; font-weight:900; font-size:12px;">📖 HỌC SẠCH 100% TỪ VỰNG (28 UNIT)</span> `;
      }
      if (quota.min_official_exam_ratio) {
        badgesHtml += `<span style="background:#fef3c7; color:#b45309; padding:4px 10px; border-radius:8px; font-weight:900; font-size:12px;">🛡️ HẠN NGẠCH ${Math.round(quota.min_official_exam_ratio * 100)}% ĐỀ THI THẬT</span> `;
      }
      if (quota.review_interval_days) {
        badgesHtml += `<span style="background:#f3e8ff; color:#7e22ce; padding:4px 10px; border-radius:8px; font-weight:900; font-size:12px;">🔄 ÔN TẬP DUY TRÌ: ${quota.review_interval_days} NGÀY/ĐỀ CAM</span> `;
      }
      if (quota.prohibited_levels && quota.prohibited_levels.length > 0) {
        badgesHtml += `<span style="background:#fee2e2; color:#b91c1c; padding:4px 10px; border-radius:8px; font-weight:900; font-size:12px;">🚫 ĐÃ CHẶN BÀI VỠ LÒNG: ${quota.prohibited_levels.join(', ')}</span> `;
      }
      if (result.bottleneck_skill) {
        badgesHtml += `<span style="background:#fee2e2; color:#b91c1c; padding:4px 10px; border-radius:8px; font-weight:900; font-size:12px;">🚨 Điểm nghẽn: ${result.bottleneck_skill}</span> `;
      }
      if (result.pruned_domains && result.pruned_domains.length > 0) {
        badgesHtml += `<span style="background:#f1f5f9; color:#475569; padding:4px 10px; border-radius:8px; font-weight:800; font-size:12px;">✂️ Gọt bỏ: ${result.pruned_domains.join(', ')}</span> `;
      }

      let constraintsHtml = '';
      if (result.pedagogical_constraints && result.pedagogical_constraints.length > 0) {
        constraintsHtml = `
          <div style="background:#fffbeb; border:1.5px solid #fde68a; border-radius:10px; padding:10px 14px; margin:10px 0; font-size:13px; color:#92400e;">
            <b>📌 Chỉ thị sư phạm đặc trị từ Gemini:</b>
            <ul style="margin:4px 0 0 16px; padding:0; line-height:1.5;">
              ${result.pedagogical_constraints.map(c => `<li>${c}</li>`).join('')}
            </ul>
          </div>
        `;
      }

      resBox.innerHTML = `
        <div class="cs-ai-report-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <b style="color:#166534; font-size:15px;">🎯 KẾT QUẢ ĐIỀU PHỐI TỪ AI GEMINI</b>
            <span style="background:#e0f2fe; color:#0369a1; padding:3px 10px; border-radius:20px; font-weight:800; font-size:12px;">
              Band chuẩn hóa: ${startB} ➔ Mục tiêu: ${targetB}
            </span>
          </div>
          
          ${isAdmin ? `
            <div style="background:#e0f2fe; color:#0369a1; padding:6px 12px; border-radius:8px; font-size:13px; font-weight:800; margin-top:8px;">
              👤 Đang thiết lập lộ trình riêng cho học viên: <u>${targetEmail}</u>
            </div>
          ` : ''}

          <p style="font-size:13.5px; color:#1e293b; margin:10px 0; line-height:1.5;">
            <b>Nhận xét:</b> ${result.academic_summary}
          </p>

          ${badgesHtml ? `<div style="margin-bottom:8px; display:flex; flex-wrap:wrap; gap:6px;">${badgesHtml}</div>` : ''}
          ${constraintsHtml}

          <div style="display:flex; gap:12px; font-size:13px; color:#64748b; flex-wrap:wrap; margin-bottom:12px;">
            <span>✂️ Gọt bỏ: <b>${savedCount} bài thừa</b></span>
            <span>🏫 Khóa học: <b>${stats.sessions} buổi</b> (${stats.months} tháng)</span>
            <span>⏱️ BTVN: <b>${stats.days} ngày</b> (${stats.hours}h tự cày)</span>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" onclick="window.curriculumUI.applyBandRoadmap(${startB}, ${targetB}, ${JSON.stringify(result).replace(/"/g, '&quot;')})" style="flex:1; min-width:240px; background:#16a34a; color:white; border:none; padding:12px 18px; border-radius:12px; font-weight:900; font-size:14px; cursor:pointer; box-shadow:0 3px 0 #15803d;">
              🚀 Phê Duyệt & Kích Hoạt Lộ Trình Này Cho [${targetEmail}]
            </button>
            <button type="button" onclick="window.curriculumUI.cancelEditRoadmap()" style="background:#FFFFFF; color:#DC2626; border:2px solid #FCA5A5; padding:12px 18px; border-radius:12px; font-weight:900; font-size:13.5px; cursor:pointer;">
              ✕ Hủy Bỏ
            </button>
          </div>
        </div>
      `;
    } catch (e) {
      showToast("Lỗi phân tích: " + e.message);
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `⚡ Bắt đầu chẩn đoán bằng AI Gemini`;
      }
    }
  }

  // =========================================================================
  // 4. ÁP DỤNG LỘ TRÌNH VỚI CHỐT CHẶN AN TOÀN SANDBOX
  // =========================================================================
  applyBandRoadmap(startBand, targetBand, aiData = null) {
    const targetEmail = this.context.getActiveWorkingEmail();
    const sBand = parseFloat(startBand) || 3.5;
    const tBand = Math.min(7.5, parseFloat(targetBand) || 7.0);

    if (sBand >= tBand) {
      showToast("⚠️ Điểm mục tiêu mong muốn (Target Band) phải lớn hơn Điểm hiện tại của em ít nhất 0.5 Band nhé!");
      return;
    }

    const retainedNodes = curriculumEngineSystem.pruneCurriculumByBands(sBand, tBand, aiData || {});
    const totals = curriculumEngineSystem.calculateTotals(retainedNodes, 'normal', 1.5, sBand, tBand);
    const scheduleData = curriculumEngineSystem.generateDailyCalendar(retainedNodes, 'normal', 1.5, sBand, tBand, aiData || {});

    // Giữ lại danh sách bài tập đã nộp trước đó của học sinh nếu có
    const existingRoadmap = this.context.getSavedRoadmap(targetEmail);
    const completedNodeIds = Array.isArray(existingRoadmap?.completedNodeIds) ? existingRoadmap.completedNodeIds : [];

    const payload = {
      createdAt: new Date().toISOString(),
      studentEmail: targetEmail,
      startBand: sBand,
      targetBand: tBand,
      speedProfile: 'normal',
      dailyHours: 1.5,
      currentDay: existingRoadmap?.currentDay || 1,
      totals,
      schedule: scheduleData.dailySchedule,
      completedNodeIds: completedNodeIds,
      aiDiagnosticData: aiData,
      isLockedByAdmin: false,
      approvalStatus: "approved"
    };

    // Lưu vào Active Roadmap chính thức và dọn dẹp nháp Sandbox
    this.context.saveRoadmap(targetEmail, payload);
    this.context.clearDraftRoadmap(targetEmail);
    this.context.isForceEditing = false;
    this.context.suppressCloudFetchForEmail = '';
    
    showToast(`✅ Đã phê duyệt và kích hoạt lộ trình 5 chặng (${totals.totalLiveSessions} buổi - ${totals.totalDays} ngày) cho học viên: ${targetEmail}!`);
    this.context.render();
  }

  resetRoadmap() {
    const email = this.context.getActiveWorkingEmail();

    if (confirm(`⚠️ Bạn có chắc muốn XÓA LỘ TRÌNH và thiết lập lại từ đầu cho [${email}] không?`)) {
      try {
        localStorage.removeItem(this.context.getStorageKey(email));
        this.context.clearDraftRoadmap(email);
      } catch (e) {}
      this.context.syncRoadmapToCloud(email, null);
      this.context.suppressCloudFetchForEmail = email;
      this.context.isForceEditing = true;
      this.context.render();
    }
  }

  // =========================================================================
  // 5. CỔNG DUYỆT ADMIN GATE: BẮC CẦU & BỘ LỌC BỐC CHÍNH XÁC BÀI THI MỚI NHẤT
  // =========================================================================
  findRecentDiagnosticAttempt(email) {
    try {
      const cleanEmail = (email || this.context.getActiveWorkingEmail()).toLowerCase().trim();
      const rawHistory = localStorage.getItem(`ielts_history_${cleanEmail}`) || localStorage.getItem('ielts_local_history');
      if (!rawHistory) return null;
      const history = JSON.parse(rawHistory);
      if (!Array.isArray(history)) return null;

      // 🔴 BƯỚC 1: Lọc đúng các bài thi thuộc hệ chẩn đoán Diagnostic
      const diagAttempts = history.filter(item => {
        if (!item) return false;
        const isDiagModule = item.moduleType === 'diagnostic';
        const isDiagTitle = (item.testTitle || '').toLowerCase().includes('khảo sát') || 
                            (item.testTitle || '').toLowerCase().includes('diagnostic') ||
                            (item.testTitle || '').toLowerCase().includes('đầu vào');
        return isDiagModule || isDiagTitle;
      });

      if (diagAttempts.length === 0) return null;

      // 🔴 BƯỚC 2: Sắp xếp theo thứ tự thời gian chuẩn xác 100% bằng cách rút trích mili-giây từ ID
      const extractTimestamp = (att) => {
        const idMatch = String(att?.id || '').match(/\d{10,15}/);
        if (idMatch) return parseInt(idMatch[0], 10);
        if (stateManager?.extractEpoch) return stateManager.extractEpoch(att);
        return 0;
      };

      diagAttempts.sort((a, b) => extractTimestamp(b) - extractTimestamp(a));

      // 🔴 BƯỚC 3: Loại bỏ các bài nộp rỗng 0 điểm (0 phút) nếu có bài làm thật
      const completedAttempt = diagAttempts.find(att => {
        const time = String(att.timeSpent || '');
        const score = String(att.score || '');
        const isZero = time.includes('0 phút') || score.includes('0/100') || score.includes('Band 0.0');
        return !isZero;
      });

      return completedAttempt || diagAttempts[0];
    } catch (e) {
      console.warn("[UIRoadmapRenderer] Lỗi tìm bài thi diagnostic:", e);
      return null;
    }
  }

  async approveStudentRoadmap(studentEmail) {
    const clean = (studentEmail || this.context.getActiveWorkingEmail()).toLowerCase().trim();
    let data = this.context.getSavedRoadmap(clean);

    if (!data) {
      const attempt = this.findRecentDiagnosticAttempt(clean);
      if (attempt) {
        data = curriculumEngineSystem.generateRoadmapFromDiagnostic(attempt);
      }
    }

    if (!data) {
      showToast(`⚠️ Không tìm thấy dữ liệu lộ trình của học viên [${clean}] để phê duyệt!`);
      return;
    }

    data.approvalStatus = "approved";
    data.isLockedByAdmin = false;
    data.approvedAt = new Date().toISOString();
    data.approvedBy = this.context.getOriginalAdminEmail();

    this.context.saveRoadmap(clean, data);
    showToast(`🎉 ĐÃ PHÊ DUYỆT & MỞ KHÓA THÀNH CÔNG!\nLộ trình của học viên [${clean}] đã sẵn sàng. Học sinh vào lại trang chủ sẽ thấy ngay nhiệm vụ 5 chặng.`);
    this.context.render();
  }

  renderAdminPendingApprovalCard(data, studentEmail) {
    return '';
  }

  renderStudentPendingGate(data, studentEmail) {
    return '';
  }

  // =========================================================================
  // 6. BỘ ĐỐI SOÁT HOÀN THÀNH CHUẨN XÁC: PHÂN BIỆT ĐỐT VIDEO, FULL PASSAGE VÀ SKILL MODE
  // =========================================================================
  resolveNodeCompletionInfo(node, email) {
    // 1. Chỉ tra cứu kho TheoryVideoEngine nếu đúng là Đốt Video Lý Thuyết YouTube
    if (node.isTheoryVideo || (node.type === 'THEORY' && !!node.youtubeId)) {
      const vidId = node.videoId || node.id;
      let isDone = false;
      if (typeof theoryVideoEngine !== 'undefined') {
        isDone = theoryVideoEngine.isCompleted(vidId);
      } else if (typeof window !== 'undefined' && window.theoryVideoEngine) {
        isDone = window.theoryVideoEngine.isCompleted(vidId);
      }
      return { isCompleted: isDone, isTheoryVideo: true };
    }

    // 2. Nếu là Bài Sưu Tầm Full Passage hoặc Bài Kỹ Năng -> Phân biệt theo URL
    const nodeUrl = node.url || '';
    if (nodeUrl.includes('data-r/collection/')) {
      const isSkillTask = nodeUrl.includes('skill=');
      const cleanEmail = (email || this.context.getActiveWorkingEmail()).toLowerCase().trim();
      let rawHist = null;
      try { rawHist = localStorage.getItem(`ielts_history_${cleanEmail}`) || localStorage.getItem('ielts_local_history'); } catch (e) {}

      if (rawHist) {
        try {
          const hist = JSON.parse(rawHist);
          if (Array.isArray(hist)) {
            const matchCode = nodeUrl.match(/st-(\d+)/);
            const targetCode = matchCode ? matchCode[0] : '';

            if (targetCode) {
              const matchedAttempt = hist.find(item => {
                if (!item || item.moduleType !== 'reading') return false;
                const pUrl = item.pageUrl || item.url || '';
                if (!pUrl.includes(targetCode)) return false;

                if (isSkillTask) {
                  const matchSkill = nodeUrl.match(/skill=([^&]+)/);
                  const skillTag = matchSkill ? matchSkill[1] : '';
                  return skillTag ? pUrl.includes(`skill=${skillTag}`) : pUrl.includes('skill=');
                } else {
                  return !pUrl.includes('skill=');
                }
              });

              if (matchedAttempt) {
                return {
                  isCompleted: true,
                  firstAttempt: matchedAttempt,
                  latestAttempt: matchedAttempt
                };
              }
            }
          }
        } catch (e) {}
      }
    }

    // 3. Fallback mặc định về bộ quản lý CalendarHistory
    if (this.context.calendarHistoryMgr?.getNodeCompletionInfo) {
      return this.context.calendarHistoryMgr.getNodeCompletionInfo(node);
    }

    return { isCompleted: false };
  }

  // =========================================================================
  // 7. RENDER GIAO DIỆN CHÍNH: CÓ BANNER AN TOÀN CHỐNG MẤT BÀI & NÚT XUẤT PDF
  // =========================================================================
  async renderRoadmap(targetContainerId = 'roadmapSectionMount') {
    const container = document.getElementById(targetContainerId);
    if (!container) return;

    const email = this.context.getActiveWorkingEmail();
    const isAdmin = this.context.checkIsAdmin();

    let data = this.context.getSavedRoadmap(email);

    if (!data && email !== 'guest' && this.context.suppressCloudFetchForEmail !== email) {
      data = await this.context.fetchStudentRoadmapFromCloud(email);
      this._cloudSyncedEmails.add(email);
    } else if (data && email !== 'guest' && !this._cloudSyncedEmails.has(email) && this.context.suppressCloudFetchForEmail !== email) {
      this._cloudSyncedEmails.add(email);
      const localSnapshot = JSON.stringify(data.live_session_log || []);
      const localCreated = data.createdAt || '';
      this.context.fetchStudentRoadmapFromCloud(email).then(cloudData => {
        if (!cloudData) return;
        const cloudSnapshot = JSON.stringify(cloudData.live_session_log || []);
        if (cloudSnapshot !== localSnapshot || (cloudData.createdAt && cloudData.createdAt !== localCreated)) {
          this.renderRoadmap(targetContainerId);
        }
      }).catch(() => {});
    }

    // Tự động bắc cầu bài thi Diagnostic gần nhất nếu học sinh chưa có roadmap
    if (!data && email !== 'guest') {
      const recentDiag = this.findRecentDiagnosticAttempt(email);
      if (recentDiag) {
        data = curriculumEngineSystem.generateRoadmapFromDiagnostic(recentDiag);
        this.context.saveRoadmap(email, data);
      }
    }

    // Tải lịch học và gói học phí
    if (email && email !== 'guest') {
      this.context.scheduleTuitionMgr.fetchSchedules(email).then(() => {
        if (this.context.calendarHistoryMgr.cachedAttempts.length > 0) {
          this.context.calendarHistoryMgr.renderTodayHistoryAndCalendar(this.context.calendarHistoryMgr.cachedAttempts, email);
        }
      });
    }

    const adminBarHtml = this.context.adminGateMgr.renderAdminControlBar();
    const floatingBarHtml = this.context.adminGateMgr.renderFloatingImpersonationBar();
    const rawVoiceHtml = this.context.voiceScheduler?.renderAdminVoicePanel(email, data) || '';
    const voiceSchedulerHtml = rawVoiceHtml ? `
      <details style="background:#FFFDF5; border:2px solid #FDE68A; border-bottom:4px solid #F59E0B; border-radius:16px; padding:10px 14px; margin-bottom:14px;">
        <summary style="cursor:pointer; font-size:13px; font-weight:900; color:#92400E; list-style:none; display:flex; justify-content:space-between; align-items:center;">
          <span>🎙️ Công cụ Admin dự phòng: Giao bài bằng Giọng nói / AI</span>
          <span style="font-size:11.5px; color:#B45309;">Bấm để mở ▾</span>
        </summary>
        <div style="margin-top:12px;">${rawVoiceHtml}</div>
      </details>
    ` : '';
    const studentCycleHtml = this.context.smartPicker?.renderStudentCycleSection(email, data, '') || '';

    // 🔴 CHỐT CHẶN AN TOÀN: NẾU ĐANG Ở CHẾ ĐỘ SOẠN LẠI HOẶC CHƯA CÓ LỘ TRÌNH
    if (!data || this.context.isForceEditing) {
      const hasExistingRoadmap = !!data;

      // Nếu là Học sinh bình thường và chưa có lộ trình 5 chặng gốc -> không làm rối trang chủ bằng form AI tạo lộ trình
      if (!isAdmin && !this.context.isForceEditing) {
        container.innerHTML = `
          <div class="cs-container">
            ${adminBarHtml}
            ${floatingBarHtml}
            ${studentCycleHtml}
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="cs-container">
          ${adminBarHtml}
          ${floatingBarHtml}
          ${studentCycleHtml}
          ${voiceSchedulerHtml}

          ${hasExistingRoadmap ? `
            <!-- BANNER HỘP CÁT AN TOÀN (CHỐNG MẤT BÀI KHI BẤM NHẦM) -->
            <div style="background:#FEF2F2; border:2.5px solid #EF4444; border-bottom:5px solid #DC2626; border-radius:18px; padding:16px 20px; margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
              <div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="font-size:20px;">🛡️</span>
                  <b style="color:#991B1B; font-size:15px; text-transform:uppercase;">
                    CHẾ ĐỘ SOẠN THẢO NHÁP AN TOÀN (DRAFT SANDBOX)
                  </b>
                </div>
                <div style="font-size:13px; color:#7F1D1D; font-weight:700; margin-top:4px;">
                  Lộ trình hiện tại của học viên <b style="color:#1E293B;">${email}</b> (Band ${data.startBand || 0.0} ➔ ${data.targetBand || 7.0}) <b>VẪN ĐANG ĐƯỢC BẢO VỆ 100%</b>.<br>
                  Nếu bạn lỡ bấm nhầm hoặc không muốn thay đổi nữa, hãy bấm nút HỦY BỎ bên cạnh!
                </div>
              </div>
              <button type="button" onclick="window.curriculumUI.cancelEditRoadmap()" class="btn-3d" style="background:#FFFFFF; color:#DC2626 !important; border:2px solid #EF4444; border-bottom:4px solid #B91C1C; padding:10px 18px; font-weight:900; font-size:13.5px; border-radius:12px; cursor:pointer;">
                ✕ HỦY BỎ & GIỮ NGUYÊN LỘ TRÌNH CŨ
              </button>
            </div>
          ` : ''}

          <div style="text-align:center; padding:10px;">
            <h3 style="margin:0 0 6px 0; font-size:22px; font-weight:900; color:#8B1518;">
              🎯 THIẾT LẬP LỘ TRÌNH CHO: <span style="color:#0284c7;">${email}</span>
            </h3>
            <p style="margin:0 auto 16px auto; max-width:650px; font-size:14px; color:#64748b; font-weight:700;">
              Lộ trình tính xuôi theo số buổi học (300k/buổi - 12 buổi/tháng) hoặc phân tích tự động bằng AI Gemini:
            </p>

            <!-- TÙY CHỌN 1: FORM CHỌN BAND CƠ BẢN -->
            <div style="background:#FAF7F2; border:2px solid #E8E2D8; border-radius:18px; padding:20px; max-width:620px; margin:0 auto 20px auto; display:flex; flex-direction:column; gap:14px;">
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; text-align:left;">
                <div>
                  <label style="font-size:13px; font-weight:800; color:#1e293b; display:block; margin-bottom:5px;">📍 1. Điểm hiện tại:</label>
                  <select id="matrixStartBandSelect" class="border border-slate-300 rounded p-2 text-sm w-full font-bold">
                    <option value="0.0">0.0 (Mất gốc hoàn toàn)</option>
                    <option value="2.0">2.0 (Biết bập bõm, mất gốc)</option>
                    <option value="3.0">3.0 (Nhớ từ vựng căn bản)</option>
                    <option value="3.5" selected>3.5 (Ngữ pháp câu đơn)</option>
                    <option value="4.0">4.0 (Đã học tiếng Anh cơ bản)</option>
                    <option value="4.5">4.5 (Có gốc, chưa làm đề)</option>
                    <option value="5.0">5.0 (Bắt đầu làm quen đề)</option>
                    <option value="5.5">5.5 (Đã thi thử 5.0 - 5.5)</option>
                    <option value="6.0">6.0 (Cần lên 6.5 - 7.0)</option>
                    <option value="6.5">6.5 (Nước rút chạm trần 7.0)</option>
                  </select>
                </div>

                <div>
                  <label style="font-size:13px; font-weight:800; color:#1e293b; display:block; margin-bottom:5px;">🎯 2. Mục tiêu mong muốn:</label>
                  <select id="matrixTargetBandSelect" class="border border-slate-300 rounded p-2 text-sm w-full font-bold">
                    <option value="5.0">Band 5.0 (Tốt nghiệp cơ bản / Định cư)</option>
                    <option value="5.5">Band 5.5 (Chuẩn đầu ra Cao đẳng / ĐH)</option>
                    <option value="6.0">Band 6.0 (Xét tuyển Đại học Top đầu)</option>
                    <option value="6.5">Band 6.5 (Chuẩn vàng Du học & Việc làm)</option>
                    <option value="7.0" selected>Band 7.0 (TRẦN CAO NHẤT KHÓA HỌC)</option>
                  </select>
                </div>
              </div>

              <div style="font-size:13px; color:#64748b; text-align:left; font-weight:700;">
                🏫 Lớp học: <b>3 buổi/tuần (2h/buổi = 12 buổi/tháng)</b> • BTVN: <b>1.5h tự cày/ngày</b>.
              </div>

              <button type="button" onclick="window.curriculumUI.applyBandRoadmap(document.getElementById('matrixStartBandSelect').value, document.getElementById('matrixTargetBandSelect').value)" style="background:#8B1518; color:white; border:none; padding:12px; border-radius:14px; font-weight:900; font-size:14.5px; cursor:pointer;">
                🚀 BẮT ĐẦU TẠO LỘ TRÌNH RIÊNG
              </button>
            </div>

            <!-- TÙY CHỌN 2: CHẨN ĐOÁN TỰ ĐỘNG BẰNG AI GEMINI (CÓ NÚT 1-CLICK TỰ RÚT DATA) -->
            <div class="cs-diag-box">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div>
                  <b style="color:#0369a1; font-size:15px;"><i class="fa-solid fa-wand-magic-sparkles"></i> CHẨN ĐOÁN & BĂM 5 CHẶNG TUẦN TỰ BẰNG AI GEMINI</b>
                  <div style="font-size:12.5px; color:#64748b; margin-top:2px; font-weight:700;">Hệ thống tự động đọc bài thi chẩn đoán gần nhất hoặc nhận văn bản tự thuật:</div>
                </div>

                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  <!-- NÚT 1-CLICK TỰ ĐỘNG HÓA HOÀN TOÀN TỪ KẾT QUẢ THI DIAGNOSTIC -->
                  <button type="button" onclick="window.curriculumUI.autoGenerateFromLatestDiagnostic('${email}')" class="btn-3d" style="background:#059669; color:white; border:none; padding:9px 16px; border-radius:12px; font-weight:900; font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 3px 0 #047857;" title="Tự động lấy bài làm của học sinh này từ phòng thi Diagnostic và băm lộ trình ngay">
                    <i class="fa-solid fa-bolt"></i> 1-Click Tự Động Băm Từ Bài Thi Đầu Vào
                  </button>

                  <button type="button" id="btnDiagMic" class="cs-diag-mic-btn" onclick="window.curriculumUI.toggleMicrophone()">
                    <i class="fa-solid fa-microphone"></i> Bấm để nói tự thuật
                  </button>
                </div>
              </div>

              <textarea id="diagTextInput" class="cs-diag-textarea" placeholder="Nội dung phân tích học thuật sẽ tự động điền vào đây khi bạn bấm nút '1-Click Tự Động' ở trên, hoặc bạn cũng có thể dán thủ công..."></textarea>

              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <input type="file" id="diagFileInput" accept=".txt" style="display:none;" onchange="window.curriculumUI.handleFileUpload(this.files[0])">
                  <button type="button" onclick="document.getElementById('diagFileInput').click()" style="background:#f1f5f9; border:1px solid #cbd5e1; padding:7px 14px; border-radius:8px; font-size:12.5px; font-weight:bold; cursor:pointer;">
                    📄 Tải file báo cáo (.txt)
                  </button>
                  <span id="diagMicStatus" style="font-size:12.5px; color:#16a34a; font-weight:bold;"></span>
                </div>

                <div style="display:flex; gap:8px;">
                  <button type="button" id="btnStartAIAnalyze" onclick="window.curriculumUI.runAIDiagnostic()" style="background:#0284c7; color:white; border:none; padding:10px 20px; border-radius:10px; font-weight:800; font-size:13.5px; cursor:pointer;">
                    ⚡ Gửi AI Phân Tích & Băm Lộ Trình 5 Chặng
                  </button>
                  ${hasExistingRoadmap ? `
                    <button type="button" onclick="window.curriculumUI.cancelEditRoadmap()" style="background:#FFFFFF; color:#64748B; border:1.5px solid #CBD5E1; padding:10px 16px; border-radius:10px; font-weight:800; font-size:13px; cursor:pointer;">
                      ✕ Hủy
                    </button>
                  ` : ''}
                </div>
              </div>

              <div id="diagAIResultContainer" style="display:none;"></div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // 5. Cập nhật tiến độ hoàn thành từ lịch sử thực tế (sử dụng bộ đối soát chuẩn xác)
    if (!Array.isArray(data.completedNodeIds)) data.completedNodeIds = [];
    (data.schedule || []).forEach(day => {
      (day.nodes || []).forEach(node => {
        const comp = this.resolveNodeCompletionInfo(node, email);
        if (comp.isCompleted && !data.completedNodeIds.includes(node.id)) {
          data.completedNodeIds.push(node.id);
        }
      });
    });

    const completedTotal = data.completedNodeIds.length;
    const progressPercent = data.totals?.nodeCount > 0 ? Math.min(100, Math.round((completedTotal / data.totals.nodeCount) * 100)) : 0;
    const currentDayPlan = data.schedule.find(s => s.dayNumber === data.currentDay) || data.schedule[0] || { nodes: [] };
    const totalDaysCount = data.schedule.length;

    container.innerHTML = `
      <div class="cs-container">
        ${adminBarHtml}
        ${floatingBarHtml}
        ${studentCycleHtml}
        ${voiceSchedulerHtml}

        <!-- KHỐI TỔNG QUAN LỘ TRÌNH 5 CHẶNG (GIỮ 4 Ô THỐNG KÊ DUOLINGO 3D + THANH TIẾN ĐỘ) -->
        <div style="background:#FFFFFF; border:2.5px solid #E8E2D8; border-bottom:5px solid #D3CBC0; border-radius:22px; padding:18px 20px; margin-bottom:20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <div style="width:44px; height:44px; border-radius:14px; background:#FDF2F2; border:2px solid #F8B4B7; display:flex; align-items:center; justify-content:center; font-size:22px; flex-shrink:0;">🗺️</div>
              <div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <b style="font-size:16px; color:#261F1D;">LỘ TRÌNH 5 CHẶNG TỔNG THỂ</b>
                  <span style="background:#FEF3C7; color:#92400E; font-size:11.5px; font-weight:800; padding:3px 10px; border-radius:999px;">Band ${data.startBand || 0.0} ➔ ${data.targetBand || 7.0}</span>
                </div>
                <div style="font-size:12.5px; font-weight:700; color:#756D68; margin-top:2px;">
                  Theo dõi tổng thể tiến độ cam kết & khối lượng học tập của ${email}
                </div>
              </div>
            </div>

            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <a href="curriculum-system/roadmap.html?studentEmail=${encodeURIComponent(email)}" class="btn-3d btn-3d-red" style="padding:9px 16px; font-size:13px; text-decoration:none;">
                🗺️ Xem toàn bộ lộ trình &rarr;
              </a>
              <button type="button" onclick="window.curriculumUI.triggerPrintRoadmap()" class="btn-3d btn-3d-white" style="padding:9px 13px; font-size:12.5px;" title="Xuất file PDF lộ trình">
                📄 PDF
              </button>
              ${isAdmin ? `
                <button type="button" onclick="window.curriculumUI.triggerEditRoadmap()" class="btn-3d btn-3d-blue" style="padding:9px 13px; font-size:12.5px;" title="Soạn lại bằng AI">
                  ✏️ Soạn lại
                </button>
                <button type="button" onclick="window.curriculumUI.resetRoadmap()" class="btn-3d btn-3d-white" style="padding:9px 12px; font-size:12.5px;" title="Đặt lại lộ trình">
                  🔄
                </button>
              ` : ''}
            </div>
          </div>

          <!-- 4 Ô THỐNG KÊ DUOLINGO 3D (GIỮ NGUYÊN THEO YÊU CẦU) -->
          <div class="cs-stats-grid" style="margin-bottom:14px;">
            <div class="cs-stat-box stat-box-red">
              <div class="cs-stat-val" style="color: #8B1518;">🎯 ${completedTotal}/${data.totals.nodeCount}</div>
              <div class="cs-stat-lbl" style="color: #630D10;">Đốt đã hoàn thành</div>
            </div>
            <div class="cs-stat-box stat-box-green">
              <div class="cs-stat-val" style="color: #15803D;">⚡ ${data.totals.totalSelfStudyHours}h</div>
              <div class="cs-stat-lbl" style="color: #14532D;">BTVN Tự cày (${totalDaysCount} ngày)</div>
            </div>
            <div class="cs-stat-box stat-box-blue">
              <div class="cs-stat-val" style="color: #0284C7;">🏫 ${data.totals.totalLiveSessions} buổi</div>
              <div class="cs-stat-lbl" style="color: #0369A1;">Học GV (${data.totals.totalTeacherHours}h - HP: ${data.totals.tuitionVND})</div>
            </div>
            <div class="cs-stat-box stat-box-gold">
              <div class="cs-stat-val" style="color: #D97706;">⏳ ${data.totals.estimatedMonths} tháng</div>
              <div class="cs-stat-lbl" style="color: #92400E;">${data.totals.totalWeeks} tuần (${totalDaysCount} ngày BTVN)</div>
            </div>
          </div>

          <!-- THANH TIẾN ĐỘ HOÀN THÀNH -->
          <div class="cs-progress-container" style="margin: 8px 0 0 0;">
            <div class="cs-progress-header">
              <span>Tiến độ hoàn thành</span>
              <span><b>${progressPercent}%</b> (${completedTotal}/${data.totals.nodeCount} bài)</span>
            </div>
            <div class="cs-progress-bar-bg">
              <div class="cs-progress-bar-fill" style="width: ${progressPercent}%;"></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
