/**
 * curriculum-system/engine-core/live-session-store.js
 * QUẢN LÝ KIẾN TRÚC 2 LỘ TRÌNH SONG SONG:
 * 1. master_sale_plan (Tĩnh - Lộ trình cam kết 66 buổi / 91 ngày để đối soát % & báo cáo phụ huynh)
 * 2. live_session_log (Động - Blank Canvas giao bài cuốn chiếu theo từng chu kỳ giữa 2 buổi học)
 */

export class LiveSessionStore {
  /**
   * Chuẩn hóa payload hồ sơ học sinh, bảo toàn 100% tương thích ngược với roadmap cũ.
   */
  static normalizeStudentRoadmap(rawRoadmap, studentEmail = 'guest') {
    const cleanEmail = (studentEmail || rawRoadmap?.studentEmail || 'guest').toLowerCase().trim();
    const base = rawRoadmap && typeof rawRoadmap === 'object' ? { ...rawRoadmap } : {
      createdAt: new Date().toISOString(),
      studentEmail: cleanEmail,
      startBand: 3.5,
      targetBand: 7.0,
      speedProfile: 'normal',
      dailyHours: 1.5,
      currentDay: 1,
      totals: { totalLiveSessions: 0, totalDays: 0, nodeCount: 0 },
      schedule: [],
      completedNodeIds: [],
      approvalStatus: 'approved',
      isLockedByAdmin: false
    };

    if (!base.master_sale_plan) {
      base.master_sale_plan = {
        createdAt: base.createdAt || new Date().toISOString(),
        startBand: base.startBand ?? 3.5,
        targetBand: base.targetBand ?? 7.0,
        totals: base.totals ? { ...base.totals } : { totalLiveSessions: 0, totalDays: 0, nodeCount: 0 },
        scheduleLength: Array.isArray(base.schedule) ? base.schedule.length : 0
      };
    }

    if (!Array.isArray(base.live_session_log)) {
      base.live_session_log = [];
    }

    if (!base.student_schedule || typeof base.student_schedule !== 'object') {
      base.student_schedule = {
        meetLink: '',
        weeklySlots: [],
        updatedAt: null
      };
    } else {
      if (!Array.isArray(base.student_schedule.weeklySlots)) base.student_schedule.weeklySlots = [];
      if (typeof base.student_schedule.meetLink !== 'string') base.student_schedule.meetLink = '';
    }

    if (base.active_session === undefined) {
      base.active_session = null;
    }

    if (!base.session_tuition_adjustments || typeof base.session_tuition_adjustments !== 'object') {
      base.session_tuition_adjustments = { delta: 0, note: '' };
    }

    if (!Array.isArray(base.session_audit_log)) {
      base.session_audit_log = [];
    }

    return base;
  }

  /**
   * Lấy chu kỳ giao bài cuốn chiếu mới nhất (hoặc null nếu Blank Canvas chưa giao buổi nào)
   */
  static getLatestLiveCycle(roadmapPayload) {
    const log = roadmapPayload?.live_session_log;
    if (!Array.isArray(log) || log.length === 0) return null;
    return log[log.length - 1];
  }

  /**
   * Thêm một chu kỳ giao bài mới vào live_session_log (không bao giờ đụng vào master_sale_plan)
   */
  static appendLiveCycle(rawRoadmap, cycleInput = {}, studentEmail = 'guest') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const nowIso = new Date().toISOString();
    const cycleNumber = normalized.live_session_log.length + 1;

    const cleanSchedule = (Array.isArray(cycleInput.homework_schedule) ? cycleInput.homework_schedule : []).map((day, dIdx) => ({
      dayLabel: String(day?.dayLabel || `Ngày ${dIdx + 1}`).trim(),
      dueDate: day?.dueDate || '',
      dayDateKey: day?.dayDateKey || this.resolveDayDateKey(day, nowIso, dIdx),
      isHidden: !!day?.isHidden,
      hiddenAt: day?.hiddenAt || null,
      tasks: (Array.isArray(day?.tasks) ? day.tasks : []).map((t, tIdx) => this.normalizeTaskItem(t, cycleNumber, dIdx, tIdx))
    }));

    const assignedAtIso = cycleInput.assignedAt || nowIso;
    const assignedAtEpoch = Number(cycleInput.assignedAtEpoch) || Date.parse(assignedAtIso) || Date.now();

    const newCycle = {
      cycleId: cycleInput.cycleId || `CYCLE_${Date.now()}_${cycleNumber}`,
      cycleNumber,
      createdAt: nowIso,
      assignedAt: assignedAtIso,
      assignedAtEpoch,
      source: cycleInput.source || 'manual',
      countsForTuition: cycleInput.countsForTuition !== undefined ? !!cycleInput.countsForTuition : (cycleInput.source === 'live_class'),
      startedAt: cycleInput.startedAt || null,
      endedAt: cycleInput.endedAt || null,
      deadlineAt: cycleInput.deadlineAt || null,
      inClassLearnedNotes: String(cycleInput.inClassLearnedNotes || '').trim(),
      inClassManualWork: String(cycleInput.inClassManualWork || '').trim(),
      inClassAutoCaptured: Array.isArray(cycleInput.inClassAutoCaptured) ? cycleInput.inClassAutoCaptured : [],
      sessionTitle: String(cycleInput.sessionTitle || `Buổi học #${cycleNumber}`).trim(),
      nextSessionLabel: String(cycleInput.nextSessionLabel || 'Buổi học kế tiếp').trim(),
      voiceTranscript: String(cycleInput.voiceTranscript || '').trim(),
      in_class_completed: Array.isArray(cycleInput.in_class_completed)
        ? cycleInput.in_class_completed.map(x => String(x || '').trim()).filter(Boolean)
        : [],
      homework_schedule: cleanSchedule
    };

    normalized.live_session_log.push(newCycle);
    return { roadmap: normalized, cycle: newCycle };
  }

  /**
   * Chuẩn hóa từng task theo 4 loại: assigned | unassigned_slot | custom_task | range_group
   */
  static normalizeTaskItem(task = {}, cycleNumber = 1, dayIndex = 0, taskIndex = 0) {
    const validTypes = ['assigned', 'unassigned_slot', 'custom_task', 'range_group'];
    const taskType = validTypes.includes(task.taskType) ? task.taskType : 'custom_task';

    return {
      taskId: task.taskId || `T_C${cycleNumber}_D${dayIndex}_N${taskIndex}_${Math.random().toString(36).slice(2, 6)}`,
      taskType,
      skill: String(task.skill || 'vocab').toLowerCase().trim(),
      label: String(task.label || task.title || 'Nhiệm vụ học tập').trim(),
      // Cho loại A (assigned):
      nodeId: task.nodeId ? String(task.nodeId).trim() : '',
      url: task.url ? String(task.url).trim() : '',
      // Cho loại B (unassigned_slot):
      preferredPack: task.preferredPack ? String(task.preferredPack).trim() : '',
      slotCount: Number(task.slotCount) > 0 ? Number(task.slotCount) : 1,
      pickedNodeId: task.pickedNodeId ? String(task.pickedNodeId).trim() : '',
      pickedTitle: task.pickedTitle ? String(task.pickedTitle).trim() : '',
      pickedUrl: task.pickedUrl ? String(task.pickedUrl).trim() : '',
      lockedAt: task.lockedAt || null,
      // Cho loại C (custom_task):
      completed: !!task.completed,
      completedAt: task.completedAt || null,
      studentNote: task.studentNote ? String(task.studentNote) : '',
      // Cho loại D (range_group - tự động bung khoảng bài tập):
      items: Array.isArray(task.items)
        ? task.items.map(it => ({
            nodeId: String(it.nodeId || it.id || '').trim(),
            title: String(it.title || '').trim(),
            url: String(it.url || '').trim(),
            type: String(it.type || 'PRACTICE').toUpperCase()
          })).filter(it => it.nodeId || it.url)
        : []
    };
  }

  /**
   * Map domain của node sang nhãn skill chuẩn
   */
  static inferSkillFromNode(node = {}, fallback = 'vocab') {
    const d = String(node.domain || '').toUpperCase();
    if (d.includes('VOCAB')) return 'vocab';
    if (d.includes('READ')) return 'reading';
    if (d.includes('LISTEN')) return 'listening';
    if (d.includes('GRAM')) return 'grammar';
    if (d.includes('WRIT')) return 'writing';
    if (d.includes('SPEAK')) return 'speaking';
    return fallback;
  }

  /**
   * Khóa mã bài cụ thể vào Thẻ chờ (unassigned_slot) khi học sinh chọn từ Smart Picker
   */
  static lockSlotSelection(rawRoadmap, cycleId, taskId, pickedNode = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle) return { updated: false, roadmap: normalized };

    for (const day of cycle.homework_schedule || []) {
      const target = (day.tasks || []).find(t => t.taskId === taskId);
      if (target && target.taskType === 'unassigned_slot') {
        target.pickedNodeId = pickedNode.id || '';
        target.pickedTitle = pickedNode.title || target.label;
        target.pickedUrl = pickedNode.url || '';
        target.skill = this.inferSkillFromNode(pickedNode, target.skill);
        target.lockedAt = new Date().toISOString();
        return { updated: true, roadmap: normalized, task: target };
      }
    }
    return { updated: false, roadmap: normalized };
  }

  /**
   * Cập nhật đè toàn bộ 1 chu kỳ đã giao (khi Admin bấm Sửa chu kỳ)
   */
  static updateLiveCycle(rawRoadmap, cycleId, cycleInput = {}, studentEmail = 'guest') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const idx = normalized.live_session_log.findIndex(c => c.cycleId === cycleId);
    if (idx === -1) return { updated: false, roadmap: normalized };

    const existing = normalized.live_session_log[idx];
    const cycleNum = existing.cycleNumber || (idx + 1);
    const cleanSchedule = (Array.isArray(cycleInput.homework_schedule) ? cycleInput.homework_schedule : []).map((day, dIdx) => ({
      dayLabel: String(day?.dayLabel || `Ngày ${dIdx + 1}`).trim(),
      dueDate: day?.dueDate || '',
      dayDateKey: day?.dayDateKey || this.resolveDayDateKey(day, existing.createdAt, dIdx),
      isHidden: !!day?.isHidden,
      hiddenAt: day?.hiddenAt || null,
      tasks: (Array.isArray(day?.tasks) ? day.tasks : []).map((t, tIdx) => this.normalizeTaskItem(t, cycleNum, dIdx, tIdx))
    }));

    normalized.live_session_log[idx] = {
      ...existing,
      sessionTitle: String(cycleInput.sessionTitle || existing.sessionTitle).trim(),
      nextSessionLabel: String(cycleInput.nextSessionLabel || existing.nextSessionLabel).trim(),
      voiceTranscript: typeof cycleInput.voiceTranscript === 'string' ? cycleInput.voiceTranscript.trim() : existing.voiceTranscript,
      in_class_completed: Array.isArray(cycleInput.in_class_completed)
        ? cycleInput.in_class_completed.map(x => String(x || '').trim()).filter(Boolean)
        : existing.in_class_completed,
      homework_schedule: cleanSchedule,
      updatedAt: new Date().toISOString()
    };

    return { updated: true, roadmap: normalized, cycle: normalized.live_session_log[idx] };
  }

  /**
   * Xóa nguyên 1 chu kỳ khỏi live_session_log (có ghi Audit Log để Admin kiểm soát)
   */
  static deleteLiveCycle(rawRoadmap, cycleId, actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const target = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!target) return { updated: false, roadmap: normalized };
    normalized.live_session_log = normalized.live_session_log.filter(c => c.cycleId !== cycleId);
    this.appendAuditLog(normalized, {
      action: 'SESSION_DELETED',
      actorEmail: actorInfo.actorEmail || normalized.studentEmail || 'unknown',
      isAdmin: !!actorInfo.isAdmin,
      summary: `${actorInfo.isAdmin ? 'Admin' : 'Học sinh'} đã xóa buổi học "${target.sessionTitle || target.cycleId}"${target.countsForTuition ? ' (có tính buổi học phí)' : ''}`,
      meta: { cycleId, sessionTitle: target.sessionTitle, countsForTuition: !!target.countsForTuition }
    });
    return { updated: true, roadmap: normalized, deletedCycle: target };
  }

  // =========================================================================
  // QUẢN LÝ LỊCH HỌC TỰ ĐIỀN, BUỔI HỌC TRỰC TIẾP (START/END), HỌC PHÍ & AUDIT LOG
  // =========================================================================

  static appendAuditLog(normalizedRoadmap, entry = {}) {
    if (!Array.isArray(normalizedRoadmap.session_audit_log)) {
      normalizedRoadmap.session_audit_log = [];
    }
    normalizedRoadmap.session_audit_log.unshift({
      id: `AUD_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      action: entry.action || 'INFO',
      actorEmail: String(entry.actorEmail || '').toLowerCase().trim(),
      isAdmin: !!entry.isAdmin,
      timestamp: new Date().toISOString(),
      summary: String(entry.summary || '').trim(),
      meta: entry.meta || {}
    });
    if (normalizedRoadmap.session_audit_log.length > 120) {
      normalizedRoadmap.session_audit_log = normalizedRoadmap.session_audit_log.slice(0, 120);
    }
    return normalizedRoadmap;
  }

  static getVietnameseDayName(dayOfWeek) {
    const map = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return map[Number(dayOfWeek)] || 'Thứ Hai';
  }

  static formatDateTimeVN(d) {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(dt.getHours())}:${pad(dt.getMinutes())} • ${this.getVietnameseDayName(dt.getDay())}, ${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  }

  static toLocalDateTimeInputValue(d) {
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  /**
   * Tính buổi học kế tiếp từ lịch cố định hàng tuần của học sinh
   */
  static computeNextScheduledSession(weeklySlots = [], fromDate = new Date(), minOffsetMins = 30) {
    if (!Array.isArray(weeklySlots) || weeklySlots.length === 0) return null;
    const base = fromDate instanceof Date ? fromDate : new Date(fromDate);
    const minEpoch = base.getTime() + minOffsetMins * 60 * 1000;
    let bestDate = null;
    let bestSlot = null;

    for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
      const candidateDay = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset);
      const dow = candidateDay.getDay();
      for (const slot of weeklySlots) {
        if (Number(slot.dayOfWeek) !== dow) continue;
        const [hhStr, mmStr] = String(slot.time || '19:00').split(':');
        const hh = parseInt(hhStr, 10);
        const mm = parseInt(mmStr, 10) || 0;
        if (Number.isNaN(hh)) continue;
        const candidate = new Date(candidateDay.getFullYear(), candidateDay.getMonth(), candidateDay.getDate(), hh, mm, 0);
        if (candidate.getTime() >= minEpoch) {
          if (!bestDate || candidate.getTime() < bestDate.getTime()) {
            bestDate = candidate;
            bestSlot = slot;
          }
        }
      }
      if (bestDate) break;
    }

    if (!bestDate) return null;
    return {
      dateObj: bestDate,
      iso: bestDate.toISOString(),
      epoch: bestDate.getTime(),
      dateTimeLocal: this.toLocalDateTimeInputValue(bestDate),
      displayLabel: this.formatDateTimeVN(bestDate),
      dayOfWeek: bestDate.getDay(),
      time: bestSlot?.time || '',
      durationMins: Number(bestSlot?.durationMins) || 90
    };
  }

  static updateStudentSchedule(rawRoadmap, schedulePatch = {}, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const prev = normalized.student_schedule || { meetLink: '', weeklySlots: [] };

    const nextSlots = Array.isArray(schedulePatch.weeklySlots)
      ? schedulePatch.weeklySlots
          .map((s, idx) => ({
            id: s.id || `SLOT_${Date.now()}_${idx}`,
            dayOfWeek: Math.max(0, Math.min(6, Number(s.dayOfWeek) || 0)),
            time: String(s.time || '19:00').trim(),
            durationMins: Math.max(30, Math.min(240, Number(s.durationMins) || 90))
          }))
          .sort((a, b) => (a.dayOfWeek - b.dayOfWeek) || a.time.localeCompare(b.time))
      : prev.weeklySlots;

    const nextMeet = typeof schedulePatch.meetLink === 'string'
      ? schedulePatch.meetLink.trim()
      : prev.meetLink;

    normalized.student_schedule = {
      meetLink: nextMeet,
      weeklySlots: nextSlots,
      updatedAt: new Date().toISOString()
    };

    this.appendAuditLog(normalized, {
      action: 'SCHEDULE_UPDATED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `${actorInfo.isAdmin ? 'Admin' : 'Học sinh'} đã cập nhật lịch học (${nextSlots.length} buổi/tuần)`
    });

    return { updated: true, roadmap: normalized, schedule: normalized.student_schedule };
  }

  static startActiveSession(rawRoadmap, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const now = new Date();
    const nextSes = this.computeNextScheduledSession(normalized.student_schedule?.weeklySlots || [], now, 60);
    const fallbackDeadline = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const sessionNumber = (normalized.live_session_log?.length || 0) + 1;

    normalized.active_session = {
      sessionId: `SES_${Date.now()}_${sessionNumber}`,
      sessionNumber,
      status: 'in_progress',
      startedAt: now.toISOString(),
      startedAtEpoch: now.getTime(),
      inClassLearnedNotes: '',
      inClassManualWork: '',
      hwDraft: {
        deadlineLocal: nextSes ? nextSes.dateTimeLocal : this.toLocalDateTimeInputValue(fallbackDeadline),
        noHomework: false,
        items: []
      }
    };

    this.appendAuditLog(normalized, {
      action: 'SESSION_STARTED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Bắt đầu Buổi học #${sessionNumber} lúc ${this.formatDateTimeVN(now)}`
    });

    return { updated: true, roadmap: normalized, activeSession: normalized.active_session };
  }

  static updateActiveSessionDraft(rawRoadmap, patch = {}, studentEmail = 'guest') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    if (!normalized.active_session) return { updated: false, roadmap: normalized };
    normalized.active_session = {
      ...normalized.active_session,
      ...patch,
      hwDraft: patch.hwDraft ? { ...normalized.active_session.hwDraft, ...patch.hwDraft } : normalized.active_session.hwDraft
    };
    return { updated: true, roadmap: normalized, activeSession: normalized.active_session };
  }

  static cancelActiveSession(rawRoadmap, studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    if (!normalized.active_session) return { updated: false, roadmap: normalized };
    const cancelled = normalized.active_session;
    normalized.active_session = null;
    this.appendAuditLog(normalized, {
      action: 'SESSION_CANCELLED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `${actorInfo.isAdmin ? 'Admin' : 'Học sinh'} đã hủy buổi học đang mở (#${cancelled.sessionNumber || '?'})`
    });
    return { updated: true, roadmap: normalized };
  }

  static adjustTuitionDelta(rawRoadmap, deltaChange = 0, note = '', studentEmail = 'guest', actorInfo = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, studentEmail);
    const prev = Number(normalized.session_tuition_adjustments?.delta || 0);
    const nextDelta = prev + Number(deltaChange || 0);
    normalized.session_tuition_adjustments = {
      delta: nextDelta,
      note: String(note || normalized.session_tuition_adjustments?.note || '').trim(),
      updatedAt: new Date().toISOString()
    };
    this.appendAuditLog(normalized, {
      action: 'TUITION_ADJUSTED',
      actorEmail: actorInfo.actorEmail || studentEmail,
      isAdmin: !!actorInfo.isAdmin,
      summary: `Admin điều chỉnh số buổi đã học ${deltaChange >= 0 ? `+${deltaChange}` : deltaChange} (tổng bù trừ: ${nextDelta >= 0 ? `+${nextDelta}` : nextDelta})${note ? ` — ${note}` : ''}`
    });
    return { updated: true, roadmap: normalized, adjustments: normalized.session_tuition_adjustments };
  }

  static countLiveClassCompletedSessions(rawRoadmap) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const fromLog = (normalized.live_session_log || []).filter(c => c.countsForTuition === true).length;
    const delta = Number(normalized.session_tuition_adjustments?.delta || 0);
    return {
      fromLog,
      delta,
      total: Math.max(0, fromLog + delta)
    };
  }

  /**
   * Xóa mềm 1 ngày trong chu kỳ (giữ nguyên dữ liệu để có thể khôi phục)
   */
  static deleteLiveDay(rawRoadmap, cycleId, dayIndex) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle || !Array.isArray(cycle.homework_schedule) || dayIndex < 0 || dayIndex >= cycle.homework_schedule.length) {
      return { updated: false, roadmap: normalized };
    }
    cycle.homework_schedule[dayIndex].isHidden = true;
    cycle.homework_schedule[dayIndex].hiddenAt = new Date().toISOString();
    return { updated: true, roadmap: normalized };
  }

  /**
   * Khôi phục 1 ngày đã xóa mềm trong chu kỳ
   */
  static restoreLiveDay(rawRoadmap, cycleId, dayIndex) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle || !Array.isArray(cycle.homework_schedule) || dayIndex < 0 || dayIndex >= cycle.homework_schedule.length) {
      return { updated: false, roadmap: normalized };
    }
    cycle.homework_schedule[dayIndex].isHidden = false;
    cycle.homework_schedule[dayIndex].hiddenAt = null;
    return { updated: true, roadmap: normalized };
  }

  /**
   * Thêm 1 ngày mới trực tiếp vào chu kỳ
   */
  static addLiveDay(rawRoadmap, cycleId, dayLabel = '', dueDate = '') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle) return { updated: false, roadmap: normalized };
    if (!Array.isArray(cycle.homework_schedule)) cycle.homework_schedule = [];
    const dIdx = cycle.homework_schedule.length;
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const defaultLabel = `Ngày ${dIdx + 1} (${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')})`;
    const newDay = {
      dayLabel: String(dayLabel || defaultLabel).trim(),
      dueDate: String(dueDate || todayKey).trim(),
      dayDateKey: this.resolveDayDateKey({ dayLabel: dayLabel || defaultLabel, dueDate: dueDate || todayKey }, cycle.createdAt, dIdx),
      isHidden: false,
      hiddenAt: null,
      tasks: []
    };
    cycle.homework_schedule.push(newDay);
    return { updated: true, roadmap: normalized, dayIndex: dIdx, day: newDay };
  }

  /**
   * Chuẩn hóa ngày YYYY-MM-DD của 1 thẻ ngày:
   * - Ưu tiên 1: Lấy từ dueDate hoặc nhãn ngày (dayLabel) trên thẻ giao bài.
   * - Ưu tiên 2 (Fallback): Tính theo 00:00 từng ngày từ ngày tạo chu kỳ + dayIndex.
   */
  static resolveDayDateKey(day = {}, cycleCreatedAt = '', dayIndex = 0) {
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const baseDate = cycleCreatedAt ? new Date(cycleCreatedAt) : new Date();
    const validBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

    const tryParseStr = (str) => {
      const s = String(str || '').trim();
      if (!s) return null;
      const ymd = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (ymd) {
        return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
      }
      const dmy = s.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/);
      if (dmy) {
        const dd = parseInt(dmy[1], 10);
        const mm = parseInt(dmy[2], 10);
        if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
          let yy = dmy[3] ? parseInt(dmy[3], 10) : validBase.getFullYear();
          if (yy < 100) yy += 2000;
          // Xử lý chuyển năm (ví dụ giao cuối tháng 12, hạn tháng 1)
          if (!dmy[3] && validBase.getMonth() === 11 && mm === 1) yy += 1;
          return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
      }
      return null;
    };

    const fromDue = tryParseStr(day?.dueDate);
    if (fromDue) return fromDue;

    const fromLabel = tryParseStr(day?.dayLabel);
    if (fromLabel) return fromLabel;

    if (day?.dayDateKey && /^\d{4}-\d{2}-\d{2}$/.test(day.dayDateKey)) {
      return day.dayDateKey;
    }

    // Fallback: tính theo 00:00 mỗi ngày kể từ ngày tạo chu kỳ
    const fallback = new Date(validBase.getFullYear(), validBase.getMonth(), validBase.getDate() + Number(dayIndex || 0));
    return fmt(fallback);
  }

  static getCycleCutoffEpoch(cycle = {}) {
    if (!cycle) return 0;
    const ep = Number(cycle.assignedAtEpoch);
    if (ep > 0) return ep;
    const parsed = Date.parse(cycle.assignedAt || cycle.createdAt || '');
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  static resolveAttemptEpoch(attempt = {}) {
    if (attempt?.epochTime && Number(attempt.epochTime) > 1500000000000) {
      return Number(attempt.epochTime);
    }
    const ts = String(attempt?.timestamp || attempt?.date || '').trim();
    const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) {
      const hm = ts.match(/(\d{1,2}):(\d{2})/);
      const hh = hm ? parseInt(hm[1], 10) : 12;
      const mm = hm ? parseInt(hm[2], 10) : 0;
      const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10), hh, mm, 0);
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }
    const iso = Date.parse(ts);
    if (!Number.isNaN(iso)) return iso;
    const idMatch = String(attempt?.id || '').match(/(\d{13})/);
    if (idMatch) return Number(idMatch[1]);
    return 0;
  }

  static isAttemptInCycle(attempt = {}, cycle = {}) {
    const cutoff = this.getCycleCutoffEpoch(cycle);
    if (!cutoff) return true;
    const attEp = this.resolveAttemptEpoch(attempt);
    return attEp >= cutoff;
  }

  static getTodayDateKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  static isDayOverdue(day = {}, cycleCreatedAt = '', dayIndex = 0, todayKey = null) {
    if (day?.isHidden) return false;
    const targetKey = this.resolveDayDateKey(day, cycleCreatedAt, dayIndex);
    const today = todayKey || this.getTodayDateKey();
    return targetKey < today;
  }

  static normalizeUrlForMatch(u = '') {
    return String(u || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/[^/]+/, '')
      .replace(/^(\.\.\/)+/, '')
      .replace(/^\/+/, '');
  }

  /**
   * Tự động dò khớp bài vừa nộp với các bài trong live_session_log (trước hạn/trong chu kỳ)
   */
  static autoMatchAttemptToCycles(rawRoadmap, attempt = {}) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap, attempt.studentEmail || 'guest');
    const log = normalized.live_session_log || [];
    if (log.length === 0) return { updated: false, roadmap: normalized, matchedTasks: [] };

    const attUrl = this.normalizeUrlForMatch(attempt.pageUrl || '');
    const attTitle = String(attempt.testTitle || '').toLowerCase().trim();
    const attNodeId = String(attempt.nodeId || '').toUpperCase().trim();
    const matchedTasks = [];
    let updated = false;

    const isTaskUrlMatch = (taskUrl, taskNodeId) => {
      const cleanTaskUrl = this.normalizeUrlForMatch(taskUrl);
      const cleanTaskId = String(taskNodeId || '').toUpperCase().trim();
      if (attNodeId && cleanTaskId && attNodeId === cleanTaskId) return true;
      if (cleanTaskUrl && attUrl) {
        if (attUrl === cleanTaskUrl || attUrl.endsWith(cleanTaskUrl) || cleanTaskUrl.endsWith(attUrl)) {
          return true;
        }
      }
      return false;
    };

    // Quét từ chu kỳ mới nhất trở về trước
    for (let cIdx = log.length - 1; cIdx >= 0; cIdx--) {
      const cycle = log[cIdx];
      for (const day of cycle.homework_schedule || []) {
        if (day.isHidden) continue;
        for (const task of day.tasks || []) {
          if (task.taskType === 'range_group' && Array.isArray(task.items)) {
            for (const sub of task.items) {
              if (isTaskUrlMatch(sub.url, sub.nodeId)) {
                sub.completed = true;
                sub.lastScore = attempt.score || 'Đạt';
                sub.matchedAt = new Date().toISOString();
                updated = true;
                matchedTasks.push({ cycleId: cycle.cycleId, taskId: task.taskId, subNodeId: sub.nodeId, label: sub.title || task.label });
              }
            }
          } else if (task.taskType === 'assigned' || (task.taskType === 'unassigned_slot' && task.pickedNodeId)) {
            const targetUrl = task.taskType === 'assigned' ? task.url : task.pickedUrl;
            const targetId = task.taskType === 'assigned' ? task.nodeId : task.pickedNodeId;
            if (isTaskUrlMatch(targetUrl, targetId)) {
              task.autoMatched = true;
              task.matchedAttemptId = attempt.id || '';
              task.matchedAt = new Date().toISOString();
              task.lastScore = attempt.score || 'Đạt';
              updated = true;
              matchedTasks.push({ cycleId: cycle.cycleId, taskId: task.taskId, label: task.pickedTitle || task.label });
            }
          } else if (task.taskType === 'custom_task' && !task.completed && attTitle) {
            const lbl = String(task.label || '').toLowerCase().trim();
            if (lbl.length >= 6 && (attTitle.includes(lbl) || lbl.includes(attTitle))) {
              task.completed = true;
              task.completedAt = new Date().toISOString();
              task.autoMatched = true;
              updated = true;
              matchedTasks.push({ cycleId: cycle.cycleId, taskId: task.taskId, label: task.label });
            }
          }
        }
      }
    }

    return { updated, roadmap: normalized, matchedTasks };
  }

  /**
   * Xóa 1 bài tập trong ngày
   */
  static deleteLiveTask(rawRoadmap, cycleId, dayIndex, taskId) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    const day = cycle?.homework_schedule?.[dayIndex];
    if (!day || !Array.isArray(day.tasks)) return { updated: false, roadmap: normalized };
    const before = day.tasks.length;
    day.tasks = day.tasks.filter(t => t.taskId !== taskId);
    return { updated: day.tasks.length !== before, roadmap: normalized };
  }

  /**
   * Cập nhật hoàn thành thủ công cho bài ngoài web (custom_task)
   */
  static updateCustomTaskStatus(rawRoadmap, cycleId, taskId, completed, studentNote = '') {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle) return { updated: false, roadmap: normalized };

    for (const day of cycle.homework_schedule || []) {
      const target = (day.tasks || []).find(t => t.taskId === taskId);
      if (target && target.taskType === 'custom_task') {
        target.completed = !!completed;
        target.completedAt = completed ? new Date().toISOString() : null;
        if (typeof studentNote === 'string' && studentNote.trim()) {
          target.studentNote = studentNote.trim();
        }
        return { updated: true, roadmap: normalized, task: target };
      }
    }
    return { updated: false, roadmap: normalized };
  }
}
