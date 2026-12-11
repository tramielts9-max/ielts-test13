/**
 * curriculum-system/ui-system.js
 * CỔNG ĐIỀU PHỐI GIAO DIỆN LỘ TRÌNH & QUẢN TRỊ MASTER (GATEWAY / FACADE)
 * BẢN FULL ĐẦY ĐỦ 100% - BẢO TOÀN NGUYÊN VẸN MỌI HỢP ĐỒNG API VÀ WINDOW GLOBALS
 * - Tích hợp 4 module con: Admin Gate, Schedule Tuition, Calendar History, Roadmap Render
 * - Đảm bảo backward compatibility 100% với roadmap.html, index.html và script gọi ngoài
 * - BẢO VỆ DỮ LIỆU ĐỘT PHÁ: HỘP CÁT SANDBOX (DRAFT VS ACTIVE) CHỐNG BẤM NHẦM MẤT BÀI
 * - TỰ ĐỘNG HÓA 1-CLICK: TỰ RÚT DATA DIAGNOSTIC SANG LỘ TRÌNH QUA AI GEMINI
 * - HỖ TRỢ XUẤT FILE IN / PDF LỘ TRÌNH A4 CHUYÊN NGHIỆP
 */

import { curriculumEngineSystem } from './engine-system.js';
import { MASTER_CURRICULUM_SYSTEM } from './manifest-system.js';
import { CONFIG } from '../js/config.js';
import { LiveSessionStore } from './engine-core/live-session-store.js';
import { FirebaseSync } from '../js/firebase-sync.js';

// NẠP 4 MODULE CON CHUYÊN TRÁCH
import { UIAdminGateManager } from './ui-modules/ui-admin-gate.js';
import { UIScheduleTuitionManager } from './ui-modules/ui-schedule-tuition.js';
import { UICalendarHistoryManager } from './ui-modules/ui-calendar-history.js';
import { UIRoadmapRenderer } from './ui-modules/ui-roadmap-render.js';
import { UIVoiceScheduler } from './ui-modules/ui-voice-scheduler.js';
import { UISmartPicker } from './ui-modules/ui-smart-picker.js';
import { UILiveClassHub } from './ui-modules/ui-live-class-hub.js';

const CLOUD_SCRIPT_URL = CONFIG.DRIVE_STORAGE_URL;

class CurriculumUISystem {
  constructor() {
    // Khởi tạo các nút bài học vào động cơ lõi
    if (curriculumEngineSystem?.setNodes) {
      curriculumEngineSystem.setNodes(MASTER_CURRICULUM_SYSTEM);
    }

    // Biến trạng thái điều phối trung tâm
    this.targetStudentEmail = '';
    this.suppressCloudFetchForEmail = '';
    this.isForceEditing = false;
    this._unsubRoadmap = null;
    this._unsubAttempts = null;
    this._unsubLocalTab = null;
    this._subscribedEmail = '';

    // Khởi tạo Sub-Managers chuyên biệt
    this.adminGateMgr = new UIAdminGateManager(this);
    this.scheduleTuitionMgr = new UIScheduleTuitionManager(this);
    this.calendarHistoryMgr = new UICalendarHistoryManager(this);
    this.roadmapRenderer = new UIRoadmapRenderer(this);
    this.voiceScheduler = new UIVoiceScheduler(this);
    this.smartPicker = new UISmartPicker(this);
    this.liveClassHub = new UILiveClassHub(this);

    // Khôi phục học sinh đang được Admin chọn (nếu có) để không mất khi chuyển trang/F5
    try {
      if (this.adminGateMgr.checkIsAdmin() && !this.adminGateMgr.isImpersonating()) {
        const savedTarget = sessionStorage.getItem('ielts_admin_target_email') || '';
        if (savedTarget) this.targetStudentEmail = savedTarget.toLowerCase().trim();
      }
    } catch (e) {}
  }

  // =========================================================================
  // 1. QUẢN LÝ BỘ NHỚ LỘ TRÌNH LOCAL & CLOUD STORAGE (CÓ HỘP CÁT DRAFT SANDBOX)
  // =========================================================================
  getStorageKey(email) {
    const clean = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    return `ielts_roadmap_data_${clean}`;
  }

  // Key dành riêng cho Bản Nháp Sandbox (Chống ghi đè mất lộ trình chính)
  getDraftStorageKey(email) {
    const clean = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    return `ielts_roadmap_draft_${clean}`;
  }

  // Lấy Lộ Trình Đang Chạy Chính Thức (Active Roadmap - tự chuẩn hóa 2 lớp song song)
  getSavedRoadmap(email) {
    try {
      const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
      const raw = localStorage.getItem(this.getStorageKey(target));
      if (!raw) return null;
      return LiveSessionStore.normalizeStudentRoadmap(JSON.parse(raw), target);
    } catch (e) {
      return null;
    }
  }

  // Lưu chu kỳ giao bài mới vào live_session_log (không đụng master_sale_plan)
  appendLiveSessionCycle(email, cycleInput) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    const { roadmap, cycle } = LiveSessionStore.appendLiveCycle(current, cycleInput, target);
    this.saveRoadmap(target, roadmap);
    return cycle;
  }

  // Khóa mã bài khi học sinh chọn từ Smart Picker
  lockLiveSlotSelection(email, cycleId, taskId, pickedNode) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const res = LiveSessionStore.lockSlotSelection(current, cycleId, taskId, pickedNode);
    if (res.updated) {
      this.saveRoadmap(target, res.roadmap);
    }
    return res.updated;
  }

  // Đánh dấu hoàn thành cho bài tập ngoài (custom_task)
  toggleLiveCustomTask(email, cycleId, taskId, completed, studentNote = '') {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const res = LiveSessionStore.updateCustomTaskStatus(current, cycleId, taskId, completed, studentNote);
    if (res.updated) {
      this.saveRoadmap(target, res.roadmap);
    }
    return res.updated;
  }

  updateLiveSessionCycle(email, cycleId, cycleInput) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return null;
    const res = LiveSessionStore.updateLiveCycle(current, cycleId, cycleInput, target);
    if (res.updated) {
      this.saveRoadmap(target, res.roadmap);
      return res.cycle;
    }
    return null;
  }

  deleteLiveSessionCycle(email, cycleId) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const actorEmail = (localStorage.getItem('ielts_student_email') || target).toLowerCase().trim();
    const isAdmin = !!(this.isRealAdmin?.() || this.checkIsAdmin?.());
    const res = LiveSessionStore.deleteLiveCycle(current, cycleId, { actorEmail, isAdmin });
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.updated;
  }

  updateStudentSchedule(email, schedulePatch) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    const actorEmail = (localStorage.getItem('ielts_student_email') || target).toLowerCase().trim();
    const isAdmin = !!(this.isRealAdmin?.() || this.checkIsAdmin?.());
    const res = LiveSessionStore.updateStudentSchedule(current, schedulePatch, target, { actorEmail, isAdmin });
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res;
  }

  startActiveLiveSession(email) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    const actorEmail = (localStorage.getItem('ielts_student_email') || target).toLowerCase().trim();
    const isAdmin = !!(this.isRealAdmin?.() || this.checkIsAdmin?.());
    const res = LiveSessionStore.startActiveSession(current, target, { actorEmail, isAdmin });
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.activeSession;
  }

  updateActiveLiveSessionDraft(email, patch) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return null;
    const res = LiveSessionStore.updateActiveSessionDraft(current, patch, target);
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.activeSession;
  }

  cancelActiveLiveSession(email) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const actorEmail = (localStorage.getItem('ielts_student_email') || target).toLowerCase().trim();
    const isAdmin = !!(this.isRealAdmin?.() || this.checkIsAdmin?.());
    const res = LiveSessionStore.cancelActiveSession(current, target, { actorEmail, isAdmin });
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.updated;
  }

  adjustStudentTuitionSessions(email, deltaChange, note = '') {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    const actorEmail = (localStorage.getItem('ielts_student_email') || target).toLowerCase().trim();
    const isAdmin = !!(this.isRealAdmin?.() || this.checkIsAdmin?.());
    const res = LiveSessionStore.adjustTuitionDelta(current, deltaChange, note, target, { actorEmail, isAdmin });
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.adjustments;
  }

  deleteLiveSessionDay(email, cycleId, dayIndex) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const res = LiveSessionStore.deleteLiveDay(current, cycleId, dayIndex);
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.updated;
  }

  restoreLiveSessionDay(email, cycleId, dayIndex) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const res = LiveSessionStore.restoreLiveDay(current, cycleId, dayIndex);
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.updated;
  }

  addLiveSessionDay(email, cycleId, dayLabel = '', dueDate = '') {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const res = LiveSessionStore.addLiveDay(current, cycleId, dayLabel, dueDate);
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.updated;
  }

  deleteLiveSessionTask(email, cycleId, dayIndex, taskId) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const current = this.getSavedRoadmap(target);
    if (!current) return false;
    const res = LiveSessionStore.deleteLiveTask(current, cycleId, dayIndex, taskId);
    if (res.updated) this.saveRoadmap(target, res.roadmap);
    return res.updated;
  }

  // Lấy Bản Nháp Đang Soạn (Nếu có)
  getDraftRoadmap(email) {
    try {
      const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
      const raw = localStorage.getItem(this.getDraftStorageKey(target));
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  // Lưu tạm thời vào Bản Nháp (Chưa đè lên Active Roadmap)
  saveDraftRoadmap(email, draftData) {
    try {
      const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
      localStorage.setItem(this.getDraftStorageKey(target), JSON.stringify(draftData));
    } catch (e) {
      console.warn("Lỗi lưu bản nháp roadmap:", e);
    }
  }

  // Xóa Bản Nháp khi hủy bỏ hoặc sau khi đã duyệt
  clearDraftRoadmap(email) {
    try {
      const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
      localStorage.removeItem(this.getDraftStorageKey(target));
    } catch (e) {}
  }

  // Hủy Bỏ Soạn Lại: Khôi phục nguyên vẹn 100% Lộ Trình Cũ (Chống mất bài khi bấm nhầm)
  cancelEditRoadmap() {
    const target = this.getActiveWorkingEmail();
    this.clearDraftRoadmap(target);
    this.isForceEditing = false;
    this.render();
  }

  // Phê Duyệt & Ghi Đè Bản Nháp Thành Lộ Trình Chính Thức
  commitDraftRoadmap(email) {
    const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
    const draft = this.getDraftRoadmap(target);
    if (!draft) return false;

    this.saveRoadmap(target, draft);
    this.clearDraftRoadmap(target);
    this.isForceEditing = false;
    this.render();
    return true;
  }

  saveRoadmap(email, data) {
    try {
      const target = (email || this.getActiveWorkingEmail()).toLowerCase().trim();
      localStorage.setItem(this.getStorageKey(target), JSON.stringify(data));
      // 1. Lưu Real-time lên Firebase Firestore
      FirebaseSync.saveRoadmap(target, data);
      // 2. Song song backup ngầm lên Google Drive
      this.syncRoadmapToCloud(target, data);
    } catch (e) {
      console.warn("Lỗi lưu trữ roadmap:", e);
    }
  }

  syncRoadmapToCloud(email, roadmapData) {
    if (!CLOUD_SCRIPT_URL) return;
    try {
      fetch(CLOUD_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "save_student_roadmap",
          studentEmail: email,
          roadmap: roadmapData
        })
      }).catch(() => {});
    } catch (e) {}
  }

  setupRealtimeSubscriptions(email) {
    const clean = (email || '').toLowerCase().trim();
    if (!clean || clean === 'guest') return;
    if (this._subscribedEmail === clean) return;

    if (this._unsubRoadmap) { try { this._unsubRoadmap(); } catch (e) {} }
    if (this._unsubAttempts) { try { this._unsubAttempts(); } catch (e) {} }
    if (this._unsubLocalTab) { try { this._unsubLocalTab(); } catch (e) {} }

    this._subscribedEmail = clean;

    this._unsubRoadmap = FirebaseSync.subscribeRoadmap(clean, (remoteRoadmap) => {
      if (!remoteRoadmap) return;
      try {
        const normalized = LiveSessionStore.normalizeStudentRoadmap(remoteRoadmap, clean);
        const nextStr = JSON.stringify(normalized);
        const curStr = localStorage.getItem(this.getStorageKey(clean));
        if (nextStr !== curStr) {
          localStorage.setItem(this.getStorageKey(clean), nextStr);
          this.render();
        }
      } catch (e) {}
    });

    this._unsubAttempts = FirebaseSync.subscribeAttempts(clean, (attempts) => {
      if (!Array.isArray(attempts)) return;
      try {
        localStorage.setItem(`ielts_history_${clean}`, JSON.stringify(attempts));
        // Nếu là chính học sinh đang đăng nhập, đồng bộ vào ielts_local_history để resolveNodeCompletionInfo đọc được ngay
        const myEmail = (localStorage.getItem(CONFIG.STORAGE_KEYS.STUDENT_EMAIL) || '').toLowerCase().trim();
        if (myEmail === clean) {
          localStorage.setItem(CONFIG.STORAGE_KEYS.LOCAL_HISTORY, JSON.stringify(attempts));
        }
        this.render();
      } catch (e) {}
    });

    this._unsubLocalTab = FirebaseSync.onLocalTabMessage((msg) => {
      if (msg?.email === clean) {
        this.render();
      }
    });
  }

  async fetchStudentRoadmapFromCloud(email) {
    const clean = (email || '').toLowerCase().trim();
    if (!clean || clean === 'guest') return null;

    // Bật lắng nghe Real-time Firestore cho học sinh này
    this.setupRealtimeSubscriptions(clean);

    try {
      // 1. Lần đầu nếu chưa migrate từ Drive -> kéo từ Drive đổ sang Firebase
      const mig = await FirebaseSync.migrateFromDriveIfNeeded(clean, CLOUD_SCRIPT_URL);
      let fbRoadmap = mig?.roadmap || await FirebaseSync.getRoadmap(clean);
      if (fbRoadmap) {
        const normalized = LiveSessionStore.normalizeStudentRoadmap(fbRoadmap, clean);
        try {
          localStorage.setItem(this.getStorageKey(clean), JSON.stringify(normalized));
        } catch (e) {}
        return normalized;
      }
    } catch (e) {}

    // 2. Fallback Google Drive nếu Firestore chưa có/lỗi mạng
    if (!CLOUD_SCRIPT_URL) return null;
    try {
      const response = await fetch(`${CLOUD_SCRIPT_URL}?action=get_student_roadmap&studentEmail=${encodeURIComponent(clean)}&_t=${Date.now()}`);
      if (response.ok) {
        const cloudData = await response.json();
        if (cloudData && cloudData.roadmap) {
          const normalized = LiveSessionStore.normalizeStudentRoadmap(cloudData.roadmap, clean);
          try {
            localStorage.setItem(this.getStorageKey(clean), JSON.stringify(normalized));
          } catch (e) {}
          FirebaseSync.saveRoadmap(clean, normalized);
          return normalized;
        }
      }
    } catch (e) {}
    return null;
  }

  async fetchStudentHistoryFromCloud(email) {
    const clean = (email || '').toLowerCase().trim();
    if (!clean || clean === 'guest') return [];

    this.setupRealtimeSubscriptions(clean);

    try {
      await FirebaseSync.migrateFromDriveIfNeeded(clean, CLOUD_SCRIPT_URL);
      const fbAttempts = await FirebaseSync.getAttempts(clean);
      if (Array.isArray(fbAttempts) && fbAttempts.length > 0) {
        try {
          localStorage.setItem(`ielts_history_${clean}`, JSON.stringify(fbAttempts));
        } catch (e) {}
        return fbAttempts;
      }
    } catch (e) {}

    if (!CLOUD_SCRIPT_URL) return [];
    try {
      const response = await fetch(`${CLOUD_SCRIPT_URL}?action=get_student_history&studentEmail=${encodeURIComponent(clean)}`);
      if (response.ok) {
        const cloudData = await response.json();
        const attempts = cloudData.attempts || [];
        try {
          localStorage.setItem(`ielts_history_${clean}`, JSON.stringify(attempts));
        } catch (e) {}
        return attempts;
      }
    } catch (e) {}
    return [];
  }

  // =========================================================================
  // 2. ỦY QUYỀN (DELEGATION) MODULE 1: ADMIN GATE & IMPERSONATION
  // =========================================================================
  isImpersonating() {
    return this.adminGateMgr.isImpersonating();
  }

  isRealAdmin() {
    return this.adminGateMgr.isRealAdmin();
  }

  getOriginalAdminEmail() {
    return this.adminGateMgr.getOriginalAdminEmail();
  }

  checkIsAdmin() {
    return this.adminGateMgr.checkIsAdmin();
  }

  getActiveWorkingEmail() {
    return this.adminGateMgr.getActiveWorkingEmail();
  }

  async setTargetStudentEmail(email) {
    const clean = (email || '').toLowerCase().trim();
    this.targetStudentEmail = clean;
    this.isForceEditing = false;

    try {
      if (clean) sessionStorage.setItem('ielts_admin_target_email', clean);
      else sessionStorage.removeItem('ielts_admin_target_email');
    } catch (e) {}

    if (clean && clean !== 'guest') {
      await Promise.all([
        this.fetchStudentRoadmapFromCloud(clean).catch(() => null),
        this.fetchStudentHistoryFromCloud(clean).catch(() => [])
      ]);
    }
    this.render();
  }

  // Bấm Soạn Lại: Chuyển sang Sandbox Draft, giữ nguyên lộ trình cũ
  triggerEditRoadmap() {
    this.isForceEditing = true;
    this.render();
  }

  async startImpersonation(studentEmail) {
    return this.adminGateMgr.startImpersonation(studentEmail);
  }

  stopImpersonation() {
    return this.adminGateMgr.stopImpersonation();
  }

  async checkStudentAccess(email) {
    return this.adminGateMgr.checkStudentAccess(email);
  }

  async toggleStudentLock(studentEmail, newStatus) {
    return this.adminGateMgr.toggleStudentLock(studentEmail, newStatus);
  }

  async checkReentry() {
    return this.adminGateMgr.checkReentry();
  }

  renderAdminControlBar() {
    return this.adminGateMgr.renderAdminControlBar();
  }

  renderFloatingImpersonationBar() {
    return this.adminGateMgr.renderFloatingImpersonationBar();
  }

  // =========================================================================
  // 3. ỦY QUYỀN (DELEGATION) MODULE 2: SCHEDULE & TUITION
  // =========================================================================
  async fetchSchedules(email) {
    return this.scheduleTuitionMgr.fetchSchedules(email);
  }

  async fetchStudentTuition(email) {
    return this.scheduleTuitionMgr.fetchStudentTuition(email);
  }

  openRescheduleModal(eventId, title, currentDateTime) {
    return this.scheduleTuitionMgr.openRescheduleModal(eventId, title, currentDateTime);
  }

  closeRescheduleModal() {
    return this.scheduleTuitionMgr.closeRescheduleModal();
  }

  async submitRescheduleRequest() {
    return this.scheduleTuitionMgr.submitRescheduleRequest();
  }

  // =========================================================================
  // 4. ỦY QUYỀN (DELEGATION) MODULE 3: CALENDAR & HISTORY
  // =========================================================================
  getNodeCompletionInfo(node, specifiedEmail = null) {
    return this.calendarHistoryMgr.getNodeCompletionInfo(node, specifiedEmail);
  }

  isNodeCompletedInHistory(node) {
    return this.calendarHistoryMgr.isNodeCompletedInHistory(node);
  }

  getModuleTheme(moduleType, url = '', title = '') {
    return this.calendarHistoryMgr.getModuleTheme(moduleType, url, title);
  }

  getFormattedDate(d) {
    return this.calendarHistoryMgr.getFormattedDate(d);
  }

  calculateStreak(uniqueDatesSet) {
    return this.calendarHistoryMgr.calculateStreak(uniqueDatesSet);
  }

  resolveReviewPageUrl(pageUrl, id, email) {
    return this.calendarHistoryMgr.resolveReviewPageUrl(pageUrl, id, email);
  }

  selectCalendarDate(day, month, year) {
    return this.calendarHistoryMgr.selectCalendarDate(day, month, year);
  }

  toggleListCollapse() {
    return this.calendarHistoryMgr.toggleListCollapse();
  }

  changeCalMonth(delta) {
    return this.calendarHistoryMgr.changeCalMonth(delta);
  }

  generateMonthCalendarHtml(attempts) {
    return this.calendarHistoryMgr.generateMonthCalendarHtml(attempts);
  }

  renderTodayHistoryAndCalendar(attempts = [], email = '') {
    return this.calendarHistoryMgr.renderTodayHistoryAndCalendar(attempts, email);
  }

  // =========================================================================
  // 5. ỦY QUYỀN (DELEGATION) MODULE 4: ROADMAP RENDER, TỰ ĐỘNG HÓA & PDF EXPORT
  // =========================================================================
  toggleMicrophone() {
    return this.roadmapRenderer.toggleMicrophone();
  }

  handleFileUpload(file) {
    return this.roadmapRenderer.handleFileUpload(file);
  }

  async runAIDiagnostic() {
    return this.roadmapRenderer.runAIDiagnostic();
  }

  // Tự động hóa 1-Click: Tự đọc bài Diagnostic gần nhất & sinh lộ trình qua AI
  async autoGenerateFromLatestDiagnostic(studentEmail) {
    return this.roadmapRenderer.autoGenerateFromLatestDiagnostic(studentEmail);
  }

  applyBandRoadmap(startBand, targetBand, aiData = null) {
    return this.roadmapRenderer.applyBandRoadmap(startBand, targetBand, aiData);
  }

  resetRoadmap() {
    return this.roadmapRenderer.resetRoadmap();
  }

  findRecentDiagnosticAttempt(email) {
    return this.roadmapRenderer.findRecentDiagnosticAttempt(email);
  }

  async approveStudentRoadmap(studentEmail) {
    return this.roadmapRenderer.approveStudentRoadmap(studentEmail);
  }

  renderAdminPendingApprovalCard(data, studentEmail) {
    return this.roadmapRenderer.renderAdminPendingApprovalCard(data, studentEmail);
  }

  renderStudentPendingGate(data, studentEmail) {
    return this.roadmapRenderer.renderStudentPendingGate(data, studentEmail);
  }

  // Kích hoạt In / Xuất PDF Lộ Trình
  triggerPrintRoadmap() {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  async render(targetContainerId = 'roadmapSectionMount') {
    return this.roadmapRenderer.renderRoadmap(targetContainerId);
  }
}

export const curriculumUI = new CurriculumUISystem();

// GẮN CHẶT VÀO WINDOW ĐẢM BẢO ROADMAP.HTML VÀ CÁC THẺ BUTTON KHÔNG BỊ LỖI
if (typeof window !== 'undefined') {
  window.curriculumUI = curriculumUI;
  window.triggerPrintRoadmap = () => curriculumUI.triggerPrintRoadmap();
  window.cancelEditRoadmap = () => curriculumUI.cancelEditRoadmap();
}
