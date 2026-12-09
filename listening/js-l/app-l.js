/**
 * listening/js-l/app-l.js - Module điều khiển bài thi IELTS Listening Duolingo 3D
 * ĐÃ BỎ 100% BIỂU TƯỢNG FONT AWESOME GÂY LỖI Ô VUÔNG
 */
import '../../js/auth-lock.js';
import { CONFIG } from '../../js/config.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { stateManager } from '../../js/state.js';
import { TestTimer } from '../../js/timer.js';
import { initHighlighting } from '../../js/highlight.js';
import { initResizer } from '../../js/resizer.js';
import { askGemini } from '../../js/ai-assistant.js';
import { initAudioTranscriptSync } from './audio-sync.js';
import { TestEvaluatorListening } from './evaluator-l.js';

let currentFontSize = parseInt(localStorage.getItem('ielts_font_size')) || 15;
applyFontSize(currentFontSize);

function applyFontSize(size) {
  document.documentElement.style.setProperty('--font-size-base', `${size}px`);
  document.querySelectorAll('.passage-box, .question-box').forEach(el => {
    el.style.fontSize = `${size}px`;
  });
}

window.changeFontSize = (delta) => {
  currentFontSize = Math.min(Math.max(currentFontSize + delta, 12), 24);
  applyFontSize(currentFontSize);
  localStorage.setItem('ielts_font_size', currentFontSize);
};

window.toggleTheme = () => {
  const isDark = document.body.classList.toggle('dark-theme');
  localStorage.setItem('ielts_theme', isDark ? 'dark' : 'light');
  const btn = document.getElementById('btnThemeToggle');
  if (btn) btn.innerText = isDark ? 'Chế độ Sáng' : 'Chế độ Tối';
};

window.askGeminiAI = (qId) => askGemini(qId);

export async function initListeningApp() {
  const timer = new TestTimer('timerDisplay', (sec) => {
    if (sec % 5 === 0) collectAndSaveState();
  });
  window.startTimer = () => timer.start();
  window.pauseTimer = () => timer.pause();

  initHighlighting();
  initResizer();
  initAudioTranscriptSync();

  const user = stateManager.getUser();
  const nameInput = document.getElementById('studentNameInput');
  const emailInput = document.getElementById('studentEmailInput');
  if (nameInput && user.name) nameInput.value = user.name;
  if (emailInput && user.email) emailInput.value = user.email;

  const evaluator = new TestEvaluatorListening(window.TEST_DATA);
  window.listeningEvaluator = evaluator;
  window.listeningTimer = timer;

  function showSinglePartScoreModal(evaluation) {
    const modal = document.getElementById('lisModalBackdrop');
    const body = document.getElementById('modalDynamicBody');
    if (!modal || !body || !evaluation) return;

    const qKeys = Object.keys(evaluation.evalMap || {});
    const pct = evaluation.total > 0 ? Math.round((evaluation.score / evaluation.total) * 100) : 0;
    const timeSpent = document.getElementById('timerDisplay')?.innerText || '00:00';
    const matchPart = window.location.href.match(/-p(\d+)/i);
    const curPart = matchPart ? matchPart[1] : '1';

    const escapeH = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rowsHtml = qKeys.map(k => {
      const num = k.replace(/^[a-zA-Z]+/, '');
      const r = evaluation.evalMap[k] || {};
      const ok = !!r.isCorrect;
      return `
        <tr style="background:${ok ? '#F0FDF4' : '#FFF5F5'}; border-bottom:1px solid var(--border-color);">
          <td style="padding:9px; text-align:center; font-weight:800;">${num}</td>
          <td style="padding:9px; font-weight:700; color:${ok ? '#166534' : '#991B1B'};">${r.userVal ? escapeH(r.userVal) : '—'}</td>
          <td style="padding:9px; font-weight:800; color:#166534;">${escapeH(r.expStr || '')}</td>
          <td style="padding:9px; text-align:center; font-weight:900; color:${ok ? '#16A34A' : '#DC2626'};">${ok ? '✓' : '✗'}</td>
        </tr>
      `;
    }).join('');

    body.innerHTML = `
      <div style="text-align:center; margin-bottom:16px;">
        <h2 style="color:#0284C7; font-size:21px; font-weight:900; margin:0 0 8px 0;">🎉 KẾT QUẢ LISTENING PART ${curPart}</h2>
        <div style="display:flex; justify-content:center; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:6px;">
          <div style="background:#F0FDF4; border:2px solid #86EFAC; padding:8px 16px; border-radius:14px;">
            <div style="font-size:11.5px; font-weight:800; color:#166534;">SỐ CÂU ĐÚNG</div>
            <div style="font-size:22px; font-weight:900; color:#15803D;">${evaluation.score} / ${evaluation.total} <span style="font-size:14px;">(${pct}%)</span></div>
          </div>
          <div style="background:#FEF3C7; border:2px solid #FCD34D; padding:8px 16px; border-radius:14px;">
            <div style="font-size:11.5px; font-weight:800; color:#92400E;">BAND QUY ĐỔI (ƯỚC TÍNH)</div>
            <div style="font-size:22px; font-weight:900; color:#B45309;">Band ${evaluation.bandScore}</div>
          </div>
        </div>
        <div style="font-size:13.5px; font-weight:700; color:var(--text-muted);">Thời gian hoàn thành: <b>${escapeH(timeSpent)}</b></div>
      </div>
      <div style="max-height:46vh; overflow-y:auto; border:2px solid var(--border-color); border-radius:14px;">
        <table style="width:100%; border-collapse:collapse; font-size:13.5px;">
          <thead>
            <tr style="background:#FAF7F2; border-bottom:2px solid var(--border-color);">
              <th style="padding:9px; text-align:center; width:46px;">#</th>
              <th style="padding:9px; text-align:left;">Đáp án của em</th>
              <th style="padding:9px; text-align:left;">Đáp án chuẩn</th>
              <th style="padding:9px; text-align:center; width:46px;">KQ</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div style="margin-top:14px; text-align:center;">
        <button type="button" onclick="document.getElementById('lisModalBackdrop').style.display='none'; if(window.submitFullListeningTest) window.submitFullListeningTest();" style="background:linear-gradient(135deg,#4F46E5,#3730A3); color:#fff; border:none; border-bottom:4px solid #1E1B4B; padding:10px 20px; border-radius:12px; font-weight:900; font-size:13.5px; cursor:pointer;">
          🏆 Nộp tổng & Tính Band Score cả 4 Parts (40 câu) →
        </button>
      </div>
    `;
    modal.style.display = 'flex';
  }

  window.checkAnswers = async () => {
    const studentName = nameInput ? nameInput.value.trim() : "";
    const studentEmail = emailInput ? emailInput.value.trim().toLowerCase() : "";

    if (!studentName || !studentEmail) {
      showToast("⚠️ Vui lòng điền Họ tên và Email trước khi nộp bài!");
      return null;
    }

    stateManager.saveUser(studentName, studentEmail);
    timer.stop();

    const evaluation = evaluator.evaluate();
    const scoreStr = `${evaluation.score}/${evaluation.total} • Band ${evaluation.bandScore}`;
    
    const scoreBadge = document.getElementById('scoreBadge');
    const scoreText = document.getElementById('scoreText');
    if (scoreBadge) scoreBadge.style.display = 'block';
    if (scoreText) scoreText.innerText = scoreStr;

    document.body.classList.add('submitted-mode');

    if (window.enableSplitViewAfterSubmit) {
      window.enableSplitViewAfterSubmit(evaluation);
    }

    collectAndSaveState(true, scoreStr);
    await evaluator.submitToCloud(evaluation, studentName, studentEmail, timer.formatTime(timer.seconds));
    showSinglePartScoreModal(evaluation);
    return evaluation;
  };

  function collectAndSaveState(isSubmitted = false, scoreStr = '') {
    if (stateManager.isReviewMode) return;
    const state = {
      seconds: timer.seconds,
      isSubmitted: isSubmitted || document.body.classList.contains('submitted-mode'),
      scoreText: scoreStr || document.getElementById('scoreText')?.innerText || '',
      inputs: {},
      radios: {},
      selects: {},
      dropzones: {},
      thoughts: {},
      aiResponses: {}
    };
    document.querySelectorAll('input.fill-input').forEach(i => state.inputs[i.id] = i.value);
    document.querySelectorAll('input[type="radio"]:checked').forEach(r => state.radios[r.name] = r.value);
    document.querySelectorAll('select.fill-input').forEach(s => state.selects[s.id] = s.value);
    document.querySelectorAll('.dropzone-box').forEach(dz => {
      const qId = dz.id.replace(/^dropzone_/, '');
      if (dz.dataset.answer) state.dropzones[qId] = dz.dataset.answer;
    });
    document.querySelectorAll('.thought-box textarea, .inline-thought-box textarea').forEach(t => state.thoughts[t.id] = t.value);
    document.querySelectorAll('.ai-response').forEach(a => {
      if (a.innerHTML.trim() !== '') state.aiResponses[a.id] = a.innerHTML;
    });
    stateManager.saveTestProgress(state);
  }
  window.collectAndSaveListeningState = collectAndSaveState;

  document.addEventListener('input', () => collectAndSaveState());
  document.addEventListener('change', () => collectAndSaveState());

  const urlParams = new URLSearchParams(window.location.search);
  const attemptId = urlParams.get('attemptId');
  const emailParam = urlParams.get('email');

  if (attemptId && emailParam && CONFIG.DRIVE_STORAGE_URL) {
    try {
      const res = await fetch(CONFIG.DRIVE_STORAGE_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "get_single_attempt", email: emailParam, attemptId: attemptId })
      });
      const data = await res.json();
      if (data?.attempt) {
        restoreReviewMode(data.attempt, timer, evaluator);
        return;
      }
    } catch (e) {
      console.warn("Không thể tải bài làm từ Cloud:", e);
    }
  }

  const saved = stateManager.getSavedProgress();
  if (saved) {
    if (saved.seconds) timer.setTime(saved.seconds);
    if (saved.inputs) {
      Object.entries(saved.inputs).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
        if (String(val || '').trim() !== '') {
          const qId = id.replace(/_input(_mirror)?$/, '');
          document.getElementById(`badge_${qId}`)?.classList.add('status-answered');
        }
      });
    }
    if (saved.radios) {
      Object.entries(saved.radios).forEach(([name, val]) => {
        const el = document.querySelector(`input[name="${name}"][value="${val}"]`);
        if (el) {
          el.checked = true;
          const parentLabel = el.closest('.mcq-option-item');
          if (parentLabel) parentLabel.classList.add('selected');
          document.getElementById(`badge_${name}`)?.classList.add('status-answered');
        }
      });
    }
    if (saved.selects) {
      Object.entries(saved.selects).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
        if (String(val || '').trim() !== '') {
          const qId = id.replace(/_select$/, '');
          document.getElementById(`badge_${qId}`)?.classList.add('status-answered');
        }
      });
    }
    if (saved.dropzones && window.restoreDropzoneAnswer) {
      Object.entries(saved.dropzones).forEach(([qId, key]) => {
        if (key) {
          window.restoreDropzoneAnswer(qId, key);
          document.getElementById(`badge_${qId}`)?.classList.add('status-answered');
        }
      });
    }
    if (window.restoreAllChooseTwoVisuals) window.restoreAllChooseTwoVisuals();
    if (saved.thoughts) Object.entries(saved.thoughts).forEach(([id, val]) => { const el = document.getElementById(id); if (el) el.value = val; });
    if (saved.aiResponses) Object.entries(saved.aiResponses).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'block'; el.innerHTML = val; }
    });

    if (saved.isSubmitted) {
      const evalRes = evaluator.evaluate();
      document.body.classList.add('submitted-mode');
      if (window.enableSplitViewAfterSubmit) window.enableSplitViewAfterSubmit(evalRes);
      const scoreBadge = document.getElementById('scoreBadge');
      const scoreText = document.getElementById('scoreText');
      if (scoreBadge) scoreBadge.style.display = 'block';
      if (scoreText) scoreText.innerText = `${evalRes.score}/${evalRes.total} • Band ${evalRes.bandScore}`;
      evaluator.renderPostSubmissionControls();
    }
  } else if (window.restoreDropzoneAnswer && window.CURRENT_BASE_TEST) {
    // Fallback khôi phục dropzone từ ielts_ans_<baseTest> nếu chưa có saved state riêng
    try {
      const baseAns = JSON.parse(localStorage.getItem(`ielts_ans_${window.CURRENT_BASE_TEST}`) || '{}');
      Object.entries(baseAns).forEach(([qId, key]) => {
        if (key && document.getElementById(`dropzone_${qId}`)) {
          window.restoreDropzoneAnswer(qId, key);
          document.getElementById(`badge_${qId}`)?.classList.add('status-answered');
        }
      });
    } catch (e) {}
  }
}

function restoreReviewMode(attempt, timer, evaluator) {
  stateManager.isReviewMode = true;
  timer.stop();

  const banner = document.createElement('div');
  banner.style.cssText = "background: #FEF3C7; color: #92400E; border: 2px solid #F59E0B; border-bottom: 4px solid #D97706; padding: 12px 18px; font-weight: 800; font-size: 14.5px; border-radius: 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;";
  banner.innerHTML = `
    <span>ĐANG XEM LẠI BÀI (${attempt.timestamp}) — Điểm: <b>${attempt.score}</b> (Học viên: ${attempt.studentName})</span>
    <div style="display:flex; gap:8px;">
      <button type="button" id="btnExitReview" style="background: #EF4444; color: white; border: none; border-bottom: 3px solid #B91C1C; padding: 7px 14px; border-radius: 10px; font-weight: 900; cursor: pointer;">Làm lại bài này</button>
      <a href="../index.html" style="background: #D97706; color: white; border-bottom: 3px solid #B45309; padding: 7px 14px; text-decoration: none; border-radius: 10px; font-weight: 900;">Về Trang chủ</a>
    </div>
  `;
  document.body.insertBefore(banner, document.body.firstChild);

  document.getElementById('btnExitReview')?.addEventListener('click', () => {
    stateManager.clearProgress();
    const cleanUrl = window.location.pathname + `?test=` + (new URLSearchParams(window.location.search).get('test') || '');
    window.location.href = cleanUrl;
  });

  if (attempt.inputs) {
    Object.entries(attempt.inputs).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) { el.value = val; el.disabled = true; }
    });
  }
  if (attempt.radios) {
    Object.entries(attempt.radios).forEach(([name, val]) => {
      const el = document.querySelector(`input[name="${name}"][value="${val}"]`);
      if (el) el.checked = true;
    });
    document.querySelectorAll('input[type="radio"]').forEach(r => r.disabled = true);
  }
  if (attempt.selects) {
    Object.entries(attempt.selects).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) { el.value = val; el.disabled = true; }
    });
  }
  if (attempt.thoughts) {
    Object.entries(attempt.thoughts).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) { el.value = val; el.disabled = true; }
    });
  }
  if (attempt.aiResponses) {
    Object.entries(attempt.aiResponses).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'block'; el.innerHTML = val; }
    });
  }

  evaluator.evaluate();
  if (window.enableSplitViewAfterSubmit) window.enableSplitViewAfterSubmit();

  const scoreBadge = document.getElementById('scoreBadge');
  const scoreText = document.getElementById('scoreText');
  if (scoreBadge) scoreBadge.style.display = 'block';
  if (scoreText) scoreText.innerText = attempt.score;

  document.querySelectorAll('.btn-submit, .btn-full-submit, #btnBottomSubmit, #btnFullSubmitListening').forEach(b => b.remove());
}
