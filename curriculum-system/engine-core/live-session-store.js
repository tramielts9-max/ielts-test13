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
   * Chuẩn hóa từng task theo 3 loại: assigned | unassigned_slot | custom_task
   */
  static normalizeTaskItem(task = {}, cycleNumber = 1, dayIndex = 0, taskIndex = 0) {
    const validTypes = ['assigned', 'unassigned_slot', 'custom_task'];
    const taskType = validTypes.includes(task.taskType) ? task.taskType : 'custom_task';

    return {
      taskId: task.taskId || `T_C${cycleNumber}_D${dayIndex}_N${taskIndex}_${Math.random().toString(36).slice(2, 6)}`,
      taskType,
      skill: String(task.skill || 'vocab').toLowerCase().trim(),
      label: String(task.label || task.title || 'Nhiệm vụ học tập').trim(),
      // Cho loại A (assigned) hoặc loại B sau khi HS pick (locked):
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
      studentNote: task.studentNote ? String(task.studentNote) : ''
    };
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
        target.lockedAt = new Date().toISOString();
        return { updated: true, roadmap: normalized, task: target };
      }
    }
    return { updated: false, roadmap: normalized };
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
