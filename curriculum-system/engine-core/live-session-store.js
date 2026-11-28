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
      tasks: (Array.isArray(day?.tasks) ? day.tasks : []).map((t, tIdx) => this.normalizeTaskItem(t, cycleNumber, dIdx, tIdx))
    }));

    const newCycle = {
      cycleId: cycleInput.cycleId || `CYCLE_${Date.now()}_${cycleNumber}`,
      cycleNumber,
      createdAt: nowIso,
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
   * Xóa nguyên 1 chu kỳ khỏi live_session_log
   */
  static deleteLiveCycle(rawRoadmap, cycleId) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const before = normalized.live_session_log.length;
    normalized.live_session_log = normalized.live_session_log.filter(c => c.cycleId !== cycleId);
    return { updated: normalized.live_session_log.length !== before, roadmap: normalized };
  }

  /**
   * Xóa nguyên 1 ngày trong chu kỳ
   */
  static deleteLiveDay(rawRoadmap, cycleId, dayIndex) {
    const normalized = this.normalizeStudentRoadmap(rawRoadmap);
    const cycle = normalized.live_session_log.find(c => c.cycleId === cycleId);
    if (!cycle || !Array.isArray(cycle.homework_schedule) || dayIndex < 0 || dayIndex >= cycle.homework_schedule.length) {
      return { updated: false, roadmap: normalized };
    }
    cycle.homework_schedule.splice(dayIndex, 1);
    return { updated: true, roadmap: normalized };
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
