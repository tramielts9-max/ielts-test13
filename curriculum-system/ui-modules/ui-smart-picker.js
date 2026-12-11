/**
 * curriculum-system/ui-modules/ui-smart-picker.js
 * MODULE CHỌN BÀI THÔNG MINH 2 TẦNG (STUDENT SMART PICKER) & GIAO DIỆN CHU KỲ HIỆN TẠI
 * - Tầng 1: Chọn bộ tài liệu (Bộ 300 từ, Bộ 540 từ, Bộ 3000 từ, Bộ st-100..320, Cambridge, Listening, Grammar)
 * - Tầng 2: Smart Top Picks (3 bài chưa làm liền kề), Range Tabs (cụm 20 bài), Search real-time & Lọc bài chưa làm
 * - Chống chọn trùng tuyệt đối & Tự động liên kết Auto-Verify
 */

import { MASTER_CURRICULUM_SYSTEM, CORE_3000_VOCAB_NODES } from '../manifest-system.js';
import { LiveSessionStore } from '../engine-core/live-session-store.js';
import { parseVoiceSessionToSchedule } from '../ai-service-system.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { theoryVideoEngine } from '../../js/theory-video-engine.js';

export const SMART_PICKER_PACKS = [
  { id: 'vocab_300', label: '📘 Bộ 300 từ', skill: 'vocab' },
  { id: 'vocab_540', label: '📗 Bộ 540 từ', skill: 'vocab' },
  { id: 'vocab_3000', label: '📙 Bộ 3000 từ', skill: 'vocab' },
  { id: 'reading_st100', label: '📖 Bộ st-100..320', skill: 'reading' },
  { id: 'reading_cam', label: '🎯 Reading Cambridge', skill: 'reading' },
  { id: 'listening_all', label: '🎧 Listening', skill: 'listening' },
  { id: 'grammar_all', label: '📐 Ngữ pháp', skill: 'grammar' },
  { id: 'theory_videos', label: '🎬 Video Lý thuyết', skill: 'theory' },
  { id: 'writing_t1', label: '✍️ Writing T1', skill: 'writing' },
  { id: 'writing_t2', label: '📝 Writing T2', skill: 'writing' },
  { id: 'speaking_all', label: '🗣️ Speaking', skill: 'speaking' },
  { id: 'pre_ielts', label: '🌱 Pre-IELTS', skill: 'pre_ielts' },
  { id: 'diagnostic_all', label: '🧪 Diagnostic', skill: 'diagnostic' }
];

export class UISmartPicker {
  constructor(contextUI) {
    this.context = contextUI;
    this.activeCycleId = null;
    this.activeTaskId = null;
    this.activePackId = 'vocab_300';
    this.activeRangeIndex = 0;
    this.searchQuery = '';
    this.onlyUnfinished = true;
    this.cachedPackItems = [];
    this.zaloPasteOpen = false;
    this.zaloTranscript = '';
    this.zaloDraftCycle = null;
    this.zaloAssignedAtLocal = '';
    this.isZaloParsing = false;
    this.draftTarget = null;
    this.customPickCallback = null;
    this.allowPickDoneInCallback = false;
    this._theorySyncedOnce = false;
    this.injectModalToDOM();
    this.startLiveClock();
  }

  getDefaultLocalDateTimeStr(d = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  formatLiveClockNow(d = new Date()) {
    const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const pad = (n) => String(n).padStart(2, '0');
    return `🕒 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} • ${days[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  startLiveClock() {
    if (typeof window === 'undefined' || this._clockTimer) return;
    this._clockTimer = setInterval(() => {
      const text = this.formatLiveClockNow(new Date());
      document.querySelectorAll('.cs-live-clock-text').forEach((el) => {
        el.innerText = text;
      });
    }, 1000);
  }

  renderLiveClockPillHtml() {
    return `
      <span class="cs-live-clock-text" style="display:inline-flex; align-items:center; gap:5px; background:#0F172A; color:#F8FAFC; font-family:monospace, system-ui; font-size:12px; font-weight:800; padding:5px 11px; border-radius:999px; border:1.5px solid rgba(255,255,255,0.25); letter-spacing:0.2px;">
        ${this.formatLiveClockNow(new Date())}
      </span>
    `;
  }

  isGuideHidden() {
    try {
      return localStorage.getItem('ielts_student_guide_hidden') === '1';
    } catch (e) {
      return false;
    }
  }

  toggleStudentGuide(forceHide = null) {
    try {
      const nextHidden = forceHide !== null ? !!forceHide : !this.isGuideHidden();
      if (nextHidden) localStorage.setItem('ielts_student_guide_hidden', '1');
      else localStorage.removeItem('ielts_student_guide_hidden');
    } catch (e) {}
    this.context.render();
  }

  renderStudentGuideHtml() {
    if (this.isGuideHidden()) return '';
    return `
      <div style="background:#EFF6FF; border:1.5px solid #93C5FD; border-radius:14px; padding:10px 14px; margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div style="font-size:13px; font-weight:900; color:#1E40AF;">📖 HƯỚNG DẪN NHANH (3 BƯỚC)</div>
          <button type="button" onclick="window.curriculumUI.smartPicker.toggleStudentGuide(true)" style="background:#FFFFFF; color:#475569; border:1px solid #CBD5E1; padding:3px 9px; border-radius:7px; font-weight:800; font-size:11px; cursor:pointer;">✕ Tắt hướng dẫn</button>
        </div>

        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:12.5px; font-weight:700; color:#1E293B; margin-bottom:8px;">
          <span style="background:#FFFFFF; border:1px solid #BFDBFE; padding:4px 9px; border-radius:8px;"><b>1️⃣</b> Điền <b>📅 Lịch học</b> & bấm <b>🟢 Bắt đầu buổi học</b> khi vào lớp</span>
          <span style="color:#0284C7; font-weight:900;">&rarr;</span>
          <span style="background:#FFFFFF; border:1px solid #BFDBFE; padding:4px 9px; border-radius:8px;"><b>2️⃣</b> Ghi chép bài học + Điền <b>📋 Form BTVN</b> theo đầu mục</span>
          <span style="color:#0284C7; font-weight:900;">&rarr;</span>
          <span style="background:#FFFFFF; border:1px solid #BFDBFE; padding:4px 9px; border-radius:8px;"><b>3️⃣</b> Bấm <b>🏁 Kết thúc buổi học</b> & gửi ảnh Phiếu qua Zalo</span>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:8px; font-size:11.5px; font-weight:800;">
          <span style="background:#DCFCE7; color:#15803D; padding:2px 8px; border-radius:6px;">🟢 Xanh: Đã xong (sau giờ giao)</span>
          <span style="background:#FEF3C7; color:#B45309; padding:2px 8px; border-radius:6px;">🟡 Vàng: Chưa chọn bài</span>
          <span style="background:#FEE2E2; color:#DC2626; padding:2px 8px; border-radius:6px;">🔴 Đỏ: Quá hạn cần làm bù</span>
          <span style="background:#E0F2FE; color:#0369A1; padding:2px 8px; border-radius:6px;">♻️ Lỡ xóa ngày? Bấm Khôi phục (không mất điểm)</span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 1. TẠO MODAL 2 TẦNG TRONG DOM (RESPONSIVE PC & MOBILE)
  // =========================================================================
  injectModalToDOM() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('studentSmartPickerModal')) return;

    const modal = document.createElement('div');
    modal.id = 'studentSmartPickerModal';
    modal.style.cssText = "display:none; position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.78); backdrop-filter:blur(5px); align-items:center; justify-content:center; padding:12px; font-family:'Plus Jakarta Sans', system-ui, sans-serif;";

    modal.innerHTML = `
      <div style="background:#FFFFFF; border:3px solid #E8E2D8; border-bottom:6px solid #D3CBC0; border-radius:22px; width:100%; max-width:860px; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 48px rgba(0,0,0,0.35);">
        
        <!-- HEADER -->
        <div style="padding:14px 18px; background:#8B1518; color:#FFFFFF; display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <b style="font-size:16px;">🎯 CHỌN BÀI TẬP VÀO KHUNG CHỜ</b>
            <div id="spSlotSubtitle" style="font-size:12px; opacity:0.9; font-weight:600;">Chọn 1 bài chưa làm để khóa vào lịch học của bạn</div>
          </div>
          <button type="button" onclick="window.curriculumUI.smartPicker.closeModal()" style="background:rgba(255,255,255,0.2); border:none; color:white; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:900; cursor:pointer;">✕</button>
        </div>

        <!-- TẦNG 1: CHỌN BỘ TÀI LIỆU -->
        <div id="spPackTabsMount" style="padding:10px 16px; background:#FAF7F2; border-bottom:1.5px solid #E8E2D8; display:flex; flex-wrap:wrap; gap:6px;"></div>

        <!-- BODY TẦNG 2 -->
        <div style="flex:1; overflow-y:auto; padding:14px 16px;">
          
          <!-- SMART TOP PICKS (3 BÀI TIẾP THEO) -->
          <div id="spSmartPicksMount" style="margin-bottom:14px;"></div>

          <!-- BỘ LỌC SEARCH & CHỈ HIỆN CHƯA LÀM -->
          <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-bottom:12px;">
            <input type="text" id="spSearchInput" placeholder="🔍 Tìm theo số Unit, mã st-101, chủ đề..." oninput="window.curriculumUI.smartPicker.onSearchChange(this.value)" style="flex:1; min-width:200px; padding:9px 12px; border:2px solid #CBD5E1; border-radius:10px; font-size:13px; font-weight:700; outline:none;">
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; font-weight:800; color:#1E293B; cursor:pointer; background:#F1F5F9; padding:8px 12px; border-radius:10px;">
              <input type="checkbox" id="spOnlyUnfinishedCheck" checked onchange="window.curriculumUI.smartPicker.onFilterToggle(this.checked)">
              <span>Chỉ hiện bài chưa làm</span>
            </label>
          </div>

          <!-- RANGE TABS (CHIA CỤM 20 BÀI) -->
          <div id="spRangeTabsMount" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;"></div>

          <!-- DANH SÁCH BÀI TẬP -->
          <div id="spItemsGridMount" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:8px;"></div>
        </div>
      </div>
    `;

    if (document.body) document.body.appendChild(modal);
  }

  // =========================================================================
  // 2. LẤY DANH SÁCH BÀI THEO TỪNG BỘ TÀI LIỆU (CLIENT-SIDE 100%)
  // =========================================================================
  static getNodesForPack(packId) {
    const seen = new Set();
    const dedupe = (list) => list.filter(n => {
      if (!n || !n.id || seen.has(n.id)) return false;
      seen.add(n.id);
      return true;
    });

    if (packId === 'vocab_300') {
      const list = MASTER_CURRICULUM_SYSTEM.filter(n =>
        n.domain === 'VOCABULARY' &&
        (String(n.id).includes('VOCAB_300_') || (String(n.id).startsWith('S1_VOCAB_') && !String(n.id).includes('540')))
      );
      return dedupe(list).sort((a, b) => {
        const getU = x => parseInt(String(x.url || '').match(/unit=(\d+)/)?.[1] || '0', 10);
        return getU(a) - getU(b);
      });
    }

    if (packId === 'vocab_540') {
      const list = MASTER_CURRICULUM_SYSTEM.filter(n =>
        n.domain === 'VOCABULARY' && String(n.id).includes('VOCAB_540_')
      );
      return dedupe(list).sort((a, b) => {
        const getU = x => parseInt(String(x.url || '').match(/unit=(\d+)/)?.[1] || '0', 10);
        return getU(a) - getU(b);
      });
    }

    if (packId === 'vocab_3000') {
      return dedupe(CORE_3000_VOCAB_NODES);
    }

    if (packId === 'reading_st100') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n =>
        n.domain === 'READING' && (String(n.id).startsWith('S3_SKILL_') || String(n.id).startsWith('S3_READ_COLL_'))
      ));
    }

    if (packId === 'reading_cam') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n =>
        (n.domain === 'READING' && !String(n.id).startsWith('S3_SKILL_') && !String(n.id).startsWith('S3_READ_COLL_')) ||
        (n.domain === 'MOCK_TEST' && String(n.url || '').includes('reading/'))
      ));
    }

    if (packId === 'listening_all') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n =>
        n.domain === 'LISTENING' ||
        (n.domain === 'MOCK_TEST' && String(n.url || '').includes('listening/'))
      ));
    }

    if (packId === 'grammar_all') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n => n.domain === 'GRAMMAR'));
    }

    if (packId === 'theory_videos') {
      const theoryNodes = (theoryVideoEngine?.getCurriculumTheoryNodes?.() || []).map(v => ({
        ...v,
        domain: 'THEORY',
        title: v.title || `🎬 ${v.videoId}`
      }));
      return dedupe(theoryNodes);
    }

    if (packId === 'writing_t1') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n => n.domain === 'WRITING_T1'));
    }

    if (packId === 'writing_t2') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n => n.domain === 'WRITING_T2'));
    }

    if (packId === 'speaking_all') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n => n.domain === 'SPEAKING'));
    }

    if (packId === 'pre_ielts') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n =>
        String(n.domain || '').startsWith('PRE_')
      ));
    }

    if (packId === 'diagnostic_all') {
      return dedupe([
        { id: 'DIAG_GRAMMAR', domain: 'DIAGNOSTIC', type: 'TEST', title: '🧪 Diagnostic Test — Ngữ pháp đầu vào', url: 'diagnostic/index-diag.html?skill=grammar' },
        { id: 'DIAG_VOCAB', domain: 'DIAGNOSTIC', type: 'TEST', title: '🧪 Diagnostic Test — Từ vựng đầu vào', url: 'diagnostic/index-diag.html?skill=vocab' },
        { id: 'DIAG_READING', domain: 'DIAGNOSTIC', type: 'TEST', title: '🧪 Diagnostic Test — Reading đầu vào', url: 'diagnostic/index-diag.html?skill=reading' },
        { id: 'DIAG_LISTENING', domain: 'DIAGNOSTIC', type: 'TEST', title: '🧪 Diagnostic Test — Listening đầu vào', url: 'diagnostic/index-diag.html?skill=listening' },
        { id: 'DIAG_FULL', domain: 'DIAGNOSTIC', type: 'TEST', title: '🧪 Diagnostic Test — Kiểm tra tổng hợp', url: 'diagnostic/index-diag.html' }
      ]);
    }

    return [];
  }

  /**
   * Tìm 3 bài chưa làm liền kề ngay sau bài gần nhất đã hoàn thành
   */
  static computeSmartTopPicks(itemsWithStatus = []) {
    if (!Array.isArray(itemsWithStatus) || itemsWithStatus.length === 0) return [];
    let lastDoneIdx = -1;
    for (let i = itemsWithStatus.length - 1; i >= 0; i--) {
      if (itemsWithStatus[i].isDone) {
        lastDoneIdx = i;
        break;
      }
    }

    // TÌM 3 BÀI CHƯA LÀM VÀ CHƯA NẰM TRONG CHU KỲ
    const picks = [];
    for (let i = lastDoneIdx + 1; i < itemsWithStatus.length && picks.length < 3; i++) {
      if (!itemsWithStatus[i].isDone && !itemsWithStatus[i].isInCycle) picks.push(itemsWithStatus[i]);
    }
    if (picks.length < 3) {
      for (let i = 0; i <= lastDoneIdx && picks.length < 3; i++) {
        if (!itemsWithStatus[i].isDone && !itemsWithStatus[i].isInCycle && !picks.some(p => p.node.id === itemsWithStatus[i].node.id)) {
          picks.push(itemsWithStatus[i]);
        }
      }
    }
    return picks;
  }

  resolveInitialPack(skill = 'vocab', preferredPack = '') {
    const p = String(preferredPack || '').toLowerCase();
    if (p.includes('3000')) return 'vocab_3000';
    if (p.includes('540')) return 'vocab_540';
    if (p.includes('300')) return 'vocab_300';
    if (p.includes('st100') || p.includes('st-100')) return 'reading_st100';
    if (p.includes('cam')) return 'reading_cam';

    const s = String(skill || '').toLowerCase();
    if (s === 'reading') return 'reading_st100';
    if (s === 'listening') return 'listening_all';
    if (s === 'grammar') return 'grammar_all';
    if (s === 'theory' || s === 'video') return 'theory_videos';
    if (s === 'writing_t1') return 'writing_t1';
    if (s === 'writing_t2' || s === 'writing') return 'writing_t2';
    if (s === 'speaking') return 'speaking_all';
    if (s === 'pre_ielts') return 'pre_ielts';
    if (s === 'diagnostic') return 'diagnostic_all';
    return 'vocab_300';
  }

  async syncTheoryVideosIfNeeded(force = false) {
    if (!theoryVideoEngine?.syncFromCloud) return;
    if (this._theorySyncedOnce && !force) return;
    this._theorySyncedOnce = true;
    try {
      await theoryVideoEngine.syncFromCloud();
      if (this.activePackId === 'theory_videos') {
        this.loadPackItems();
        this.renderModalContent();
      }
      if (force) showToast('🔄 Đã tải danh sách Video Lý thuyết mới nhất từ Cloud!');
    } catch (e) {}
  }

  openModalWithCallback(skill = 'vocab', preferredPack = '', slotLabel = '', onPick = null, allowAlreadyDone = true) {
    this.draftTarget = null;
    this.activeCycleId = null;
    this.activeTaskId = null;
    this.customPickCallback = typeof onPick === 'function' ? onPick : null;
    this.allowPickDoneInCallback = !!allowAlreadyDone;
    this.injectModalToDOM();
    this.activePackId = this.resolveInitialPack(skill, preferredPack);
    this.searchQuery = '';
    this.onlyUnfinished = !allowAlreadyDone;

    const sub = document.getElementById('spSlotSubtitle');
    if (sub) sub.innerText = slotLabel || 'Chọn bài từ kho hệ thống để gắn link & tự động chấm xanh';

    const searchInput = document.getElementById('spSearchInput');
    if (searchInput) searchInput.value = '';
    const checkEl = document.getElementById('spOnlyUnfinishedCheck');
    if (checkEl) checkEl.checked = this.onlyUnfinished;

    this.loadPackItems();
    this.renderModalContent();
    if (this.activePackId === 'theory_videos') {
      this.syncTheoryVideosIfNeeded(false);
    }

    const modal = document.getElementById('studentSmartPickerModal');
    if (modal) modal.style.display = 'flex';
  }

  // =========================================================================
  // 3. MỞ MODAL & ĐIỀU PHỐI RENDER 2 TẦNG
  // =========================================================================
  openModal(cycleId, taskId, skill = 'vocab', preferredPack = '', slotLabel = '') {
    this.draftTarget = null;
    this.customPickCallback = null;
    this.allowPickDoneInCallback = false;
    this.injectModalToDOM();
    this.activeCycleId = cycleId;
    this.activeTaskId = taskId;
    this.activePackId = this.resolveInitialPack(skill, preferredPack);
    this.searchQuery = '';
    this.onlyUnfinished = true;

    const sub = document.getElementById('spSlotSubtitle');
    if (sub) sub.innerText = slotLabel ? `Khung chờ: "${slotLabel}"` : 'Chọn 1 bài chưa làm để khóa vào lịch học của bạn';

    const searchInput = document.getElementById('spSearchInput');
    if (searchInput) searchInput.value = '';
    const checkEl = document.getElementById('spOnlyUnfinishedCheck');
    if (checkEl) checkEl.checked = true;

    this.loadPackItems();
    this.renderModalContent();

    const modal = document.getElementById('studentSmartPickerModal');
    if (modal) modal.style.display = 'flex';
  }

  openModalForDraft(dIdx, tIdx) {
    const task = this.zaloDraftCycle?.homework_schedule?.[dIdx]?.tasks?.[tIdx];
    if (!task) return;
    this.injectModalToDOM();
    this.draftTarget = { dIdx, tIdx };
    this.activeCycleId = null;
    this.activeTaskId = null;
    this.activePackId = this.resolveInitialPack(task.skill || 'vocab', task.preferredPack || '');
    this.searchQuery = '';
    this.onlyUnfinished = true;

    const sub = document.getElementById('spSlotSubtitle');
    if (sub) sub.innerText = `Chọn bài cho bản nháp: "${task.label || 'Bài tập'}"`;

    const searchInput = document.getElementById('spSearchInput');
    if (searchInput) searchInput.value = '';
    const checkEl = document.getElementById('spOnlyUnfinishedCheck');
    if (checkEl) checkEl.checked = true;

    this.loadPackItems();
    this.renderModalContent();

    const modal = document.getElementById('studentSmartPickerModal');
    if (modal) modal.style.display = 'flex';
  }

  closeModal() {
    const modal = document.getElementById('studentSmartPickerModal');
    if (modal) modal.style.display = 'none';
  }

  loadPackItems() {
    const email = this.context.getActiveWorkingEmail();
    const rawNodes = UISmartPicker.getNodesForPack(this.activePackId);

    // Thu thập các mã bài đã được chọn ở thẻ khác trong cùng chu kỳ để tránh chọn trùng
    const alreadyInCycleIds = new Set();
    try {
      if (this.draftTarget && this.zaloDraftCycle) {
        (this.zaloDraftCycle.homework_schedule || []).forEach((day, di) => {
          (day.tasks || []).forEach((t, ti) => {
            if (!(di === this.draftTarget.dIdx && ti === this.draftTarget.tIdx)) {
              if (t.pickedNodeId) alreadyInCycleIds.add(t.pickedNodeId);
              if (t.nodeId) alreadyInCycleIds.add(t.nodeId);
            }
          });
        });
      } else {
        const roadmapData = this.context.getSavedRoadmap(email);
        const activeCycle = (roadmapData?.live_session_log || []).find(c => c.cycleId === this.activeCycleId);
        if (activeCycle) {
          (activeCycle.homework_schedule || []).forEach(day => {
            (day.tasks || []).forEach(t => {
              if (t.taskId !== this.activeTaskId) {
                if (t.pickedNodeId) alreadyInCycleIds.add(t.pickedNodeId);
                if (t.nodeId) alreadyInCycleIds.add(t.nodeId);
              }
            });
          });
        }
      }
    } catch (e) {}

    this.cachedPackItems = rawNodes.map((node, index) => {
      const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo(node, email);
      return {
        index,
        node,
        isDone: !!comp?.isCompleted,
        isInCycle: alreadyInCycleIds.has(node.id)
      };
    });

    // Tự động nhảy đúng Tab cụm 20 bài chứa bài đang học dở đầu tiên
    const picks = UISmartPicker.computeSmartTopPicks(this.cachedPackItems);
    const firstSuggestedIdx = picks.length > 0 ? picks[0].index : 0;
    this.activeRangeIndex = Math.floor(firstSuggestedIdx / 20);
  }

  selectPack(packId) {
    this.activePackId = packId;
    this.searchQuery = '';
    const searchInput = document.getElementById('spSearchInput');
    if (searchInput) searchInput.value = '';
    this.loadPackItems();
    this.renderModalContent();
    if (packId === 'theory_videos') {
      this.syncTheoryVideosIfNeeded(false);
    }
  }

  selectRange(rangeIdx) {
    this.activeRangeIndex = rangeIdx;
    this.renderRangeTabsAndGrid();
  }

  onSearchChange(val) {
    this.searchQuery = String(val || '').trim().toLowerCase();
    this.renderRangeTabsAndGrid();
  }

  onFilterToggle(checked) {
    this.onlyUnfinished = !!checked;
    this.renderRangeTabsAndGrid();
  }

  pickNodeAndLock(nodeId) {
    const found = this.cachedPackItems.find(it => it.node.id === nodeId);
    if (!found) return;

    if (this.customPickCallback) {
      if (!this.allowPickDoneInCallback && (found.isDone || found.isInCycle)) return;
      const cb = this.customPickCallback;
      this.customPickCallback = null;
      this.allowPickDoneInCallback = false;
      this.closeModal();
      cb(found.node);
      return;
    }

    if (found.isDone || found.isInCycle) return;

    if (this.draftTarget && this.zaloDraftCycle) {
      const { dIdx, tIdx } = this.draftTarget;
      const targetTask = this.zaloDraftCycle?.homework_schedule?.[dIdx]?.tasks?.[tIdx];
      if (targetTask) {
        targetTask.taskType = 'assigned';
        targetTask.nodeId = found.node.id;
        targetTask.url = found.node.url;
        targetTask.label = found.node.title;
        targetTask.pickedNodeId = found.node.id;
        targetTask.pickedTitle = found.node.title;
        targetTask.pickedUrl = found.node.url;
        targetTask.skill = LiveSessionStore.inferSkillFromNode(found.node, targetTask.skill);
        targetTask.autoPick = false;
        showToast(`✅ Đã gắn bài "${found.node.title}" vào bảng xem trước!`);
        this.draftTarget = null;
        this.closeModal();
        this.refreshZaloPreviewMount();
      }
      return;
    }

    const email = this.context.getActiveWorkingEmail();
    const ok = this.context.lockLiveSlotSelection(email, this.activeCycleId, this.activeTaskId, found.node);
    if (ok) {
      showToast(`✅ Đã khóa bài "${found.node.title}" vào lịch học!`);
      this.closeModal();
      this.context.render();
    }
  }

  renderModalContent() {
    // Tầng 1: Pack Tabs
    const packMount = document.getElementById('spPackTabsMount');
    if (packMount) {
      packMount.innerHTML = SMART_PICKER_PACKS.map(pk => {
        const isActive = pk.id === this.activePackId;
        return `
          <button type="button" onclick="window.curriculumUI.smartPicker.selectPack('${pk.id}')" style="padding:7px 12px; border-radius:10px; font-size:12.5px; font-weight:800; cursor:pointer; border:2px solid ${isActive ? '#8B1518' : '#E2E8F0'}; background:${isActive ? '#8B1518' : '#FFFFFF'}; color:${isActive ? '#FFFFFF' : '#334155'};">
            ${pk.label}
          </button>
        `;
      }).join('');
    }

    // Hàng Smart Top Picks (3 bài chưa làm liền kề)
    const picksMount = document.getElementById('spSmartPicksMount');
    if (picksMount) {
      const picks = UISmartPicker.computeSmartTopPicks(this.cachedPackItems);
      const theorySyncBtn = this.activePackId === 'theory_videos' ? `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px; background:#EFF6FF; border:1.5px solid #93C5FD; border-radius:10px; padding:7px 10px;">
          <span style="font-size:12px; font-weight:800; color:#1E40AF;">🎬 Tự động đồng bộ danh sách Video Lý thuyết mới nhất từ Cloud</span>
          <button type="button" onclick="window.curriculumUI.smartPicker.syncTheoryVideosIfNeeded(true)" style="background:#0284C7; color:white; border:none; padding:5px 10px; border-radius:8px; font-size:11.5px; font-weight:900; cursor:pointer;">🔄 Tải video mới</button>
        </div>
      ` : '';
      if (picks.length > 0) {
        picksMount.innerHTML = `
          ${theorySyncBtn}
          <div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:10px 12px;">
            <div style="font-size:12px; font-weight:900; color:#15803D; margin-bottom:6px;">⚡ GỢI Ý NHANH (3 BÀI TIẾP THEO CHƯA LÀM):</div>
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              ${picks.map(p => `
                <button type="button" onclick="window.curriculumUI.smartPicker.pickNodeAndLock('${p.node.id}')" style="background:#16A34A; color:white; border:none; border-bottom:3px solid #15803D; padding:8px 12px; border-radius:10px; font-weight:800; font-size:12.5px; cursor:pointer; text-align:left;">
                  🎯 Chọn: ${p.node.title}
                </button>
              `).join('')}
            </div>
          </div>
        `;
      } else {
        picksMount.innerHTML = `${theorySyncBtn}<div style="font-size:12.5px; font-weight:800; color:#15803D; background:#DCFCE7; padding:8px 12px; border-radius:10px;">🎉 Bạn đã hoàn thành hết toàn bộ bài trong bộ này!</div>`;
      }
    }

    this.renderRangeTabsAndGrid();
  }

  renderRangeTabsAndGrid() {
    const rangeMount = document.getElementById('spRangeTabsMount');
    const gridMount = document.getElementById('spItemsGridMount');
    if (!rangeMount || !gridMount) return;

    const total = this.cachedPackItems.length;
    const hasSearch = this.searchQuery.length > 0;
    const numRanges = Math.ceil(total / 20);

    if (!hasSearch && numRanges > 1) {
      const tabs = [];
      for (let r = 0; r < numRanges; r++) {
        const start = r * 20 + 1;
        const end = Math.min(total, (r + 1) * 20);
        const active = r === this.activeRangeIndex;
        tabs.push(`
          <button type="button" onclick="window.curriculumUI.smartPicker.selectRange(${r})" style="padding:5px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; border:1.5px solid ${active ? '#0284C7' : '#CBD5E1'}; background:${active ? '#0284C7' : '#FFFFFF'}; color:${active ? '#FFFFFF' : '#475569'};">
            ${start}-${end}
          </button>
        `);
      }
      rangeMount.innerHTML = tabs.join('');
    } else {
      rangeMount.innerHTML = '';
    }

    let visible = hasSearch
      ? this.cachedPackItems.filter(it =>
          it.node.title.toLowerCase().includes(this.searchQuery) ||
          it.node.id.toLowerCase().includes(this.searchQuery)
        )
      : this.cachedPackItems.slice(this.activeRangeIndex * 20, (this.activeRangeIndex + 1) * 20);

    if (this.onlyUnfinished) {
      visible = visible.filter(it => !it.isDone);
    }

    if (visible.length === 0) {
      gridMount.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:24px; color:#64748B; font-weight:700; font-size:13px;">Không có bài nào phù hợp bộ lọc hiện tại.</div>`;
      return;
    }

    gridMount.innerHTML = visible.map(it => {
      const n = it.node;
      const isBlocked = (it.isDone || it.isInCycle) && !this.allowPickDoneInCallback;
      if (isBlocked) {
        return `
          <button type="button" disabled style="opacity:0.55; background:#F1F5F9; border:1.5px solid #CBD5E1; border-radius:12px; padding:10px 12px; text-align:left; cursor:not-allowed;">
            <div style="font-size:11px; font-weight:800; color:${it.isDone ? '#15803D' : '#D97706'};">${it.isDone ? '✓ Đã làm' : '📌 Đã có trong lịch'} • ${n.id}</div>
            <div style="font-size:13px; font-weight:700; color:#475569; margin-top:2px;">${n.title}</div>
          </button>
        `;
      }
      return `
        <button type="button" onclick="window.curriculumUI.smartPicker.pickNodeAndLock('${n.id}')" style="background:${it.isDone ? '#F0FDF4' : '#FFFFFF'}; border:2px solid ${it.isDone ? '#86EFAC' : '#E2E8F0'}; border-bottom:4px solid ${it.isDone ? '#4ADE80' : '#CBD5E1'}; border-radius:12px; padding:10px 12px; text-align:left; cursor:pointer;">
          <div style="font-size:11px; font-weight:800; color:${it.isDone ? '#15803D' : '#8B1518'};">${it.isDone ? '✓ Từng làm • ' : ''}${n.id}</div>
          <div style="font-size:13px; font-weight:800; color:#1E293B; margin-top:2px;">${n.title}</div>
        </button>
      `;
    }).join('');
  }

  // =========================================================================
  // 4. CỔNG HỌC SINH DÁN LỜI DẶN ZALO -> AI BÓC TÁCH THÀNH CHU KỲ & SLOT
  // =========================================================================
  toggleZaloPasteBox() {
    this.zaloPasteOpen = !this.zaloPasteOpen;
    this.context.render();
  }

  async parseZaloTextForStudent() {
    const area = document.getElementById('studentZaloTranscriptInput');
    const text = (area?.value || this.zaloTranscript || '').trim();
    if (!text) {
      showToast('⚠️ Vui lòng dán nội dung lời dặn từ Zalo trước khi phân tích!');
      return;
    }
    this.zaloTranscript = text;
    this.isZaloParsing = true;

    const btn = document.getElementById('btnStudentZaloParse');
    if (btn) {
      btn.disabled = true;
      btn.innerText = '⏳ AI đang bóc tách lời dặn Zalo...';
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

      this.zaloDraftCycle = this.expandMultiPartTasksInCycle({
        ...parsed,
        voiceTranscript: text
      }, text);
      const mount = document.getElementById('studentZaloPreviewMount');
      if (mount) mount.innerHTML = this.renderStudentZaloPreviewHtml();
    } catch (e) {
      showToast('Lỗi phân tích lời dặn Zalo: ' + e.message);
    } finally {
      this.isZaloParsing = false;
      if (btn) {
        btn.disabled = false;
        btn.innerText = '⚡ AI Bóc Tách Thành Khung Giao Bài';
      }
    }
  }

  confirmStudentZaloCycle() {
    if (!this.zaloDraftCycle) return;
    const email = this.context.getActiveWorkingEmail();
    const timeVal = document.getElementById('studentZaloAssignedAtInput')?.value || this.zaloAssignedAtLocal;
    let assignedAtIso = new Date().toISOString();
    let assignedAtEpoch = Date.now();
    if (timeVal) {
      const parsed = new Date(timeVal);
      if (!Number.isNaN(parsed.getTime())) {
        assignedAtIso = parsed.toISOString();
        assignedAtEpoch = parsed.getTime();
      }
    }
    this.context.appendLiveSessionCycle(email, {
      ...this.zaloDraftCycle,
      assignedAt: assignedAtIso,
      assignedAtEpoch
    });
    this.zaloDraftCycle = null;
    this.zaloTranscript = '';
    this.zaloAssignedAtLocal = '';
    this.zaloPasteOpen = false;
    showToast('✅ Đã tạo chu kỳ bài tập mới từ Zalo! Các bài làm sau mốc giờ thầy nhắn sẽ tự động tick xanh!');
    this.context.render();
  }

  discardStudentZaloDraft() {
    this.zaloDraftCycle = null;
    const mount = document.getElementById('studentZaloPreviewMount');
    if (mount) mount.innerHTML = '';
  }

  refreshZaloPreviewMount() {
    const mount = document.getElementById('studentZaloPreviewMount');
    if (mount) mount.innerHTML = this.renderStudentZaloPreviewHtml();
  }

  updateZaloDraftDayLabel(dIdx, val) {
    if (!this.zaloDraftCycle?.homework_schedule?.[dIdx]) return;
    this.zaloDraftCycle.homework_schedule[dIdx].dayLabel = val;
  }

  removeZaloDraftDay(dIdx) {
    if (!this.zaloDraftCycle?.homework_schedule) return;
    this.zaloDraftCycle.homework_schedule.splice(dIdx, 1);
    this.refreshZaloPreviewMount();
  }

  addZaloDraftDay() {
    if (!this.zaloDraftCycle) return;
    if (!Array.isArray(this.zaloDraftCycle.homework_schedule)) this.zaloDraftCycle.homework_schedule = [];
    const idx = this.zaloDraftCycle.homework_schedule.length + 1;
    const now = new Date();
    this.zaloDraftCycle.homework_schedule.push({
      dayLabel: `Ngày ${idx} (${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')})`,
      dueDate: '',
      tasks: []
    });
    this.refreshZaloPreviewMount();
  }

  removeZaloDraftTask(dIdx, tIdx) {
    const day = this.zaloDraftCycle?.homework_schedule?.[dIdx];
    if (!day || !Array.isArray(day.tasks)) return;
    day.tasks.splice(tIdx, 1);
    this.refreshZaloPreviewMount();
  }

  expandMultiPartTasksInCycle(cycle, originalText = '') {
    if (!cycle || !Array.isArray(cycle.homework_schedule)) return cycle;
    const origLower = String(originalText || '').toLowerCase();

    cycle.homework_schedule.forEach(day => {
      if (!Array.isArray(day.tasks)) return;
      const expanded = [];

      day.tasks.forEach(t => {
        const lbl = String(t?.label || '');
        const lblLower = lbl.toLowerCase();
        // Phát hiện mẫu: Cam X Test Y ... (Passage|Part|P) 1 và 2 / 1, 2, 3 / 1-3
        const camTestMatch = lblLower.match(/cam\s*(\d+).*?test\s*(\d+)/i);
        const multiPartSection = lblLower.match(/(?:passage|part|p)\s*(\d+(?:\s*(?:,|và|&|-|đến|tới)\s*(?:passage|part|p)?\s*\d+)+)/i);

        if (camTestMatch && multiPartSection) {
          const cam = camTestMatch[1];
          const test = camTestMatch[2];
          const rawNums = multiPartSection[1].match(/\d+/g) || [];
          let nums = Array.from(new Set(rawNums.map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= 4)));

          // Nếu có dạng "1-3" hoặc "1 đến 3" với đúng 2 đầu mút -> bung dải số
          if (nums.length === 2 && /(\-|đến|tới)/.test(multiPartSection[1]) && nums[1] > nums[0]) {
            const ranged = [];
            for (let k = nums[0]; k <= nums[1]; k++) ranged.push(k);
            nums = ranged;
          }

          if (nums.length >= 2) {
            const isListening = (t.skill === 'listening') || (origLower.includes('part') && !origLower.includes('passage') && !origLower.includes('reading'));
            const unitWord = isListening ? 'Part' : 'Passage';
            const skillTarget = isListening ? 'listening' : 'reading';

            nums.forEach(num => {
              expanded.push({
                ...t,
                taskType: 'unassigned_slot',
                skill: skillTarget,
                nodeId: '',
                url: '',
                pickedNodeId: '',
                pickedTitle: '',
                pickedUrl: '',
                label: `Làm Cam ${cam} Test ${test} ${unitWord} ${num}`
              });
            });
            return;
          }
        }
        expanded.push(t);
      });

      day.tasks = expanded;
    });
    return cycle;
  }

  addZaloDraftTask(dIdx) {
    const day = this.zaloDraftCycle?.homework_schedule?.[dIdx];
    if (!day) return;
    if (!Array.isArray(day.tasks)) day.tasks = [];
    day.tasks.push({
      taskType: 'unassigned_slot',
      skill: 'vocab',
      label: 'Bài tập tự thêm (bấm 🎯 Chọn bài ngay)',
      preferredPack: 'vocab_300',
      autoPick: false
    });
    this.refreshZaloPreviewMount();
  }

  updateZaloDraftTaskSkill(dIdx, tIdx, val) {
    const task = this.zaloDraftCycle?.homework_schedule?.[dIdx]?.tasks?.[tIdx];
    if (!task) return;
    task.skill = val;
  }

  updateZaloDraftTaskLabel(dIdx, tIdx, val) {
    const task = this.zaloDraftCycle?.homework_schedule?.[dIdx]?.tasks?.[tIdx];
    if (!task) return;
    task.label = val;
  }

  renderStudentZaloPreviewHtml() {
    const d = this.zaloDraftCycle;
    if (!d) return '';
    const days = Array.isArray(d.homework_schedule) ? d.homework_schedule : [];

    return `
      <div style="margin-top:12px; background:#FFFFFF; border:2px solid #38BDF8; border-radius:14px; padding:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div>
            <b style="color:#0369A1; font-size:14px;">📝 BẢNG XEM TRƯỚC & CHỈNH SỬA TRƯỚC KHI LƯU</b>
            <div style="font-size:12.5px; color:#334155; font-weight:700; margin-top:2px;">
              ${d.sessionTitle || 'Chu kỳ mới'} • Hạn: <b>${d.nextSessionLabel || 'Buổi học kế tiếp'}</b>
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" onclick="window.curriculumUI.smartPicker.addZaloDraftDay()" style="background:#DCFCE7; color:#15803D; border:1px solid #86EFAC; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">➕ Thêm ngày</button>
            <button type="button" onclick="window.curriculumUI.smartPicker.discardStudentZaloDraft()" style="background:#FEF2F2; color:#DC2626; border:1px solid #FECACA; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">✕ Hủy nháp</button>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:8px;">
          ${days.map((day, dIdx) => `
            <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:10px; padding:10px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
                <input type="text" value="${(day.dayLabel || '').replace(/"/g, '&quot;')}" onchange="window.curriculumUI.smartPicker.updateZaloDraftDayLabel(${dIdx}, this.value)" style="font-size:13px; font-weight:900; color:#8B1518; border:1px solid #CBD5E1; border-radius:6px; padding:4px 8px; background:#FFFFFF; flex:1; min-width:160px;">
                <div style="display:flex; gap:6px;">
                  <button type="button" onclick="window.curriculumUI.smartPicker.addZaloDraftTask(${dIdx})" style="background:#E0F2FE; color:#0369A1; border:1px solid #BAE6FD; padding:3px 8px; border-radius:6px; font-weight:800; font-size:11.5px; cursor:pointer;">➕ Thêm bài</button>
                  <button type="button" onclick="window.curriculumUI.smartPicker.removeZaloDraftDay(${dIdx})" style="background:#FEE2E2; color:#DC2626; border:1px solid #FECACA; padding:3px 8px; border-radius:6px; font-weight:800; font-size:11.5px; cursor:pointer;">🗑️ Xóa ngày</button>
                </div>
              </div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                ${(day.tasks || []).map((t, tIdx) => {
                  const isAssigned = !!(t.nodeId || t.pickedNodeId);
                  const typeBadge = isAssigned
                    ? `<span style="background:#DCFCE7; color:#15803D; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">🔒 ${t.nodeId || t.pickedNodeId}</span>`
                    : t.taskType === 'range_group'
                      ? `<span style="background:#DBEAFE; color:#1D4ED8; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">📦 Chuỗi (${(t.items || []).length} bài)</span>`
                      : t.taskType === 'custom_task'
                        ? '<span style="background:#F3E8FF; color:#7E22CE; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">✍️ Bài ngoài web</span>'
                        : '<span style="background:#FEF3C7; color:#B45309; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">🧩 Thẻ chờ</span>';
                  const curSkill = String(t.skill || 'vocab').toLowerCase();
                  return `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:#FFFFFF; padding:6px 10px; border-radius:8px; border:1px solid #E2E8F0; font-size:12.5px; font-weight:700;">
                      <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:220px; flex-wrap:wrap;">
                        ${typeBadge}
                        <select onchange="window.curriculumUI.smartPicker.updateZaloDraftTaskSkill(${dIdx}, ${tIdx}, this.value)" style="font-size:11px; font-weight:900; color:#0369A1; background:#F0F9FF; border:1px solid #BAE6FD; border-radius:6px; padding:3px 5px; text-transform:uppercase;">
                          ${['vocab','reading','listening','grammar','writing','speaking'].map(sk => `<option value="${sk}" ${curSkill === sk ? 'selected' : ''}>${sk.toUpperCase()}</option>`).join('')}
                        </select>
                        <input type="text" value="${(t.label || '').replace(/"/g, '&quot;')}" onchange="window.curriculumUI.smartPicker.updateZaloDraftTaskLabel(${dIdx}, ${tIdx}, this.value)" style="flex:1; min-width:140px; border:1px solid #E2E8F0; border-radius:6px; padding:3px 7px; font-size:12.5px; font-weight:700; color:#1E293B;">
                      </div>
                      <div style="display:flex; align-items:center; gap:6px;">
                        <button type="button" onclick="window.curriculumUI.smartPicker.openModalForDraft(${dIdx}, ${tIdx})" style="background:#D97706; color:white; border:none; border-radius:6px; padding:4px 9px; font-weight:800; font-size:11.5px; cursor:pointer;">${isAssigned ? '🔄 Đổi bài' : '🎯 Chọn bài'}</button>
                        <button type="button" onclick="window.curriculumUI.smartPicker.removeZaloDraftTask(${dIdx}, ${tIdx})" style="background:#FEE2E2; color:#DC2626; border:none; border-radius:6px; padding:4px 8px; font-weight:900; font-size:11.5px; cursor:pointer;">✕</button>
                      </div>
                    </div>
                  `;
                }).join('') || '<div style="font-size:12px; color:#64748B; padding:4px;">Ngày này chưa có bài tập.</div>'}
              </div>
            </div>
          `).join('')}
        </div>

        <button type="button" onclick="window.curriculumUI.smartPicker.confirmStudentZaloCycle()" style="margin-top:12px; width:100%; background:#16A34A; color:white; border:none; border-bottom:4px solid #15803D; padding:11px; border-radius:12px; font-weight:900; font-size:14px; cursor:pointer;">
          🚀 Lưu Ra Màn Hình Chính & Gắn Bài Ngay
        </button>
      </div>
    `;
  }

  renderStudentZaloBoxHtml(hasCycle = true) {
    const defaultTimeVal = this.zaloAssignedAtLocal || this.getDefaultLocalDateTimeStr(new Date());
    return `
      <div style="background:#F0F9FF; border:2px solid #7DD3FC; border-radius:16px; padding:14px 16px; margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div>
            <b style="font-size:14.5px; color:#0369A1;">📥 NHẬN BÀI TẬP TỪ LỜI DẶN ZALO CỦA THẦY/CÔ</b>
            <div style="font-size:12px; color:#475569; font-weight:700;">Copy tin nhắn Thầy/Cô dặn trên Zalo rồi dán vào đây, chọn đúng giờ thầy nhắn để máy tự động check bài mới.</div>
          </div>
          ${hasCycle ? `
            <button type="button" onclick="window.curriculumUI.smartPicker.toggleZaloPasteBox()" style="background:#FFFFFF; color:#64748B; border:1.5px solid #CBD5E1; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">✕ Đóng</button>
          ` : ''}
        </div>

        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px; background:#FFFFFF; border:1.5px solid #BAE6FD; border-radius:10px; padding:7px 10px;">
          <label for="studentZaloAssignedAtInput" style="font-size:12.5px; font-weight:900; color:#0369A1;">🕒 Thời điểm Thầy/Cô nhắn Zalo:</label>
          <input type="datetime-local" id="studentZaloAssignedAtInput" value="${defaultTimeVal}" onchange="window.curriculumUI.smartPicker.zaloAssignedAtLocal = this.value" style="border:1.5px solid #7DD3FC; border-radius:8px; padding:4px 8px; font-size:12.5px; font-weight:800; color:#0F172A; background:#F8FAFC;">
          <span style="font-size:11.5px; color:#64748B; font-weight:700;">(Chỉ tính bài làm từ mốc giờ này trở đi — tránh nhận nhầm bài cũ)</span>
        </div>

        <textarea id="studentZaloTranscriptInput" oninput="window.curriculumUI.smartPicker.zaloTranscript = this.value" placeholder="Dán nguyên văn lời dặn trên Zalo vào đây (VD: Tối thứ 2 làm 1 unit từ vựng 3000 từ tiếp theo và bài st-102. Thứ 4 làm 1 đề Reading mới...)" style="width:100%; box-sizing:border-box; min-height:74px; padding:10px 12px; border:2px solid #BAE6FD; border-radius:10px; font-family:inherit; font-size:13px; font-weight:600; outline:none; background:#FFFFFF;">${this.zaloTranscript || ''}</textarea>

        <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="btnStudentZaloParse" onclick="window.curriculumUI.smartPicker.parseZaloTextForStudent()" style="background:#0284C7; color:white; border:none; border-bottom:4px solid #0369A1; padding:9px 16px; border-radius:10px; font-weight:900; font-size:13px; cursor:pointer;">
            ⚡ AI Bóc Tách Thành Khung Giao Bài
          </button>
        </div>

        <div id="studentZaloPreviewMount">
          ${this.renderStudentZaloPreviewHtml()}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 5. RENDER CHU KỲ HIỆN TẠI & TOÀN BỘ LỊCH SỬ THỰC CHIẾN
  // =========================================================================
  resolveCycleTaskCompletion(node, email, cycle, cachedAttempts = null) {
    const baseComp = this.context.roadmapRenderer?.resolveNodeCompletionInfo(node, email) || { isCompleted: false };
    const attempts = Array.isArray(cachedAttempts) ? cachedAttempts : this.getStudentAttemptsList(email);
    const normUrl = LiveSessionStore.normalizeUrlForMatch(node?.url || '');
    const nodeIdU = String(node?.id || '').toUpperCase().trim();

    const matchingAttempts = attempts.filter(att => {
      const attUrl = LiveSessionStore.normalizeUrlForMatch(att?.pageUrl || att?.testUrl || '');
      if (normUrl && attUrl && (attUrl === normUrl || attUrl.endsWith(normUrl) || normUrl.endsWith(attUrl))) {
        return true;
      }
      const attNodeId = String(att?.nodeId || '').toUpperCase().trim();
      if (nodeIdU && attNodeId && nodeIdU === attNodeId) return true;
      return false;
    });

    const cutoff = LiveSessionStore.getCycleCutoffEpoch(cycle);
    const inCycleAttempts = matchingAttempts.filter(att => {
      if (!cutoff) return true;
      return LiveSessionStore.resolveAttemptEpoch(att) >= cutoff;
    });
    const oldAttempts = matchingAttempts.filter(att => {
      if (!cutoff) return false;
      const ep = LiveSessionStore.resolveAttemptEpoch(att);
      return ep > 0 && ep < cutoff;
    });

    if (inCycleAttempts.length > 0) {
      return {
        isCompleted: true,
        latestAttempt: inCycleAttempts[0],
        firstAttempt: inCycleAttempts[inCycleAttempts.length - 1],
        previousAttempt: oldAttempts[0] || null
      };
    }

    // Nếu không tìm thấy trong list attempts theo URL nhưng baseComp có attempt -> kiểm tra epoch của baseComp
    if (baseComp?.isCompleted && (baseComp.latestAttempt || baseComp.firstAttempt)) {
      const att = baseComp.latestAttempt || baseComp.firstAttempt;
      const ep = LiveSessionStore.resolveAttemptEpoch(att);
      if (!cutoff || ep >= cutoff) {
        return { ...baseComp, previousAttempt: null };
      }
      return {
        isCompleted: false,
        latestAttempt: null,
        firstAttempt: null,
        previousAttempt: att
      };
    }

    return {
      isCompleted: false,
      latestAttempt: null,
      firstAttempt: null,
      previousAttempt: oldAttempts[0] || null
    };
  }

  computeCycleStats(cycle, email) {
    let total = 0;
    let done = 0;
    const attempts = this.getStudentAttemptsList(email);
    (cycle?.homework_schedule || []).forEach(day => {
      if (day?.isHidden) return;
      (day.tasks || []).forEach(task => {
        total++;
        if (task.taskType === 'range_group' && Array.isArray(task.items)) {
          let subDone = 0;
          task.items.forEach(sub => {
            const comp = this.resolveCycleTaskCompletion({ id: sub.nodeId, url: sub.url }, email, cycle, attempts);
            if (comp?.isCompleted) subDone++;
          });
          if (task.items.length > 0 && subDone === task.items.length) done++;
        } else if (task.taskType === 'custom_task') {
          if (task.completed) done++;
        } else {
          const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
          const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
          if (targetId || targetUrl) {
            const comp = this.resolveCycleTaskCompletion({ id: targetId, url: targetUrl }, email, cycle, attempts);
            if (comp?.isCompleted) done++;
          }
        }
      });
    });
    const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    return { total, done, percent };
  }

  promptAddStudentDay(email, cycleId) {
    const now = new Date();
    const defaultLabel = `Ngày ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}`;
    const label = prompt('📅 Nhập tên ngày mới (VD: Thứ 4 - 10/12):', defaultLabel);
    if (label === null) return;
    this.context.addLiveSessionDay(email, cycleId, label.trim() || defaultLabel);
    showToast('✅ Đã thêm ngày mới vào lịch học!');
    this.context.render();
  }

  getStudentAttemptsList(email) {
    const clean = (email || '').toLowerCase().trim();
    const lists = [];
    try {
      const r1 = localStorage.getItem(`ielts_history_${clean}`);
      if (r1) lists.push(...(JSON.parse(r1) || []));
    } catch (e) {}
    try {
      const myEmail = (localStorage.getItem('ielts_student_email') || '').toLowerCase().trim();
      if (!clean || myEmail === clean) {
        const r2 = localStorage.getItem('ielts_local_history');
        if (r2) lists.push(...(JSON.parse(r2) || []));
      }
    } catch (e) {}
    const seen = new Set();
    return lists.filter(a => {
      if (!a) return false;
      const k = a.id || `${a.testTitle}_${a.timestamp}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).sort((a, b) => Number(b.epochTime || 0) - Number(a.epochTime || 0));
  }

  renderUnfinishedSummaryHtml(cycle, email, urlPrefix = '') {
    const todayKey = LiveSessionStore.getTodayDateKey();
    const resolveUrl = (u) => (!u ? '#' : (u.startsWith('http') || u.startsWith('../')) ? u : urlPrefix + u);
    const pendingList = [];
    const attempts = this.getStudentAttemptsList(email);

    (cycle?.homework_schedule || []).forEach((day, dIdx) => {
      if (day?.isHidden) return;
      const isOverdue = LiveSessionStore.isDayOverdue(day, cycle.createdAt, dIdx, todayKey);
      (day.tasks || []).forEach(task => {
        if (task.taskType === 'range_group' && Array.isArray(task.items)) {
          task.items.forEach(sub => {
            const comp = this.resolveCycleTaskCompletion({ id: sub.nodeId, url: sub.url }, email, cycle, attempts);
            if (!comp?.isCompleted) {
              pendingList.push({ dayLabel: day.dayLabel, title: sub.title || task.label, url: sub.url, isOverdue, skill: task.skill });
            }
          });
        } else if (task.taskType === 'custom_task') {
          if (!task.completed) {
            pendingList.push({ dayLabel: day.dayLabel, title: task.label, url: '', isOverdue, skill: task.skill, isCustom: true });
          }
        } else {
          const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
          const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
          const displayTitle = task.taskType === 'assigned' ? task.label : (task.pickedTitle || task.label);
          const comp = (targetId || targetUrl)
            ? this.resolveCycleTaskCompletion({ id: targetId, url: targetUrl }, email, cycle, attempts)
            : { isCompleted: false };
          if (!comp?.isCompleted) {
            pendingList.push({ dayLabel: day.dayLabel, title: displayTitle, url: targetUrl, isOverdue, skill: task.skill, taskId: task.taskId, preferredPack: task.preferredPack, rawLabel: task.label });
          }
        }
      });
    });

    if (pendingList.length === 0) return '';
    const overdueCount = pendingList.filter(x => x.isOverdue).length;

    return `
      <details style="background:${overdueCount > 0 ? '#FEF2F2' : '#FFFBEB'}; border:2px solid ${overdueCount > 0 ? '#FCA5A5' : '#FDE68A'}; border-radius:14px; padding:12px 14px; margin-bottom:16px;" ${overdueCount > 0 ? 'open' : ''}>
        <summary style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; list-style:none;">
          <div style="font-size:13.5px; font-weight:900; color:${overdueCount > 0 ? '#B91C1C' : '#92400E'};">
            📌 TỔNG HỢP BÀI CHƯA LÀM: ${pendingList.length} bài ${overdueCount > 0 ? `<span style="background:#DC2626; color:white; padding:2px 8px; border-radius:999px; font-size:11px; margin-left:6px;">🔴 ${overdueCount} bài quá hạn cần làm bù</span>` : ''}
          </div>
          <span style="font-size:11.5px; font-weight:800; color:#64748B;">Bấm để thu gọn / mở rộng ▾</span>
        </summary>
        <div style="margin-top:8px; padding:8px 10px; background:rgba(255,255,255,0.75); border:1px dashed #CBD5E1; border-radius:9px; font-size:12px; color:#475569; font-weight:700;">
          📊 <b>Mức độ ảnh hưởng khi chưa hoàn thành:</b> <i>Chưa thiết lập hệ thống đánh giá ảnh hưởng (sẽ cập nhật sau).</i>
        </div>
        <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px; max-height:220px; overflow-y:auto;">
          ${pendingList.map(item => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:#FFFFFF; border:1.5px solid ${item.isOverdue ? '#FCA5A5' : '#E2E8F0'}; padding:7px 10px; border-radius:9px;">
              <div>
                <span style="font-size:10.5px; font-weight:900; background:${item.isOverdue ? '#FEE2E2' : '#F1F5F9'}; color:${item.isOverdue ? '#DC2626' : '#475569'}; padding:2px 6px; border-radius:5px;">${item.isOverdue ? '🔴 QUÁ HẠN' : '⏳ CHƯA LÀM'} • ${item.dayLabel}</span>
                <div style="font-size:13px; font-weight:800; color:${item.isOverdue ? '#991B1B' : '#1E293B'}; margin-top:2px;">${item.title}</div>
              </div>
              ${item.url ? `
                <a href="${resolveUrl(item.url)}" target="_blank" style="background:${item.isOverdue ? '#DC2626' : '#0284C7'}; color:white; text-decoration:none; padding:5px 11px; border-radius:8px; font-weight:900; font-size:12px;">
                  ${item.isOverdue ? '🔴 Làm bù &rarr;' : '🚀 Làm ngay &rarr;'}
                </a>
              ` : item.taskId ? `
                <button type="button" onclick="window.curriculumUI.smartPicker.openModal('${cycle.cycleId}', '${item.taskId}', '${item.skill}', '${item.preferredPack || ''}', '${(item.rawLabel || '').replace(/'/g, "\\'")}')" style="background:#D97706; color:white; border:none; padding:5px 11px; border-radius:8px; font-weight:900; font-size:12px; cursor:pointer;">🎯 Chọn bài</button>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </details>
    `;
  }

  renderActualDailyVaultHtml(cycle, email, urlPrefix = '') {
    const attempts = this.getStudentAttemptsList(email);
    const todayKey = LiveSessionStore.getTodayDateKey();
    const resolveUrl = (u) => (!u ? '#' : (u.startsWith('http') || u.startsWith('../')) ? u : urlPrefix + u);

    // Tạo tập URL/nodeId của bài thầy giao trong chu kỳ để đối soát
    const assignedUrls = new Set();
    (cycle?.homework_schedule || []).forEach(d => {
      (d.tasks || []).forEach(t => {
        if (t.url) assignedUrls.add(LiveSessionStore.normalizeUrlForMatch(t.url));
        if (t.pickedUrl) assignedUrls.add(LiveSessionStore.normalizeUrlForMatch(t.pickedUrl));
        (t.items || []).forEach(sub => {
          if (sub.url) assignedUrls.add(LiveSessionStore.normalizeUrlForMatch(sub.url));
        });
      });
    });

    const todayAttempts = attempts.filter(a => {
      const ts = String(a?.timestamp || a?.date || '');
      const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (dmy) {
        const dk = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
        return dk === todayKey;
      }
      const ymd = ts.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (ymd) {
        const dk = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
        return dk === todayKey;
      }
      const ep = LiveSessionStore.resolveAttemptEpoch(a);
      if (ep > 0) {
        const d = new Date(ep);
        const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return dk === todayKey;
      }
      return false;
    });

    return `
      <details style="margin-top:16px; background:#F8FAFC; border:2px solid #CBD5E1; border-radius:14px; padding:12px 14px;">
        <summary style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; list-style:none;">
          <div style="font-size:13.5px; font-weight:900; color:#0F172A;">
            📘 KHO LỊCH SỬ BÀI ĐÃ LÀM THỰC TẾ (REAL-TIME) • Hôm nay: <span style="color:#15803D;">${todayAttempts.length} bài</span> (Tổng lưu: ${attempts.length} bài)
          </div>
          <span style="font-size:11.5px; font-weight:800; color:#64748B;">Lưu vĩnh viễn theo ngày (không mất khi xóa ngày) ▾</span>
        </summary>
        <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px; max-height:240px; overflow-y:auto;">
          ${attempts.slice(0, 20).map(att => {
            const normUrl = LiveSessionStore.normalizeUrlForMatch(att.pageUrl || '');
            const isMatched = normUrl && [...assignedUrls].some(u => u && (normUrl === u || normUrl.endsWith(u) || u.endsWith(normUrl)));
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:#FFFFFF; border:1px solid #E2E8F0; padding:7px 10px; border-radius:9px;">
                <div>
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span style="font-size:10.5px; font-weight:900; background:${isMatched ? '#DCFCE7' : '#FEF3C7'}; color:${isMatched ? '#15803D' : '#92400E'}; padding:2px 6px; border-radius:5px;">
                      ${isMatched ? '✅ Khớp bài giao' : '⭐ Tự làm thêm ngoài'}
                    </span>
                    <span style="font-size:11px; color:#64748B; font-weight:700;">🕒 ${att.timestamp || att.dateKey || ''}</span>
                  </div>
                  <div style="font-size:13px; font-weight:800; color:#1E293B; margin-top:2px;">
                    ${att.testTitle || 'Bài luyện tập'} <b style="color:#15803D;">(${att.score || 'Đã nộp'})</b>
                  </div>
                </div>
                ${att.pageUrl ? `
                  <a href="${resolveUrl(att.pageUrl)}" target="_blank" style="background:#F1F5F9; color:#334155; border:1px solid #CBD5E1; text-decoration:none; padding:5px 10px; border-radius:7px; font-weight:800; font-size:11.5px;">🔄 Làm lại</a>
                ` : ''}
              </div>
            `;
          }).join('') || '<div style="font-size:12.5px; color:#64748B; font-weight:700;">Chưa có bài nộp nào được ghi nhận.</div>'}
        </div>
      </details>
    `;
  }

  // =========================================================================
  // 5B. TỰ ĐỘNG ĐIỀN BÀI CHƯA LÀM VÀO CÁC SLOT & CHO HỌC SINH TỰ ĐIỀU CHỈNH
  // =========================================================================
  resolvePackIdForTask(task) {
    const pref = String(task?.preferredPack || '').toLowerCase();
    const label = String(task?.label || '').toLowerCase();
    const skill = String(task?.skill || '').toLowerCase();

    if (['vocab_300', 'vocab_540', 'vocab_3000', 'reading_st100', 'reading_cam', 'listening_all', 'grammar_all'].includes(pref)) {
      return pref;
    }
    if (pref.includes('3000') || label.includes('3000')) return 'vocab_3000';
    if (pref.includes('540') || label.includes('540')) return 'vocab_540';
    if (pref.includes('300') || label.includes('300')) return 'vocab_300';
    if (label.includes('st-') || label.includes('sưu tầm') || pref.includes('st100')) return 'reading_st100';
    if (skill === 'reading') return 'reading_cam';
    if (skill === 'listening') return 'listening_all';
    if (skill === 'grammar') return 'grammar_all';
    if (skill === 'vocab') return 'vocab_300';
    return '';
  }

  findSpecificNodeFromTask(task) {
    const raw = `${task?.nodeId || ''} ${task?.label || ''}`.toLowerCase();
    const skill = String(task?.skill || '').toLowerCase();
    const isLis = skill === 'listening' || raw.includes('listening') || raw.includes('part ');

    // 1. Khớp chính xác Cam X Test Y Passage/Part Z (hoặc Full Test nếu không ghi Passage/Part hoặc có chữ full/hết)
    const camMatch = raw.match(/cam\s*(\d+).*?test\s*(\d+)(?:.*?(?:passage|part|p)\s*(\d+))?/i)
      || raw.match(/cam(\d+)_t(\d+)_p(\d+)/i);
    if (camMatch) {
      const cam = camMatch[1];
      const test = camMatch[2];
      const explicitPart = camMatch[3];
      const wantsFull = !explicitPart || /\b(full|hết|cả đề|trọn bộ)\b/i.test(raw);

      if (wantsFull) {
        const fullSlug = isLis ? `cam${cam}-lis-test${test}-full` : `cam${cam}-test${test}-full`;
        const fullNode = MASTER_CURRICULUM_SYSTEM.find(n =>
          String(n.url || '').toLowerCase().includes(fullSlug)
        );
        if (fullNode) return fullNode;
      }

      const part = explicitPart || '1';
      const domainTarget = isLis ? 'LISTENING' : 'READING';

      const exact = MASTER_CURRICULUM_SYSTEM.find(n => {
        if (n.domain !== domainTarget) return false;
        const idU = String(n.id || '').toUpperCase();
        const urlL = String(n.url || '').toLowerCase();
        return (idU.includes(`CAM${cam}_T${test}_P${part}`) || urlL.includes(`cam${cam}-test${test}-p${part}`) || urlL.includes(`cam${cam}-lis-test${test}-p${part}`));
      });
      if (exact) return exact;

      // Fallback theo title nếu cấu trúc ID khác
      const byTitle = MASTER_CURRICULUM_SYSTEM.find(n => {
        if (n.domain !== domainTarget) return false;
        const t = String(n.title || '').toLowerCase();
        return t.includes(`cam ${cam}`) && t.includes(`test ${test}`) && (t.includes(`passage ${part}`) || t.includes(`part ${part}`));
      });
      if (byTitle) return byTitle;
    }

    // 2. Khớp chính xác mã bài st-101..320
    const stMatch = raw.match(/st[-\s]?(\d{3})/i);
    if (stMatch) {
      const stCode = `st-${stMatch[1]}`;
      const foundSt = MASTER_CURRICULUM_SYSTEM.find(n =>
        String(n.url || '').toLowerCase().includes(stCode) || String(n.title || '').toLowerCase().includes(stCode)
      );
      if (foundSt) return foundSt;
    }

    // 3. Khớp chính xác Unit từ vựng (VD: "Unit 5 3000 từ")
    const unitMatch = raw.match(/(?:unit|u)\s*(\d+)/i);
    if (unitMatch && (skill === 'vocab' || raw.includes('từ') || raw.includes('vocab'))) {
      const uNum = unitMatch[1];
      const packId = raw.includes('3000') ? 'vocab_3000' : raw.includes('540') ? 'vocab_540' : 'vocab_300';
      const nodes = UISmartPicker.getNodesForPack(packId);
      const foundUnit = nodes.find(n => {
        const m = String(n.url || '').match(/unit=(\d+)/);
        return (m && m[1] === uNum) || String(n.id || '').endsWith(`_${uNum.padStart(2, '0')}`);
      });
      if (foundUnit) return foundUnit;
    }

    return null;
  }

  hasSpecificTargetInLabel(task) {
    const raw = `${task?.nodeId || ''} ${task?.label || ''}`.toLowerCase();
    return /cam\s*\d+|st[-\s]?\d{3}|(?:unit|u)\s*\d+/i.test(raw);
  }

  autoFillCycleSlotsIfNeeded(email, cycle) {
    if (!cycle || !Array.isArray(cycle.homework_schedule)) return false;
    const usedIds = new Set();
    cycle.homework_schedule.forEach(d => {
      (d.tasks || []).forEach(t => {
        if (t.nodeId) usedIds.add(t.nodeId);
        if (t.pickedNodeId) usedIds.add(t.pickedNodeId);
      });
    });

    let changed = false;
    cycle.homework_schedule.forEach(day => {
      (day.tasks || []).forEach(task => {
        // Trường hợp A: Bài 'assigned' (từ Zalo Extension) nhưng chưa có URL hoặc nodeId
        if (task.taskType === 'assigned' && (!task.url || !task.nodeId)) {
          const matched = this.findSpecificNodeFromTask(task);
          if (matched) {
            task.nodeId = matched.id;
            task.url = matched.url;
            if (!task.label) task.label = matched.title;
            usedIds.add(matched.id);
            changed = true;
            return;
          }
        }

        // Trường hợp B: Thẻ chờ 'unassigned_slot' chưa chọn bài
        if (task.taskType === 'unassigned_slot' && !task.pickedNodeId && task.autoPick !== false) {
          // 1. Ưu tiên khớp chính xác nếu trong câu dặn có nêu đích danh Cam 20 / st-105 / Unit 5...
          const exactMatch = this.findSpecificNodeFromTask(task);
          if (exactMatch) {
            task.pickedNodeId = exactMatch.id;
            task.pickedTitle = exactMatch.title;
            task.pickedUrl = exactMatch.url;
            task.autoPicked = true;
            usedIds.add(exactMatch.id);
            changed = true;
            return;
          }

          // Nếu có nêu đích danh bộ/đề cụ thể mà không tìm thấy thì giữ nguyên thẻ chờ để HS tự chọn, KHÔNG tự ý nhảy về Cam 17
          if (this.hasSpecificTargetInLabel(task)) return;

          // 2. Nếu dặn chung chung ("1 bài reading mới", "1 unit tiếp theo") -> tự bốc bài chưa làm liền kề
          const packId = this.resolvePackIdForTask(task);
          if (!packId) return;
          const nodes = UISmartPicker.getNodesForPack(packId);
          if (!nodes || nodes.length === 0) return;

          const itemsWithStatus = nodes.map(n => {
            const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo(n, email);
            return { node: n, isDone: !!comp?.isCompleted };
          });

          const topPicks = UISmartPicker.computeSmartTopPicks(itemsWithStatus)
            .filter(it => !usedIds.has(it.node.id));
          const fallbackPick = itemsWithStatus.find(it => !it.isDone && !usedIds.has(it.node.id));
          const chosen = topPicks[0] || fallbackPick;

          if (chosen?.node) {
            task.pickedNodeId = chosen.node.id;
            task.pickedTitle = chosen.node.title;
            task.pickedUrl = chosen.node.url;
            task.autoPicked = true;
            usedIds.add(chosen.node.id);
            changed = true;
          }
        }
      });
    });

    if (changed) {
      const data = this.context.getSavedRoadmap(email);
      if (data && Array.isArray(data.live_session_log)) {
        const idx = data.live_session_log.findIndex(c => c.cycleId === cycle.cycleId);
        if (idx >= 0) {
          data.live_session_log[idx] = cycle;
          this.context.saveRoadmap(email, data);
        }
      }
    }
    return changed;
  }

  addStudentCustomSlot(email, cycleId, dayIdx) {
    const data = this.context.getSavedRoadmap(email);
    const cycle = (data?.live_session_log || []).find(c => c.cycleId === cycleId);
    const day = cycle?.homework_schedule?.[dayIdx];
    if (!day) return;

    const newTaskId = `T_STU_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    day.tasks.push({
      taskId: newTaskId,
      taskType: 'unassigned_slot',
      skill: 'vocab',
      label: 'Bài tập tự thêm',
      preferredPack: 'vocab_300',
      autoPick: false,
      pickedNodeId: '',
      pickedTitle: '',
      pickedUrl: ''
    });
    this.context.saveRoadmap(email, data);
    this.context.render();
    this.openModal(cycleId, newTaskId, 'vocab', 'vocab_300', 'Chọn bài muốn thêm vào lịch');
  }

  quickEditCycleMeta(email, cycleId) {
    const data = this.context.getSavedRoadmap(email);
    const cycle = (data?.live_session_log || []).find(c => c.cycleId === cycleId);
    if (!cycle) return;

    const newTitle = prompt('✏️ Sửa tên chu kỳ (VD: Từ Thứ Sáu 04/12 ➔ Thứ Bảy 05/12):', cycle.sessionTitle || '');
    if (newTitle === null) return;
    const newDeadline = prompt('⏰ Sửa hạn chót (VD: 12:00 trưa Thứ Bảy 05/12):', cycle.nextSessionLabel || '');
    if (newDeadline === null) return;

    this.context.updateLiveSessionCycle(email, cycleId, {
      ...cycle,
      sessionTitle: newTitle.trim() || cycle.sessionTitle,
      nextSessionLabel: newDeadline.trim() || cycle.nextSessionLabel
    });
    showToast('✅ Đã cập nhật tên & hạn chu kỳ lên Cloud!');
    this.context.render();
  }

  renderSingleCycleCard(email, cycle, urlPrefix = '', options = {}) {
    const isAdmin = !!(this.context.isRealAdmin?.() || this.context.checkIsAdmin?.());
    const showHistoryLink = !!options.showHistoryLink;
    const isMainHero = !!options.isMainHero;
    const totalCycles = options.totalCycles || 1;
    const cycleStats = this.computeCycleStats(cycle, email);

    const resolveUrl = (u) => {
      if (!u) return '#';
      if (u.startsWith('http') || u.startsWith('../')) return u;
      return urlPrefix + u;
    };

    const todayKey = LiveSessionStore.getTodayDateKey();
    const cachedAttempts = this.getStudentAttemptsList(email);
    const allDays = cycle.homework_schedule || [];
    const activeDayIndices = allDays.map((d, idx) => (!d?.isHidden ? idx : -1)).filter(idx => idx !== -1);
    const latestActiveDayIndex = activeDayIndices.length > 0 ? activeDayIndices[activeDayIndices.length - 1] : -1;
    const hiddenDays = allDays.map((d, idx) => ({ d, idx })).filter(x => !!x.d?.isHidden);

    const daysHtml = allDays.map((day, dIdx) => {
      if (day?.isHidden) return '';
      const isOverdueDay = LiveSessionStore.isDayOverdue(day, cycle.createdAt, dIdx, todayKey);
      const isLatestDay = dIdx === latestActiveDayIndex;
      const canManageDay = isAdmin || isMainHero;

      const tasksHtml = (day.tasks || []).map((task) => {
        const canDeleteTask = isAdmin || isMainHero;
        const adminDeleteTaskBtn = canDeleteTask ? `
          <button type="button" onclick="if(confirm('Xóa bài này khỏi ngày học?')){ window.curriculumUI.deleteLiveSessionTask('${email}', '${cycle.cycleId}', ${dIdx}, '${task.taskId}'); window.curriculumUI.render(); }" title="Xóa bài này" style="background:#FEE2E2; color:#DC2626; border:none; border-radius:6px; padding:4px 8px; font-weight:900; font-size:12px; cursor:pointer;">✕</button>
        ` : '';

        // LOẠI D: CHUỖI BÀI TỰ BUNG THEO KHOẢNG (RANGE GROUP - VD: TỪ QUÁ KHỨ ĐƠN TỚI HẾT)
        if (task.taskType === 'range_group' && Array.isArray(task.items)) {
          let doneSub = 0;
          const subRows = task.items.map(sub => {
            const comp = this.resolveCycleTaskCompletion({ id: sub.nodeId, url: sub.url }, email, cycle, cachedAttempts);
            if (comp.isCompleted) doneSub++;
            const scoreStr = comp.latestAttempt?.score || comp.firstAttempt?.score || '';
            const oldScoreStr = comp.previousAttempt?.score || '';
            const subOverdue = isOverdueDay && !comp.isCompleted;
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px 10px; border-radius:9px; border:1px solid ${comp.isCompleted ? '#86EFAC' : (subOverdue ? '#FCA5A5' : '#E2E8F0')}; background:${comp.isCompleted ? '#F0FDF4' : (subOverdue ? '#FEF2F2' : '#FFFFFF')};">
                <div>
                  <span style="font-family:monospace; font-size:10.5px; font-weight:800; background:#1E293B; color:white; padding:1px 5px; border-radius:4px;">${sub.nodeId}</span>
                  <span style="font-size:11px; font-weight:800; color:${sub.type === 'THEORY' ? '#1D4ED8' : '#0F766E'}; margin-left:4px;">${sub.type === 'THEORY' ? '📘 Lý thuyết' : '✏️ Bài tập'}</span>
                  ${subOverdue ? `<span style="font-size:10px; font-weight:900; background:#DC2626; color:white; padding:1px 6px; border-radius:4px; margin-left:4px;">🔴 Làm bù</span>` : ''}
                  <div style="font-size:13px; font-weight:700; color:${comp.isCompleted ? '#166534' : (subOverdue ? '#991B1B' : '#1E293B')}; margin-top:2px;">
                    ${comp.isCompleted ? '✓ ' : ''}${sub.title}${scoreStr ? ` <b style="color:#15803D;">(${scoreStr})</b>` : ''}
                  </div>
                  ${!comp.isCompleted && comp.previousAttempt ? `<div style="font-size:11px; color:#64748B; font-weight:700; margin-top:2px;">📌 Trước đây từng làm: <b>${oldScoreStr || 'Đã làm'}</b> (${comp.previousAttempt.timestamp || ''}) — Lần này chưa làm lại</div>` : ''}
                </div>
                <a href="${resolveUrl(sub.url)}" target="_blank" style="background:${comp.isCompleted ? '#FFFFFF' : (subOverdue ? '#DC2626' : '#8B1518')}; color:${comp.isCompleted ? '#15803D' : '#FFFFFF'}; border:${comp.isCompleted ? '1.5px solid #86EFAC' : 'none'}; text-decoration:none; padding:6px 12px; border-radius:8px; font-weight:800; font-size:12px;">
                  ${comp.isCompleted ? '🔄 Làm lại' : (subOverdue ? '🔴 Làm bù' : '🚀 Làm bài')}
                </a>
              </div>
            `;
          }).join('');

          const pct = task.items.length > 0 ? Math.round((doneSub / task.items.length) * 100) : 0;
          const groupOverdue = isOverdueDay && pct < 100;
          return `
            <details style="background:${groupOverdue ? '#FEF2F2' : '#F8FAFC'}; border:2px solid ${groupOverdue ? '#FCA5A5' : '#93C5FD'}; border-radius:12px; padding:10px 14px;" ${doneSub < task.items.length ? 'open' : ''}>
              <summary style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; list-style:none;">
                <div>
                  <span style="font-size:11px; font-weight:900; background:${groupOverdue ? '#FEE2E2' : '#DBEAFE'}; color:${groupOverdue ? '#DC2626' : '#1D4ED8'}; padding:2px 8px; border-radius:6px; text-transform:uppercase;">${groupOverdue ? '🔴 QUÁ HẠN • ' : '📦 '}CHUỖI TỰ ĐỘNG • ${task.skill}</span>
                  <div style="font-size:14.5px; font-weight:900; color:#1E293B; margin-top:4px;">${task.label}</div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="font-size:12px; font-weight:900; background:${pct === 100 ? '#DCFCE7' : (groupOverdue ? '#FEE2E2' : '#E0F2FE')}; color:${pct === 100 ? '#15803D' : (groupOverdue ? '#DC2626' : '#0369A1')}; padding:4px 10px; border-radius:8px;">
                    ${doneSub}/${task.items.length} bài (${pct}%)
                  </span>
                  ${adminDeleteTaskBtn}
                </div>
              </summary>
              <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px; max-height:360px; overflow-y:auto;">
                ${subRows}
              </div>
            </details>
          `;
        }

        // LOẠI C: BÀI TẬP NGOÀI WEB (CUSTOM TASK)
        if (task.taskType === 'custom_task') {
          const isDone = !!task.completed;
          const isTaskOverdue = isOverdueDay && !isDone;
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:10px 14px; border-radius:12px; border:2px solid ${isDone ? '#86EFAC' : (isTaskOverdue ? '#EF4444' : '#E2E8F0')}; background:${isDone ? '#F0FDF4' : (isTaskOverdue ? '#FEF2F2' : '#FFFFFF')};">
              <label style="display:flex; align-items:center; gap:10px; cursor:pointer; flex:1;">
                <input type="checkbox" ${isDone ? 'checked' : ''} onchange="window.curriculumUI.toggleLiveCustomTask('${email}', '${cycle.cycleId}', '${task.taskId}', this.checked); window.curriculumUI.render();" style="width:18px; height:18px; accent-color:#16A34A;">
                <div>
                  <span style="font-size:11px; font-weight:900; background:${isTaskOverdue ? '#FEE2E2' : '#F3E8FF'}; color:${isTaskOverdue ? '#DC2626' : '#7E22CE'}; padding:2px 7px; border-radius:6px; text-transform:uppercase;">${isTaskOverdue ? '🔴 QUÁ HẠN • LÀM BÙ • ' : '✍️ '}${task.skill}</span>
                  <div style="font-size:14px; font-weight:800; color:${isDone ? '#166534' : (isTaskOverdue ? '#991B1B' : '#1E293B')}; ${isDone ? 'text-decoration:line-through;' : ''} margin-top:3px;">${task.label}</div>
                </div>
              </label>
              <div style="display:flex; align-items:center; gap:8px;">
                ${task.url ? `<a href="${resolveUrl(task.url)}" target="_blank" rel="noopener" style="background:#7E22CE; color:white; text-decoration:none; padding:5px 10px; border-radius:8px; font-weight:800; font-size:11.5px;">🔗 Mở link</a>` : ''}
                <span style="font-size:12px; font-weight:800; color:${isDone ? '#15803D' : (isTaskOverdue ? '#DC2626' : '#64748B')};">${isDone ? '✅ Đã xong' : (isTaskOverdue ? '🔴 Tick làm bù' : 'Tự tick khi xong')}</span>
                ${adminDeleteTaskBtn}
              </div>
            </div>
          `;
        }

        // LOẠI B: THẺ CHỜ CHƯA CHỌN BÀI (UNASSIGNED SLOT)
        if (task.taskType === 'unassigned_slot' && !task.pickedNodeId) {
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 14px; border-radius:12px; border:2px dashed ${isOverdueDay ? '#EF4444' : '#F59E0B'}; background:${isOverdueDay ? '#FEF2F2' : '#FFFBEB'};">
              <div>
                <span style="font-size:11px; font-weight:900; background:${isOverdueDay ? '#FEE2E2' : '#FEF3C7'}; color:${isOverdueDay ? '#DC2626' : '#B45309'}; padding:2px 8px; border-radius:6px; text-transform:uppercase;">${isOverdueDay ? '🔴 QUÁ HẠN • LÀM BÙ • ' : '🧩 THẺ CHỜ • '}${task.skill}</span>
                <div style="font-size:14px; font-weight:800; color:${isOverdueDay ? '#991B1B' : '#78350F'}; margin-top:4px;">${task.label}</div>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <button type="button" onclick="window.curriculumUI.smartPicker.openModal('${cycle.cycleId}', '${task.taskId}', '${task.skill}', '${task.preferredPack || ''}', '${(task.label || '').replace(/'/g, "\\'")}')" style="background:${isOverdueDay ? '#DC2626' : '#D97706'}; color:white; border:none; border-bottom:4px solid ${isOverdueDay ? '#991B1B' : '#B45309'}; padding:9px 16px; border-radius:10px; font-weight:900; font-size:13px; cursor:pointer;">
                  ${isOverdueDay ? '🔴 Chọn bài làm bù &rarr;' : '🎯 Chọn bài ngay &rarr;'}
                </button>
                ${adminDeleteTaskBtn}
              </div>
            </div>
          `;
        }

        // LOẠI A (ASSIGNED) HOẶC LOẠI B ĐÃ KHÓA MÃ (AUTO-VERIFY)
        const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
        const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
        const displayTitle = task.taskType === 'assigned' ? task.label : (task.pickedTitle || task.label);
        const comp = this.resolveCycleTaskCompletion({ id: targetId, url: targetUrl }, email, cycle, cachedAttempts);
        const isDone = !!comp.isCompleted;
        const isTaskOverdue = isOverdueDay && !isDone;
        const score = comp.latestAttempt?.score || comp.firstAttempt?.score || '';

        return `
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 14px; border-radius:12px; border:2px solid ${isDone ? '#86EFAC' : (isTaskOverdue ? '#EF4444' : '#CBD5E1')}; background:${isDone ? '#F0FDF4' : (isTaskOverdue ? '#FEF2F2' : '#FFFFFF')};">
            <div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span style="font-family:monospace; font-size:11px; font-weight:800; background:#1E293B; color:white; padding:2px 6px; border-radius:5px;">${targetId || 'TASK'}</span>
                <span style="font-size:11px; font-weight:900; background:#E0F2FE; color:#0369A1; padding:2px 7px; border-radius:6px; text-transform:uppercase;">${task.skill}</span>
                ${task.taskType === 'unassigned_slot' ? `<span style="font-size:11px; font-weight:800; background:#DCFCE7; color:#15803D; padding:2px 7px; border-radius:6px;">🔒 Đã chọn</span>` : ''}
                ${isTaskOverdue ? `<span style="font-size:11px; font-weight:900; background:#DC2626; color:white; padding:2px 7px; border-radius:6px;">🔴 QUÁ HẠN • LÀM BÙ</span>` : ''}
              </div>
              <div style="font-size:14.5px; font-weight:800; color:${isDone ? '#166534' : (isTaskOverdue ? '#991B1B' : '#1E293B')}; margin-top:4px;">
                ${isDone ? '✓ ' : ''}${displayTitle}
              </div>
              ${isDone ? `<div style="font-size:12px; font-weight:800; color:#15803D; margin-top:2px;">🎯 Điểm: <b>${score || 'Đạt'}</b> (Hoàn thành trong chu kỳ này)</div>` : ''}
              ${!isDone && comp.previousAttempt ? `<div style="font-size:11.5px; font-weight:700; color:#64748B; margin-top:3px;">📌 Trước đây từng làm: <b>${comp.previousAttempt.score || 'Đã làm'}</b> (${comp.previousAttempt.timestamp || ''}) — Lần này chưa làm lại</div>` : ''}
            </div>

            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${!isDone ? `
                <button type="button" onclick="window.curriculumUI.smartPicker.openModal('${cycle.cycleId}', '${task.taskId}', '${task.skill}', '${task.preferredPack || ''}', '${(task.label || '').replace(/'/g, "\\'")}')" style="background:#F1F5F9; color:#334155; border:1.5px solid #CBD5E1; padding:7px 11px; border-radius:9px; font-weight:800; font-size:12px; cursor:pointer;" title="Đổi sang bài khác">
                  🔄 Đổi bài
                </button>
              ` : ''}
              ${targetUrl ? `
                <a href="${resolveUrl(targetUrl)}" target="_blank" style="background:${isDone ? '#FFFFFF' : (isTaskOverdue ? '#DC2626' : '#8B1518')}; color:${isDone ? '#15803D' : '#FFFFFF'}; border:${isDone ? '2px solid #86EFAC' : 'none'}; border-bottom:4px solid ${isDone ? '#4ADE80' : (isTaskOverdue ? '#991B1B' : '#5E0C0E')}; text-decoration:none; padding:8px 15px; border-radius:10px; font-weight:900; font-size:13px;">
                  ${isDone ? '🔄 Làm lại &rarr;' : (isTaskOverdue ? '🔴 Làm bù &rarr;' : '🚀 Vào làm bài &rarr;')}
                </a>
              ` : `
                <button type="button" onclick="window.curriculumUI.smartPicker.openModal('${cycle.cycleId}', '${task.taskId}', '${task.skill}', '${task.preferredPack || ''}', '${(task.label || '').replace(/'/g, "\\'")}')" style="background:#D97706; color:white; border:none; border-bottom:4px solid #B45309; padding:9px 16px; border-radius:10px; font-weight:900; font-size:13px; cursor:pointer;">
                  🎯 Chọn bài ngay &rarr;
                </button>
              `}
              ${adminDeleteTaskBtn}
            </div>
          </div>
        `;
      }).join('');

      return `
        <div ${isLatestDay && isMainHero ? 'id="csLatestDayCard"' : ''} style="background:${isLatestDay ? '#F0F9FF' : '#FAF7F2'}; border:2px solid ${isLatestDay ? '#0284C7' : (isOverdueDay ? '#FCA5A5' : '#E8E2D8')}; border-radius:14px; padding:12px 14px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <div style="font-size:13.5px; font-weight:900; color:${isLatestDay ? '#0369A1' : '#8B1518'};">📅 ${day.dayLabel}</div>
              ${isLatestDay ? `<span style="background:#0284C7; color:white; font-size:10.5px; font-weight:900; padding:2px 8px; border-radius:999px;">📍 NGÀY MỚI NHẤT</span>` : ''}
              ${isOverdueDay ? `<span style="background:#FEE2E2; color:#DC2626; font-size:10.5px; font-weight:900; padding:2px 8px; border-radius:999px;">⏰ Đã qua ngày</span>` : ''}
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
              ${isMainHero ? `
                <button type="button" onclick="window.curriculumUI.smartPicker.addStudentCustomSlot('${email}', '${cycle.cycleId}', ${dIdx})" style="background:#DCFCE7; color:#15803D; border:1px solid #86EFAC; padding:3px 9px; border-radius:7px; font-weight:800; font-size:11.5px; cursor:pointer;">➕ Thêm bài</button>
              ` : ''}
              ${canManageDay ? `
                <button type="button" onclick="if(confirm('Ẩn/xóa ngày [${(day.dayLabel || '').replace(/'/g, "\\'")}] khỏi màn hình chính? (Bài đã làm vẫn được lưu an toàn và có thể khôi phục)')){ window.curriculumUI.deleteLiveSessionDay('${email}', '${cycle.cycleId}', ${dIdx}); window.curriculumUI.render(); }" style="background:#FEE2E2; color:#DC2626; border:1px solid #FECACA; padding:3px 9px; border-radius:7px; font-weight:800; font-size:11.5px; cursor:pointer;">🗑️ Xóa ngày</button>
              ` : ''}
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${tasksHtml || '<div style="font-size:12.5px; color:#64748B; font-weight:700;">Chưa có bài tập trong ngày này.</div>'}
          </div>
        </div>
      `;
    }).join('');

    const restoreBarHtml = (hiddenDays.length > 0 && (isAdmin || isMainHero)) ? `
      <div style="background:#F1F5F9; border:1.5px dashed #94A3B8; border-radius:12px; padding:8px 12px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <span style="font-size:12px; font-weight:800; color:#475569;">🗂️ Có ${hiddenDays.length} ngày đã ẩn/xóa (kết quả bài làm vẫn giữ nguyên):</span>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${hiddenDays.map(h => `
            <button type="button" onclick="window.curriculumUI.restoreLiveSessionDay('${email}', '${cycle.cycleId}', ${h.idx}); window.curriculumUI.render();" style="background:#FFFFFF; color:#0369A1; border:1px solid #7DD3FC; padding:3px 9px; border-radius:7px; font-weight:800; font-size:11.5px; cursor:pointer;">♻️ Khôi phục: ${h.d.dayLabel}</button>
          `).join('')}
        </div>
      </div>
    ` : '';

    const addDayBarHtml = isMainHero ? `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <button type="button" onclick="window.curriculumUI.smartPicker.promptAddStudentDay('${email}', '${cycle.cycleId}')" style="background:#E0F2FE; color:#0369A1; border:1.5px solid #7DD3FC; padding:6px 12px; border-radius:9px; font-weight:900; font-size:12px; cursor:pointer;">📅 + Thêm ngày mới</button>
        ${latestActiveDayIndex >= 0 ? `
          <button type="button" onclick="document.getElementById('csLatestDayCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' })" style="background:#EFF6FF; color:#1D4ED8; border:1px solid #BFDBFE; padding:6px 12px; border-radius:9px; font-weight:800; font-size:12px; cursor:pointer;">📍 Nhảy tới ngày mới nhất</button>
        ` : ''}
      </div>
    ` : '';

    // Tự động nhảy tới ngày mới nhất lần đầu mở trang
    if (isMainHero && latestActiveDayIndex >= 0 && !this._hasAutoScrolledLatestDay && typeof document !== 'undefined') {
      this._hasAutoScrolledLatestDay = true;
      setTimeout(() => {
        document.getElementById('csLatestDayCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
    }

    const headerBannerHtml = isMainHero ? `
      <div style="background: linear-gradient(135deg, #0369A1 0%, #0284C7 100%); border-radius: 18px; padding: 20px 24px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; box-shadow: 0 4px 0 #075985; color: white;">
        <div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="background: #FEF08A; color: #854D0E; font-size: 12px; font-weight: 900; padding: 3px 10px; border-radius: 20px;">📅 LỊCH BÀI TẬP</span>
            <span style="background: rgba(255,255,255,0.2); color: #FFFFFF; font-size: 12px; font-weight: 800; padding: 3px 10px; border-radius: 20px;">⏰ Hạn chót: ${cycle.nextSessionLabel}</span>
            ${this.renderLiveClockPillHtml()}
          </div>
          <h3 style="margin: 8px 0 0 0; font-size: 22px; font-weight: 900; color: #FFFFFF;">
            🎯 ${cycle.sessionTitle}
          </h3>
          <p style="margin: 4px 0 0 0; font-size: 13.5px; opacity: 0.95; font-weight: 700;">
            💡 Nếu hệ thống tự xếp chưa khớp lời dặn Zalo, em bấm <b>🔄 Đổi bài</b> hoặc <b>➕ Thêm bài</b> để tự chỉnh lại cho đúng nhé!
          </p>
        </div>

        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <button type="button" onclick="window.curriculumUI.liveClassHub.openSessionReceiptModal('${email}', '${cycle.cycleId}')" class="btn-3d" style="background: #FFFFFF; color: #8B1518 !important; border-bottom: 4px solid rgba(0,0,0,0.18); font-size: 13px; padding: 10px 14px; cursor: pointer;">
            🧾 Phiếu gửi Zalo
          </button>
          <button type="button" onclick="window.curriculumUI.smartPicker.toggleStudentGuide()" class="btn-3d" style="background: ${this.isGuideHidden() ? '#E0F2FE' : '#FEF9C3'}; color: #0F172A !important; border-bottom: 4px solid rgba(0,0,0,0.18); font-size: 13px; padding: 10px 14px; cursor: pointer;">
            📖 ${this.isGuideHidden() ? 'Hướng dẫn' : 'Ẩn hướng dẫn'}
          </button>
          ${showHistoryLink ? `
            <a href="${urlPrefix}curriculum-system/live-roadmap.html?studentEmail=${encodeURIComponent(email)}" class="btn-3d" style="background: #FEF3C7; color: #92400E !important; border-bottom: 4px solid #F59E0B; font-size: 13.5px; padding: 10px 16px; text-decoration: none;">
              📜 Lịch sử (${totalCycles}) &rarr;
            </a>
          ` : ''}
          <button type="button" onclick="window.curriculumUI.smartPicker.toggleZaloPasteBox()" title="Phương án dự phòng: Dán lời dặn từ Zalo" style="background: rgba(255,255,255,0.18); color: #FFFFFF; border: 1.5px solid rgba(255,255,255,0.45); border-radius: 10px; font-weight: 800; font-size: 11.5px; padding: 7px 11px; cursor: pointer;">
            📥 ${this.zaloPasteOpen ? 'Đóng dán Zalo' : 'Backup: Dán Zalo'}
          </button>
          ${isAdmin ? `
            <button type="button" onclick="if(window.curriculumUI.voiceScheduler?.startEditingCycle && document.getElementById('voiceSchedulerPreviewMount')){ window.curriculumUI.voiceScheduler.startEditingCycle('${cycle.cycleId}'); } else { window.curriculumUI.smartPicker.quickEditCycleMeta('${email}', '${cycle.cycleId}'); }" class="btn-3d" style="background: #DBEAFE; color: #1D4ED8 !important; border-bottom: 4px solid #93C5FD; padding: 10px 14px; font-size: 13px; cursor: pointer;">✏️ Sửa</button>
            <button type="button" onclick="if(confirm('Xóa hoàn toàn chu kỳ [${(cycle.sessionTitle || '').replace(/'/g, "\\'")}] này? (Thao tác sẽ được ghi vào nhật ký kiểm soát)')){ window.curriculumUI.deleteLiveSessionCycle('${email}', '${cycle.cycleId}'); window.curriculumUI.render(); }" class="btn-3d" style="background: #FEE2E2; color: #DC2626 !important; border-bottom: 4px solid #FCA5A5; padding: 10px 14px; font-size: 13px; cursor: pointer;">🗑️ Xóa</button>
          ` : ''}
        </div>
      </div>

      ${isMainHero ? this.renderStudentGuideHtml() : ''}
      ${this.zaloPasteOpen ? this.renderStudentZaloBoxHtml(true) : ''}

      <div class="cs-progress-container" style="margin-bottom: 16px;">
        <div class="cs-progress-header">
          <span>Tiến độ chu kỳ thực chiến (#${cycle.cycleNumber})</span>
          <span><b>${cycleStats.percent}%</b> (${cycleStats.done}/${cycleStats.total} bài)</span>
        </div>
        <div class="cs-progress-bar-bg">
          <div class="cs-progress-bar-fill" style="width: ${cycleStats.percent}%; background: linear-gradient(90deg, #0284C7, #38BDF8);"></div>
        </div>
      </div>
    ` : `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div>
          <span style="background:#E0F2FE; color:#0369A1; font-size:11px; font-weight:900; padding:3px 9px; border-radius:999px;">📅 LỊCH BÀI TẬP</span>
          <h3 style="margin:5px 0 0 0; font-size:18px; font-weight:900; color:#0F172A;">🎯 ${cycle.sessionTitle}</h3>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="background:#FEF3C7; color:#92400E; font-size:12px; font-weight:900; padding:5px 12px; border-radius:10px;">⏰ Hạn chót: ${cycle.nextSessionLabel}</span>
          <button type="button" onclick="window.curriculumUI.liveClassHub.openSessionReceiptModal('${email}', '${cycle.cycleId}')" style="background:#FFF1F2; color:#8B1518; border:1px solid #FECDD3; padding:5px 10px; border-radius:9px; font-weight:900; font-size:12px; cursor:pointer;">🧾 Phiếu Zalo</button>
          ${showHistoryLink ? `
            <a href="${urlPrefix}curriculum-system/live-roadmap.html?studentEmail=${encodeURIComponent(email)}" style="background:#FEF9C3; color:#854D0E; border:1.5px solid #FDE047; padding:5px 11px; border-radius:10px; font-weight:900; font-size:12px; text-decoration:none;">
              📜 Toàn bộ lịch sử (${totalCycles}) &rarr;
            </a>
          ` : ''}
          ${isAdmin ? `
            <button type="button" onclick="window.curriculumUI.smartPicker.quickEditCycleMeta('${email}', '${cycle.cycleId}')" style="background:#DBEAFE; color:#1D4ED8; border:1px solid #93C5FD; padding:5px 10px; border-radius:9px; font-weight:800; font-size:12px; cursor:pointer;">✏️ Sửa tên/hạn</button>
            <button type="button" onclick="if(confirm('Xóa hoàn toàn chu kỳ [${(cycle.sessionTitle || '').replace(/'/g, "\\'")}] này?')){ window.curriculumUI.deleteLiveSessionCycle('${email}', '${cycle.cycleId}'); window.curriculumUI.render(); }" style="background:#FEE2E2; color:#DC2626; border:1px solid #FECACA; padding:5px 10px; border-radius:9px; font-weight:800; font-size:12px; cursor:pointer;">🗑️ Xóa chu kỳ</button>
          ` : ''}
        </div>
      </div>
    `;

    return `
      <div style="${isMainHero ? 'background:#FFFFFF; border:2.5px solid #BAE6FD; border-bottom:5px solid #7DD3FC; border-radius:22px; padding:20px 22px; margin-bottom:24px;' : 'background:#FFFFFF; border:2.5px solid #0284C7; border-bottom:5px solid #0369A1; border-radius:20px; padding:18px 20px; margin-bottom:22px;'}">
        ${headerBannerHtml}

        ${cycle.in_class_completed?.length > 0 ? `
          <div style="background:#F0FDF4; border:1.5px solid #BBF7D0; border-radius:10px; padding:10px 14px; margin-bottom:14px; font-size:13px; color:#166534; font-weight:700;">
            ✅ <b>Đã xong trên lớp:</b> ${cycle.in_class_completed.join(' • ')}
          </div>
        ` : ''}

        <div class="cs-task-list" style="display:flex; flex-direction:column; gap:12px;">
          ${isMainHero ? this.renderUnfinishedSummaryHtml(cycle, email, urlPrefix) : ''}
          ${addDayBarHtml}
          ${restoreBarHtml}
          ${daysHtml || '<div style="font-size:13.5px; color:#64748B; font-weight:700;">Chưa có bài tập nào đang hiển thị trong chu kỳ này.</div>'}
          ${this.renderActualDailyVaultHtml(cycle, email, urlPrefix)}
        </div>
      </div>
    `;
  }

  renderStudentCycleSection(email, roadmapData, urlPrefix = '') {
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmapData, email);
    const hubHtml = this.context.liveClassHub
      ? this.context.liveClassHub.renderHubSection(email, normalized)
      : '';
    const cycle = LiveSessionStore.getLatestLiveCycle(normalized);
    if (!cycle) {
      return `
        ${hubHtml}
        <div style="background:#FFFFFF; border:2.5px solid #BAE6FD; border-bottom:5px solid #7DD3FC; border-radius:22px; padding:20px 22px; margin-bottom:24px;">
          <div style="background: linear-gradient(135deg, #0369A1 0%, #0284C7 100%); border-radius: 18px; padding: 18px 22px; margin-bottom: 16px; box-shadow: 0 4px 0 #075985; color: white;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px;">
              <div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <span style="background: #FEF08A; color: #854D0E; font-size: 11.5px; font-weight: 900; padding: 3px 10px; border-radius: 20px;">LỘ TRÌNH THỰC CHIẾN THEO BUỔI</span>
                  ${this.renderLiveClockPillHtml()}
                </div>
                <h3 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 900; color: #FFFFFF;">🎯 Chưa có buổi học nào được chốt</h3>
                <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.95; font-weight: 700;">Em bấm <b>🟢 Bắt đầu buổi học</b> ở khung trên khi vào lớp, hoặc dùng nút phụ bên dưới để dán lời dặn Zalo dự phòng.</p>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <button type="button" onclick="window.curriculumUI.smartPicker.toggleStudentGuide()" class="btn-3d" style="background: ${this.isGuideHidden() ? '#E0F2FE' : '#FEF9C3'}; color: #0F172A !important; border-bottom: 4px solid rgba(0,0,0,0.18); font-size: 13px; padding: 8px 14px; cursor: pointer;">
                  📖 ${this.isGuideHidden() ? 'Hướng dẫn' : 'Ẩn hướng dẫn'}
                </button>
                <button type="button" onclick="window.curriculumUI.smartPicker.toggleZaloPasteBox()" style="background: rgba(255,255,255,0.18); color: #FFFFFF; border: 1.5px solid rgba(255,255,255,0.45); border-radius: 10px; font-weight: 800; font-size: 12px; padding: 7px 11px; cursor: pointer;">
                  📥 ${this.zaloPasteOpen ? 'Đóng dán Zalo' : 'Backup: Dán Zalo'}
                </button>
              </div>
            </div>
          </div>
          ${this.renderStudentGuideHtml()}
          ${this.zaloPasteOpen ? this.renderStudentZaloBoxHtml(false) : ''}
        </div>
      `;
    }
    this.autoFillCycleSlotsIfNeeded(email, cycle);
    return `
      ${hubHtml}
      ${this.renderSingleCycleCard(email, cycle, urlPrefix, {
        showHistoryLink: true,
        isMainHero: true,
        totalCycles: normalized.live_session_log.length
      })}
    `;
  }

  renderAllLiveCyclesPage(email, roadmapData, urlPrefix = '../') {
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmapData, email);
    const log = normalized.live_session_log || [];
    if (log.length === 0) {
      return `
        <div style="text-align:center; padding:50px 20px; background:#FFFFFF; border-radius:20px; border:2.5px dashed #CBD5E1;">
          <div style="font-size:40px; margin-bottom:10px;">🌱</div>
          <h3 style="margin:0 0 6px 0; color:#0F172A; font-size:19px;">Lộ Trình Thực Chiến Đang Trống (Blank Canvas)</h3>
          <p style="color:#64748B; font-size:13.5px; font-weight:700;">Mỗi lần Giáo viên giao bài cuốn chiếu sau buổi học, toàn bộ lịch sử bài tập và điểm số sẽ được tích lũy tại đây.</p>
        </div>
      `;
    }

    return [...log].reverse().map(cycle =>
      this.renderSingleCycleCard(email, cycle, urlPrefix, { showHistoryLink: false, totalCycles: log.length })
    ).join('');
  }
}
