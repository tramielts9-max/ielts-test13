/**
 * curriculum-system/ui-modules/ui-voice-scheduler.js
 * MODULE ĐIỀU PHỐI BUỔI HỌC BẰNG GIỌNG NÓI (ADMIN VOICE SCHEDULER)
 * - Thu âm giọng nói (Web Speech API, vi-VN) -> AI Gemini bóc JSON (8 model waterfall)
 * - Bảng Preview & Chỉnh sửa nhanh (assigned | unassigned_slot | custom_task)
 * - Dashboard kiểm tra đầu buổi 5 giây + Nút Xuất Báo Cáo Zalo 1 Chạm (kèm link xem bài học sinh)
 */

import { showToast } from '../../js/shared/ui-toast.js';
import { MASTER_CURRICULUM_SYSTEM } from '../manifest-system.js';
import { parseVoiceSessionToSchedule } from '../ai-service-system.js';
import { LiveSessionStore } from '../engine-core/live-session-store.js';

export class UIVoiceScheduler {
  constructor(contextUI) {
    this.context = contextUI;
    this.recognition = null;
    this.isRecording = false;
    this.transcriptText = '';
    this.draftCycle = null;
    this.editingCycleId = null;
    this.isParsing = false;
    this.initSpeechRecognition();
  }

  initSpeechRecognition() {
    if (typeof window === 'undefined') return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    this.recognition = new SpeechRec();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'vi-VN';

    this.recognition.onresult = (event) => {
      let finalStr = '';
      let interimStr = '';
      for (let i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalStr += event.results[i][0].transcript + ' ';
        else interimStr += event.results[i][0].transcript;
      }
      this.transcriptText = (finalStr + interimStr).trim();
      const inputEl = document.getElementById('voiceSchedulerTranscript');
      if (inputEl) inputEl.value = this.transcriptText;
    };

    this.recognition.onerror = (e) => {
      console.warn('[VoiceScheduler STT]', e.error);
      this.isRecording = false;
      this.updateMicButtonUI();
    };

    this.recognition.onend = () => {
      this.isRecording = false;
      this.updateMicButtonUI();
    };
  }

  updateMicButtonUI() {
    const btn = document.getElementById('btnVoiceSchedulerMic');
    if (!btn) return;
    if (this.isRecording) {
      btn.style.background = '#DC2626';
      btn.innerHTML = '⏹️ Đang thu âm... Bấm để Dừng';
    } else {
      btn.style.background = '#8B1518';
      btn.innerHTML = '🎙️ Bấm Để Nói Giao Bài (vi-VN)';
    }
  }

  toggleMic() {
    if (!this.recognition) {
      showToast('⚠️ Trình duyệt không hỗ trợ Web Speech API. Thầy/cô hãy gõ trực tiếp vào ô văn bản nhé!');
      return;
    }
    if (!this.isRecording) {
      try {
        this.recognition.start();
        this.isRecording = true;
      } catch (e) {
        this.isRecording = false;
      }
    } else {
      try {
        this.recognition.stop();
        this.isRecording = false;
      } catch (e) {}
    }
    this.updateMicButtonUI();
  }

  // =========================================================================
  // 1. GỌI AI BÓC TÁCH GIỌNG NÓI THÀNH JSON CHUẨN
  // =========================================================================
  async analyzeTranscriptToPreview() {
    const area = document.getElementById('voiceSchedulerTranscript');
    const text = (area?.value || this.transcriptText || '').trim();
    if (!text) {
      showToast('⚠️ Vui lòng bấm Mic nói hoặc nhập nội dung giao bài trước khi phân tích!');
      return;
    }
    this.transcriptText = text;
    this.isParsing = true;

    const btn = document.getElementById('btnVoiceAIParse');
    if (btn) {
      btn.disabled = true;
      btn.innerText = '⏳ AI đang bóc tách lịch cuốn chiếu...';
    }

    try {
      const email = this.context.getActiveWorkingEmail();
      let recentAttempts = [];
      try {
        const raw = localStorage.getItem(`ielts_history_${email}`) || localStorage.getItem('ielts_local_history');
        if (raw) recentAttempts = JSON.parse(raw) || [];
      } catch (e) {}

      const parsed = await parseVoiceSessionToSchedule(text, {
        studentEmail: email,
        recentAttempts,
        masterNodes: MASTER_CURRICULUM_SYSTEM
      });

      this.draftCycle = {
        ...parsed,
        voiceTranscript: text
      };
      this.renderPreviewIntoDOM();
    } catch (e) {
      showToast('Lỗi phân tích giọng nói: ' + e.message);
    } finally {
      this.isParsing = false;
      if (btn) {
        btn.disabled = false;
        btn.innerText = '⚡ AI Bóc Tách Bảng Giao Bài';
      }
    }
  }

  // =========================================================================
  // 2. CHỈNH SỬA NHANH TRONG BẢNG PREVIEW
  // =========================================================================
  updateDraftField(field, value) {
    if (!this.draftCycle) return;
    this.draftCycle[field] = value;
  }

  updateDraftTask(dayIdx, taskIdx, field, value) {
    const task = this.draftCycle?.homework_schedule?.[dayIdx]?.tasks?.[taskIdx];
    if (!task) return;
    task[field] = value;
    if (field === 'taskType') {
      this.renderPreviewIntoDOM();
    }
  }

  addDraftTask(dayIdx) {
    const day = this.draftCycle?.homework_schedule?.[dayIdx];
    if (!day) return;
    day.tasks.push({
      taskType: 'unassigned_slot',
      skill: 'vocab',
      label: 'Chọn 1 Unit tiếp theo',
      nodeId: '',
      url: '',
      preferredPack: 'course_ielts_300',
      slotCount: 1
    });
    this.renderPreviewIntoDOM();
  }

  removeDraftTask(dayIdx, taskIdx) {
    const day = this.draftCycle?.homework_schedule?.[dayIdx];
    if (!day) return;
    day.tasks.splice(taskIdx, 1);
    this.renderPreviewIntoDOM();
  }

  addDraftDay() {
    if (!this.draftCycle) return;
    if (!Array.isArray(this.draftCycle.homework_schedule)) this.draftCycle.homework_schedule = [];
    const idx = this.draftCycle.homework_schedule.length + 1;
    this.draftCycle.homework_schedule.push({
      dayLabel: `Mốc ngày ${idx}`,
      tasks: []
    });
    this.renderPreviewIntoDOM();
  }

  removeDraftDay(dayIdx) {
    if (!this.draftCycle || !Array.isArray(this.draftCycle.homework_schedule)) return;
    this.draftCycle.homework_schedule.splice(dayIdx, 1);
    this.renderPreviewIntoDOM();
  }

  startEditingCycle(cycleId) {
    const email = this.context.getActiveWorkingEmail();
    const data = this.context.getSavedRoadmap(email);
    const found = (data?.live_session_log || []).find(c => c.cycleId === cycleId);
    if (!found) {
      showToast('⚠️ Không tìm thấy chu kỳ để chỉnh sửa!');
      return;
    }
    this.editingCycleId = cycleId;
    this.draftCycle = JSON.parse(JSON.stringify(found));
    this.renderPreviewIntoDOM();
    const mount = document.getElementById('voiceSchedulerPreviewMount');
    if (mount) mount.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  confirmAndPublishCycle() {
    if (!this.draftCycle) return;
    const email = this.context.getActiveWorkingEmail();
    if (!email || email === 'guest') {
      showToast('⚠️ Vui lòng chọn học sinh trước khi giao bài!');
      return;
    }

    if (this.editingCycleId) {
      const updated = this.context.updateLiveSessionCycle(email, this.editingCycleId, this.draftCycle);
      this.editingCycleId = null;
      this.draftCycle = null;
      this.transcriptText = '';
      showToast(`✅ Đã cập nhật chu kỳ "${updated?.sessionTitle || ''}" cho [${email}]!`);
    } else {
      const cycle = this.context.appendLiveSessionCycle(email, this.draftCycle);
      this.draftCycle = null;
      this.transcriptText = '';
      showToast(`✅ Đã giao chu kỳ "${cycle.sessionTitle}" cho [${email}] và đồng bộ Cloud!`);
    }
    this.context.render();
  }

  discardDraft() {
    this.editingCycleId = null;
    this.draftCycle = null;
    this.renderPreviewIntoDOM();
  }

  // =========================================================================
  // 3. DASHBOARD ĐẦU BUỔI (5 GIÂY) & BÁO CÁO ZALO 1 CHẠM (KÈM LINK HS)
  // =========================================================================
  evaluateCycleProgress(cycle, email) {
    if (!cycle) return { total: 0, done: 0, pending: 0, pickedCount: 0, items: [] };
    const items = [];
    let done = 0;
    let pickedCount = 0;

    (cycle.homework_schedule || []).forEach(day => {
      (day.tasks || []).forEach(task => {
        if (task.taskType === 'range_group' && Array.isArray(task.items)) {
          let subDone = 0;
          task.items.forEach(sub => {
            const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo({ id: sub.nodeId, url: sub.url }, email);
            if (comp?.isCompleted) subDone++;
          });
          const allDone = task.items.length > 0 && subDone === task.items.length;
          if (allDone) done++;
          items.push({
            dayLabel: day.dayLabel,
            taskType: 'range_group',
            skill: task.skill,
            title: `${task.label} (${subDone}/${task.items.length} bài)`,
            isDone: allDone,
            score: `${subDone}/${task.items.length}`,
            timeSpent: ''
          });
          return;
        }

        let isDone = false;
        let score = '';
        let timeSpent = '';
        let displayTitle = task.label;

        if (task.taskType === 'custom_task') {
          isDone = !!task.completed;
        } else {
          const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
          const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
          if (task.taskType === 'unassigned_slot' && task.pickedNodeId) {
            pickedCount++;
            displayTitle = `${task.pickedTitle || task.pickedNodeId} (HS tự chọn)`;
          }
          if (targetId || targetUrl) {
            const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo({ id: targetId, url: targetUrl }, email);
            if (comp?.isCompleted) {
              isDone = true;
              score = comp.latestAttempt?.score || comp.firstAttempt?.score || 'Đạt';
              timeSpent = comp.latestAttempt?.timeSpent || comp.firstAttempt?.timeSpent || '';
            }
          }
        }

        if (isDone) done++;
        items.push({
          dayLabel: day.dayLabel,
          taskType: task.taskType,
          skill: task.skill,
          title: displayTitle,
          isDone,
          score,
          timeSpent
        });
      });
    });

    return {
      total: items.length,
      done,
      pending: Math.max(0, items.length - done),
      pickedCount,
      items
    };
  }

  buildStudentPortalLink(email) {
    if (typeof window === 'undefined') return `curriculum-system/live-roadmap.html?studentEmail=${encodeURIComponent(email)}`;
    const origin = window.location.origin || '';
    const pathname = window.location.pathname || '/';
    const baseDir = pathname.includes('/curriculum-system/')
      ? pathname.split('/curriculum-system/')[0]
      : pathname.substring(0, pathname.lastIndexOf('/'));
    return `${origin}${baseDir}/curriculum-system/live-roadmap.html?studentEmail=${encodeURIComponent(email)}`;
  }

  generateZaloReportText(email, roadmapData) {
    const log = roadmapData?.live_session_log || [];
    const latestCycle = log.length > 0 ? log[log.length - 1] : null;
    const totalSaleSessions = roadmapData?.master_sale_plan?.totals?.totalLiveSessions || roadmapData?.totals?.totalLiveSessions || 0;
    const studiedSessions = log.length;
    const stats = this.evaluateCycleProgress(latestCycle, email);
    const rate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
    const studentLink = this.buildStudentPortalLink(email);

    const lines = [
      `📊 BÁO CÁO HỌC TẬP TRẠM IELTS`,
      `👤 Học viên: ${email}`,
      totalSaleSessions > 0 ? `📅 Tiến độ khóa học: Buổi ${studiedSessions}/${totalSaleSessions} (Band ${roadmapData?.startBand || 0} ➔ ${roadmapData?.targetBand || 7.0})` : `📅 Số buổi thực chiến đã ghi nhận: ${studiedSessions} buổi`,
      latestCycle ? `📝 Chu kỳ gần nhất: ${latestCycle.sessionTitle}` : `📝 Chưa có chu kỳ bài tập cuốn chiếu mới.`,
      latestCycle ? `✅ Hoàn thành BTVN: ${stats.done}/${stats.total} bài (${rate}%)` : ''
    ].filter(Boolean);

    if (stats.items.length > 0) {
      lines.push('', '📌 Chi tiết bài tập chu kỳ vừa qua:');
      stats.items.forEach(it => {
        const icon = it.isDone ? '✅' : '⏳';
        const scoreStr = it.score ? ` — Điểm: ${it.score}` : '';
        lines.push(`${icon} [${it.dayLabel}] ${it.title}${scoreStr}`);
      });
    }

    lines.push(
      '',
      `🔗 Link xem trực tiếp giao diện bài tập & tiến độ của con:`,
      studentLink
    );

    return lines.join('\n');
  }

  async copyZaloReport(email) {
    const data = this.context.getSavedRoadmap(email);
    const reportText = this.generateZaloReportText(email, data);

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(reportText);
        showToast('📋 Đã copy báo cáo Zalo (kèm link bài tập học sinh)!');
      }
    } catch (e) {}

    const box = document.getElementById('zaloReportPreviewBox');
    const area = document.getElementById('zaloReportPreviewTextarea');
    if (box && area) {
      area.value = reportText;
      box.style.display = 'block';
    }
  }

  // =========================================================================
  // 4. RENDER TOÀN BỘ MODULE ADMIN VOICE SCHEDULER
  // =========================================================================
  renderPreviewIntoDOM() {
    const mount = document.getElementById('voiceSchedulerPreviewMount');
    if (!mount) return;
    mount.innerHTML = this.renderPreviewHtml();
  }

  renderPreviewHtml() {
    if (!this.draftCycle) return '';
    const d = this.draftCycle;

    return `
      <div style="margin-top:14px; background:#FFFFFF; border:2px solid #93C5FD; border-radius:14px; padding:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <b style="color:#1D4ED8; font-size:14px;">${this.editingCycleId ? '✏️ ĐANG CHỈNH SỬA CHU KỲ ĐÃ GIAO' : '📝 BẢNG XEM TRƯỚC & CHỈNH SỬA NHANH TRƯỚC KHI GIAO'}</b>
          <div style="display:flex; gap:8px;">
            <button type="button" onclick="window.curriculumUI.voiceScheduler.addDraftDay()" style="background:#EFF6FF; color:#1D4ED8; border:1px solid #BFDBFE; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">+ Thêm mốc ngày</button>
            <button type="button" onclick="window.curriculumUI.voiceScheduler.discardDraft()" style="background:#FEF2F2; color:#DC2626; border:1px solid #FECACA; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">✕ Hủy nháp</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
          <div>
            <label style="font-size:11.5px; font-weight:800; color:#475569;">Tên buổi học:</label>
            <input type="text" value="${(d.sessionTitle || '').replace(/"/g, '&quot;')}" oninput="window.curriculumUI.voiceScheduler.updateDraftField('sessionTitle', this.value)" style="width:100%; box-sizing:border-box; padding:6px 10px; border:1.5px solid #CBD5E1; border-radius:8px; font-weight:700; font-size:13px;">
          </div>
          <div>
            <label style="font-size:11.5px; font-weight:800; color:#475569;">Hạn / Buổi học kế tiếp:</label>
            <input type="text" value="${(d.nextSessionLabel || '').replace(/"/g, '&quot;')}" oninput="window.curriculumUI.voiceScheduler.updateDraftField('nextSessionLabel', this.value)" style="width:100%; box-sizing:border-box; padding:6px 10px; border:1.5px solid #CBD5E1; border-radius:8px; font-weight:700; font-size:13px;">
          </div>
        </div>

        <div style="font-size:12px; font-weight:800; color:#334155; margin-bottom:6px;">
          ✅ Đã hoàn thành trên lớp: <span style="font-weight:600; color:#0F766E;">${(d.in_class_completed || []).join(' • ') || 'Chưa ghi nhận'}</span>
        </div>

        <div style="display:flex; flex-direction:column; gap:10px;">
          ${(d.homework_schedule || []).map((day, dIdx) => `
            <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:10px; padding:10px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                <input type="text" value="${(day.dayLabel || '').replace(/"/g, '&quot;')}" oninput="window.curriculumUI.voiceScheduler.draftCycle.homework_schedule[${dIdx}].dayLabel = this.value" style="font-weight:900; font-size:13px; color:#8B1518; border:1px solid #CBD5E1; border-radius:6px; padding:4px 8px; flex:1;">
                <button type="button" onclick="window.curriculumUI.voiceScheduler.addDraftTask(${dIdx})" style="background:#DCFCE7; color:#15803D; border:1px solid #86EFAC; padding:4px 10px; border-radius:6px; font-weight:800; font-size:11.5px; cursor:pointer;">+ Thêm bài</button>
                <button type="button" onclick="window.curriculumUI.voiceScheduler.removeDraftDay(${dIdx})" style="background:#FEE2E2; color:#DC2626; border:1px solid #FECACA; padding:4px 10px; border-radius:6px; font-weight:800; font-size:11.5px; cursor:pointer;">🗑️ Xóa ngày</button>
              </div>

              <div style="display:flex; flex-direction:column; gap:6px;">
                ${(day.tasks || []).map((t, tIdx) => `
                  <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; background:#FFFFFF; padding:6px 8px; border-radius:8px; border:1px solid #E2E8F0;">
                    ${t.taskType === 'range_group' ? `
                      <span style="background:#DBEAFE; color:#1D4ED8; padding:3px 8px; border-radius:6px; font-size:11.5px; font-weight:900;">📦 Chuỗi tự bung (${(t.items || []).length} bài)</span>
                    ` : `
                      <select onchange="window.curriculumUI.voiceScheduler.updateDraftTask(${dIdx}, ${tIdx}, 'taskType', this.value)" style="padding:4px 6px; border-radius:6px; border:1px solid #CBD5E1; font-size:11.5px; font-weight:800;">
                        <option value="assigned" ${t.taskType === 'assigned' ? 'selected' : ''}>🎯 Chỉ định mã</option>
                        <option value="unassigned_slot" ${t.taskType === 'unassigned_slot' ? 'selected' : ''}>🧩 Thẻ chờ HS tự chọn</option>
                        <option value="custom_task" ${t.taskType === 'custom_task' ? 'selected' : ''}>✍️ Bài ngoài web</option>
                      </select>
                    `}

                    <select onchange="window.curriculumUI.voiceScheduler.updateDraftTask(${dIdx}, ${tIdx}, 'skill', this.value)" style="padding:4px 6px; border-radius:6px; border:1px solid #CBD5E1; font-size:11.5px; font-weight:800;">
                      <option value="vocab" ${t.skill === 'vocab' ? 'selected' : ''}>Vocab</option>
                      <option value="reading" ${t.skill === 'reading' ? 'selected' : ''}>Reading</option>
                      <option value="listening" ${t.skill === 'listening' ? 'selected' : ''}>Listening</option>
                      <option value="grammar" ${t.skill === 'grammar' ? 'selected' : ''}>Grammar</option>
                      <option value="writing" ${t.skill === 'writing' ? 'selected' : ''}>Writing</option>
                      <option value="speaking" ${t.skill === 'speaking' ? 'selected' : ''}>Speaking</option>
                    </select>

                    <input type="text" value="${(t.label || '').replace(/"/g, '&quot;')}" oninput="window.curriculumUI.voiceScheduler.updateDraftTask(${dIdx}, ${tIdx}, 'label', this.value)" placeholder="Nội dung bài..." style="flex:1; min-width:160px; padding:4px 8px; border:1px solid #CBD5E1; border-radius:6px; font-size:12.5px; font-weight:700;">

                    ${t.taskType === 'assigned' ? `
                      <input type="text" value="${(t.nodeId || '').replace(/"/g, '&quot;')}" oninput="window.curriculumUI.voiceScheduler.updateDraftTask(${dIdx}, ${tIdx}, 'nodeId', this.value)" placeholder="Mã bài (VD: VOCAB_3000_05)" style="width:140px; padding:4px 8px; border:1px solid #93C5FD; border-radius:6px; font-size:11.5px; font-family:monospace; font-weight:800;">
                    ` : ''}

                    <button type="button" onclick="window.curriculumUI.voiceScheduler.removeDraftTask(${dIdx}, ${tIdx})" style="background:#FEE2E2; color:#DC2626; border:none; border-radius:6px; padding:4px 8px; font-weight:900; cursor:pointer;">✕</button>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>

        <button type="button" onclick="window.curriculumUI.voiceScheduler.confirmAndPublishCycle()" style="margin-top:12px; width:100%; background:#16A34A; color:white; border:none; border-bottom:4px solid #15803D; padding:11px; border-radius:12px; font-weight:900; font-size:14px; cursor:pointer;">
          ${this.editingCycleId ? '💾 Lưu Cập Nhật Chu Kỳ Này' : '🚀 Xác Nhận & Giao Bài Chu Kỳ Này'}
        </button>
      </div>
    `;
  }

  renderAdminVoicePanel(email, roadmapData) {
    if (!this.context.checkIsAdmin() || !email || email === 'guest') return '';

    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmapData, email);
    const latestCycle = LiveSessionStore.getLatestLiveCycle(normalized);
    const stats = this.evaluateCycleProgress(latestCycle, email);
    const totalSaleSessions = normalized.master_sale_plan?.totals?.totalLiveSessions || 0;
    const liveCount = normalized.live_session_log.length;

    return `
      <div style="background:#FFFFFF; border:2.5px solid #CBD5E1; border-bottom:5px solid #94A3B8; border-radius:18px; padding:16px 20px; margin-bottom:20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <b style="font-size:15px; color:#0F172A;">🎙️ ĐIỀU PHỐI BUỔI HỌC CUỐN CHIẾU & DASHBOARD ĐẦU BUỔI</b>
            <div style="font-size:12px; color:#64748B; font-weight:700;">
              Lộ trình cam kết (Master): <b>${totalSaleSessions} buổi</b> • Đã giao thực chiến: <b>${liveCount} chu kỳ</b>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <a href="curriculum-system/live-roadmap.html?studentEmail=${encodeURIComponent(email)}" style="background:#FFFBEB; color:#92400E; border:2px solid #FCD34D; padding:7px 13px; border-radius:10px; font-weight:900; font-size:12.5px; text-decoration:none; display:inline-flex; align-items:center;">
              📜 Lộ Trình Thực Chiến (${liveCount} chu kỳ) &rarr;
            </a>
            <button type="button" onclick="window.curriculumUI.voiceScheduler.copyZaloReport('${email}')" style="background:#0284C7; color:white; border:none; border-bottom:3px solid #0369A1; padding:8px 14px; border-radius:10px; font-weight:900; font-size:12.5px; cursor:pointer;">
              📋 Xuất Báo Cáo Zalo 1 Chạm (Kèm Link HS)
            </button>
          </div>
        </div>

        <!-- DASHBOARD 5 GIÂY ĐẦU BUỔI -->
        ${latestCycle ? `
          <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:12px; padding:12px; margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
              <b style="font-size:13px; color:#8B1518;">⚡ Kiểm tra nhanh chu kỳ gần nhất: ${latestCycle.sessionTitle} (${latestCycle.nextSessionLabel})</b>
              <div style="display:flex; gap:8px; font-size:12px; font-weight:900;">
                <span style="background:#DCFCE7; color:#15803D; padding:2px 8px; border-radius:6px;">✅ Xong: ${stats.done}/${stats.total}</span>
                <span style="background:#FEE2E2; color:#DC2626; padding:2px 8px; border-radius:6px;">⏳ Chưa xong: ${stats.pending}</span>
              </div>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:6px;">
              ${stats.items.map(it => `
                <span style="font-size:11.5px; font-weight:700; padding:3px 8px; border-radius:6px; border:1px solid ${it.isDone ? '#86EFAC' : '#FECACA'}; background:${it.isDone ? '#F0FDF4' : '#FEF2F2'}; color:${it.isDone ? '#166534' : '#991B1B'};">
                  ${it.isDone ? '✓' : '○'} ${it.title}${it.score ? ` (${it.score})` : ''}
                </span>
              `).join('')}
            </div>
          </div>
        ` : `
          <div style="background:#FFFBEB; border:1.5px dashed #FCD34D; border-radius:12px; padding:10px 14px; margin-bottom:12px; font-size:12.5px; color:#92400E; font-weight:700;">
            🌱 Học viên chưa có chu kỳ giao bài cuốn chiếu nào (Blank Canvas). Hãy bấm Mic bên dưới để giao bài cho buổi đầu tiên!
          </div>
        `}

        <!-- BOX PREVIEW BÁO CÁO ZALO -->
        <div id="zaloReportPreviewBox" style="display:none; margin-bottom:12px; background:#F0F9FF; border:1.5px solid #7DD3FC; border-radius:12px; padding:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <b style="font-size:12.5px; color:#0369A1;">💬 Tin nhắn Zalo sẵn sàng (đã copy vào clipboard):</b>
            <button type="button" onclick="document.getElementById('zaloReportPreviewBox').style.display='none'" style="border:none; background:transparent; font-weight:900; cursor:pointer; color:#64748B;">✕</button>
          </div>
          <textarea id="zaloReportPreviewTextarea" style="width:100%; box-sizing:border-box; height:120px; border:1px solid #BAE6FD; border-radius:8px; padding:8px; font-size:12px; font-family:inherit;"></textarea>
        </div>

        <!-- THU ÂM GIỌNG NÓI & AI BÓC TÁCH -->
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
          <button type="button" id="btnVoiceSchedulerMic" onclick="window.curriculumUI.voiceScheduler.toggleMic()" style="background:#8B1518; color:white; border:none; border-bottom:3px solid #5E0C0E; padding:8px 14px; border-radius:10px; font-weight:900; font-size:12.5px; cursor:pointer;">
            🎙️ Bấm Để Nói Giao Bài (vi-VN)
          </button>
          <button type="button" id="btnVoiceAIParse" onclick="window.curriculumUI.voiceScheduler.analyzeTranscriptToPreview()" style="background:#059669; color:white; border:none; border-bottom:3px solid #047857; padding:8px 14px; border-radius:10px; font-weight:900; font-size:12.5px; cursor:pointer;">
            ⚡ AI Bóc Tách Bảng Giao Bài
          </button>
        </div>

        <textarea id="voiceSchedulerTranscript" oninput="window.curriculumUI.voiceScheduler.transcriptText = this.value" placeholder="Ví dụ: Hôm nay đã sửa xong Reading st-101. Tối thứ 2 làm 1 unit từ vựng 3000 từ tiếp theo và bài st-102. Thứ 3 làm 1 đề Reading mới và viết mở bài Task 2 về môi trường..." style="width:100%; box-sizing:border-box; min-height:68px; padding:10px 12px; border:2px solid #E2E8F0; border-radius:10px; font-family:inherit; font-size:13px; font-weight:600; outline:none;">${this.transcriptText || ''}</textarea>

        <div id="voiceSchedulerPreviewMount">
          ${this.renderPreviewHtml()}
        </div>
      </div>
    `;
  }
}
