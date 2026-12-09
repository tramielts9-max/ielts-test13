/**
 * reading/js-r/runner-loader.js
 * MODULE TẢI ĐỀ THI, ĐIỀU HƯỚNG PASSAGE (CAM / VOL / SƯU TẦM / KỸ NĂNG / GRADED A2-B1-B2) & MODAL ĐÁP ÁN
 * (TÁCH NGUYÊN VẸN TỪ reading/runner-reading.html THEO MÔ HÌNH GATEWAY)
 */

import { buildReadingHtml } from './reading-builder.js';
import { initReadingApp } from './app-r.js';
import { evaluateReadingAnswersMap } from './evaluator-r.js';
import { applySkillFilter } from './skill-filter.js';
import { showToast } from '../../js/shared/ui-toast.js';
import { stateManager } from '../../js/state.js';
import {
  deriveCompleteAnswers,
  evaluateTestAnswers,
  calculateReadingBandScore
} from '../../js/shared/ielts-grading.js';

function escapeHtml(str) {
  try {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  } catch (e) {
    return '';
  }
}

async function fetchManifestSafe() {
  try {
    const res = await fetch(`data-r/collection-manifest.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

async function fetchGradedManifestSafe() {
  const candidates = [
    `data-r/graded-manifest.json?t=${Date.now()}`,
    `data-r/graded/graded-manifest.json?t=${Date.now()}`
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch (e) {}
  }
  return null;
}

function parseGradedFileInfo(fileName) {
  const m = String(fileName || '').match(/^(a2|b1|b2)-([123])(\d{2})$/i);
  if (!m) return null;
  const level = m[1].toLowerCase();
  return {
    level,
    cefr: level.toUpperCase(),
    passageNum: parseInt(m[2], 10) || 1,
    suffix: m[3],
    code: `${level}-${m[2]}${m[3]}`
  };
}

function buildCandidateUrls(testId) {
  const raw = String(testId || '').replace(/\.json$/i, '');
  const fileName = raw.includes('/') ? raw.split('/').pop() : raw;
  const folderName = fileName.replace(/-p\d+.*$/i, '');

  const urls = [
    `data-r/${folderName}/${fileName}.json`,
    `data-r/${fileName}.json`,
    `${raw}.json`,
    `data-r/${raw}.json`,
    `../data/${folderName}/${fileName}.json`
  ];

  const stMatch = fileName.match(/^st-([123])(\d{2})$/i);
  if (stMatch) {
    urls.unshift(`data-r/collection/p${stMatch[1]}/${fileName}.json`);
  }

  const gradedInfo = parseGradedFileInfo(fileName);
  if (gradedInfo) {
    urls.unshift(`data-r/graded/${gradedInfo.level}/${gradedInfo.code}.json`);
    if (raw.includes('/')) {
      urls.unshift(`${raw}.json`);
    }
  }

  return { raw, fileName, urls: Array.from(new Set(urls)) };
}

function detectCurrentPassageNum(fileName) {
  const matchStandard = fileName.match(/-p(\d+)/i);
  if (matchStandard) return parseInt(matchStandard[1], 10) || 1;
  const matchSt = fileName.match(/^st-([123])\d{2}$/i);
  if (matchSt) return parseInt(matchSt[1], 10) || 1;
  const gradedInfo = parseGradedFileInfo(fileName);
  if (gradedInfo) return gradedInfo.passageNum;
  return 1;
}

function buildSiblingUrl(currentHref, fileName, currentPassageNum, targetPassageNum) {
  try {
    if (/-p\d+/i.test(fileName)) {
      return currentHref.replace(new RegExp(`-p${currentPassageNum}`, 'i'), `-p${targetPassageNum}`);
    }
    const stMatch = fileName.match(/^st-([123])(\d{2})$/i);
    if (stMatch) {
      const suffix = stMatch[2];
      return currentHref
        .replace(new RegExp(`p${stMatch[1]}(?=/st-)`, 'i'), `p${targetPassageNum}`)
        .replace(new RegExp(`st-${stMatch[1]}${suffix}`, 'i'), `st-${targetPassageNum}${suffix}`);
    }
    const gradedInfo = parseGradedFileInfo(fileName);
    if (gradedInfo) {
      return currentHref.replace(
        new RegExp(`${gradedInfo.level}-${gradedInfo.passageNum}${gradedInfo.suffix}`, 'i'),
        `${gradedInfo.level}-${targetPassageNum}${gradedInfo.suffix}`
      );
    }
  } catch (e) {}
  return currentHref;
}

export async function initReadingRunner() {
  const params = new URLSearchParams(window.location.search);
  const testId = params.get('test');
  const skillParam = params.get('skill') || '';

  if (!testId) {
    showToast('⚠️ Không tìm thấy mã đề thi!');
    window.location.href = 'reading.html';
    return;
  }

  const { fileName, urls } = buildCandidateUrls(testId);
  const gradedInfo = parseGradedFileInfo(fileName);

  // Tự động cập nhật nút "← Danh mục Đề" về đúng tab Graded (A2/B1/B2) nếu đang làm bài Graded
  if (gradedInfo) {
    try {
      const backLink = document.querySelector('a[href="reading.html"]');
      if (backLink) {
        backLink.setAttribute('href', `reading.html?series=graded&level=${encodeURIComponent(gradedInfo.level)}`);
      }
    } catch (e) {}
  }

  let rawData = null;

  for (const url of urls) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        rawData = await res.json();
        break;
      }
    } catch (e) {}
  }

  if (!rawData) {
    const mainContainer = document.getElementById('mainContainer');
    if (mainContainer) {
      mainContainer.innerHTML = `
        <div style="padding: 40px; text-align: center; width: 100%; background:#FFFFFF; border-radius:20px; border:2px solid var(--border-color);">
          <h3 style="color: #DC2626; font-size:18px;">❌ Không tìm thấy file: <code>${escapeHtml(fileName)}.json</code></h3>
          <p style="color: var(--text-muted); font-size:14px;">Hãy kiểm tra lại xem file đã được nạp vào thư mục <code>reading/data-r/</code> (hoặc <code>reading/data-r/collection/</code>, <code>reading/data-r/graded/</code>) chưa.</p>
          <a href="${gradedInfo ? `reading.html?series=graded&level=${encodeURIComponent(gradedInfo.level)}` : 'reading.html'}" style="color:#8B1518; font-weight:800;">← Quay về danh mục đề đọc</a>
        </div>
      `;
    }
    return;
  }

  const filterRes = applySkillFilter(rawData, skillParam);
  const data = filterRes.data;

  document.title = data.title || 'IELTS Reading Test';
  const titleEl = document.getElementById('testTitleHeader');
  if (titleEl) titleEl.innerText = data.title || 'IELTS Reading Test';

  const passageBox = document.getElementById('passageBox');
  if (passageBox) passageBox.innerHTML = data.passageHtml || '';

  const questionBox = document.getElementById('questionBox');
  if (questionBox && data.questions) {
    const warnBanner = filterRes.warning
      ? `<div style="background:#FEF3C7; color:#92400E; border:1.5px solid #F59E0B; border-radius:12px; padding:10px 14px; margin-bottom:14px; font-weight:800; font-size:13px;">⚠️ ${escapeHtml(filterRes.warning)}</div>`
      : '';
    questionBox.innerHTML = warnBanner + buildReadingHtml(data);
  }

  const derivedAnswers = deriveCompleteAnswers(data);

  window.TEST_DATA = {
    title: data.title || 'IELTS Reading Test',
    answers: derivedAnswers,
    groups: data.groups || [],
    questions: data.questions || {}
  };

  if (filterRes.isSkillMode) {
    const fullBtn = document.getElementById('btnFullSubmit');
    if (fullBtn) fullBtn.style.display = 'none';
  }

  const qKeys = Object.keys(window.TEST_DATA.answers || {});
  const passagesContainer = document.getElementById('passagesNavContainer');
  let currentActiveIndex = 0;
  const currentPassageNum = detectCurrentPassageNum(fileName);

  if (passagesContainer) {
    const badgesHtml = qKeys.map((k, idx) => {
      const num = k.replace(/^[a-zA-Z]+/, '');
      return `<button type="button" class="q-badge-btn" id="badge_${k}" data-idx="${idx}">${num}</button>`;
    }).join('');

    let passagesHtml = '';

    if (filterRes.isSkillMode && filterRes.skillTag) {
      passagesHtml = `
        <div class="passage-group-tab active-tab">
          <b style="color:#8B1518; margin-right:4px;">🎯 ${escapeHtml(filterRes.skillLabel)}:</b> ${badgesHtml}
        </div>
        <div id="nextSkillPassageSlot" style="display:inline-flex; align-items:center;"></div>
      `;
      passagesContainer.innerHTML = passagesHtml;

      if (gradedInfo) {
        fetchGradedManifestSafe().then(gManifest => {
          try {
            const slot = document.getElementById('nextSkillPassageSlot');
            if (!slot || !Array.isArray(gManifest?.items)) return;
            const sameSkillList = gManifest.items
              .filter(it => it && String(it.level).toLowerCase() === gradedInfo.level && Array.isArray(it.skills) && it.skills.includes(filterRes.skillTag))
              .sort((a, b) => Number(a.originCode || 0) - Number(b.originCode || 0));
            const curIdx = sameSkillList.findIndex(it => String(it.code).toLowerCase() === gradedInfo.code);
            const nextItem = (curIdx >= 0 && curIdx + 1 < sameSkillList.length) ? sameSkillList[curIdx + 1] : null;
            if (nextItem) {
              const nextUrl = `runner-reading.html?test=${encodeURIComponent(nextItem.filePath)}&level=${encodeURIComponent(gradedInfo.level)}&skill=${encodeURIComponent(filterRes.skillTag)}`;
              slot.innerHTML = `<div class="passage-group-tab inactive-tab" onclick="window.location.href='${nextUrl}'"><b>Bài ${escapeHtml(gradedInfo.cefr)} tiếp cùng dạng (${escapeHtml(nextItem.originCode || nextItem.code)}) →</b></div>`;
            }
          } catch (e) {}
        });
      } else {
        fetchManifestSafe().then(manifest => {
          try {
            const slot = document.getElementById('nextSkillPassageSlot');
            if (!slot || !manifest?.passages) return;
            const currentSt = fileName.match(/^st-(\d{3})$/i)?.[1] || '';
            const sameSkillList = Object.values(manifest.passages)
              .filter(p => p && Number(p.passageNum) === currentPassageNum && Array.isArray(p.skills) && p.skills.includes(filterRes.skillTag))
              .sort((a, b) => Number(a.code) - Number(b.code));
            const curIdx = sameSkillList.findIndex(p => String(p.code) === currentSt);
            const nextPsg = (curIdx >= 0 && curIdx + 1 < sameSkillList.length) ? sameSkillList[curIdx + 1] : null;
            if (nextPsg) {
              const nextUrl = `runner-reading.html?test=${encodeURIComponent(nextPsg.filePath)}&skill=${encodeURIComponent(filterRes.skillTag)}`;
              slot.innerHTML = `<div class="passage-group-tab inactive-tab" onclick="window.location.href='${nextUrl}'"><b>Bài tiếp cùng dạng (Mã ${escapeHtml(nextPsg.code)}) →</b></div>`;
            }
          } catch (e) {}
        });
      }
    } else {
      const gradedCountHintMap = { a2: 'A2 • ~8 câu', b1: 'B1 • ~10 câu', b2: 'B2 • 12 câu' };
      const inactiveHint = gradedInfo ? (gradedCountHintMap[gradedInfo.level] || gradedInfo.cefr) : '13-14 câu';

      for (let p = 1; p <= 3; p++) {
        if (p === currentPassageNum) {
          passagesHtml += `
            <div class="passage-group-tab active-tab">
              <b style="color:#8B1518; margin-right:4px;">${gradedInfo ? `${escapeHtml(gradedInfo.cefr)} • ` : ''}Passage ${p}:</b> ${badgesHtml}
            </div>
          `;
        } else {
          const targetUrl = buildSiblingUrl(window.location.href, fileName, currentPassageNum, p);
          passagesHtml += `
            <div class="passage-group-tab inactive-tab" onclick="if(window.collectAndSaveReadingState) window.collectAndSaveReadingState(); window.location.href='${targetUrl}'">
              <b>Passage ${p}</b> (${escapeHtml(inactiveHint)})
            </div>
          `;
        }
      }
      passagesContainer.innerHTML = passagesHtml;
    }

    function scrollToQ(idx) {
      if (idx < 0 || idx >= qKeys.length) return;
      currentActiveIndex = idx;
      const targetId = qKeys[idx];
      const el = document.getElementById(targetId) || document.getElementById(`${targetId}_input`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const inputEl = document.getElementById(`${targetId}_input`);
        if (inputEl && inputEl.type !== 'hidden') setTimeout(() => inputEl.focus(), 250);
      }
    }

    qKeys.forEach((k, idx) => {
      document.getElementById(`badge_${k}`)?.addEventListener('click', () => scrollToQ(idx));
    });

    document.getElementById('btnPrevQ')?.addEventListener('click', () => scrollToQ(currentActiveIndex - 1));
    document.getElementById('btnNextQ')?.addEventListener('click', () => scrollToQ(currentActiveIndex + 1));
  }

  const modalBackdrop = document.getElementById('readingModalBackdrop');
  const modalBody = document.getElementById('modalDynamicBody');
  document.getElementById('btnOpenSheet')?.addEventListener('click', () => {
    if (!modalBody || !modalBackdrop) return;
    let rowsHtml = '';
    qKeys.forEach(k => {
      const num = k.replace(/^[a-zA-Z]+/, '');
      const textInp = document.getElementById(`${k}_input`);
      const radio = document.querySelector(`input[name="${k}"]:checked`);
      const val = radio ? radio.value.trim() : (textInp ? textInp.value.trim() : '');

      rowsHtml += `
        <tr style="border-bottom: 1px solid var(--border-color);">
          <td style="padding: 10px 14px; font-weight:800; width:50px; text-align:center;">${num}</td>
          <td style="padding: 10px 14px; color: ${val ? '#261F1D' : '#756D68'}; font-weight:700;">
            ${val ? escapeHtml(val) : '<span style="color:#94A3B8; font-style:italic;">(Chưa trả lời)</span>'}
          </td>
        </tr>
      `;
    });

    modalBody.innerHTML = `
      <h3 style="margin-top:0; font-size:18px; font-weight:900; color:#8B1518;">📋 Bảng Đáp Án - ${gradedInfo ? `${escapeHtml(gradedInfo.cefr)} • ` : ''}Passage ${currentPassageNum}</h3>
      <div style="max-height: 55vh; overflow-y: auto; border: 2px solid var(--border-color); border-radius: 14px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14.5px;">
          <thead>
            <tr style="background:#FAF7F2; border-bottom:2px solid var(--border-color);">
              <th style="padding: 10px; width:50px;">#</th>
              <th style="padding: 10px; text-align:left;">Đáp án của em</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    modalBackdrop.style.display = 'flex';
  });

  document.getElementById('btnCloseModal')?.addEventListener('click', () => {
    if (modalBackdrop) modalBackdrop.style.display = 'none';
  });
  modalBackdrop?.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) modalBackdrop.style.display = 'none';
  });

  await initReadingApp();

  const originalCheckAnswers = window.checkAnswers;
  window.checkAnswers = async function() {
    let evalResult = null;
    if (typeof originalCheckAnswers === 'function') evalResult = await originalCheckAnswers();
    if (!evalResult || !modalBody || !modalBackdrop) return;

    const evalMap = evalResult.evalMap || evaluateReadingAnswersMap(window.TEST_DATA);
    let correctCount = 0;
    let tableRows = '';

    qKeys.forEach(k => {
      const num = k.replace(/^[a-zA-Z]+/, '');
      const res = evalMap[k] || {};
      const val = res.userVal || '';
      const isCorrect = !!res.isCorrect;

      if (isCorrect) correctCount++;

      const expStr = res.expStr || '';
      tableRows += `
        <tr style="background: ${isCorrect ? '#F0FDF4' : '#FFF5F5'}; border-bottom: 1px solid var(--border-color);">
          <td style="padding: 10px; text-align: center; font-weight: 800;">${num}</td>
          <td style="padding: 10px; font-weight: 700; color: ${isCorrect ? '#166534' : '#991B1B'};">${val ? escapeHtml(val) : '—'}</td>
          <td style="padding: 10px; font-weight: 800; color: #166534;">${escapeHtml(expStr)}</td>
          <td style="padding: 10px; text-align: center; font-weight: 900; color: ${isCorrect ? '#16A34A' : '#DC2626'};">${isCorrect ? '✓' : '✗'}</td>
        </tr>
      `;
    });

    const total = qKeys.length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const bandScore = calculateReadingBandScore(correctCount, total);
    const timeSpent = document.getElementById('timerDisplay')?.innerText || '00:00';

    modalBody.innerHTML = `
      <div style="text-align: center; margin-bottom: 16px;">
        <h2 style="color: #8B1518; font-size: 22px; font-weight:900; margin: 0 0 8px 0;">🎉 KẾT QUẢ PASSAGE ${currentPassageNum}</h2>
        <div style="display:flex; justify-content:center; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:6px;">
          <div style="background:#F0FDF4; border:2px solid #86EFAC; padding:8px 16px; border-radius:14px;">
            <div style="font-size:11.5px; font-weight:800; color:#166534;">SỐ CÂU ĐÚNG</div>
            <div style="font-size:22px; font-weight:900; color:#15803D;">${correctCount} / ${total} <span style="font-size:14px;">(${pct}%)</span></div>
          </div>
          <div style="background:#FEF3C7; border:2px solid #FCD34D; padding:8px 16px; border-radius:14px;">
            <div style="font-size:11.5px; font-weight:800; color:#92400E;">BAND QUY ĐỔI (ƯỚC TÍNH)</div>
            <div style="font-size:22px; font-weight:900; color:#B45309;">Band ${bandScore}</div>
          </div>
        </div>
        <div style="font-size: 13.5px; font-weight: 700; color: var(--text-muted);">Thời gian hoàn thành: <b>${escapeHtml(timeSpent)}</b></div>
      </div>

      <div style="max-height: 46vh; overflow-y: auto; border: 2px solid var(--border-color); border-radius: 14px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <thead>
            <tr style="background: #FAF7F2; border-bottom: 2px solid var(--border-color);">
              <th style="padding: 10px; text-align: center; width:46px;">#</th>
              <th style="padding: 10px; text-align: left;">Đáp án của em</th>
              <th style="padding: 10px; text-align: left;">Đáp án chuẩn</th>
              <th style="padding: 10px; text-align: center; width:46px;">KQ</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
      ${!filterRes.isSkillMode ? `
        <div style="margin-top:14px; text-align:center;">
          <button type="button" onclick="window.submitFullReadingTest()" style="background:linear-gradient(135deg,#4F46E5,#3730A3); color:#fff; border:none; border-bottom:4px solid #1E1B4B; padding:10px 20px; border-radius:12px; font-weight:900; font-size:13.5px; cursor:pointer;">
            🏆 Nộp tổng & Tính Band Score cả 3 Passages →
          </button>
        </div>
      ` : ''}
    `;
    modalBackdrop.style.display = 'flex';
  };

  async function fetchPassageJsonByTestId(targetTestId) {
    const { urls: candUrls } = buildCandidateUrls(targetTestId);
    for (const u of candUrls) {
      try {
        const res = await fetch(`${u}?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch (e) {}
    }
    return null;
  }

  window.submitFullReadingTest = async function() {
    if (filterRes.isSkillMode) {
      if (window.checkAnswers) await window.checkAnswers();
      return;
    }

    const nameInput = document.getElementById('studentNameInput');
    const emailInput = document.getElementById('studentEmailInput');
    const studentName = nameInput ? nameInput.value.trim() : '';
    const studentEmail = emailInput ? emailInput.value.trim().toLowerCase() : '';

    if (!studentName || !studentEmail) {
      showToast('⚠️ Vui lòng điền Họ tên và Email trước khi nộp tổng!');
      return;
    }

    stateManager.saveUser(studentName, studentEmail);
    if (window.collectAndSaveReadingState) window.collectAndSaveReadingState();
    if (window.readingTimer) window.readingTimer.stop();

    if (modalBody && modalBackdrop) {
      modalBody.innerHTML = `<div style="text-align:center; padding:30px; font-weight:800; color:#4F46E5;">⏳ Đang tổng hợp và chấm điểm cả 3 Passages...</div>`;
      modalBackdrop.style.display = 'flex';
    }

    // Chấm & khóa Passage hiện tại ngay trên giao diện
    let currentEval = null;
    if (window.readingEvaluator) {
      currentEval = window.readingEvaluator.evaluate();
      document.body.classList.add('submitted-mode');
      document.getElementById('passageBox')?.classList.add('submitted');
      const curScoreStr = `${currentEval.score}/${currentEval.total} • Band ${currentEval.bandScore}`;
      const scoreBadge = document.getElementById('scoreBadge');
      const scoreText = document.getElementById('scoreText');
      if (scoreBadge) scoreBadge.style.display = 'block';
      if (scoreText) scoreText.innerText = curScoreStr;
      if (window.collectAndSaveReadingState) window.collectAndSaveReadingState(true, curScoreStr);
      window.readingEvaluator.renderPostSubmissionControls();
    }

    const passageSummaries = [];
    let grandCorrect = 0;
    let grandTotal = 0;
    const allDetailLines = [];

    for (let p = 1; p <= 3; p++) {
      const siblingHref = p === currentPassageNum
        ? window.location.href
        : buildSiblingUrl(window.location.href, fileName, currentPassageNum, p);
      let siblingTestId = testId;
      try {
        siblingTestId = new URL(siblingHref, window.location.origin).searchParams.get('test') || testId;
      } catch (e) {}

      const pData = p === currentPassageNum ? data : await fetchPassageJsonByTestId(siblingTestId);
      if (!pData) continue;

      const stateKey = 'ielts_state_' + siblingTestId.replace(/\.json$/i, '');
      let savedP = null;
      try {
        const rawS = localStorage.getItem(stateKey);
        if (rawS) savedP = JSON.parse(rawS);
      } catch (e) {}

      let evalRes;
      if (p === currentPassageNum && currentEval) {
        evalRes = {
          results: currentEval.evalMap,
          score: currentEval.score,
          total: currentEval.total,
          qKeys: Object.keys(currentEval.evalMap || {})
        };
      } else {
        evalRes = evaluateTestAnswers(pData, (qKey) => {
          const rVal = savedP?.radios?.[qKey];
          const iVal = savedP?.inputs?.[`${qKey}_input`];
          const userVal = rVal !== undefined && rVal !== '' ? String(rVal).trim() : String(iVal ?? '').trim();
          return { userVal, isChoice: rVal !== undefined && rVal !== '' };
        });
        // Đánh dấu passage kia là đã nộp để khi học sinh bấm qua xem lại sẽ hiện kết quả luôn
        if (savedP && !savedP.isSubmitted) {
          try {
            savedP.isSubmitted = true;
            savedP.scoreText = `${evalRes.score}/${evalRes.total} • Band ${calculateReadingBandScore(evalRes.score, evalRes.total)}`;
            localStorage.setItem(stateKey, JSON.stringify(savedP));
          } catch (e) {}
        }
      }

      grandCorrect += evalRes.score;
      grandTotal += evalRes.total;
      passageSummaries.push({
        passageNum: p,
        title: pData.title || `Passage ${p}`,
        href: siblingHref,
        score: evalRes.score,
        total: evalRes.total,
        qKeys: evalRes.qKeys,
        results: evalRes.results
      });
      allDetailLines.push(`--- PASSAGE ${p} (${evalRes.score}/${evalRes.total}) ---`);
      evalRes.qKeys.forEach(k => {
        const r = evalRes.results[k];
        allDetailLines.push(`${k.toUpperCase()}: ${r?.userVal || 'Trống'} (${r?.isCorrect ? 'ĐÚNG' : 'SAI'})`);
      });
    }

    const overallBand = calculateReadingBandScore(grandCorrect, grandTotal || 40);
    const overallPct = grandTotal > 0 ? Math.round((grandCorrect / grandTotal) * 100) : 0;
    const timeSpent = document.getElementById('timerDisplay')?.innerText || '00:00';
    const baseTitle = (data.title || 'IELTS Reading Full Test').replace(/\s*[-–—]\s*Passage\s*\d+.*$/i, '').trim() + ' (Full 3 Passages)';

    if (window.readingEvaluator) {
      await window.readingEvaluator.submitFullTestToCloud(
        {
          testTitle: baseTitle,
          totalScore: grandCorrect,
          totalQuestions: grandTotal,
          bandScore: overallBand,
          details: allDetailLines.join('\n')
        },
        studentName,
        studentEmail,
        timeSpent
      );
    }

    if (modalBody && modalBackdrop) {
      const cardsHtml = passageSummaries.map(ps => {
        const psPct = ps.total > 0 ? Math.round((ps.score / ps.total) * 100) : 0;
        const isCur = ps.passageNum === currentPassageNum;
        return `
          <div style="flex:1; min-width:150px; background:${isCur ? '#FEF2F2' : '#FAF7F2'}; border:2px solid ${isCur ? '#F8B4B7' : 'var(--border-color)'}; border-radius:14px; padding:10px 12px; text-align:center;">
            <div style="font-size:12px; font-weight:900; color:#8B1518;">PASSAGE ${ps.passageNum}</div>
            <div style="font-size:19px; font-weight:900; color:#1E293B; margin:4px 0;">${ps.score} / ${ps.total}</div>
            <div style="font-size:11.5px; font-weight:700; color:var(--text-muted); margin-bottom:6px;">${psPct}% chính xác</div>
            ${isCur
              ? `<span style="font-size:11px; font-weight:800; color:#16A34A;">Đang xem</span>`
              : `<button type="button" onclick="window.location.href='${ps.href}'" style="background:#FFFFFF; color:#8B1518; border:1.5px solid #F8B4B7; border-radius:8px; padding:3px 10px; font-size:11.5px; font-weight:800; cursor:pointer;">Xem lại →</button>`
            }
          </div>
        `;
      }).join('');

      let allRowsHtml = '';
      passageSummaries.forEach(ps => {
        allRowsHtml += `
          <tr style="background:#F1F5F9;">
            <td colspan="4" style="padding:7px 12px; font-weight:900; font-size:12.5px; color:#334155;">
              Passage ${ps.passageNum} — Đúng ${ps.score}/${ps.total} câu
            </td>
          </tr>
        `;
        ps.qKeys.forEach(k => {
          const num = k.replace(/^[a-zA-Z]+/, '');
          const r = ps.results[k] || {};
          const isCorrect = !!r.isCorrect;
          allRowsHtml += `
            <tr style="background:${isCorrect ? '#F0FDF4' : '#FFF5F5'}; border-bottom:1px solid var(--border-color);">
              <td style="padding:8px; text-align:center; font-weight:800;">${num}</td>
              <td style="padding:8px; font-weight:700; color:${isCorrect ? '#166534' : '#991B1B'};">${r.userVal ? escapeHtml(r.userVal) : '—'}</td>
              <td style="padding:8px; font-weight:800; color:#166534;">${escapeHtml(r.expStr || '')}</td>
              <td style="padding:8px; text-align:center; font-weight:900; color:${isCorrect ? '#16A34A' : '#DC2626'};">${isCorrect ? '✓' : '✗'}</td>
            </tr>
          `;
        });
      });

      modalBody.innerHTML = `
        <div style="text-align:center; margin-bottom:16px;">
          <h2 style="color:#4F46E5; font-size:21px; font-weight:900; margin:0 0 10px 0;">🏆 TỔNG KẾT IELTS READING (CẢ ĐỀ)</h2>
          <div style="display:flex; justify-content:center; gap:14px; flex-wrap:wrap; margin-bottom:12px;">
            <div style="background:linear-gradient(135deg,#FEF3C7,#FDE68A); border:2px solid #F59E0B; padding:10px 22px; border-radius:16px;">
              <div style="font-size:11.5px; font-weight:900; color:#92400E;">ACADEMIC READING BAND</div>
              <div style="font-size:30px; font-weight:900; color:#B45309; line-height:1.1;">${overallBand}</div>
            </div>
            <div style="background:#F0FDF4; border:2px solid #86EFAC; padding:10px 22px; border-radius:16px;">
              <div style="font-size:11.5px; font-weight:900; color:#166534;">TỔNG SỐ CÂU ĐÚNG</div>
              <div style="font-size:28px; font-weight:900; color:#15803D; line-height:1.1;">${grandCorrect} / ${grandTotal} <span style="font-size:14px;">(${overallPct}%)</span></div>
            </div>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px;">${cardsHtml}</div>
        </div>
        <div style="max-height:38vh; overflow-y:auto; border:2px solid var(--border-color); border-radius:14px;">
          <table style="width:100%; border-collapse:collapse; font-size:13.5px;">
            <thead>
              <tr style="background:#FAF7F2; border-bottom:2px solid var(--border-color);">
                <th style="padding:8px; text-align:center; width:46px;">#</th>
                <th style="padding:8px; text-align:left;">Đáp án của em</th>
                <th style="padding:8px; text-align:left;">Đáp án chuẩn</th>
                <th style="padding:8px; text-align:center; width:46px;">KQ</th>
              </tr>
            </thead>
            <tbody>${allRowsHtml}</tbody>
          </table>
        </div>
      `;
      modalBackdrop.style.display = 'flex';
    }
  };
}
