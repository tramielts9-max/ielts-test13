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

export const SMART_PICKER_PACKS = [
  { id: 'vocab_300', label: '📘 Bộ 300 từ', skill: 'vocab' },
  { id: 'vocab_540', label: '📗 Bộ 540 từ', skill: 'vocab' },
  { id: 'vocab_3000', label: '📙 Bộ 3000 từ', skill: 'vocab' },
  { id: 'reading_st100', label: '📖 Bộ st-100..320', skill: 'reading' },
  { id: 'reading_cam', label: '🎯 Reading Cambridge', skill: 'reading' },
  { id: 'listening_all', label: '🎧 Listening', skill: 'listening' },
  { id: 'grammar_all', label: '📐 Ngữ pháp', skill: 'grammar' }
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
    this.isZaloParsing = false;
    this.injectModalToDOM();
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
        n.domain === 'READING' && !String(n.id).startsWith('S3_SKILL_') && !String(n.id).startsWith('S3_READ_COLL_')
      ));
    }

    if (packId === 'listening_all') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n => n.domain === 'LISTENING'));
    }

    if (packId === 'grammar_all') {
      return dedupe(MASTER_CURRICULUM_SYSTEM.filter(n => n.domain === 'GRAMMAR'));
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
    return 'vocab_300';
  }

  // =========================================================================
  // 3. MỞ MODAL & ĐIỀU PHỐI RENDER 2 TẦNG
  // =========================================================================
  openModal(cycleId, taskId, skill = 'vocab', preferredPack = '', slotLabel = '') {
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
    if (!found || found.isDone || found.isInCycle) return;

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
      if (picks.length > 0) {
        picksMount.innerHTML = `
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
        picksMount.innerHTML = `<div style="font-size:12.5px; font-weight:800; color:#15803D; background:#DCFCE7; padding:8px 12px; border-radius:10px;">🎉 Bạn đã hoàn thành hết toàn bộ bài trong bộ này!</div>`;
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
      if (it.isDone || it.isInCycle) {
        return `
          <button type="button" disabled style="opacity:0.55; background:#F1F5F9; border:1.5px solid #CBD5E1; border-radius:12px; padding:10px 12px; text-align:left; cursor:not-allowed;">
            <div style="font-size:11px; font-weight:800; color:${it.isDone ? '#15803D' : '#D97706'};">${it.isDone ? '✓ Đã làm' : '📌 Đã có trong lịch'} • ${n.id}</div>
            <div style="font-size:13px; font-weight:700; color:#475569; margin-top:2px;">${n.title}</div>
          </button>
        `;
      }
      return `
        <button type="button" onclick="window.curriculumUI.smartPicker.pickNodeAndLock('${n.id}')" style="background:#FFFFFF; border:2px solid #E2E8F0; border-bottom:4px solid #CBD5E1; border-radius:12px; padding:10px 12px; text-align:left; cursor:pointer;">
          <div style="font-size:11px; font-weight:800; color:#8B1518;">${n.id}</div>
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

      this.zaloDraftCycle = {
        ...parsed,
        voiceTranscript: text
      };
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
    this.context.appendLiveSessionCycle(email, this.zaloDraftCycle);
    this.zaloDraftCycle = null;
    this.zaloTranscript = '';
    this.zaloPasteOpen = false;
    showToast('✅ Đã tạo chu kỳ bài tập mới từ Zalo! Hãy bấm "🎯 Chọn bài ngay" ở các thẻ chờ nhé!');
    this.context.render();
  }

  discardStudentZaloDraft() {
    this.zaloDraftCycle = null;
    const mount = document.getElementById('studentZaloPreviewMount');
    if (mount) mount.innerHTML = '';
  }

  renderStudentZaloPreviewHtml() {
    const d = this.zaloDraftCycle;
    if (!d) return '';
    const days = Array.isArray(d.homework_schedule) ? d.homework_schedule : [];

    return `
      <div style="margin-top:12px; background:#FFFFFF; border:2px solid #38BDF8; border-radius:14px; padding:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div>
            <b style="color:#0369A1; font-size:14px;">📝 XEM TRƯỚC LỊCH HỌC SẼ TẠO</b>
            <div style="font-size:12.5px; color:#334155; font-weight:700; margin-top:2px;">
              ${d.sessionTitle || 'Chu kỳ mới'} • Hạn: <b>${d.nextSessionLabel || 'Buổi học kế tiếp'}</b>
            </div>
          </div>
          <button type="button" onclick="window.curriculumUI.smartPicker.discardStudentZaloDraft()" style="background:#FEF2F2; color:#DC2626; border:1px solid #FECACA; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">✕ Hủy nháp</button>
        </div>

        <div style="display:flex; flex-direction:column; gap:8px;">
          ${days.map(day => `
            <div style="background:#F8FAFC; border:1.5px solid #E2E8F0; border-radius:10px; padding:10px;">
              <div style="font-size:13px; font-weight:900; color:#8B1518; margin-bottom:6px;">📅 ${day.dayLabel}</div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                ${(day.tasks || []).map(t => {
                  const typeBadge = t.taskType === 'unassigned_slot'
                    ? '<span style="background:#FEF3C7; color:#B45309; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">🧩 Thẻ chờ tự chọn</span>'
                    : t.taskType === 'range_group'
                      ? `<span style="background:#DBEAFE; color:#1D4ED8; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">📦 Chuỗi (${(t.items || []).length} bài)</span>`
                      : t.taskType === 'assigned'
                        ? '<span style="background:#DCFCE7; color:#15803D; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">🎯 Bài chỉ định</span>'
                        : '<span style="background:#F3E8FF; color:#7E22CE; padding:2px 6px; border-radius:5px; font-size:11px; font-weight:900;">✍️ Bài ngoài web</span>';
                  return `
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; background:#FFFFFF; padding:6px 10px; border-radius:8px; border:1px solid #E2E8F0; font-size:12.5px; font-weight:700;">
                      ${typeBadge}
                      <span style="text-transform:uppercase; font-size:11px; font-weight:900; color:#0369A1;">${t.skill || 'vocab'}</span>
                      <span style="color:#1E293B;">${t.label || ''}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>

        <button type="button" onclick="window.curriculumUI.smartPicker.confirmStudentZaloCycle()" style="margin-top:12px; width:100%; background:#16A34A; color:white; border:none; border-bottom:4px solid #15803D; padding:11px; border-radius:12px; font-weight:900; font-size:14px; cursor:pointer;">
          🚀 Xác Nhận Tạo Lịch & Gắn Bài Ngay
        </button>
      </div>
    `;
  }

  renderStudentZaloBoxHtml(hasCycle = true) {
    return `
      <div style="background:#F0F9FF; border:2px solid #7DD3FC; border-radius:16px; padding:14px 16px; margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div>
            <b style="font-size:14.5px; color:#0369A1;">📥 NHẬN BÀI TẬP TỪ LỜI DẶN ZALO CỦA THẦY/CÔ</b>
            <div style="font-size:12px; color:#475569; font-weight:700;">Copy tin nhắn Thầy/Cô dặn trên Zalo rồi dán vào đây, hệ thống sẽ tự tạo các thẻ chờ để bạn tự gắn bài và làm.</div>
          </div>
          ${hasCycle ? `
            <button type="button" onclick="window.curriculumUI.smartPicker.toggleZaloPasteBox()" style="background:#FFFFFF; color:#64748B; border:1.5px solid #CBD5E1; padding:5px 10px; border-radius:8px; font-weight:800; font-size:12px; cursor:pointer;">✕ Đóng</button>
          ` : ''}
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
  computeCycleStats(cycle, email) {
    let total = 0;
    let done = 0;
    (cycle?.homework_schedule || []).forEach(day => {
      (day.tasks || []).forEach(task => {
        total++;
        if (task.taskType === 'range_group' && Array.isArray(task.items)) {
          let subDone = 0;
          task.items.forEach(sub => {
            const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo({ id: sub.nodeId, url: sub.url }, email);
            if (comp?.isCompleted) subDone++;
          });
          if (task.items.length > 0 && subDone === task.items.length) done++;
        } else if (task.taskType === 'custom_task') {
          if (task.completed) done++;
        } else {
          const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
          const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
          if (targetId || targetUrl) {
            const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo({ id: targetId, url: targetUrl }, email);
            if (comp?.isCompleted) done++;
          }
        }
      });
    });
    const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    return { total, done, percent };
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

    // 1. Khớp chính xác Cam X Test Y Passage/Part Z (VD: "Cam 20 Test 3 Passage 1")
    const camMatch = raw.match(/cam\s*(\d+).*?test\s*(\d+)(?:.*?(?:passage|part|p)\s*(\d+))?/i)
      || raw.match(/cam(\d+)_t(\d+)_p(\d+)/i);
    if (camMatch) {
      const cam = camMatch[1];
      const test = camMatch[2];
      const part = camMatch[3] || '1';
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

    const daysHtml = (cycle.homework_schedule || []).map((day, dIdx) => {
      const tasksHtml = (day.tasks || []).map((task) => {
        const canDeleteTask = isAdmin || isMainHero;
        const adminDeleteTaskBtn = canDeleteTask ? `
          <button type="button" onclick="if(confirm('Xóa bài này khỏi ngày học?')){ window.curriculumUI.deleteLiveSessionTask('${email}', '${cycle.cycleId}', ${dIdx}, '${task.taskId}'); window.curriculumUI.render(); }" title="Xóa bài này" style="background:#FEE2E2; color:#DC2626; border:none; border-radius:6px; padding:4px 8px; font-weight:900; font-size:12px; cursor:pointer;">✕</button>
        ` : '';

        // LOẠI D: CHUỖI BÀI TỰ BUNG THEO KHOẢNG (RANGE GROUP - VD: TỪ QUÁ KHỨ ĐƠN TỚI HẾT)
        if (task.taskType === 'range_group' && Array.isArray(task.items)) {
          let doneSub = 0;
          const subRows = task.items.map(sub => {
            const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo({ id: sub.nodeId, url: sub.url }, email) || { isCompleted: false };
            if (comp.isCompleted) doneSub++;
            const scoreStr = comp.latestAttempt?.score || comp.firstAttempt?.score || '';
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px 10px; border-radius:9px; border:1px solid ${comp.isCompleted ? '#86EFAC' : '#E2E8F0'}; background:${comp.isCompleted ? '#F0FDF4' : '#FFFFFF'};">
                <div>
                  <span style="font-family:monospace; font-size:10.5px; font-weight:800; background:#1E293B; color:white; padding:1px 5px; border-radius:4px;">${sub.nodeId}</span>
                  <span style="font-size:11px; font-weight:800; color:${sub.type === 'THEORY' ? '#1D4ED8' : '#0F766E'}; margin-left:4px;">${sub.type === 'THEORY' ? '📘 Lý thuyết' : '✏️ Bài tập'}</span>
                  <div style="font-size:13px; font-weight:700; color:${comp.isCompleted ? '#166534' : '#1E293B'}; margin-top:2px;">
                    ${comp.isCompleted ? '✓ ' : ''}${sub.title}${scoreStr ? ` <b style="color:#15803D;">(${scoreStr})</b>` : ''}
                  </div>
                </div>
                <a href="${resolveUrl(sub.url)}" target="_blank" style="background:${comp.isCompleted ? '#FFFFFF' : '#8B1518'}; color:${comp.isCompleted ? '#15803D' : '#FFFFFF'}; border:${comp.isCompleted ? '1.5px solid #86EFAC' : 'none'}; text-decoration:none; padding:6px 12px; border-radius:8px; font-weight:800; font-size:12px;">
                  ${comp.isCompleted ? '🔄 Làm lại' : '🚀 Làm bài'}
                </a>
              </div>
            `;
          }).join('');

          const pct = task.items.length > 0 ? Math.round((doneSub / task.items.length) * 100) : 0;
          return `
            <details style="background:#F8FAFC; border:2px solid #93C5FD; border-radius:12px; padding:10px 14px;" ${doneSub < task.items.length ? 'open' : ''}>
              <summary style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; list-style:none;">
                <div>
                  <span style="font-size:11px; font-weight:900; background:#DBEAFE; color:#1D4ED8; padding:2px 8px; border-radius:6px; text-transform:uppercase;">📦 CHUỖI TỰ ĐỘNG • ${task.skill}</span>
                  <div style="font-size:14.5px; font-weight:900; color:#1E293B; margin-top:4px;">${task.label}</div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="font-size:12px; font-weight:900; background:${pct === 100 ? '#DCFCE7' : '#E0F2FE'}; color:${pct === 100 ? '#15803D' : '#0369A1'}; padding:4px 10px; border-radius:8px;">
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
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:10px 14px; border-radius:12px; border:2px solid ${isDone ? '#86EFAC' : '#E2E8F0'}; background:${isDone ? '#F0FDF4' : '#FFFFFF'};">
              <label style="display:flex; align-items:center; gap:10px; cursor:pointer; flex:1;">
                <input type="checkbox" ${isDone ? 'checked' : ''} onchange="window.curriculumUI.toggleLiveCustomTask('${email}', '${cycle.cycleId}', '${task.taskId}', this.checked); window.curriculumUI.render();" style="width:18px; height:18px; accent-color:#16A34A;">
                <div>
                  <span style="font-size:11px; font-weight:900; background:#F3E8FF; color:#7E22CE; padding:2px 7px; border-radius:6px; text-transform:uppercase;">✍️ ${task.skill}</span>
                  <div style="font-size:14px; font-weight:800; color:${isDone ? '#166534' : '#1E293B'}; ${isDone ? 'text-decoration:line-through;' : ''} margin-top:3px;">${task.label}</div>
                </div>
              </label>
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-size:12px; font-weight:800; color:${isDone ? '#15803D' : '#64748B'};">${isDone ? '✅ Đã xong' : 'Tự tick khi xong'}</span>
                ${adminDeleteTaskBtn}
              </div>
            </div>
          `;
        }

        // LOẠI B: THẺ CHỜ CHƯA CHỌN BÀI (UNASSIGNED SLOT)
        if (task.taskType === 'unassigned_slot' && !task.pickedNodeId) {
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 14px; border-radius:12px; border:2px dashed #F59E0B; background:#FFFBEB;">
              <div>
                <span style="font-size:11px; font-weight:900; background:#FEF3C7; color:#B45309; padding:2px 8px; border-radius:6px; text-transform:uppercase;">🧩 THẺ CHỜ • ${task.skill}</span>
                <div style="font-size:14px; font-weight:800; color:#78350F; margin-top:4px;">${task.label}</div>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <button type="button" onclick="window.curriculumUI.smartPicker.openModal('${cycle.cycleId}', '${task.taskId}', '${task.skill}', '${task.preferredPack || ''}', '${(task.label || '').replace(/'/g, "\\'")}')" style="background:#D97706; color:white; border:none; border-bottom:4px solid #B45309; padding:9px 16px; border-radius:10px; font-weight:900; font-size:13px; cursor:pointer;">
                  🎯 Chọn bài ngay &rarr;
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
        const comp = this.context.roadmapRenderer?.resolveNodeCompletionInfo({ id: targetId, url: targetUrl }, email) || { isCompleted: false };
        const isDone = !!comp.isCompleted;
        const score = comp.latestAttempt?.score || comp.firstAttempt?.score || '';

        return `
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 14px; border-radius:12px; border:2px solid ${isDone ? '#86EFAC' : '#CBD5E1'}; background:${isDone ? '#F0FDF4' : '#FFFFFF'};">
            <div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span style="font-family:monospace; font-size:11px; font-weight:800; background:#1E293B; color:white; padding:2px 6px; border-radius:5px;">${targetId || 'TASK'}</span>
                <span style="font-size:11px; font-weight:900; background:#E0F2FE; color:#0369A1; padding:2px 7px; border-radius:6px; text-transform:uppercase;">${task.skill}</span>
                ${task.taskType === 'unassigned_slot' ? `<span style="font-size:11px; font-weight:800; background:#DCFCE7; color:#15803D; padding:2px 7px; border-radius:6px;">🔒 Đã chọn</span>` : ''}
              </div>
              <div style="font-size:14.5px; font-weight:800; color:${isDone ? '#166534' : '#1E293B'}; margin-top:4px;">
                ${isDone ? '✓ ' : ''}${displayTitle}
              </div>
              ${isDone ? `<div style="font-size:12px; font-weight:800; color:#15803D; margin-top:2px;">🎯 Điểm: <b>${score || 'Đạt'}</b> (Tự động xác nhận)</div>` : ''}
            </div>

            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${!isDone ? `
                <button type="button" onclick="window.curriculumUI.smartPicker.openModal('${cycle.cycleId}', '${task.taskId}', '${task.skill}', '${task.preferredPack || ''}', '${(task.label || '').replace(/'/g, "\\'")}')" style="background:#F1F5F9; color:#334155; border:1.5px solid #CBD5E1; padding:7px 11px; border-radius:9px; font-weight:800; font-size:12px; cursor:pointer;" title="Đổi sang bài khác">
                  🔄 Đổi bài
                </button>
              ` : ''}
              ${targetUrl ? `
                <a href="${resolveUrl(targetUrl)}" target="_blank" style="background:${isDone ? '#FFFFFF' : '#8B1518'}; color:${isDone ? '#15803D' : '#FFFFFF'}; border:${isDone ? '2px solid #86EFAC' : 'none'}; border-bottom:4px solid ${isDone ? '#4ADE80' : '#5E0C0E'}; text-decoration:none; padding:8px 15px; border-radius:10px; font-weight:900; font-size:13px;">
                  ${isDone ? '🔄 Làm lại &rarr;' : '🚀 Vào làm bài &rarr;'}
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
        <div style="background:#FAF7F2; border:2px solid #E8E2D8; border-radius:14px; padding:12px 14px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px; flex-wrap:wrap;">
            <div style="font-size:13.5px; font-weight:900; color:#8B1518;">📅 ${day.dayLabel}</div>
            <div style="display:flex; gap:6px; align-items:center;">
              ${isMainHero ? `
                <button type="button" onclick="window.curriculumUI.smartPicker.addStudentCustomSlot('${email}', '${cycle.cycleId}', ${dIdx})" style="background:#DCFCE7; color:#15803D; border:1px solid #86EFAC; padding:3px 9px; border-radius:7px; font-weight:800; font-size:11.5px; cursor:pointer;">➕ Thêm bài</button>
              ` : ''}
              ${isAdmin ? `
                <button type="button" onclick="if(confirm('Xóa nguyên ngày [${(day.dayLabel || '').replace(/'/g, "\\'")}]?')){ window.curriculumUI.deleteLiveSessionDay('${email}', '${cycle.cycleId}', ${dIdx}); window.curriculumUI.render(); }" style="background:#FEE2E2; color:#DC2626; border:1px solid #FECACA; padding:3px 9px; border-radius:7px; font-weight:800; font-size:11.5px; cursor:pointer;">🗑️ Xóa ngày</button>
              ` : ''}
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${tasksHtml}
          </div>
        </div>
      `;
    }).join('');

    const headerBannerHtml = isMainHero ? `
      <div style="background: linear-gradient(135deg, #0369A1 0%, #0284C7 100%); border-radius: 18px; padding: 20px 24px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; box-shadow: 0 4px 0 #075985; color: white;">
        <div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="background: #FEF08A; color: #854D0E; font-size: 12px; font-weight: 900; padding: 3px 10px; border-radius: 20px;">📅 LỊCH BÀI TẬP</span>
            <span style="background: rgba(255,255,255,0.2); color: #FFFFFF; font-size: 12px; font-weight: 800; padding: 3px 10px; border-radius: 20px;">⏰ Hạn chót: ${cycle.nextSessionLabel}</span>
          </div>
          <h3 style="margin: 8px 0 0 0; font-size: 22px; font-weight: 900; color: #FFFFFF;">
            🎯 ${cycle.sessionTitle}
          </h3>
          <p style="margin: 4px 0 0 0; font-size: 13.5px; opacity: 0.95; font-weight: 700;">
            Lộ trình bài tập thực chiến theo từng buổi học — Tự chọn bài vào thẻ chờ và hoàn thành trước hạn!
          </p>
        </div>

        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
          <button type="button" onclick="window.curriculumUI.smartPicker.toggleZaloPasteBox()" class="btn-3d" style="background: #FFFFFF; color: #0369A1 !important; border-bottom: 4px solid rgba(0,0,0,0.18); font-size: 13.5px; padding: 10px 16px; cursor: pointer;">
            📥 ${this.zaloPasteOpen ? 'Đóng ô dán Zalo' : 'Dán lời dặn Zalo'}
          </button>
          ${showHistoryLink ? `
            <a href="${urlPrefix}curriculum-system/live-roadmap.html?studentEmail=${encodeURIComponent(email)}" class="btn-3d" style="background: #FEF3C7; color: #92400E !important; border-bottom: 4px solid #F59E0B; font-size: 13.5px; padding: 10px 16px; text-decoration: none;">
              📜 Lịch sử (${totalCycles}) &rarr;
            </a>
          ` : ''}
          ${isAdmin ? `
            <button type="button" onclick="if(window.curriculumUI.voiceScheduler?.startEditingCycle && document.getElementById('voiceSchedulerPreviewMount')){ window.curriculumUI.voiceScheduler.startEditingCycle('${cycle.cycleId}'); } else { window.curriculumUI.smartPicker.quickEditCycleMeta('${email}', '${cycle.cycleId}'); }" class="btn-3d" style="background: #DBEAFE; color: #1D4ED8 !important; border-bottom: 4px solid #93C5FD; padding: 10px 14px; font-size: 13px; cursor: pointer;">✏️ Sửa</button>
            <button type="button" onclick="if(confirm('Xóa hoàn toàn chu kỳ [${(cycle.sessionTitle || '').replace(/'/g, "\\'")}] này?')){ window.curriculumUI.deleteLiveSessionCycle('${email}', '${cycle.cycleId}'); window.curriculumUI.render(); }" class="btn-3d" style="background: #FEE2E2; color: #DC2626 !important; border-bottom: 4px solid #FCA5A5; padding: 10px 14px; font-size: 13px; cursor: pointer;">🗑️ Xóa</button>
          ` : ''}
        </div>
      </div>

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
          ${daysHtml || '<div style="font-size:13.5px; color:#64748B; font-weight:700;">Chưa có bài tập nào trong chu kỳ này.</div>'}
        </div>
      </div>
    `;
  }

  renderStudentCycleSection(email, roadmapData, urlPrefix = '') {
    const normalized = LiveSessionStore.normalizeStudentRoadmap(roadmapData, email);
    const cycle = LiveSessionStore.getLatestLiveCycle(normalized);
    if (!cycle) {
      return `
        <div style="background:#FFFFFF; border:2.5px solid #BAE6FD; border-bottom:5px solid #7DD3FC; border-radius:22px; padding:20px 22px; margin-bottom:24px;">
          <div style="background: linear-gradient(135deg, #0369A1 0%, #0284C7 100%); border-radius: 18px; padding: 18px 22px; margin-bottom: 16px; box-shadow: 0 4px 0 #075985; color: white;">
            <span style="background: #FEF08A; color: #854D0E; font-size: 11.5px; font-weight: 900; padding: 3px 10px; border-radius: 20px;">LỘ TRÌNH THỰC CHIẾN THEO BUỔI</span>
            <h3 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 900; color: #FFFFFF;">🎯 Chưa có chu kỳ bài tập mới</h3>
            <p style="margin: 4px 0 0 0; font-size: 13px; opacity: 0.95; font-weight: 700;">Dán lời dặn của Thầy/Cô từ Zalo vào ô bên dưới để hệ thống tự tạo các thẻ bài tập cho bạn!</p>
          </div>
          ${this.renderStudentZaloBoxHtml(false)}
        </div>
      `;
    }
    this.autoFillCycleSlotsIfNeeded(email, cycle);
    return this.renderSingleCycleCard(email, cycle, urlPrefix, {
      showHistoryLink: true,
      isMainHero: true,
      totalCycles: normalized.live_session_log.length
    });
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
