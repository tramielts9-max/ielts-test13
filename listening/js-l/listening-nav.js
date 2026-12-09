/**
 * listening/js-l/listening-nav.js - Thanh điều hướng đáy & Modal Answer Sheet IELTS Listening
 */
import { calculateListeningBandScore } from '../../js/shared/ielts-grading.js';

export { calculateListeningBandScore };

export function initListeningNavigation() {
  if (document.getElementById('listeningBottomBar')) return;

  const testData = window.TEST_DATA || { answers: {} };
  const qKeys = Object.keys(testData.answers || {});
  if (qKeys.length === 0) return;

  const bottomBar = document.createElement('div');
  bottomBar.id = 'listeningBottomBar';
  bottomBar.className = 'bottom-nav-bar';

  let currentPartNum = 1;
  const matchPart = window.location.href.match(/-p(\d+)/i);
  if (matchPart) currentPartNum = parseInt(matchPart[1], 10);

  let partsHtml = '';
  for (let p = 1; p <= 4; p++) {
    if (p === currentPartNum) {
      const buttonsHtml = qKeys.map(k => {
        const num = k.replace(/^[a-zA-Z]+/, '');
        return `<button type="button" class="q-badge-btn" id="badge_${k}" data-q="${k}">${num}</button>`;
      }).join(' ');

      partsHtml += `
        <div class="part-nav-group active-part">
          <b>Part ${p}:</b> ${buttonsHtml}
        </div>
      `;
    } else {
      const targetUrl = window.location.href.replace(new RegExp(`-p${currentPartNum}`, 'i'), `-p${p}`);
      partsHtml += `
        <div class="part-nav-group inactive-part" onclick="if(window.collectAndSaveListeningState) window.collectAndSaveListeningState(); window.location.href='${targetUrl}'">
          <b>Part ${p}:</b> <i>10 questions</i>
        </div>
      `;
    }
  }

  bottomBar.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px;">
      <button type="button" class="btn-nav-arrow" id="btnPrevQ" title="Câu trước">←</button>
      <button type="button" class="btn-nav-arrow" id="btnNextQ" title="Câu sau">→</button>
    </div>

    <div class="parts-container">
      ${partsHtml}
    </div>

    <div style="display: flex; align-items: center; gap: 8px;">
      <button type="button" class="btn-sheet-toggle" id="btnOpenSheet" title="Xem bảng đáp án">
        📋 Answer Sheet
      </button>
      <button type="button" class="btn-submit-bar" id="btnBottomSubmit">
        Nộp Part này
      </button>
      <button type="button" class="btn-full-submit-bar" id="btnFullSubmitListening" title="Chấm tổng hợp cả 4 Parts (40 câu) và quy đổi IELTS Band Score" style="background:linear-gradient(135deg,#4F46E5 0%,#3730A3 100%); color:#fff; border:none; border-bottom:4px solid #1E1B4B; padding:8px 14px; border-radius:12px; font-weight:900; font-size:13px; cursor:pointer; white-space:nowrap;">
        Nộp tổng 4 Parts →
      </button>
    </div>
  `;

  document.body.appendChild(bottomBar);

  const modalWrapper = document.createElement('div');
  modalWrapper.id = 'lisModalBackdrop';
  modalWrapper.className = 'modal-backdrop';
  modalWrapper.innerHTML = `
    <div class="modal-content-card" style="background:#FFFFFF; width:100%; max-width:660px; max-height:88vh; border-radius:22px; border:2.5px solid var(--border-color); border-bottom:6px solid var(--border-shadow); padding:24px; position:relative; overflow-y:auto;">
      <button type="button" class="modal-close-btn" id="btnCloseModal" style="position:absolute; top:14px; right:18px; background:transparent; border:none; font-size:22px; cursor:pointer; color:var(--text-muted); font-weight:900;">✕</button>
      <div id="modalDynamicBody"></div>
    </div>
  `;
  document.body.appendChild(modalWrapper);

  let activeQIndex = 0;
  function scrollToQuestion(index) {
    if (index < 0 || index >= qKeys.length) return;
    activeQIndex = index;
    const targetId = qKeys[index];
    const el = document.getElementById(targetId) || document.getElementById(`${targetId}_card`) || document.getElementById(`${targetId}_row`) || document.getElementById(`${targetId}_input_mirror`) || document.getElementById(`${targetId}_input`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const inputEl = document.getElementById(`${targetId}_input_mirror`) || document.getElementById(`${targetId}_input`);
      if (inputEl && inputEl.type !== 'hidden') setTimeout(() => inputEl.focus(), 300);
    }
  }

  qKeys.forEach((k, idx) => {
    document.getElementById(`badge_${k}`)?.addEventListener('click', () => scrollToQuestion(idx));
  });

  document.getElementById('btnPrevQ')?.addEventListener('click', () => scrollToQuestion(activeQIndex - 1));
  document.getElementById('btnNextQ')?.addEventListener('click', () => scrollToQuestion(activeQIndex + 1));

  document.getElementById('btnOpenSheet')?.addEventListener('click', () => {
    openAnswerSheetModal(qKeys);
  });

  document.getElementById('btnCloseModal')?.addEventListener('click', () => {
    modalWrapper.style.display = 'none';
  });
  modalWrapper.addEventListener('click', (e) => {
    if (e.target === modalWrapper) modalWrapper.style.display = 'none';
  });

  document.getElementById('btnBottomSubmit')?.addEventListener('click', () => {
    if (window.checkAnswers) window.checkAnswers();
  });

  document.getElementById('btnFullSubmitListening')?.addEventListener('click', () => {
    if (window.submitFullListeningTest) window.submitFullListeningTest();
  });
}

function openAnswerSheetModal(qKeys) {
  const modal = document.getElementById('lisModalBackdrop');
  const body = document.getElementById('modalDynamicBody');
  if (!modal || !body) return;

  let rowsHtml = '';
  qKeys.forEach(k => {
    const num = k.replace(/^[a-zA-Z]+/, '');
    const textInput = document.getElementById(`${k}_input_mirror`) || document.getElementById(`${k}_input`);
    const radio = document.querySelector(`input[name="${k}"]:checked`);
    const select = document.getElementById(`${k}_select`);
    const dropzone = document.getElementById(`dropzone_${k}`);
    const val = radio ? radio.value.trim()
      : (select && select.value ? select.value.trim()
      : (dropzone && dropzone.dataset.answer ? dropzone.dataset.answer.trim()
      : (textInput ? textInput.value.trim() : '')));

    rowsHtml += `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 14px; font-weight: 700; width: 60px; text-align: center;">${num}</td>
        <td style="padding: 10px 14px; color: ${val ? '#0f172a' : '#94a3b8'}; font-weight: 600;">
          ${val || '<i style="color:#cbd5e1; font-weight: normal;">(Chưa trả lời)</i>'}
        </td>
      </tr>
    `;
  });

  body.innerHTML = `
    <h3 style="margin: 0 0 14px 0; font-size: 16px; color: #0f172a;">📋 Review Answer Sheet</h3>
    <div style="max-height: 55vh; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <thead>
          <tr style="background: #f8fafc; border-bottom: 1.5px solid #e2e8f0;">
            <th style="padding: 10px; width: 60px;">#</th>
            <th style="padding: 10px; text-align: left;">Câu trả lời của bạn</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  modal.style.display = 'flex';
}
