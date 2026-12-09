/**
 * listening/js-l/evaluator-l.js - Bộ máy chấm điểm chuyên biệt cho IELTS Listening
 * Nguồn chấm điểm duy nhất (hỗ trợ Gap-fill, MCQ, Map, Choose TWO & Kéo thả Matching/Flowchart)
 */
import { CONFIG } from '../../js/config.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { syncAttemptToCloud } from '../../js/shared/cloud-sync.js';
import { stateManager } from '../../js/state.js';
import {
  evaluateTestAnswers,
  calculateListeningBandScore,
  deriveCompleteAnswers
} from '../../js/shared/ielts-grading.js';

function getStoredListeningBaseAnswers() {
  if (!window.CURRENT_BASE_TEST) return {};
  try {
    return JSON.parse(localStorage.getItem(`ielts_ans_${window.CURRENT_BASE_TEST}`) || '{}');
  } catch (e) {
    return {};
  }
}

export function evaluateListeningAnswersMap(testData) {
  const storedBase = getStoredListeningBaseAnswers();

  const readUserVal = (qKey) => {
    const textInput = document.getElementById(`${qKey}_input_mirror`) || document.getElementById(`${qKey}_input`);
    const radioSelected = document.querySelector(`input[name="${qKey}"]:checked`);
    const selectEl = document.getElementById(`${qKey}_select`);
    const dropzoneEl = document.getElementById(`dropzone_${qKey}`);

    let userVal = '';
    let isChoice = false;
    if (radioSelected) {
      userVal = radioSelected.value.trim();
      isChoice = true;
    } else if (selectEl && selectEl.value) {
      userVal = selectEl.value.trim();
      isChoice = true;
    } else if (dropzoneEl) {
      userVal = String(dropzoneEl.dataset.answer ?? storedBase[qKey] ?? '').trim();
      isChoice = true;
    } else if (textInput) {
      userVal = textInput.value.trim();
    }

    return { textInput, radioSelected, selectEl, dropzoneEl, userVal, isChoice };
  };

  return evaluateTestAnswers(testData || {}, readUserVal);
}

export class TestEvaluatorListening {
  constructor(testData) {
    this.testData = testData || window.TEST_DATA || { answers: {} };
  }

  lockAnswerControls() {
    document.querySelectorAll('#questionBox input.fill-input').forEach(el => {
      if (el.type !== 'hidden') el.disabled = true;
    });
    document.querySelectorAll('#questionBox input[type="radio"], #questionBox input[type="checkbox"], #questionBox select.fill-input').forEach(el => {
      el.disabled = true;
    });
    document.querySelectorAll('#questionBox .dropzone-box').forEach(dz => {
      dz.dataset.locked = '1';
      dz.querySelectorAll('button').forEach(b => { b.style.display = 'none'; });
    });
    document.querySelectorAll('#questionBox .matching-drag-card').forEach(card => {
      card.setAttribute('draggable', 'false');
      card.style.opacity = '0.7';
      card.style.cursor = 'default';
    });
  }

  evaluate() {
    const answers = deriveCompleteAnswers(this.testData);
    const questionsMap = this.testData.questions || {};
    const { results: evalMap, score, total, qKeys } = evaluateListeningAnswersMap({ ...this.testData, answers });
    const details = [];

    const snapshot = {
      inputs: {},
      radios: {},
      selects: {},
      dropzones: {},
      thoughts: {},
      aiResponses: {}
    };

    for (const qKey of qKeys) {
      const entry = evalMap[qKey];
      if (!entry) continue;
      const { textInput, radioSelected, selectEl, dropzoneEl, userVal, isCorrect, expStr, isChooseTwo, duplicateChoice } = entry;
      const thoughtEl = document.getElementById(`${qKey}_thought`);
      const aiBox = document.getElementById(`ai_response_${qKey}`);

      if (textInput) snapshot.inputs[textInput.id] = userVal;
      if (radioSelected) snapshot.radios[qKey] = userVal;
      if (selectEl) snapshot.selects[selectEl.id] = userVal;
      if (dropzoneEl) snapshot.dropzones[qKey] = userVal;
      if (thoughtEl) snapshot.thoughts[thoughtEl.id] = thoughtEl.value;
      if (aiBox && aiBox.innerHTML.trim() !== '') snapshot.aiResponses[aiBox.id] = aiBox.innerHTML;

      // 1. Tô màu ô nhập liệu Gap-fill
      if (textInput && textInput.type !== 'hidden') {
        textInput.style.borderColor = isCorrect ? '#22C55E' : '#EF4444';
        textInput.style.backgroundColor = isCorrect ? '#F0FDF4' : '#FFF5F5';
      }

      // 2. Tô màu ô kéo thả Dropzone
      if (dropzoneEl) {
        dropzoneEl.classList.remove('is-correct', 'is-wrong');
        dropzoneEl.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      }

      // 3. Tô màu hàng bảng Map Labelling
      const mapRow = document.getElementById(`${qKey}_row`);
      if (mapRow) {
        mapRow.style.backgroundColor = isCorrect ? '#F0FDF4' : '#FFF5F5';
      }

      // 4. Tô màu đáp án MCQ
      const cardEl = document.getElementById(`${qKey}_card`);
      if (cardEl) {
        const upperUser = userVal.toUpperCase();
        const officialLetters = expStr.split(/[\/,]/).map(s => s.trim().toUpperCase()).filter(Boolean);
        cardEl.querySelectorAll('.mcq-option-item').forEach(lbl => {
          const letter = (lbl.dataset.letter || lbl.querySelector('.mcq-badge')?.innerText || '').trim().toUpperCase();
          lbl.classList.remove('is-user-correct', 'is-user-wrong', 'is-official-key');
          if (letter === upperUser && isCorrect) lbl.classList.add('is-user-correct');
          else if (letter === upperUser && !isCorrect) lbl.classList.add('is-user-wrong');
          if (!isCorrect && officialLetters.includes(letter)) lbl.classList.add('is-official-key');
        });
      }

      // 5. Hiển thị feedback & giải thích chi tiết
      let feedbackMsg = '';
      if (isCorrect) {
        feedbackMsg = isChooseTwo ? `✓ Đúng! (Nhóm đáp án: ${expStr})` : '✓ Đúng!';
      } else if (duplicateChoice) {
        feedbackMsg = `✗ Sai do chọn trùng đáp án ${userVal} với câu khác trong nhóm! (Đáp án: <b>${expStr}</b>)`;
      } else {
        feedbackMsg = `✗ Sai! Đáp án: <b>${expStr}</b>`;
      }

      const qDiv = document.getElementById(qKey);
      if (qDiv) {
        const resDiv = qDiv.querySelector('.result');
        const expDiv = qDiv.querySelector('.explanation');
        if (isCorrect) {
          if (resDiv) resDiv.innerHTML = "<span class='correct-text' style='color:#16a34a; font-weight:700;'>✓ Đúng</span>";
          qDiv.classList.add('correct-border');
          qDiv.classList.remove('incorrect-border');
        } else {
          if (resDiv) resDiv.innerHTML = `<span class='incorrect-text' style='color:#dc2626; font-weight:700;'>${feedbackMsg}</span>`;
          qDiv.classList.add('incorrect-border');
          qDiv.classList.remove('correct-border');
        }
        if (expDiv) expDiv.style.display = 'block';
      }

      const feedbackEl = document.getElementById(`${qKey}_feedback`);
      if (feedbackEl) {
        const qMeta = questionsMap[qKey] || {};
        let explainHtml = '';
        if (qMeta.explanation && Array.isArray(qMeta.explanation.steps) && qMeta.explanation.steps.length > 0) {
          explainHtml = `
            <div class="q-explanation-box">
              <b style="color:#0369A1; font-size:12.5px; display:block; margin-bottom:3px;">💡 Giải thích chi tiết:</b>
              ${qMeta.explanation.steps.map(s => `<div style="margin-bottom:2px;">${s}</div>`).join('')}
            </div>
          `;
        }
        feedbackEl.style.display = 'block';
        feedbackEl.innerHTML = `
          <div style="font-weight:900; font-size:13px; color:${isCorrect ? '#166534' : '#DC2626'}; margin-bottom:3px;">
            ${feedbackMsg}
          </div>
          ${explainHtml}
        `;
      }

      // 6. Đồng bộ 100% thanh danh sách câu hỏi ở đáy
      const badge = document.getElementById(`badge_${qKey}`);
      if (badge) {
        badge.classList.remove('status-answered', 'status-correct', 'status-incorrect');
        badge.classList.add(isCorrect ? 'status-correct' : 'status-incorrect');
      }

      details.push(`${qKey.toUpperCase()}: ${userVal || 'Trống'} (${isCorrect ? 'ĐÚNG' : 'SAI'})`);
    }

    this.lockAnswerControls();

    const bandScore = calculateListeningBandScore(score, total);
    return { score, total, bandScore, evalMap, details: details.join('\n'), snapshot };
  }

  async submitToCloud(resultData, studentName, studentEmail, timeSpent) {
    const bandSuffix = resultData.bandScore ? ` (Band ${resultData.bandScore})` : '';
    const scoreStr = `${resultData.score}/${resultData.total}${bandSuffix}`;
    const fullPageUrl = 'listening/' + (window.location.pathname.split('/').pop() || 'runner-listening.html') + window.location.search;

    const payload = {
      testTitle: this.testData.title || document.title,
      studentName,
      studentEmail,
      score: scoreStr,
      timeSpent,
      details: resultData.details
    };

    const attemptSnapshot = {
      id: 'attempt_' + Date.now(),
      timestamp: stateManager.getCurrentFormattedTimestamp(),
      ...payload,
      pageUrl: fullPageUrl,
      moduleType: 'listening',
      ...resultData.snapshot
    };

    try {
      stateManager.saveAttempt(attemptSnapshot);
    } catch (e) {
      console.warn('Không thể lưu cache lịch sử tại máy:', e);
    }

    if (CONFIG.AI_AND_SHEET_URL) {
      fetch(CONFIG.AI_AND_SHEET_URL, {
        method: 'POST',
        mode: 'no-cors',
        body: JSON.stringify({ action: 'submit_score', ...payload })
      }).catch(() => {});
    }

    if (CONFIG.DRIVE_STORAGE_URL) {
      fetch(CONFIG.DRIVE_STORAGE_URL, {
        method: 'POST',
        mode: 'no-cors',
        body: JSON.stringify({ action: 'save_attempt', attempt: attemptSnapshot })
      }).catch(() => {});
    }

    this.renderPostSubmissionControls();
  }

  async submitFullTestToCloud(fullResult, studentName, studentEmail, timeSpent) {
    const scoreStr = `${fullResult.totalScore}/${fullResult.totalQuestions} (Band ${fullResult.bandScore})`;
    const fullPageUrl = 'listening/' + (window.location.pathname.split('/').pop() || 'runner-listening.html') + window.location.search;

    const payload = {
      testTitle: fullResult.testTitle,
      studentName,
      studentEmail,
      score: scoreStr,
      timeSpent,
      details: fullResult.details
    };

    const attemptSnapshot = {
      id: 'attempt_full_' + Date.now(),
      timestamp: stateManager.getCurrentFormattedTimestamp(),
      ...payload,
      pageUrl: fullPageUrl,
      moduleType: 'listening'
    };

    try {
      stateManager.saveAttempt(attemptSnapshot);
    } catch (e) {}

    if (CONFIG.AI_AND_SHEET_URL) {
      fetch(CONFIG.AI_AND_SHEET_URL, {
        method: 'POST',
        mode: 'no-cors',
        body: JSON.stringify({ action: 'submit_score', ...payload })
      }).catch(() => {});
    }

    if (CONFIG.DRIVE_STORAGE_URL) {
      fetch(CONFIG.DRIVE_STORAGE_URL, {
        method: 'POST',
        mode: 'no-cors',
        body: JSON.stringify({ action: 'save_attempt', attempt: attemptSnapshot })
      }).catch(() => {});
    }
  }

  renderPostSubmissionControls() {
    if (document.getElementById('btnPostSaveContainer')) return;
    const questionBox = document.querySelector('.question-box');
    if (!questionBox) return;

    const postBox = document.createElement('div');
    postBox.id = 'btnPostSaveContainer';
    postBox.style.cssText = 'margin-top: 25px; padding: 16px; background: var(--bg-subcard); border: 1.5px solid var(--border-color); border-radius: 8px; text-align: center; display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;';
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
      if (confirm('⚠️ Em có chắc muốn xóa hết đáp án để làm lại bài này không?')) {
        stateManager.clearProgress();
        if (window.CURRENT_BASE_TEST) {
          try {
            const storeKey = `ielts_ans_${window.CURRENT_BASE_TEST}`;
            const cur = JSON.parse(localStorage.getItem(storeKey) || '{}');
            Object.keys(this.testData?.answers || {}).forEach(k => delete cur[k]);
            localStorage.setItem(storeKey, JSON.stringify(cur));
          } catch (e) {}
        }
        window.location.href = window.location.pathname + window.location.search;
      }
    });
  }

  savePostReviewUpdate() {
    const user = stateManager.getUser();
    if (!user.email) return;

    const snapshotThoughts = {};
    const snapshotAI = {};

    document.querySelectorAll('.thought-box textarea, .inline-thought-box textarea').forEach(t => snapshotThoughts[t.id] = t.value);
    document.querySelectorAll('.ai-response').forEach(a => {
      if (a.innerHTML.trim() !== '') snapshotAI[a.id] = a.innerHTML;
    });

    const fullPageUrl = 'listening/' + (window.location.pathname.split('/').pop() || 'runner-listening.html') + window.location.search;

    const attemptSnapshot = {
      id: 'attempt_' + Date.now(),
      timestamp: stateManager.getCurrentFormattedTimestamp() + ' (Sau sửa)',
      testTitle: (this.testData.title || document.title) + ' (Sau sửa)',
      pageUrl: fullPageUrl,
      moduleType: 'listening',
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
    } catch (e) {}

    syncAttemptToCloud(attemptSnapshot).catch(() => {});
    showToast('✅ Đã cập nhật thành công Mạch suy nghĩ và Chat AI mới nhất lên Lịch sử!');
  }
}
