/**
 * curriculum-system/ui-modules/ui-admin-gate.js
 * MODULE PHÂN QUYỀN ADMIN & ĐÓNG VAI IMPERSONATION (ĐÃ GỠ BỎ TÍNH NĂNG KHÓA HỌC VIÊN)
 * BẢN FULL ĐẦY ĐỦ 100% - GIỮ NGUYÊN MỌI TÍNH NĂNG QUẢN TRỊ & TAB 5 BÁO CÁO LỖI
 * - Phân quyền Admin tối cao bất khả xâm phạm
 * - Cơ chế đóng vai học sinh (Impersonation) xem sạch dữ liệu thực tế
 * - Đã gỡ bỏ hoàn toàn tính năng tạm khóa / chặn quyền truy cập Cloud của học viên
 * - GIỮ NGUYÊN TAB 5: BÁO CÁO LỖI HỌC VIÊN + KANBAN BOARD + BADGE THÔNG BÁO SỐ ĐỎ
 */

import { CONFIG } from '../../js/config.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { bugStorageEngine } from '../../js/bug-system/bug-storage.js';
import { bugAdminKanban } from '../../js/bug-system/bug-admin-kanban.js';

const CLOUD_SCRIPT_URL = CONFIG.DRIVE_STORAGE_URL;

// 👑 DANH SÁCH EMAIL CÓ QUYỀN ADMIN TỐI CAO BẤT KHẢ XÂM PHẠM
export const HARDCODED_ADMIN_EMAILS = [
  "tramielts9@gmail.com",
  "dinhnguyenphuc019.2@gmail.com"
];

export class UIAdminGateManager {
  constructor(contextUI) {
    // contextUI là tham chiếu tới Gateway chính để gọi hàm render lại khi cần
    this.context = contextUI;
    this.studentLockCache = {};
    this.unreadBugsCount = 0;
    this.knownStudents = [];
    this._studentsLoadedFromCloud = false;
    
    // Tự động kiểm tra số lượng lỗi mới & tải danh sách học viên khi khởi động
    this.refreshUnreadBugsCount();
  }

  // =========================================================================
  // 1. KIỂM TRA PHÂN QUYỀN & PHIÊN ĐĂNG NHẬP ADMIN
  // =========================================================================
  isImpersonating() {
    try {
      return !!localStorage.getItem('ielts_impersonating_email');
    } catch (e) {
      return false;
    }
  }

  getOriginalAdminEmail() {
    try {
      return localStorage.getItem('ielts_admin_backup_email') || 'tramielts9@gmail.com';
    } catch (e) {
      return 'tramielts9@gmail.com';
    }
  }

  checkIsAdmin() {
    // Khi đang đóng vai học sinh thì ẩn quyền Admin để hiển thị 100% đúng góc nhìn học sinh
    if (this.isImpersonating()) return false;

    try {
      const currentEmail = (localStorage.getItem('ielts_student_email') || '').toLowerCase().trim();
      const backupEmail = (localStorage.getItem('ielts_admin_backup_email') || '').toLowerCase().trim();

      const allAdminList = [
        ...HARDCODED_ADMIN_EMAILS,
        ...(CONFIG?.ADMIN_EMAILS || []).map(e => e.toLowerCase())
      ];

      const isMatch = currentEmail.includes('admin') ||
                      backupEmail.includes('admin') ||
                      allAdminList.includes(currentEmail) ||
                      allAdminList.includes(backupEmail);

      return isMatch;
    } catch (e) {
      return false;
    }
  }

  getActiveWorkingEmail() {
    try {
      if (this.isImpersonating()) {
        return (localStorage.getItem('ielts_impersonating_email') || '').toLowerCase().trim();
      }
      if (this.checkIsAdmin() && this.context?.targetStudentEmail) {
        return this.context.targetStudentEmail.toLowerCase().trim();
      }
      return (localStorage.getItem('ielts_student_email') || 'guest').toLowerCase().trim();
    } catch (e) {
      return 'guest';
    }
  }

  // =========================================================================
  // 2. CHẾ ĐỘ ĐÓNG VAI HỌC VIÊN (IMPERSONATION)
  // =========================================================================
  async startImpersonation(studentEmail) {
    const clean = (studentEmail || '').toLowerCase().trim();
    if (!clean || clean === 'guest') {
      showToast("⚠️ Vui lòng nhập email học viên hợp lệ!");
      return;
    }

    try {
      const currentAdmin = localStorage.getItem('ielts_student_email') || 'tramielts9@gmail.com';
      if (!localStorage.getItem('ielts_admin_backup_email')) {
        localStorage.setItem('ielts_admin_backup_email', currentAdmin);
      }
      localStorage.setItem('ielts_impersonating_email', clean);
      localStorage.setItem('ielts_student_email', clean);
      
      if (this.context) {
        this.context.targetStudentEmail = clean;
        await this.context.fetchStudentRoadmapFromCloud?.(clean);
        await this.context.fetchStudentHistoryFromCloud?.(clean);
        await this.context.fetchSchedules?.(clean);
      }

      showToast(`🎭 Đã chuyển sang chế độ điều khiển tài khoản học viên: ${clean}`);
      window.location.reload();
    } catch (e) {
      console.error("Lỗi khi chuyển tài khoản:", e);
      window.location.reload();
    }
  }

  stopImpersonation() {
    try {
      const backup = this.getOriginalAdminEmail();
      localStorage.setItem('ielts_student_email', backup);
      localStorage.removeItem('ielts_impersonating_email');
      localStorage.removeItem('ielts_admin_backup_email');
      if (this.context) {
        this.context.targetStudentEmail = '';
        this.context.isForceEditing = false;
      }
      showToast("⬅ Đã thoát khỏi tài khoản học viên. Trở về quyền Quản trị viên!");
      window.location.reload();
    } catch (e) {
      window.location.reload();
    }
  }

  // =========================================================================
  // 3. MỞ KHÓA TRUY CẬP MẶC ĐỊNH (ĐÃ GỠ BỎ TÍNH NĂNG KHÓA HỌC VIÊN)
  // =========================================================================
  async checkStudentAccess(email) {
    const clean = (email || '').toLowerCase().trim();
    if (clean) {
      this.studentLockCache[clean] = true;
    }
    return true;
  }

  async toggleStudentLock(studentEmail, newStatus) {
    const clean = (studentEmail || '').toLowerCase().trim();
    if (clean) {
      this.studentLockCache[clean] = true;
    }
    showToast("🔓 Hệ thống đã gỡ bỏ toàn bộ tính năng khóa. Mọi học viên đều có quyền truy cập tự do.");
    this.context?.render?.();
  }

  async checkReentry() {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  // =========================================================================
  // 4. QUẢN LÝ BÁO CÁO LỖI HỌC VIÊN (TAB 5 & KANBAN MODAL)
  // =========================================================================
  async refreshUnreadBugsCount() {
    try {
      if (bugStorageEngine) {
        this.unreadBugsCount = await bugStorageEngine.getUnresolvedCount();
        const badgeEl = document.getElementById('adminBugBadgeCount');
        if (badgeEl) {
          badgeEl.innerText = this.unreadBugsCount;
          badgeEl.style.display = this.unreadBugsCount > 0 ? 'inline-block' : 'none';
        }
      }
    } catch (e) {}
  }

  openBugManagerModal() {
    if (typeof document === 'undefined' || !document.body) return;
    let modal = document.getElementById('adminBugManagerFullModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'adminBugManagerFullModal';
      modal.style.cssText = "position:fixed; inset:0; z-index:9999998; background:rgba(15,23,42,0.85); backdrop-filter:blur(8px); display:flex; align-items:center; justify-content:center; padding:16px; font-family:'Plus Jakarta Sans', system-ui, sans-serif;";
      
      modal.innerHTML = `
        <div style="background:#FFFFFF; border-radius:24px; max-width:1250px; width:100%; height:92vh; display:flex; flex-direction:column; box-shadow:0 25px 50px rgba(0,0,0,0.4); border:2px solid #E2E8F0; overflow:hidden;">
          
          <!-- MODAL HEADER -->
          <div style="padding:16px 22px; background:#8B1518; color:#FFFFFF; display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #5E0C0E;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:24px;">🐞</span>
              <div>
                <h3 style="margin:0; font-size:17px; font-weight:900;">BẢNG ĐIỀU KHIỂN BÁO CÁO LỖI & PHẢN HỒI TỪ HỌC VIÊN</h3>
                <div style="font-size:12px; opacity:0.9;">Kéo thả thẻ lỗi &bull; Bấm nghe ghi âm &bull; Bấm ảnh xem bằng chứng &bull; Đánh dấu hoàn thành</div>
              </div>
            </div>

            <button type="button" onclick="document.getElementById('adminBugManagerFullModal').style.display='none'" style="background:rgba(255,255,255,0.2); border:none; color:white; width:34px; height:34px; border-radius:50%; font-size:16px; font-weight:900; cursor:pointer;">✕</button>
          </div>

          <!-- MOUNT POINT CHO BẢNG KANBAN -->
          <div id="adminBugDashboardMountPoint" style="flex:1; overflow-y:auto; padding:20px; background:#F8FAFC;"></div>

        </div>
      `;
      document.body.appendChild(modal);
    }

    modal.style.display = 'flex';
    if (bugAdminKanban) {
      bugAdminKanban.renderAdminBugDashboard('adminBugDashboardMountPoint');
    }
  }

  // =========================================================================
  // 5. TẢI DANH SÁCH HỌC VIÊN & RENDER THANH ĐIỀU PHỐI ADMIN
  // =========================================================================
  async loadKnownStudentsList(forceCloud = false) {
    const map = new Map();
    const isAdminEmail = (em) => {
      const clean = (em || '').toLowerCase().trim();
      if (!clean || clean === 'guest') return true;
      const allAdmins = [
        ...HARDCODED_ADMIN_EMAILS,
        ...(CONFIG?.ADMIN_EMAILS || []).map(e => e.toLowerCase().trim())
      ];
      return clean.includes('admin') || allAdmins.includes(clean);
    };

    // 1. Lấy từ AdminCalendar nếu đã tải sẵn
    if (typeof window !== 'undefined' && Array.isArray(window.adminCalendar?.knownStudents)) {
      window.adminCalendar.knownStudents.forEach(st => {
        const em = (st?.email || '').toLowerCase().trim();
        if (!isAdminEmail(em)) map.set(em, st.name || 'Học viên');
      });
    }

    // 2. Lấy từ localStorage (lịch sử + các roadmap đã tạo)
    try {
      const localHist = JSON.parse(localStorage.getItem('ielts_local_history') || '[]');
      if (Array.isArray(localHist)) {
        localHist.forEach(h => {
          const em = (h?.studentEmail || '').toLowerCase().trim();
          if (!isAdminEmail(em) && !map.has(em)) map.set(em, h.studentName || 'Học viên');
        });
      }
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.startsWith('ielts_roadmap_data_')) {
          const em = k.replace('ielts_roadmap_data_', '').toLowerCase().trim();
          if (!isAdminEmail(em) && !map.has(em)) map.set(em, 'Học viên');
        }
      }
    } catch (e) {}

    // 3. Tải từ Cloud nếu chưa tải hoặc được yêu cầu
    if (CLOUD_SCRIPT_URL && (!this._studentsLoadedFromCloud || forceCloud)) {
      try {
        const adminEmail = this.getOriginalAdminEmail();
        const res = await fetch(CLOUD_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "admin_get_all", adminEmail })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && Array.isArray(data.attempts)) {
            data.attempts.forEach(att => {
              const em = (att?.studentEmail || '').toLowerCase().trim();
              if (!isAdminEmail(em)) {
                map.set(em, att.studentName || map.get(em) || 'Học viên');
              }
            });
            this._studentsLoadedFromCloud = true;
          }
        }
      } catch (e) {}
    }

    this.knownStudents = Array.from(map.entries())
      .map(([email, name]) => ({ email, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.email.localeCompare(b.email));

    this.syncStudentSelectorsInDOM();
    return this.knownStudents;
  }

  syncStudentSelectorsInDOM() {
    if (typeof document === 'undefined') return;
    const currentSelected = (this.context?.targetStudentEmail || '').toLowerCase().trim();

    const dropdown = document.getElementById('adminStudentDropdown');
    if (dropdown) {
      const optionsHtml = [
        `<option value="">-- Chọn nhanh học sinh (${this.knownStudents.length} bạn) --</option>`,
        ...this.knownStudents.map(st => {
          const sel = st.email === currentSelected ? 'selected' : '';
          return `<option value="${st.email}" ${sel}>${st.name} (${st.email})</option>`;
        })
      ].join('');
      dropdown.innerHTML = optionsHtml;
    }

    const datalist = document.getElementById('adminKnownStudentsDatalist');
    if (datalist) {
      datalist.innerHTML = this.knownStudents
        .map(st => `<option value="${st.email}">${st.name}</option>`)
        .join('');
    }
  }

  renderAdminControlBar() {
    if (!this.checkIsAdmin() || this.isImpersonating()) return '';

    const activeTarget = (this.context?.targetStudentEmail || '').toLowerCase().trim();
    const currentTargetLabel = activeTarget || 'Chính mình (Mặc định)';

    // Kích hoạt cập nhật số lượng lỗi mới & danh sách học viên ngầm
    setTimeout(() => {
      this.refreshUnreadBugsCount();
      this.loadKnownStudentsList(false);
    }, 150);

    return `
      <div style="background:#8B1518; color:white; border-radius:14px; padding:12px 18px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; box-shadow:0 3px 0 #5E0C0E;">
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:18px;">👑</span>
          <div>
            <b style="font-size:14px;">BẢNG ĐIỀU PHỐI GIÁO VIÊN / ADMIN</b>
            <div style="font-size:12px; opacity:0.9;">
              Đang xem lộ trình: <b style="color:#FCD34D;">${currentTargetLabel}</b>
            </div>
          </div>
        </div>
        
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          
          <!-- TAB 5: BÁO CÁO LỖI KÈM BADGE SỐ ĐỎ -->
          <button type="button" onclick="window.curriculumUI.adminGateMgr.openBugManagerModal()" style="background:#FFFFFF; color:#8B1518; border:2px solid #FCD34D; padding:7px 12px; border-radius:8px; font-weight:900; font-size:12.5px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 2px 6px rgba(0,0,0,0.2);" title="Mở bảng Kanban quản lý tất cả các lỗi học sinh vừa gửi">
            <span>🐞 Báo Cáo Lỗi</span>
            <span id="adminBugBadgeCount" style="background:#DC2626; color:white; padding:1px 7px; border-radius:999px; font-size:11px; font-weight:900; display:${this.unreadBugsCount > 0 ? 'inline-block' : 'none'};">${this.unreadBugsCount}</span>
          </button>

          <!-- CHỌN NHANH HỌC SINH ĐÃ CÓ (1-CLICK) -->
          <select id="adminStudentDropdown" onchange="window.curriculumUI.setTargetStudentEmail(this.value)" style="padding:7px 10px; border-radius:8px; border:none; font-size:12.5px; font-weight:800; max-width:230px; color:#1e293b; background:#FEF9C3; cursor:pointer;" title="Chọn nhanh học sinh đã có trong hệ thống">
            <option value="">-- Chọn nhanh học sinh (${this.knownStudents.length} bạn) --</option>
            ${this.knownStudents.map(st => `<option value="${st.email}" ${st.email === activeTarget ? 'selected' : ''}>${st.name} (${st.email})</option>`).join('')}
          </select>

          <!-- HOẶC NHẬP EMAIL HỌC SINH MỚI CHƯA TỪNG HỌC -->
          <div style="display:inline-flex; align-items:center; gap:4px; background:rgba(255,255,255,0.14); padding:3px 4px; border-radius:9px;">
            <input type="email" id="adminTargetEmailInput" list="adminKnownStudentsDatalist" placeholder="Hoặc nhập email HS mới..." value="${activeTarget}" onkeydown="if(event.key==='Enter'){ event.preventDefault(); window.curriculumUI.setTargetStudentEmail(this.value); }" style="padding:5px 10px; border-radius:6px; border:none; font-size:12.5px; font-weight:700; width:195px; color:#1e293b;">
            <datalist id="adminKnownStudentsDatalist">
              ${this.knownStudents.map(st => `<option value="${st.email}">${st.name}</option>`).join('')}
            </datalist>
            <button type="button" onclick="window.curriculumUI.setTargetStudentEmail(document.getElementById('adminTargetEmailInput').value)" style="background:#FCD34D; color:#8B1518; border:none; padding:6px 11px; border-radius:6px; font-weight:900; font-size:12px; cursor:pointer;" title="Mở hoặc tạo lộ trình mới cho email vừa nhập">
              🎯 Mở / Tạo mới
            </button>
          </div>

          <button type="button" onclick="window.curriculumUI.triggerEditRoadmap()" style="background:#3B82F6; color:white; border:none; padding:7px 12px; border-radius:8px; font-weight:900; font-size:12px; cursor:pointer;" title="Mở lại form để điều chỉnh hoặc dùng AI">
            ✏️ Soạn Lại
          </button>

          <button type="button" onclick="window.curriculumUI.startImpersonation(document.getElementById('adminTargetEmailInput').value || '${activeTarget}')" style="background:#10B981; color:white; border:none; padding:7px 11px; border-radius:8px; font-weight:900; font-size:12px; cursor:pointer;" title="Đóng vai hoàn toàn thành tài khoản học sinh để test giao diện">
            🎭 Đóng vai
          </button>

          ${activeTarget ? `
            <button type="button" onclick="window.curriculumUI.setTargetStudentEmail('')" style="background:rgba(255,255,255,0.2); color:white; border:1px solid rgba(255,255,255,0.4); padding:7px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer;">
              ✕ Thoát HS
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  renderFloatingImpersonationBar() {
    if (!this.isImpersonating()) return '';
    const activeEmail = this.getActiveWorkingEmail();

    return `
      <div style="position:fixed; bottom:16px; right:16px; z-index:99999; background:#DC2626; color:white; padding:12px 20px; border-radius:16px; box-shadow:0 8px 24px rgba(0,0,0,0.3); border:2px solid #FEF2F2; display:flex; align-items:center; gap:14px; font-weight:800; font-size:13px;">
        <div>
          <span>🎭 ĐANG ĐÓNG VAI:</span> <u style="color:#FEF08A;">${activeEmail}</u>
          <div style="font-size:11px; opacity:0.9; font-weight:600;">Lịch sử bài làm hiển thị chính xác của học viên</div>
        </div>
        <button type="button" onclick="window.curriculumUI.stopImpersonation()" style="background:#FFFFFF; color:#DC2626; border:none; padding:7px 16px; border-radius:10px; font-weight:900; font-size:12.5px; cursor:pointer; box-shadow:0 2px 6px rgba(0,0,0,0.2);">
          ⬅ Thoát về Admin
        </button>
      </div>
    `;
  }
}
