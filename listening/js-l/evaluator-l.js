/**
 * listening/js-l/evaluator-l.js - Bộ máy chấm điểm chuyên biệt cho IELTS Listening
 */
import { CONFIG } from '../../js/config.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { syncAttemptToCloud } from '../../js/shared/cloud-sync.js';
import { stateManager } from '../../js/state.js';

export class TestEvaluatorListening {
  constructor(testData) {
    this.testData = testData || window.TEST_DATA || { answers: {} };
  }

  evaluate() {
    const answers = this.testData.answers;
    let score = 0;
    const total = Object.keys(answers).length;
    const details = [];

    const snapshot = {
      inputs: {},
      radios: {},
      selects: {},
      thoughts: {},
      aiResponses: {}
    };

    const groups = Array.isArray(this.testData.groups) ? this.testData.groups : [];
    const pairedQIds = new Set();
    const pairs = [];

    groups.forEach(group => {
      const gType = String(group.type || '').toLowerCase();
      const gMeta = (String(group.title || '') + ' ' + String(group.instructions || ''))
        .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase();
      const isChooseTwo = gType.includes('mcq_multi') || gType.includes('mcq_two') || gType.includes('choose_two') || gMeta.includes('choose two') || gMeta.includes('choose 2');
      if (isChooseTwo && Array.isArray(group.questionIds) && group.questionIds.length >= 2) {
        pairs.push(group.questionIds);
        group.questionIds.forEach(id => pairedQIds.add(id));
      }
    });

    // Fallback: pair any ungrouped questions whose answers are identical multi-letter arrays (e.g. ["C","E"])
    const arrayGroups = {};
    for (const qKey in answers) {
      if (pairedQIds.has(qKey)) continue;
      const val = answers[qKey];
      if (Array.isArray(val) && val.length > 1 && val.every(v => /^[A-Z]$/i.test(String(v).trim()))) {
        const key = val.map(v => String(v).trim().toUpperCase()).sort().join(',');
        if (!arrayGroups[key]) arrayGroups[key] = [];
        arrayGroups[key].push(qKey);
      }
    }
    Object.values(arrayGroups).forEach(qIdList => {
      if (qIdList.length >= 2) {
        pairs.push(qIdList);
        qIdList.forEach(id => pairedQIds.add(id));
      }
    });

    const evalMap = {};
    const readUserVal = (qKey) => {
      const textInput = document.getElementById(`${qKey}_input_mirror`) || document.getElementById(`${qKey}_input`);
      const radioSelected = document.querySelector(`input[name="${qKey}"]:checked`);
      const selectEl = document.getElementById(`${qKey}_select`);
      let userVal = '';
      if (radioSelected) userVal = radioSelected.value.trim();
      else if (selectEl && selectEl.value) userVal = selectEl.value.trim();
      else if (textInput) userVal = textInput.value.trim();
      return { textInput, radioSelected, selectEl, userVal };
    };

    pairs.forEach(qIdList => {
      const firstExp = answers[qIdList[0]];
      const officialList = Array.isArray(firstExp)
        ? firstExp.map(a => String(a).trim().toUpperCase())
        : qIdList.map(id => String(answers[id] ?? '').trim().toUpperCase()).filter(Boolean);
      const officialCount = {};
      officialList.forEach(ans => { officialCount[ans] = (officialCount[ans] || 0) + 1; });
      const usedCount = {};
      const expDisplay = Array.from(new Set(officialList)).join(' / ');

      qIdList.forEach(qKey => {
        if (!(qKey in answers)) return;
        const { textInput, radioSelected, selectEl, userVal } = readUserVal(qKey);
        const upperVal = userVal.toUpperCase();
        const allowed = officialCount[upperVal] || 0;
        const used = usedCount[upperVal] || 0;
        let isCorrect = false;
        if (upperVal && allowed > used) {
          isCorrect = true;
          usedCount[upperVal] = used + 1;
        }
        evalMap[qKey] = { textInput, radioSelected, selectEl, userVal, isCorrect, expStr: expDisplay || String(answers[qKey] ?? ''), officialSet: officialList };
      });
    });

    for (const qKey in answers) {
      const expected = answers[qKey];
      const thoughtEl = document.getElementById(`${qKey}_thought`);
      const aiBox = document.getElementById(`ai_response_${qKey}`);

      let entry = evalMap[qKey];
      if (!entry) {
        const { textInput, radioSelected, selectEl, userVal } = readUserVal(qKey);
        let isCorrect = false;
        if (userVal && expected) {
          const cleanUser = userVal.toLowerCase().replace(/\s+/g, ' ').trim();
          if (Array.isArray(expected)) {
            isCorrect = expected.map(a => String(a).toLowerCase().replace(/\s+/g, ' ').trim()).includes(cleanUser);
          } else {
            const cleanExp = String(expected).toLowerCase().replace(/\s+/g, ' ').trim();
            isCorrect = cleanUser === cleanExp;
            if (!isCorrect && radioSelected && /^[a-z]$/i.test(cleanUser)) {
              const expLead = cleanExp.match(/^([a-z])[\.\:\)\s]/i);
              if (expLead && expLead[1].toLowerCase() === cleanUser) isCorrect = true;
            }
          }
        }
        const expStr = Array.isArray(expected) ? expected.join(' / ') : String(expected ?? '');
        entry = { textInput, radioSelected, selectEl, userVal, isCorrect, expStr };
      }

      const { textInput, radioSelected, selectEl, userVal, isCorrect, expStr } = entry;

      if (textInput) snapshot.inputs[textInput.id] = userVal;
      if (radioSelected) snapshot.radios[qKey] = userVal;
      if (selectEl) snapshot.selects[selectEl.id] = userVal;
      if (thoughtEl) snapshot.thoughts[thoughtEl.id] = thoughtEl.value;
      if (aiBox && aiBox.innerHTML.trim() !== "") snapshot.aiResponses[aiBox.id] = aiBox.innerHTML;

      if (isCorrect) score++;

      const qDiv = document.getElementById(qKey);
      if (qDiv) {
        const resDiv = qDiv.querySelector('.result');
        const expDiv = qDiv.querySelector('.explanation');
        if (isCorrect) {
          if (resDiv) resDiv.innerHTML = "<span class='correct-text' style='color:#16a34a; font-weight:700;'>✓ Đúng</span>";
          qDiv.classList.add('correct-border');
          qDiv.classList.remove('incorrect-border');
        } else {
          if (resDiv) resDiv.innerHTML = `<span class='incorrect-text' style='color:#dc2626; font-weight:700;'>✗ Sai (Đáp án: <b>${expStr}</b>)</span>`;
          qDiv.classList.add('incorrect-border');
          qDiv.classList.remove('correct-border');
        }
        if (expDiv) expDiv.style.display = 'block';
      }

      const feedbackEl = document.getElementById(`${qKey}_feedback`);
      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.innerHTML = isCorrect
          ? `<span style="color:#16a34a;">✓ Đúng!</span>`
          : `<span style="color:#dc2626;">✗ Sai! Đáp án: <b>${expStr}</b></span>`;
      }

      const cardEl = document.getElementById(`${qKey}_card`);
      if (cardEl) {
        const upperUser = userVal.toUpperCase();
        const upperExp = expStr.toUpperCase();
        cardEl.querySelectorAll('.mcq-option-item').forEach(lbl => {
          const letter = (lbl.dataset.letter || lbl.querySelector('.mcq-badge')?.innerText || '').trim().toUpperCase();
          lbl.classList.remove('is-user-correct', 'is-user-wrong', 'is-official-key');
          if (letter === upperUser && isCorrect) lbl.classList.add('is-user-correct');
          else if (letter === upperUser && !isCorrect) lbl.classList.add('is-user-wrong');
          else if (letter === upperExp && !isCorrect) lbl.classList.add('is-official-key');
        });
      }

      const badge = document.getElementById(`badge_${qKey}`);
      if (badge) {
        badge.classList.toggle('status-correct', isCorrect);
        badge.classList.toggle('status-incorrect', !isCorrect);
      }

      details.push(`${qKey.toUpperCase()}: ${userVal || 'Trống'} (${isCorrect ? 'ĐÚNG' : 'SAI'})`);
    }

    return { score, total, details: details.join('\n'), snapshot };
  }

  async submitToCloud(resultData, studentName, studentEmail, timeSpent) {
    const scoreStr = `${resultData.score}/${resultData.total}`;
    const fullPageUrl = 'listening/' + (window.location.pathname.split('/').pop() || 'runner-listening.html') + window.location.search;

    const payload = {
      testTitle: this.testData.title || document.title,
      studentName,
      studentEmail,
      score: scoreStr,
      timeSpent,
      details: resultData.details
    };

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')} - ${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;

    const attemptSnapshot = {
      id: "attempt_" + Date.now(),
      timestamp: timeStr,
      ...payload,
      pageUrl: fullPageUrl,
      ...resultData.snapshot
    };

    try {
      stateManager.saveAttempt(attemptSnapshot);
    } catch (e) {
      console.warn("Không thể lưu cache lịch sử tại máy:", e);
    }

    if (CONFIG.AI_AND_SHEET_URL) {
      fetch(CONFIG.AI_AND_SHEET_URL, {
        method: "POST",
        mode: "no-cors",
        body: JSON.stringify({ action: "submit_score", ...payload })
      }).catch(() => {});
    }

    if (CONFIG.DRIVE_STORAGE_URL) {
      fetch(CONFIG.DRIVE_STORAGE_URL, {
        method: "POST",
        mode: "no-cors",
        body: JSON.stringify({ action: "save_attempt", attempt: attemptSnapshot })
      }).catch(() => {});
    }

    this.renderPostSubmissionControls();
  }

  renderPostSubmissionControls() {
    if (document.getElementById('btnPostSaveContainer')) return;
    const questionBox = document.querySelector('.question-box');
    if (!questionBox) return;

    const postBox = document.createElement('div');
    postBox.id = 'btnPostSaveContainer';
    postBox.style.cssText = "margin-top: 25px; padding: 16px; background: var(--bg-subcard); border: 1.5px solid var(--border-color); border-radius: 8px; text-align: center; display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;";
    postBox.innerHTML = `
      <button type="button" id="btnPostSave" style="background: #16a34a; color: white; border: none; padding: 10px 18px; font-weight: 700; font-size: 14px; border-radius: 6px; cursor: pointer;">
        💾 Lưu vào lịch sử (Bản Sau sửa)
      </button>
      <button type="button" id="btnResetTest" style="background: #ef4444; color: white; border: none; padding: 10px 18px; font-weight: 700; font-size: 14px; border-radius: 6px; cursor: pointer;">
        🔄 Xóa hết để làm lại từ đầu
      </button>
    `;
    questionBox.appendChild(postBox);

    document.getElementById('btnPostSave')?.addEventListener('click', () => this.savePostReviewUpdate());
    document.getElementById('btnResetTest')?.addEventListener('click', () => {
      if (confirm("⚠️ Em có chắc muốn xóa hết đáp án để làm lại bài này không?")) {
        stateManager.clearProgress();
        window.location.href = window.location.pathname + window.location.search;
      }
    });
  }

  savePostReviewUpdate() {
    const user = stateManager.getUser();
    if (!user.email) return;

    const snapshotThoughts = {};
    const snapshotAI = {};

    document.querySelectorAll('.thought-box textarea').forEach(t => snapshotThoughts[t.id] = t.value);
    document.querySelectorAll('.ai-response').forEach(a => {
      if (a.innerHTML.trim() !== '') snapshotAI[a.id] = a.innerHTML;
    });

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')} - ${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;
    const fullPageUrl = 'listening/' + (window.location.pathname.split('/').pop() || 'runner-listening.html') + window.location.search;

    const attemptSnapshot = {
      id: "attempt_" + Date.now(),
      timestamp: timeStr + " (Sau sửa)",
      testTitle: (this.testData.title || document.title) + " (Sau sửa)",
      pageUrl: fullPageUrl,
      studentName: user.name,
      studentEmail: user.email,
      score: document.getElementById('scoreText')?.innerText || '',
      timeSpent: document.getElementById('timerDisplay')?.innerText || '',
      inputs: {},
      radios: {},
      selects: {},
      thoughts: snapshotThoughts,
      aiResponses: snapshotAI
    };

    document.querySelectorAll('input.fill-input').forEach(i => attemptSnapshot.inputs[i.id] = i.value);
    document.querySelectorAll('input[type="radio"]:checked').forEach(r => attemptSnapshot.radios[r.name] = r.value);
    document.querySelectorAll('select.fill-input').forEach(s => attemptSnapshot.selects[s.id] = s.value);

    try {
      stateManager.saveAttempt(attemptSnapshot);
    } catch(e) {}

    // Gửi lên Google Drive qua module dùng chung
    syncAttemptToCloud(attemptSnapshot).catch(() => {});

    showToast("✅ Đã cập nhật thành công bài sửa vào Lịch sử!");
  }
}
