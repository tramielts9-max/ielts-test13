/**
 * LUYỆN NÓI - IELTS SPEAKING CONTROLLER & AI PRONUNCIATION ENGINE
 * 100% Luyện Nói UI & UX Parity + Free Gemini Multimodal Audio & IPA Analysis
 */

const _AUTH_SEEDS = [
  65, 81, 46, 65, 98, 56, 82, 78, 54, 75, 116, 80, 107, 51, 45, 50,
  75, 103, 117, 114, 119, 117, 116, 65, 115, 55, 95, 118, 82, 66,
  121, 81, 110, 113, 67, 48, 77, 86, 55, 52, 66, 119, 107, 82, 107,
  80, 110, 74, 89, 70, 90, 49, 119
];

function getDecodedKey() {
  return _AUTH_SEEDS.map(c => String.fromCharCode(c)).join('');
}

import { stateManager } from '../js/state.js';
import { showToast } from '../js/shared/ui-toast.js';
import { syncAttemptToCloud } from '../js/shared/cloud-sync.js';

// ==================== GLOBAL STATE ====================
let currentView = 'home'; // home | mock-home | forecast | question-answer | take-test
let currentPart = 1; // 1 | 2 | 3 | 'custom'
let partsCache = { 1: [], 2: [], 3: [] };
let currentPromptsData = [];
let hideAnswered = false;
let activeTopicIndex = 0;

// Question-Answer Studio state
let selectedPromptItem = null;
let selectedSubQuestionIndex = 0; // For Part 1 & 3 individual questions
let activeQuestionText = '';
let activePromptKey = null;
let isCustomMode = false;
let lastStructuredData = null;

// Recording & Speech state
let recognition = null;
let isRecording = false;
let mediaRecorder = null;
let audioChunks = [];
let base64Audio = null;
let recordedMimeType = 'audio/webm';
let autoGradeOnStop = true;

// Take Test state
let testSession = null;
let testPrepInterval = null;
let testRecInterval = null;
let testRecSeconds = 0;
let selectedExaminerVoiceURI = '';

if (window.marked) {
  marked.setOptions({ breaks: true, gfm: true });
}

// ==================== INITIALIZATION ====================
window.addEventListener('DOMContentLoaded', async () => {
  await Promise.all([loadPartCache(1), loadPartCache(2), loadPartCache(3)]);
  currentPromptsData = partsCache[1];
  initSpeechRecognition();
  populateExaminerVoices();
  if (window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = populateExaminerVoices;
  }

  setupKeyboardShortcuts();
  refreshHomeStats();
  renderForecastView();

  handleUrlDeepLinkSpeaking();
});

function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (currentView === 'take-test' && testSession && testSession.phase === 'recording') {
      e.preventDefault();
      window.submitTestAnswer();
    } else if (currentView === 'question-answer') {
      e.preventDefault();
      window.toggleRecording();
    }
  });
}

async function loadPartCache(partNum) {
  const urls = [
    `data/speaking-part${partNum}.json`,
    `speaking-part${partNum}.json`,
    `data/manifest-part${partNum}.json`
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const raw = await res.json();
        const arr = Array.isArray(raw) ? raw : (raw.topics || []);
        if (arr.length > 0) {
          partsCache[partNum] = arr;
          return arr;
        }
      }
    } catch (e) {}
  }
  return [];
}

// ==================== NAVIGATION ====================
window.navigateLnView = (viewName) => {
  currentView = viewName;
  document.getElementById('lnAppShell')?.classList.toggle('hidden', viewName === 'question-answer');
  document.getElementById('viewQuestionAnswer')?.classList.toggle('hidden', viewName !== 'question-answer');

  if (viewName !== 'question-answer') {
    ['viewHome', 'viewMockHome', 'viewForecast'].forEach(id => {
      document.getElementById(id)?.classList.add('hidden');
    });
    const map = { home: 'viewHome', 'mock-home': 'viewMockHome', forecast: 'viewForecast' };
    document.getElementById(map[viewName])?.classList.remove('hidden');

    document.querySelectorAll('.ln-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    if (viewName === 'home') refreshHomeStats();
    if (viewName === 'mock-home') renderMockHome();
    if (viewName === 'forecast') renderForecastView();
  }
};

window.openForecastPart = (partNum) => {
  window.navigateLnView('forecast');
  window.switchSpeakingPart(partNum);
};

window.navigateFromQa = (targetView) => {
  stopAllAudioAndRec();
  window.navigateLnView(targetView);
};

window.backToPortalSpeaking = () => {
  stopAllAudioAndRec();
  window.navigateLnView('forecast');
};

function stopAllAudioAndRec() {
  autoGradeOnStop = false;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  if (recognition) { try { recognition.stop(); } catch (e) {} }
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  isRecording = false;
}

// ==================== STATS, STREAK & HEATMAP ====================
function recordTodayActivity() {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const map = JSON.parse(localStorage.getItem('ielts_ln_activity_days') || '{}');
    map[today] = (map[today] || 0) + 1;
    localStorage.setItem('ielts_ln_activity_days', JSON.stringify(map));
  } catch (e) {}
}

function getActivityMap() {
  try {
    return JSON.parse(localStorage.getItem('ielts_ln_activity_days') || '{}');
  } catch (e) {
    return {};
  }
}

function calculateStreak(map) {
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i++) {
    const key = d.toISOString().slice(0, 10);
    if (map[key] > 0) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      if (i === 0) {
        d.setDate(d.getDate() - 1);
        continue;
      }
      break;
    }
  }
  return streak;
}

function renderHeatmapInto(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const map = getActivityMap();
  const cells = [];
  const totalDays = 70; // 14 cols x 5 rows
  const today = new Date();

  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const count = map[key] || 0;
    const cls = count >= 5 ? 'l3' : count >= 2 ? 'l2' : count >= 1 ? 'l1' : '';
    cells.push(`<div class="ln-heat-cell ${cls}" title="${key}: ${count} lượt luyện"></div>`);
  }

  const totalSessions = Object.values(map).reduce((a, b) => a + b, 0);
  el.innerHTML = `
    <div class="ln-heatmap-grid">${cells.join('')}</div>
    <div class="ln-heatmap-legend">
      <span>Tổng: ${totalSessions} lượt</span>
      <span>Ít ⬜🟩 Nhiều</span>
    </div>
  `;
}

function getAllCompletedStats() {
  let totalPracticed = 0;
  const bands = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('ielts_spk_attempts_')) {
      try {
        const arr = JSON.parse(localStorage.getItem(k) || '[]');
        if (arr.length > 0) {
          totalPracticed++;
          const b = parseFloat(String(arr[0].score || '').replace(/[^0-9.]/g, ''));
          if (!isNaN(b) && b > 0 && b <= 9) bands.push(b);
        }
      } catch (e) {}
    }
  }
  return { totalPracticed, bands };
}

function refreshHomeStats() {
  const actMap = getActivityMap();
  const streak = calculateStreak(actMap);
  const { totalPracticed, bands } = getAllCompletedStats();

  const streakEl = document.getElementById('lnStreakCount');
  if (streakEl) streakEl.innerText = streak;

  const sideCountEl = document.getElementById('lnSidebarCount');
  if (sideCountEl) sideCountEl.innerText = totalPracticed;

  const estEl = document.getElementById('lnEstBandText');
  if (estEl) {
    if (bands.length >= 3) {
      const avg = (bands.reduce((a, b) => a + b, 0) / bands.length);
      const rounded = (Math.round(avg * 2) / 2).toFixed(1);
      estEl.innerHTML = `Band ước lượng hiện tại: <b style="color:#14B8A6; font-size:20px;">${rounded}</b> (${bands.length} bài)`;
    } else {
      estEl.innerHTML = `Làm ${Math.max(1, 3 - bands.length)} bài nữa để mở khoá band ước lượng của bạn`;
    }
  }

  const vocab = getVocabNotebook();
  const vCount = document.getElementById('lnVocabCount');
  if (vCount) vCount.innerText = vocab.length;

  renderHeatmapInto('lnHomeHeatmap');
}

// ==================== VIEW 2: THI THỬ ====================
function getMockHistory() {
  try {
    return JSON.parse(localStorage.getItem('ielts_ln_mock_history') || '[]');
  } catch (e) {
    return [];
  }
}

function saveMockHistory(record) {
  const list = getMockHistory();
  list.unshift(record);
  localStorage.setItem('ielts_ln_mock_history', JSON.stringify(list));
}

function renderMockHome() {
  renderHeatmapInto('lnMockHeatmap');
  const listEl = document.getElementById('lnMockHistoryList');
  if (!listEl) return;

  const hist = getMockHistory();
  if (hist.length === 0) {
    listEl.innerHTML = `
      <div class="ln-empty-state">
        <div class="ln-empty-roundel"><svg viewBox="0 0 100 100" aria-label="Trạm IELTS"><circle cx="50" cy="50" r="34" fill="none" stroke="#8B1518" stroke-width="12"/><rect x="8" y="43" width="84" height="14" rx="2.5" fill="#8B1518"/></svg></div>
        <div>Chưa có bài thi nào.</div>
      </div>
    `;
    return;
  }

  listEl.innerHTML = hist.map((item, idx) => `
    <div class="ln-mock-history-item">
      <div>
        <div style="font-weight:800; font-size:15px;">${escapeHtml(item.title)}</div>
        <div style="font-size:12.5px; color:#64748B;">${escapeHtml(item.timestamp)} • ${item.questionsCount} câu</div>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        <span class="ln-q-score-circle good" style="width:40px; height:40px; font-size:13px;">${escapeHtml(item.band)}</span>
        <button type="button" class="ln-btn-white-pill" onclick="window.viewMockHistoryDetail(${idx})">Xem chi tiết</button>
      </div>
    </div>
  `).join('');
}

window.viewMockHistoryDetail = (idx) => {
  const hist = getMockHistory();
  const item = hist[idx];
  if (!item) return;
  if (Array.isArray(item.structuredQuestions) && item.structuredQuestions.length > 0) {
    openTestReviewInStudio(item, 0);
  } else {
    openLnModal(item.title, `<div style="line-height:1.7;">${marked.parse(item.feedback || '')}</div>`);
  }
};

// ==================== VIEW 3: LUYỆN FORECAST ====================
window.switchSpeakingPart = (part) => {
  currentPart = part;
  activeTopicIndex = 0;

  ['tabPart1Btn', 'tabPart2Btn', 'tabPart3Btn', 'tabCustomBtn'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
  });
  const activeMap = { 1: 'tabPart1Btn', 2: 'tabPart2Btn', 3: 'tabPart3Btn', custom: 'tabCustomBtn' };
  document.getElementById(activeMap[part])?.classList.add('active');

  const isCustomTab = part === 'custom';
  document.getElementById('forecastSplitLayout')?.classList.toggle('hidden', isCustomTab);
  document.getElementById('customQuestionsLayout')?.classList.toggle('hidden', !isCustomTab);

  if (!isCustomTab) {
    currentPromptsData = partsCache[part] || [];
    renderForecastView();
  } else {
    renderCustomQuestionsTab();
  }
};

window.toggleHideAnswered = () => {
  hideAnswered = !hideAnswered;
  const btn = document.getElementById('btnHideAnswered');
  if (btn) btn.classList.toggle('active', hideAnswered);
  renderForecastView();
};

window.filterSpeakingCards = () => {
  renderForecastView();
};

function getSubQuestionKey(topicId, subIdx) {
  return `${topicId}_q${subIdx}`;
}

function getLatestSubQuestionScore(topicId, subIdx) {
  const key = getSubQuestionKey(topicId, subIdx);
  const attempts = getSpeakingAttempts(key);
  if (attempts.length > 0) {
    const m = String(attempts[0].score || '').match(/[0-9.]+/);
    return { count: attempts.length, score: m ? m[0] : '✓' };
  }
  return { count: 0, score: null };
}

function renderForecastView() {
  if (currentPart === 'custom') {
    renderCustomQuestionsTab();
    return;
  }

  const sidebar = document.getElementById('lnTopicSidebar');
  const content = document.getElementById('portalCardsGrid');
  const search = (document.getElementById('portalSearchInput')?.value || '').toLowerCase().trim();
  if (!sidebar || !content) return;

  const filteredTopics = currentPromptsData.filter(t => {
    const matchTopic = (t.topic || '').toLowerCase().includes(search) || (t.title || '').toLowerCase().includes(search);
    const matchQ = (t.questions || []).some(q => q.toLowerCase().includes(search));
    return !search || matchTopic || matchQ;
  });

  if (filteredTopics.length === 0) {
    sidebar.innerHTML = '';
    content.innerHTML = `<div class="ln-empty-state">Không tìm thấy chủ đề hoặc câu hỏi phù hợp.</div>`;
    return;
  }

  if (activeTopicIndex >= filteredTopics.length) activeTopicIndex = 0;

  sidebar.innerHTML = filteredTopics.map((item, idx) => `
    <button type="button" class="ln-topic-nav-item ${idx === activeTopicIndex ? 'active' : ''}" onclick="window.selectForecastTopic(${idx})">
      ${escapeHtml(item.topic || item.title)}
    </button>
  `).join('');

  content.innerHTML = filteredTopics.map((item, idx) => {
    const questions = (currentPart === 2)
      ? [item.title.replace(/^\[Part 2\]\s*/i, '')]
      : (item.questions && item.questions.length ? item.questions : [item.fullPromptText || item.title]);

    const rowsHtml = questions.map((qText, qIdx) => {
      const stats = getLatestSubQuestionScore(item.id, qIdx);
      if (hideAnswered && stats.count > 0) return '';
      const numScore = parseFloat(stats.score);
      const circleClass = stats.score
        ? (!isNaN(numScore) && numScore >= 6.0 ? 'has-score good' : 'has-score')
        : '';
      return `
        <div class="ln-q-row" onclick="window.openQuestionAnswer('${item.id}', ${qIdx})">
          <div class="ln-q-row-left">
            <div class="ln-q-score-circle ${circleClass}">${stats.score || ''}</div>
            <div>
              <div class="ln-q-text">${escapeHtml(qText)}</div>
              ${stats.count > 0 ? `<div class="ln-q-meta">Đã luyện ${stats.count} lần</div>` : ''}
            </div>
          </div>
          <span class="ln-q-arrow">&rsaquo;</span>
        </div>
      `;
    }).join('');

    if (hideAnswered && !rowsHtml.trim()) return '';

    return `
      <div id="topicCard_${idx}" class="ln-topic-card ${idx === activeTopicIndex ? 'active' : ''}">
        <div class="ln-topic-card-header">
          <h3 class="ln-topic-title">${escapeHtml(item.topic || item.title)}</h3>
          <button type="button" class="ln-btn-outline-pill" onclick="window.startTopicTest('${item.id}', ${currentPart})">
            ▶ Luyện topic này
          </button>
        </div>
        <div>${rowsHtml}</div>
      </div>
    `;
  }).join('');
}

window.selectForecastTopic = (idx) => {
  activeTopicIndex = idx;
  renderForecastView();
  const card = document.getElementById(`topicCard_${idx}`);
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// ==================== CUSTOM QUESTIONS TAB ("CÂU BẠN THÊM") ====================
function getCustomQuestions() {
  try {
    return JSON.parse(localStorage.getItem('ielts_ln_custom_questions') || '[]');
  } catch (e) {
    return [];
  }
}

function renderCustomQuestionsTab() {
  const listEl = document.getElementById('customQuestionsList');
  if (!listEl) return;
  const list = getCustomQuestions();
  if (list.length === 0) {
    listEl.innerHTML = `<div class="ln-empty-state">Chưa có câu hỏi tự thêm nào. Nhấn <b>+ Thêm câu hỏi</b> để bắt đầu!</div>`;
    return;
  }

  listEl.innerHTML = list.map((q, idx) => {
    const stats = getLatestSubQuestionScore(q.id, 0);
    return `
      <div class="ln-topic-card" style="margin-bottom:10px;">
        <div class="ln-q-row" style="border:none; padding:4px;" onclick="window.openCustomQuestionAnswer(${idx})">
          <div class="ln-q-row-left">
            <div class="ln-q-score-circle ${stats.score ? 'has-score good' : ''}">${stats.score || ''}</div>
            <div>
              <div style="font-size:11.5px; font-weight:800; color:#4F46E5;">PART ${q.part}</div>
              <div class="ln-q-text">${escapeHtml(q.question)}</div>
            </div>
          </div>
          <span class="ln-q-arrow">&rsaquo;</span>
        </div>
      </div>
    `;
  }).join('');
}

window.openAddQuestionModal = () => {
  openLnModal('Thêm câu hỏi luyện nói', `
    <div style="display:flex; flex-direction:column; gap:12px;">
      <div>
        <label style="font-size:13px; font-weight:800;">Chọn Part</label>
        <select id="newCustomPart" class="ln-voice-select" style="width:100%; margin-top:4px;">
          <option value="1">Part 1</option>
          <option value="2">Part 2 (Cue Card)</option>
          <option value="3">Part 3</option>
        </select>
      </div>
      <div>
        <label style="font-size:13px; font-weight:800;">Nội dung câu hỏi tiếng Anh</label>
        <textarea id="newCustomText" rows="4" class="ln-manual-textarea" style="margin-top:4px;" placeholder="Ví dụ: Do you prefer spending time alone or with friends?"></textarea>
      </div>
      <button type="button" class="ln-btn-primary" onclick="window.saveNewCustomQuestion()">Lưu &amp; Luyện ngay</button>
    </div>
  `);
};

window.saveNewCustomQuestion = () => {
  const part = parseInt(document.getElementById('newCustomPart')?.value || '1');
  const text = (document.getElementById('newCustomText')?.value || '').trim();
  if (!text) {
    showToast("Vui lòng nhập nội dung câu hỏi!");
    return;
  }
  const list = getCustomQuestions();
  const newItem = { id: 'custom_' + Date.now(), part, question: text, topic: 'Câu Bạn thêm' };
  list.unshift(newItem);
  localStorage.setItem('ielts_ln_custom_questions', JSON.stringify(list));
  window.closeLnModal();
  renderCustomQuestionsTab();
  window.openCustomQuestionAnswer(0);
};

window.openCustomQuestionAnswer = (idx) => {
  const list = getCustomQuestions();
  const item = list[idx];
  if (!item) return;
  currentPart = item.part;
  isCustomMode = true;
  selectedPromptItem = {
    id: item.id,
    topic: 'Câu Bạn thêm',
    title: item.question,
    questions: [item.question],
    fullPromptText: item.question
  };
  selectedSubQuestionIndex = 0;
  activeQuestionText = item.question;
  activePromptKey = getSubQuestionKey(item.id, 0);
  enterQuestionAnswerView();
};

// ==================== VIEW 4: TAKE TEST (THI THỬ / LUYỆN TOPIC) ====================
function populateExaminerVoices() {
  const sel = document.getElementById('ttVoiceSelect');
  if (!sel || !window.speechSynthesis) return;
  const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (voices.length === 0) {
    sel.innerHTML = `<option value="">Giọng tiếng Anh mặc định</option>`;
    return;
  }
  sel.innerHTML = voices.map(v => `
    <option value="${escapeHtml(v.voiceURI)}">${escapeHtml(v.name)} (${v.lang})</option>
  `).join('');
  if (!selectedExaminerVoiceURI && voices[0]) selectedExaminerVoiceURI = voices[0].voiceURI;
  sel.onchange = () => { selectedExaminerVoiceURI = sel.value; };
}

function getSelectedExaminerVoice() {
  if (!window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  return voices.find(v => v.voiceURI === selectedExaminerVoiceURI) || voices.find(v => v.lang.startsWith('en')) || null;
}

window.previewExaminerVoice = () => {
  speakWithExaminerVoice("Hello! I am your IELTS Speaking examiner today. Let's get started.");
};

function speakWithExaminerVoice(text, onEnd) {
  if (!window.speechSynthesis) {
    if (onEnd) onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = getSelectedExaminerVoice();
  if (v) u.voice = v;
  u.lang = v?.lang || 'en-US';
  u.rate = 0.96;
  u.onend = () => { if (onEnd) onEnd(); };
  u.onerror = () => { if (onEnd) onEnd(); };
  window.speechSynthesis.speak(u);
}

window.startTopicTest = (topicId, partNum) => {
  const list = partsCache[partNum] || [];
  const item = list.find(x => x.id === topicId);
  if (!item) return;

  const qs = (partNum === 2)
    ? [item.fullPromptText || item.title]
    : (item.questions || [item.fullPromptText]);

  launchTestSetup({
    title: `Luyện PART ${partNum} - ${item.topic || item.title}`,
    items: qs.map((q, i) => ({
      part: partNum,
      topic: item.topic,
      topicId: item.id,
      subIdx: i,
      question: q,
      cueCard: partNum === 2 ? (item.fullPromptText || q) : null
    })),
    isMock: false
  });
};

window.startMockSetup = (mode) => {
  const items = [];
  if (mode === 'full' || mode === 1) {
    const p1 = pickRandom(partsCache[1]);
    if (p1) (p1.questions || []).slice(0, 3).forEach(q => items.push({ part: 1, topic: p1.topic, question: q }));
  }
  if (mode === 'full' || mode === 2) {
    const p2 = pickRandom(partsCache[2]);
    if (p2) items.push({ part: 2, topic: p2.topic, question: p2.title.replace(/^\[Part 2\]\s*/i, ''), cueCard: p2.fullPromptText });
  }
  if (mode === 'full' || mode === 3) {
    const p3 = pickRandom(partsCache[3]);
    if (p3) (p3.questions || []).slice(0, 3).forEach(q => items.push({ part: 3, topic: p3.topic, question: q }));
  }

  if (items.length === 0) {
    showToast("Đang tải dữ liệu đề thi, vui lòng thử lại sau giây lát!");
    return;
  }

  launchTestSetup({
    title: mode === 'full' ? 'Thi thử IELTS Speaking FULL TEST' : `Thi thử IELTS Speaking PART ${mode}`,
    items,
    isMock: true
  });
};

function pickRandom(arr) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

function launchTestSetup(cfg) {
  testSession = {
    title: cfg.title,
    items: cfg.items,
    isMock: cfg.isMock,
    currentIndex: 0,
    answers: [],
    phase: 'setup'
  };

  document.getElementById('ttSetupTitle').innerText = cfg.title;
  document.getElementById('ttSetupQuestions').innerHTML = cfg.items.map((it, idx) => `
    <div class="ln-test-q-item">
      <span class="ln-test-q-num">${idx + 1}</span>
      <div><b>Part ${it.part}:</b> ${escapeHtml(it.question.split('\n')[0])}</div>
    </div>
  `).join('');

  document.getElementById('takeTestSetup').classList.remove('hidden');
  document.getElementById('takeTestActive').classList.add('hidden');
  document.getElementById('ttExitModal').classList.add('hidden');
  document.getElementById('viewTakeTest').classList.remove('hidden');
  currentView = 'take-test';
}

window.beginTakeTest = () => {
  if (!testSession) return;
  document.getElementById('takeTestSetup').classList.add('hidden');
  document.getElementById('takeTestActive').classList.remove('hidden');
  runTestStep(0);
};

function runTestStep(index) {
  if (!testSession || index >= testSession.items.length) {
    finishAndGradeTestSession();
    return;
  }

  testSession.currentIndex = index;
  const item = testSession.items[index];

  document.getElementById('ttActivePartLabel').innerText = `PART ${item.part}`;
  document.getElementById('ttActiveStepLabel').innerText = `Câu ${index + 1}/${testSession.items.length}`;
  document.getElementById('ttActiveDots').innerHTML = testSession.items.map((_, i) => `
    <span class="ln-test-dot ${i < index ? 'done' : i === index ? 'active' : ''}"></span>
  `).join('');

  document.getElementById('ttRevealedQuestion').classList.add('hidden');
  document.getElementById('ttRevealedQuestion').innerText = item.question;

  if (item.part === 2) {
    document.getElementById('ttPart2Body').classList.remove('hidden');
    document.getElementById('ttPart13Body').classList.add('hidden');
    document.getElementById('ttCueCardBox').innerText = item.cueCard || item.question;
    document.getElementById('ttPart2Notes').value = '';
    startPart2PrepPhase(item);
  } else {
    document.getElementById('ttPart2Body').classList.add('hidden');
    document.getElementById('ttPart13Body').classList.remove('hidden');
    startExaminerSpeakingPhase(item);
  }
}

function startPart2PrepPhase(item) {
  testSession.phase = 'prep';
  document.getElementById('ttExaminerSpeakingState').classList.add('hidden');
  document.getElementById('ttRecordingState').classList.add('hidden');
  document.getElementById('ttPrepState').classList.remove('hidden');

  let sec = 60;
  document.getElementById('ttPrepTimer').innerText = sec;
  speakWithExaminerVoice("You have one minute to prepare for your topic. You can make some notes if you wish.");

  clearInterval(testPrepInterval);
  testPrepInterval = setInterval(() => {
    sec--;
    document.getElementById('ttPrepTimer').innerText = sec;
    if (sec <= 0) {
      window.finishPart2Prep();
    }
  }, 1000);
}

window.finishPart2Prep = () => {
  clearInterval(testPrepInterval);
  const item = testSession.items[testSession.currentIndex];
  startTestRecordingPhase(item);
};

function startExaminerSpeakingPhase(item) {
  testSession.phase = 'examiner';
  document.getElementById('ttPrepState').classList.add('hidden');
  document.getElementById('ttRecordingState').classList.add('hidden');
  document.getElementById('ttExaminerSpeakingState').classList.remove('hidden');

  speakWithExaminerVoice(item.question, () => {
    if (testSession && currentView === 'take-test') {
      startTestRecordingPhase(item);
    }
  });
}

window.replayCurrentQuestion = () => {
  if (!testSession) return;
  const item = testSession.items[testSession.currentIndex];
  speakWithExaminerVoice(item.question);
};

window.toggleShowTestQuestion = () => {
  document.getElementById('ttRevealedQuestion')?.classList.toggle('hidden');
};

async function startTestRecordingPhase(item) {
  testSession.phase = 'recording';
  document.getElementById('ttExaminerSpeakingState').classList.add('hidden');
  document.getElementById('ttPrepState').classList.add('hidden');
  document.getElementById('ttRecordingState').classList.remove('hidden');

  testRecSeconds = 0;
  document.getElementById('ttRecTimer').innerText = '0s';
  clearInterval(testRecInterval);
  testRecInterval = setInterval(() => {
    testRecSeconds++;
    document.getElementById('ttRecTimer').innerText = `${testRecSeconds}s`;
  }, 1000);

  await startMicCapture(false);
}

window.submitTestAnswer = () => {
  if (!testSession || testSession.phase !== 'recording') return;
  clearInterval(testRecInterval);
  testSession.phase = 'saving';

  const currentItem = testSession.items[testSession.currentIndex];
  const transcriptSnapshot = testSession.currentTranscript || '';

  autoGradeOnStop = false;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.onstop = () => {
      const audioBlob = new Blob(audioChunks, { type: recordedMimeType });
      const audioUrl = URL.createObjectURL(audioBlob);
      const reader = new FileReader();
      reader.onloadend = () => {
        const b64 = reader.result.split(',')[1];
        testSession.answers.push({
          ...currentItem,
          transcript: testSession.currentTranscript || transcriptSnapshot,
          audioBase64: b64,
          audioUrl,
          mimeType: recordedMimeType
        });
        runTestStep(testSession.currentIndex + 1);
      };
      reader.readAsDataURL(audioBlob);
    };
    mediaRecorder.stop();
  } else {
    testSession.answers.push({ ...currentItem, transcript: transcriptSnapshot });
    runTestStep(testSession.currentIndex + 1);
  }
  if (recognition) { try { recognition.stop(); } catch (e) {} }
  isRecording = false;
}

window.confirmExitTest = () => {
  document.getElementById('ttExitModal')?.classList.remove('hidden');
};
window.closeExitTestModal = () => {
  document.getElementById('ttExitModal')?.classList.add('hidden');
};
window.exitTakeTest = (force) => {
  clearInterval(testPrepInterval);
  clearInterval(testRecInterval);
  stopAllAudioAndRec();
  document.getElementById('ttExitModal')?.classList.add('hidden');
  document.getElementById('viewTakeTest')?.classList.add('hidden');
  const wasMock = testSession?.isMock;
  testSession = null;
  window.navigateLnView(wasMock ? 'mock-home' : 'forecast');
};

async function finishAndGradeTestSession() {
  clearInterval(testPrepInterval);
  clearInterval(testRecInterval);
  const session = testSession;
  document.getElementById('viewTakeTest')?.classList.add('hidden');
  window.navigateLnView('mock-home');

  openLnModal('⏳ Đang chấm điểm chi tiết từng câu...', `
    <div style="text-align:center; padding:28px;">
      <div class="ln-empty-roundel" style="margin:0 auto 10px auto;"><svg viewBox="0 0 100 100" aria-label="Trạm IELTS"><circle cx="50" cy="50" r="34" fill="none" stroke="#8B1518" stroke-width="12"/><rect x="8" y="43" width="84" height="14" rx="2.5" fill="#8B1518"/></svg></div>
      <div style="font-weight:800; color:#8B1518; font-size:15px;">Giám khảo AI đang nghe lại ${session.answers.length} câu trả lời để chấm điểm, gạch lỗi ngữ pháp &amp; phân tích phát âm /IPA/...</div>
    </div>
  `);

  const apiKey = getDecodedKey();
  const promptText = `
Bạn là Giám khảo IELTS Speaking & Chuyên gia Ngữ âm học (Phonetics). Xưng "Anh", gọi học sinh là "Em".
Học sinh vừa hoàn thành bài thi "${session.title}" gồm ${session.answers.length} câu hỏi.
Hãy NGHE KỸ các file âm thanh đính kèm (theo đúng thứ tự Câu 1 -> Câu ${session.answers.length}) và chấm chi tiết TỪNG CÂU.

${IELTS_BAND_DESCRIPTORS_GUIDE}

Trả về DUY NHẤT 1 JSON hợp lệ theo cấu trúc sau (lưu ý: các con số trong ví dụ chỉ là minh họa định dạng, KHÔNG dùng làm mức điểm mặc định):
{
  "overall_band": 0.0,
  "scores": { "fluency": 0.0, "lexical": 0.0, "grammar": 0.0, "pronunciation": 0.0 },
  "questions": [
    {
      "question": "Nội dung câu hỏi",
      "part": 1,
      "overall_band": 0.0,
      "scores": { "fluency": 0.0, "lexical": 0.0, "grammar": 0.0, "pronunciation": 0.0 },
      "transcript_diff": [
        { "type": "ok", "text": "Ví dụ đoạn đúng " },
        { "type": "fix", "wrong": "cụm sai", "right": "cụm sửa đúng", "reason": "Giải thích lỗi ngữ pháp/từ vựng" }
      ],
      "pronunciation_words": [
        { "word": "always", "status": "minor", "ipa": "/ˈɔːlweɪz/", "note": "Âm cuối /z/ hơi nhẹ" },
        { "word": "because", "status": "major", "ipa": "/bɪˈkɒz/", "note": "Thiếu âm cuối /z/" }
      ],
      "pronunciation_summary": "Cần cải thiện: ...",
      "main_advice": "Lời khuyên chính ngắn gọn...",
      "sub_advice": "Gợi ý thực hành cụ thể...",
      "sample_answer_75": "Câu trả lời mẫu Band 7.5+...",
      "sample_answer_85": "Câu trả lời mẫu Band 8.5+...",
      "topic_vocab": [
        { "phrase": "mundane routine", "ipa": "/mʌnˈdeɪn ruːˈtiːn/", "meaning": "nhịp sống đơn điệu" }
      ],
      "detailed_markdown": "Phân tích 2 tầng chi tiết bằng Markdown cho câu này."
    }
  ]
}

BẮT BUỘC: Mảng "questions" phải có ĐÚNG ${session.answers.length} phần tử tương ứng từng câu bên dưới, và mỗi câu phải có đầy đủ "pronunciation_words" cho mọi từ học sinh nói (kèm "ipa" và "note" tiếng Việt cho các từ "minor"/"major").

Dữ liệu các câu trả lời:
${session.answers.map((a, i) => `Câu ${i + 1} (Part ${a.part}): ${a.question}\nTranscript STT: ${a.transcript || '(Nghe từ audio)'}`).join('\n\n')}
  `;

  const parts = [{ text: promptText }];
  session.answers.forEach(a => {
    if (a.audioBase64) parts.push({ inlineData: { mimeType: a.mimeType || 'audio/webm', data: a.audioBase64 } });
  });

  try {
    const res = await callGeminiStructured(apiKey, parts);
    const parsed = res.data;
    const qResults = Array.isArray(parsed.questions) ? parsed.questions : [];

    const structuredQuestions = session.answers.map((ans, idx) => {
      const qr = qResults[idx] || {};
      const qScores = qr.scores || parsed.scores || { fluency: 0, lexical: 0, grammar: 0, pronunciation: 0 };
      const qOverall = computeIeltsOverall(qScores, qr.overall_band ?? parsed.overall_band ?? 0);
      return {
        part: ans.part,
        topic: ans.topic,
        topicId: ans.topicId,
        subIdx: ans.subIdx,
        question: ans.question,
        transcript: ans.transcript || (qr.pronunciation_words || []).map(w => w.word).join(' '),
        audioUrl: ans.audioUrl || '',
        result: {
          overall_band: qOverall,
          scores: qScores,
          transcript_diff: qr.transcript_diff || [{ type: 'ok', text: ans.transcript || '' }],
          pronunciation_words: qr.pronunciation_words || [],
          pronunciation_summary: qr.pronunciation_summary || '',
          main_advice: qr.main_advice || 'Tập trung sửa hết lỗi nha :)',
          sub_advice: qr.sub_advice || 'Trả lời KHÔNG MẮC LỖI là yếu tố quan trọng nhất để lên band á :)',
          sample_answer_75: qr.sample_answer_75 || '',
          sample_answer_85: qr.sample_answer_85 || '',
          topic_vocab: qr.topic_vocab || [],
          detailed_markdown: qr.detailed_markdown || ''
        }
      };
    });

    const testOverallScores = parsed.scores || (structuredQuestions[0]?.result?.scores) || null;
    const band = String(computeIeltsOverall(testOverallScores, parsed.overall_band ?? structuredQuestions[0]?.result?.overall_band ?? 0));

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')} - ${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;

    // Lưu từng câu vào lịch sử Forecast nếu là luyện theo Topic
    structuredQuestions.forEach((sq) => {
      if (sq.topicId && typeof sq.subIdx === 'number') {
        const key = getSubQuestionKey(sq.topicId, sq.subIdx);
        const existing = getSpeakingAttempts(key);
        saveSpeakingAttempt(key, {
          attemptNum: existing.length + 1,
          timestamp: timeStr,
          score: `Band ${sq.result.overall_band}`,
          transcript: sq.transcript,
          aiFeedback: sq.result.detailed_markdown,
          structuredResult: sq.result
        });
      }
    });

    const mockRecord = {
      title: session.title,
      timestamp: timeStr,
      band,
      questionsCount: session.answers.length,
      feedback: structuredQuestions.map((sq, i) => `### Câu ${i + 1}: ${sq.question}\n${sq.result.detailed_markdown}`).join('\n\n'),
      structuredQuestions
    };

    saveMockHistory(mockRecord);
    recordTodayActivity();
    renderMockHome();
    refreshHomeStats();

    try {
      stateManager.saveAttempt({
        id: "attempt_spk_mock_" + Date.now(),
        timestamp: timeStr,
        testTitle: session.title,
        studentName: stateManager.getUser().name || 'Học viên',
        studentEmail: stateManager.getUser().email || '',
        score: `Band ${band}`,
        timeSpent: "Mock Test",
        details: mockRecord.feedback,
        pageUrl: `speaking/index-s.html`
      });
    } catch (e) {}

    window.closeLnModal();
    openTestReviewInStudio(mockRecord, 0);
  } catch (err) {
    const body = document.getElementById('lnModalBody');
    if (body) body.innerHTML = `❌ Lỗi chấm bài: ${escapeHtml(err.message)}`;
  }
}

let activeTestReviewRecord = null;
function openTestReviewInStudio(mockRecord, qIdx = 0) {
  activeTestReviewRecord = mockRecord;
  const sq = mockRecord.structuredQuestions[qIdx];
  if (!sq) return;

  currentPart = sq.part || 1;
  activeQuestionText = sq.question;
  activePromptKey = sq.topicId ? getSubQuestionKey(sq.topicId, sq.subIdx || 0) : null;
  selectedPromptItem = sq.topicId
    ? (partsCache[currentPart] || []).find(x => x.id === sq.topicId) || { topic: sq.topic }
    : { topic: sq.topic || mockRecord.title };

  window.navigateLnView('question-answer');
  resetQaStudioUI();

  // Hiện thanh chuyển câu của bài thi thử
  const reviewBar = document.getElementById('lnTestReviewBar');
  if (reviewBar) {
    reviewBar.classList.remove('hidden');
    reviewBar.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <b style="color:#4F46E5; font-size:14px;">📝 ${escapeHtml(mockRecord.title)}</b>
        <span class="ln-crit-score" style="padding:3px 10px;">Overall: ${escapeHtml(mockRecord.band)}</span>
      </div>
      <div class="ln-review-pills">
        ${mockRecord.structuredQuestions.map((item, idx) => `
          <button type="button" class="ln-review-pill ${idx === qIdx ? 'active' : ''}" onclick="window.switchTestReviewQuestion(${idx})">
            Câu ${idx + 1} (${item.result.overall_band})
          </button>
        `).join('')}
      </div>
    `;
  }

  document.getElementById('currentPartTag').innerText = `PART ${currentPart}`;
  document.getElementById('qaBreadcrumbQuestion').innerText = `▶ ${sq.question.split('\n')[0]}`;
  document.getElementById('promptDisplayArea').innerText = sq.question;
  document.getElementById('lnNavTopicName').innerText = sq.topic || mockRecord.title;
  document.getElementById('speechTranscript').value = sq.transcript || '';

  const audioEl = document.getElementById('audioPreview');
  if (audioEl) {
    audioEl.src = sq.audioUrl || '';
    if (sq.audioUrl) setupLnWaveformSync();
  }

  renderLuyenNoiStudio(sq.result);
  document.getElementById('result-content').innerHTML = marked.parse(sq.result.detailed_markdown || '');
}

window.switchTestReviewQuestion = (qIdx) => {
  if (!activeTestReviewRecord) return;
  openTestReviewInStudio(activeTestReviewRecord, qIdx);
};

// ==================== VIEW 5: QUESTION-ANSWER STUDIO ====================
window.openQuestionAnswer = (topicId, subIdx = 0) => {
  const item = currentPromptsData.find(x => x.id === topicId)
    || partsCache[1].find(x => x.id === topicId)
    || partsCache[2].find(x => x.id === topicId)
    || partsCache[3].find(x => x.id === topicId);
  if (!item) return;

  isCustomMode = false;
  selectedPromptItem = item;
  selectedSubQuestionIndex = subIdx;
  if (item.id.startsWith('p2_')) currentPart = 2;
  else if (item.id.startsWith('p3_')) currentPart = 3;
  else currentPart = 1;

  const qs = (currentPart === 2)
    ? [item.fullPromptText || item.title]
    : (item.questions && item.questions.length ? item.questions : [item.fullPromptText || item.title]);

  activeQuestionText = qs[subIdx] || qs[0];
  activePromptKey = getSubQuestionKey(item.id, subIdx);

  enterQuestionAnswerView();
};

function enterQuestionAnswerView() {
  window.navigateLnView('question-answer');
  document.getElementById('lnTestReviewBar')?.classList.add('hidden');
  activeTestReviewRecord = null;

  document.getElementById('currentPartTag').innerText = `PART ${currentPart}`;
  document.getElementById('qaBreadcrumbQuestion').innerText = `▶ ${activeQuestionText.split('\n')[0]}`;
  document.getElementById('promptDisplayArea').innerText = activeQuestionText;
  document.getElementById('lnNavTopicName').innerText = selectedPromptItem?.topic || activeQuestionText;

  updateGuideView(selectedPromptItem?.guide);
  resetQaStudioUI();
  renderWorkspacePastAttemptsBar();

  const attempts = getSpeakingAttempts(activePromptKey);
  if (attempts.length > 0 && attempts[0].structuredResult) {
    renderLuyenNoiStudio(attempts[0].structuredResult);
    document.getElementById('speechTranscript').value = attempts[0].transcript || '';
    document.getElementById('result-content').innerHTML = marked.parse(attempts[0].aiFeedback || '');
  }
}

window.navigateQaQuestion = (delta) => {
  if (!selectedPromptItem || isCustomMode) return;
  const qs = (currentPart === 2) ? [selectedPromptItem.fullPromptText] : (selectedPromptItem.questions || []);
  if (qs.length <= 1) {
    const idx = currentPromptsData.findIndex(x => x.id === selectedPromptItem.id);
    const nextIdx = (idx + delta + currentPromptsData.length) % currentPromptsData.length;
    window.openQuestionAnswer(currentPromptsData[nextIdx].id, 0);
    return;
  }
  const nextSub = selectedSubQuestionIndex + delta;
  if (nextSub >= 0 && nextSub < qs.length) {
    window.openQuestionAnswer(selectedPromptItem.id, nextSub);
  } else {
    const idx = currentPromptsData.findIndex(x => x.id === selectedPromptItem.id);
    const nextIdx = (idx + delta + currentPromptsData.length) % currentPromptsData.length;
    window.openQuestionAnswer(currentPromptsData[nextIdx].id, 0);
  }
};

window.speakCurrentQaPrompt = () => {
  speakWithExaminerVoice(activeQuestionText);
};

window.toggleManualTranscript = () => {
  const drawer = document.getElementById('manualTranscriptDrawer');
  if (!drawer) return;
  drawer.style.display = drawer.style.display === 'none' ? 'block' : 'none';
};

window.toggleDetailedMarkdownBox = (forceOpen) => {
  const box = document.getElementById('result-box');
  if (!box) return;
  if (forceOpen === true) {
    box.style.display = 'block';
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  }
};

function resetQaStudioUI() {
  isRecording = false;
  base64Audio = null;
  lastStructuredData = null;

  const recBtn = document.getElementById('recBtn');
  if (recBtn) {
    recBtn.classList.remove('recording');
    document.getElementById('recText').innerText = 'Ghi âm ngay';
    document.getElementById('recIcon').innerText = '🎙️';
  }
  document.getElementById('speechTranscript').value = '';
  document.getElementById('status-bar').innerText = '';
  document.getElementById('lnOverallBadge').innerText = '-';
  ['lnScoreFluency', 'lnScoreLexical', 'lnScoreGrammar', 'lnScorePron'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerText = '-';
  });
  document.getElementById('lnTranscriptDiff').innerHTML = `<span style="color:#64748B;">Bấm nút <b>"Ghi âm ngay [Space]"</b> bên dưới để trả lời câu hỏi này và nhận chấm điểm chi tiết từng lỗi ngữ pháp &amp; phát âm IPA!</span>`;
  document.getElementById('lnPronTranscript').innerHTML = `Sau khi ghi âm &amp; chấm điểm, từng từ phát âm sai nhẹ (vàng) và sai nặng kèm phiên âm <b>/IPA/</b> (đỏ) sẽ hiển thị chi tiết tại đây.`;
  document.getElementById('lnImproveNote').style.display = 'none';
  document.getElementById('lnAdviceCard').style.display = 'none';
  document.getElementById('lnWordTipBanner').style.display = 'none';
  document.getElementById('lnHelperOutputBox').style.display = 'none';
  document.getElementById('result-box').style.display = 'none';
  renderStaticWaveform();
}

// ==================== RECORDING & WEB SPEECH API ====================
function initSpeechRecognition() {
  window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!window.SpeechRecognition) return;

  recognition = new window.SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  recognition.onresult = (event) => {
    let interim = '';
    let final = '';
    for (let i = 0; i < event.results.length; ++i) {
      if (event.results[i].isFinal) final += event.results[i][0].transcript + ' ';
      else interim += event.results[i][0].transcript;
    }
    const text = (final + interim).trim();
    if (currentView === 'take-test' && testSession) {
      testSession.currentTranscript = text;
    } else {
      const txtArea = document.getElementById('speechTranscript');
      if (txtArea) txtArea.value = text;
    }
  };
  recognition.onerror = () => {};
}

async function startMicCapture(forQuestionAnswer = true) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    const supportedType = preferredTypes.find(t => MediaRecorder.isTypeSupported(t)) || '';
    mediaRecorder = supportedType ? new MediaRecorder(stream, { mimeType: supportedType }) : new MediaRecorder(stream);
    recordedMimeType = mediaRecorder.mimeType ? mediaRecorder.mimeType.split(';')[0] : 'audio/webm';
    audioChunks = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    if (forQuestionAnswer) {
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const audioBlob = new Blob(audioChunks, { type: recordedMimeType });
        const audioEl = document.getElementById('audioPreview');
        if (audioEl) {
          audioEl.src = URL.createObjectURL(audioBlob);
          setupLnWaveformSync();
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          base64Audio = reader.result.split(',')[1];
          if (autoGradeOnStop) {
            window.startGrading();
          }
        };
        reader.readAsDataURL(audioBlob);
      };
    }

    mediaRecorder.start();
    if (recognition) {
      if (forQuestionAnswer) document.getElementById('speechTranscript').value = '';
      else if (testSession) testSession.currentTranscript = '';
      try { recognition.start(); } catch (e) {}
    }
    isRecording = true;
    return true;
  } catch (err) {
    showToast("Không thể mở Micro: " + err.message);
    return false;
  }
}

window.toggleRecording = async () => {
  const recBtn = document.getElementById('recBtn');
  const recText = document.getElementById('recText');
  const recIcon = document.getElementById('recIcon');

  if (!isRecording) {
    autoGradeOnStop = true;
    const ok = await startMicCapture(true);
    if (ok && recBtn) {
      recBtn.classList.add('recording');
      recText.innerText = 'Dừng & Chấm điểm ngay';
      recIcon.innerText = '■';
    }
  } else {
    autoGradeOnStop = true;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    if (recognition) { try { recognition.stop(); } catch (e) {} }
    isRecording = false;
    if (recBtn) {
      recBtn.classList.remove('recording');
      recText.innerText = 'Ghi âm ngay';
      recIcon.innerText = '🎙️';
    }
  }
};

// ==================== IELTS BAND DESCRIPTORS (0-9) & SCORING ====================
const IELTS_BAND_DESCRIPTORS_GUIDE = `
CHUẨN CHẤM ĐIỂM IELTS SPEAKING CHÍNH THỨC (BAND 0–9) — CHẤM NGHIÊM NGẶT, TUYỆT ĐỐI KHÔNG NƯƠNG TAY / KHÔNG LẠM PHÁT ĐIỂM Ở BAND THẤP:
- Band 0: Không nói gì / im lặng hoàn toàn / không có nội dung để chấm.
- Band 1: Gần như không có ngôn ngữ; chỉ vài từ rời rạc không tạo thành nghĩa; không thể giao tiếp; phát âm phần lớn không hiểu được (unintelligible).
- Band 2: Ngập ngừng rất lâu trước hầu hết mọi từ; chỉ có từ đơn lẻ hoặc câu học vẹt ngắn, hầu như không có giá trị giao tiếp; không có cấu trúc câu cơ bản; mẫu nói quá ngắn/thiếu dữ liệu (insufficient sample); đa số từ/âm vị phát âm sai, thường xuyên không hiểu được.
- Band 3: Ngập ngừng thường xuyên và lâu để tìm từ; rất hạn chế khả năng nối câu đơn và KHÔNG thể mở rộng quá câu trả lời đơn giản (chỉ trả lời cụt lủn 3–8 từ, không giải thích/phát triển ý); thường xuyên không truyền đạt được thông điệp cơ bản; từ vựng chỉ đủ thông tin cá nhân sơ đẳng; lỗi ngữ pháp dày đặc ngay cả ở câu đơn; phát âm có một số nét band 2 và một phần nhỏ band 4.
- Band 4: Không thể nói liên tục mà không ngắt quãng rõ rệt; lượt nói ngắn, cấu trúc lặp lại, lỗi ngữ pháp thường xuyên (chỉ một số câu ngắn đúng); dùng sai từ thường xuyên; phát âm sai nhiều từ/âm vị khiến người nghe phải nỗ lực mới hiểu và có những đoạn không thể hiểu được (hoặc STT nhận nhầm nặng).
- Band 5: Duy trì nói được nhưng phụ thuộc lặp từ/tự sửa hoặc nói chậm; ngập ngừng giữa câu tìm từ/ngữ pháp cơ bản; câu đơn khá ổn nhưng câu phức hạn chế và hầu như luôn có lỗi; phát âm đôi lúc thiếu rõ ràng nhưng nhìn chung hiểu được.
- Band 6: Sẵn sàng nói lượt dài dù đôi lúc mất mạch lạc do ngập ngừng/lặp từ; đủ từ vựng bàn luận dài và biết paraphrase; kết hợp câu đơn & câu phức (câu phức hay lỗi nhưng không cản trở hiểu); phát âm nhìn chung dễ hiểu.
- Band 7: Nói trôi chảy lượt dài ít tốn sức; câu đúng ngữ pháp xuất hiện thường xuyên; dùng từ vựng ít phổ biến/idiomatic khá linh hoạt; phát âm rõ ràng, kiểm soát trọng âm/ngữ điệu tốt.
- Band 8–9: Trôi chảy tự nhiên, vốn từ rộng chính xác/idiomatic, đa số hoặc hầu hết câu không lỗi, phát âm & ngữ điệu tự nhiên (8: dễ hiểu hoàn toàn; 9: nỗ lực hiểu = 0).

QUY TẮC BẮT BUỘC KHI CHẤM (BẮT BUỘC TUÂN THỦ):
1. Kiểm tra ĐỘ DÀI & MỨC ĐỘ ĐỦ MẪU (Sample Sufficiency): Nếu học sinh chỉ nói 1 câu cực ngắn/cụt lủn (dưới ~10 từ, không phát triển ý) hoặc gần như không trả lời được, KHÔNG ĐƯỢC cho 4.5–5.0; Fluency, Lexical, Grammar chỉ nằm trong khoảng 1.0–3.0 (hoặc 0.0 nếu im lặng hoàn toàn; 1.0–2.0 nếu chỉ có vài từ rời rạc/học vẹt).
2. Nếu bài nói dài hơn nhưng phát âm sai nặng khiến nhiều đoạn khó/không hiểu được (hoặc STT nhận sai hàng loạt từ) kèm lỗi ngữ pháp cơ bản liên tục: chấm đúng khung Band 2.5–4.0 theo mức độ thực tế, không tự động đẩy lên 4.0 nếu chưa đạt các đặc điểm tích cực của Band 4.
3. Mỗi tiêu chí (fluency, lexical, grammar, pronunciation) chấm từ 0.0 đến 9.0 (bước nhảy 0.5 hoặc 1.0). Overall = trung bình cộng 4 tiêu chí làm tròn đến 0.5 gần nhất (.25 -> .5, .75 -> tăng 1.0).
`.trim();

function computeIeltsOverall(scores, fallback = 0) {
  if (scores && typeof scores === 'object') {
    const vals = ['fluency', 'lexical', 'grammar', 'pronunciation'].map(k => Number(scores[k]));
    if (vals.every(v => Number.isFinite(v) && v >= 0 && v <= 9)) {
      const avg = (vals[0] + vals[1] + vals[2] + vals[3]) / 4;
      return Math.round(avg * 2) / 2;
    }
  }
  const fb = Number(fallback);
  if (Number.isFinite(fb) && fb >= 0 && fb <= 9) {
    return Math.round(fb * 2) / 2;
  }
  return 0;
}

// ==================== GEMINI GRADING (STRUCTURED IPA + DIFF) ====================
async function callGeminiStructured(apiKey, parts) {
  const modelsQueue = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-2.5-flash'
  ];
  let lastError = null;
  for (const model of modelsQueue) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
        })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      return { model, data: JSON.parse(cleaned) };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

async function streamGeminiDirect(apiKey, parts, onChunk) {
  const modelsQueue = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-2.5-flash'
  ];
  let lastError = null;
  for (const model of modelsQueue) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }] })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = decoder.decode(value, { stream: true }).split("\n");
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const parsed = JSON.parse(line.replace("data: ", "").trim());
              onChunk(parsed.candidates?.[0]?.content?.parts?.[0]?.text || "");
            } catch (e) {}
          }
        }
      }
      return model;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

window.startGrading = async () => {
  const apiKey = getDecodedKey();
  const transcript = (document.getElementById('speechTranscript')?.value || '').trim();
  if (!transcript && !base64Audio) {
    showToast("⚠️ Vui lòng ghi âm hoặc nhập câu trả lời của em!");
    return;
  }

  const statusBar = document.getElementById('status-bar');
  const resultContent = document.getElementById('result-content');
  statusBar.innerHTML = "⏳ AI đang nghe file ghi âm, phân tích từng lỗi phát âm IPA & chấm điểm...";

  const hasAudioNote = base64Audio
    ? "CÓ FILE AUDIO ĐÍNH KÈM: Hãy NGHE TRỰC TIẾP từng từ trong audio để bắt lỗi nuốt âm cuối (/s/, /z/, /t/, /d/, /ɪd/), sai nguyên âm, sai trọng âm, hoặc từ phát âm sai khiến STT nhận nhầm."
    : "CHỈ CÓ TEXT (không có audio): Đánh giá ngữ pháp, từ vựng và đánh dấu các từ dễ phát âm sai bằng status='minor'.";

  const prompt = `
Bạn là Giám khảo IELTS Speaking & Chuyên gia Ngữ âm học (Phonetics). Xưng "Anh", gọi học sinh là "Em".
${hasAudioNote}

${IELTS_BAND_DESCRIPTORS_GUIDE}

Trả về DUY NHẤT 1 JSON hợp lệ (lưu ý: các con số trong ví dụ chỉ là minh họa định dạng, KHÔNG dùng làm mức điểm mặc định):
{
  "overall_band": 0.0,
  "scores": { "fluency": 0.0, "lexical": 0.0, "grammar": 0.0, "pronunciation": 0.0 },
  "transcript_diff": [
    { "type": "ok", "text": "Ví dụ đoạn đúng " },
    { "type": "fix", "wrong": "cụm sai", "right": "cụm sửa đúng", "reason": "Lỗi ngữ pháp hoặc diễn đạt" }
  ],
  "pronunciation_words": [
    { "word": "There", "status": "minor", "ipa": "/ðeə(r)/", "note": "Âm /ð/ hơi nhẹ" },
    { "word": "because", "status": "major", "ipa": "/bɪˈkɒz/", "note": "Thiếu âm cuối /z/" }
  ],
  "pronunciation_summary": "Cần cải thiện: ...",
  "main_advice": "Lời khuyên chính ngắn gọn...",
  "sub_advice": "Gợi ý thực hành cụ thể...",
  "sample_answer_75": "Câu trả lời mẫu tự nhiên Band 7.5+...",
  "sample_answer_85": "Câu trả lời mẫu Band 8.5+...",
  "topic_vocab": [
    { "phrase": "recharge my batteries", "ipa": "/ˌriːˈtʃɑːdʒ maɪ ˈbætəriz/", "meaning": "nạp lại năng lượng" }
  ],
  "detailed_markdown": "Báo cáo 2 tầng chi tiết (PHẦN 1: MỔ XẺ TỪNG CÂU, PHẦN 2: BẢNG 4 TIÊU CHÍ, PHẦN 3: LỜI DẶN, PHẦN 4: CLEAN VERSION, PHẦN 5: MASTER 8.5)."
}

BẮT BUỘC: "pronunciation_words" phải chứa ĐẦY ĐỦ từng từ trong câu trả lời theo đúng thứ tự, gán "status" là "ok", "minor" (lỗi nhẹ), hoặc "major" (lỗi nặng) kèm "ipa" và "note" tiếng Việt cho mọi từ lỗi.

Câu hỏi (Part ${currentPart}): ${activeQuestionText}
Transcript STT: ${transcript || '(Nghe từ audio)'}
`;

  const parts = [{ text: prompt }];
  if (base64Audio) parts.push({ inlineData: { mimeType: recordedMimeType, data: base64Audio } });

  try {
    const res = await callGeminiStructured(apiKey, parts);
    const data = res.data;
    data.overall_band = computeIeltsOverall(data.scores, data.overall_band ?? 0);
    lastStructuredData = data;

    renderLuyenNoiStudio(data);
    if (resultContent) resultContent.innerHTML = marked.parse(data.detailed_markdown || '');
    statusBar.innerHTML = "✅ Đã chấm xong!";

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')} - ${String(now.getDate()).padStart(2,'0')}/${String(now.getMonth()+1).padStart(2,'0')}/${now.getFullYear()}`;
    const bandScore = `Band ${data.overall_band}`;
    const attempts = getSpeakingAttempts(activePromptKey);

    saveSpeakingAttempt(activePromptKey, {
      attemptNum: attempts.length + 1,
      timestamp: timeStr,
      score: bandScore,
      transcript: transcript || data.pronunciation_words?.map(w => w.word).join(' ') || '',
      aiFeedback: data.detailed_markdown || '',
      structuredResult: data
    });

    recordTodayActivity();
    renderWorkspacePastAttemptsBar();
    refreshHomeStats();

    try {
      const snap = {
        id: "attempt_spk_" + Date.now(),
        timestamp: `${timeStr} (Lần ${attempts.length + 1})`,
        testTitle: `Speaking Part ${currentPart}: ${selectedPromptItem?.topic || 'Luyện nói'} (Lần ${attempts.length + 1})`,
        studentName: stateManager.getUser().name || 'Học viên',
        studentEmail: stateManager.getUser().email || '',
        score: bandScore,
        timeSpent: "N/A",
        details: `ĐỀ BÀI:\n${activeQuestionText}\n\nBÀI NÓI:\n${transcript}\n\nNHẬN XÉT:\n${data.detailed_markdown || ''}`,
        pageUrl: `speaking/index-s.html?prompt=${selectedPromptItem?.id || 'custom'}`
      };
      stateManager.saveAttempt(snap);
      syncAttemptToCloud(snap).catch(() => {});
    } catch (e) {}
  } catch (err) {
    statusBar.innerHTML = "❌ Có lỗi khi chấm bài: " + err.message;
  }
};

// ==================== STUDIO RENDERING & HELPERS ====================
function renderLuyenNoiStudio(data) {
  if (!data) return;
  lastStructuredData = data;

  document.getElementById('lnOverallBadge').innerText = data.overall_band ?? '-';
  const s = data.scores || {};
  setScoreBadge('lnScoreFluency', s.fluency);
  setScoreBadge('lnScoreLexical', s.lexical);
  setScoreBadge('lnScoreGrammar', s.grammar);
  setScoreBadge('lnScorePron', s.pronunciation);

  const diffContainer = document.getElementById('lnTranscriptDiff');
  if (Array.isArray(data.transcript_diff) && data.transcript_diff.length > 0) {
    diffContainer.innerHTML = data.transcript_diff.map(seg => {
      if (seg.type === 'fix') {
        const w = escapeHtml(seg.wrong || '');
        const r = escapeHtml(seg.right || '');
        const reason = escapeHtml(seg.reason || 'Lỗi diễn đạt/ngữ pháp');
        return `<del class="ln-err" title="${reason}" onclick="window.speakWord('${w}')">${w}</del> <ins class="ln-fix" title="${reason}" onclick="window.speakWord('${r}')">${r}</ins><span class="ln-explain-tag" onclick="showToast('${reason}')">giải thích</span> `;
      }
      return String(seg.text || '').split(/(\s+)/).map(w => {
        if (!w || /^\s+$/.test(w)) return w;
        const clean = w.replace(/[^a-zA-Z0-9'-]/g, '');
        return `<span class="ln-word-tap" onclick="window.speakWord('${escapeHtml(clean)}')">${escapeHtml(w)}</span>`;
      }).join('');
    }).join('');
  }

  const imp = document.getElementById('lnImproveNote');
  if (imp && data.pronunciation_summary) {
    imp.style.display = 'block';
    imp.innerText = data.pronunciation_summary;
  }

  const advCard = document.getElementById('lnAdviceCard');
  if (advCard) {
    advCard.style.display = 'block';
    if (data.main_advice) document.getElementById('lnMainAdvice').innerText = data.main_advice;
    if (data.sub_advice) document.getElementById('lnSubAdvice').innerText = `ⓘ ${data.sub_advice}`;
  }

  const pronBox = document.getElementById('lnPronTranscript');
  if (Array.isArray(data.pronunciation_words) && data.pronunciation_words.length > 0) {
    pronBox.innerHTML = data.pronunciation_words.map(item => {
      const wordText = escapeHtml(item.word || '');
      const clean = escapeHtml((item.word || '').replace(/[^a-zA-Z0-9'-]/g, ''));
      const ipa = escapeHtml(item.ipa || '');
      const note = escapeHtml(item.note || '');
      if (item.status === 'major') {
        return `<span class="ln-pron-major-wrap" title="${note}" onclick="window.showLnWordTip('${clean}','${ipa}','${note}','major')">${ipa ? `<span class="ln-ipa-tag">${ipa}</span>` : ''}<span class="ln-pron-major-word">${wordText}</span></span> `;
      }
      if (item.status === 'minor') {
        return `<span class="ln-pron-word ln-pron-minor" title="${note}" onclick="window.showLnWordTip('${clean}','${ipa}','${note}','minor')">${wordText}</span> `;
      }
      return `<span class="ln-pron-word" onclick="window.speakWord('${clean}')">${wordText}</span> `;
    }).join('');
  }

  renderStaticWaveform();
}

function setScoreBadge(id, val) {
  const el = document.getElementById(id);
  if (!el) return;
  const num = parseFloat(val);
  el.innerText = isNaN(num) ? '-' : num.toFixed(1).replace(/\.0$/, '');
  el.classList.remove('mid', 'low');
  if (!isNaN(num)) {
    if (num < 6.0) el.classList.add('low');
    else if (num < 6.5) el.classList.add('mid');
  }
}

function renderStaticWaveform() {
  const wf = document.getElementById('lnWaveform');
  if (!wf || wf.children.length > 0) return;
  const heights = [30, 55, 40, 80, 65, 90, 45, 70, 50, 85, 60, 40, 75, 95, 50, 65, 35, 80, 55, 70, 45, 85, 60, 40, 75, 50, 65, 45];
  wf.innerHTML = heights.map(h => `<div class="ln-wave-bar" style="height:${h}%"></div>`).join('');
}

function setupLnWaveformSync() {
  renderStaticWaveform();
  const audioEl = document.getElementById('audioPreview');
  const durEl = document.getElementById('lnDuration');
  const playBtn = document.getElementById('lnPlayBtn');
  const wf = document.getElementById('lnWaveform');
  if (!audioEl) return;
  const fmt = (sec) => !isFinite(sec) ? '0:00' : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  audioEl.onloadedmetadata = () => { if (durEl) durEl.innerText = `0:00 / ${fmt(audioEl.duration)}`; };
  audioEl.ontimeupdate = () => {
    if (durEl) durEl.innerText = `${fmt(audioEl.currentTime)} / ${fmt(audioEl.duration)}`;
    if (wf && audioEl.duration > 0) {
      const activeCount = Math.floor((audioEl.currentTime / audioEl.duration) * wf.children.length);
      Array.from(wf.children).forEach((b, i) => b.classList.toggle('active', i <= activeCount));
    }
  };
  audioEl.onended = () => { if (playBtn) playBtn.innerText = '▶'; };
}

window.toggleLnAudio = () => {
  const audioEl = document.getElementById('audioPreview');
  const playBtn = document.getElementById('lnPlayBtn');
  if (!audioEl || !audioEl.src) { showToast("Bài này chưa có file ghi âm."); return; }
  if (audioEl.paused) { audioEl.play(); if (playBtn) playBtn.innerText = '❚❚'; }
  else { audioEl.pause(); if (playBtn) playBtn.innerText = '▶'; }
};

window.speakWord = (text, rate = 0.92) => {
  if (!text || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = rate;
  window.speechSynthesis.speak(u);
};

window.showLnWordTip = (word, ipa, note, status) => {
  window.speakWord(word, 0.85);
  const banner = document.getElementById('lnWordTipBanner');
  if (banner) {
    banner.style.display = 'block';
    banner.innerHTML = `${status === 'major' ? '🔴 Lỗi nặng' : '🟡 Lỗi nhẹ'}: <b>${escapeHtml(word)}</b> ${ipa ? `<code>${escapeHtml(ipa)}</code>` : ''} — ${escapeHtml(note || 'Nghe lại phát âm chuẩn')}`;
  }
  const inp = document.getElementById('lnPracticeWordInput');
  if (inp) inp.value = word;
};

window.switchLnRightTab = (tab) => {
  const isAi = tab === 'ai';
  document.getElementById('lnTabAiBtn')?.classList.toggle('active', isAi);
  document.getElementById('lnTabDetailBtn')?.classList.toggle('active', !isAi);
  document.getElementById('lnTabAiContent').style.display = isAi ? 'block' : 'none';
  document.getElementById('lnTabHistoryContent').style.display = isAi ? 'none' : 'block';
};

window.showLnHelperModal = (type) => {
  const box = document.getElementById('lnHelperOutputBox');
  if (!box) return;
  const d = lastStructuredData || {};
  box.style.display = 'block';

  if (type === 'sample') {
    box.innerHTML = `
      <div style="font-weight:900; color:#4F46E5; margin-bottom:6px;">✨ Câu trả lời mẫu:</div>
      <div style="margin-bottom:8px;"><b>Band 7.5+:</b> ${escapeHtml(d.sample_answer_75 || 'Hãy bấm Ghi âm & chấm điểm để AI tạo câu mẫu riêng cho câu trả lời của bạn.')}</div>
      <div><b>Band 8.5+:</b> ${escapeHtml(d.sample_answer_85 || '')}</div>
    `;
  } else if (type === 'vocab') {
    const list = Array.isArray(d.topic_vocab) ? d.topic_vocab : [];
    const guideVocab = selectedPromptItem?.guide?.keyVocab || [];
    if (list.length > 0) {
      box.innerHTML = `
        <div style="font-weight:900; color:#D97706; margin-bottom:6px;">🚀 Từ vựng chủ đề:</div>
        ${list.map(v => `
          <div style="margin-bottom:6px; display:flex; justify-content:space-between; gap:8px;">
            <span><b style="cursor:pointer; color:#1D4ED8;" onclick="window.speakWord('${escapeHtml(v.phrase)}')">🔊 ${escapeHtml(v.phrase)}</b> ${escapeHtml(v.ipa || '')} — ${escapeHtml(v.meaning)}</span>
            <button type="button" class="ln-mini-pill" onclick="window.saveVocabItem('${escapeHtml(v.phrase)}','${escapeHtml(v.ipa || '')}','${escapeHtml(v.meaning)}')">+ Sổ</button>
          </div>
        `).join('')}
      `;
    } else if (guideVocab.length > 0) {
      box.innerHTML = `<div style="font-weight:900; color:#D97706; margin-bottom:6px;">🚀 Từ vựng gợi ý:</div>` + guideVocab.map(v => `<div>• ${escapeHtml(v)}</div>`).join('');
    } else {
      box.innerHTML = 'Chưa có từ vựng chủ đề cho bài này.';
    }
  } else {
    const noteKey = `ielts_spk_note_${activePromptKey || 'default'}`;
    const saved = localStorage.getItem(noteKey) || '';
    box.innerHTML = `
      <div style="font-weight:900; color:#0F766E; margin-bottom:6px;">📝 Ghi chú - tạo câu mẫu:</div>
      <textarea id="lnPersonalNoteInput" rows="3" class="ln-manual-textarea">${escapeHtml(saved)}</textarea>
      <button type="button" class="ln-btn-primary" style="margin-top:8px; padding:7px 14px; font-size:12.5px;" onclick="localStorage.setItem('${noteKey}', document.getElementById('lnPersonalNoteInput').value); showToast('✅ Đã lưu ghi chú!');">Lưu ghi chú</button>
    `;
  }
};

window.practiceCustomWord = () => {
  const val = document.getElementById('lnPracticeWordInput')?.value.trim();
  if (!val) { showToast("Nhập từ hoặc cụm từ tiếng Anh vào ô trước nhé!"); return; }
  window.speakWord(val, 0.82);
};

window.testPronunciationMic = () => {
  const target = document.getElementById('lnPracticeWordInput')?.value.trim().toLowerCase();
  const fb = document.getElementById('lnPracticeFeedback');
  const btn = document.getElementById('lnPracticeMicBtn');
  if (!target) { showToast("Hãy nhập từ cần luyện phát âm!"); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast("Trình duyệt không hỗ trợ Speech Recognition."); return; }

  const rec = new SR();
  rec.lang = 'en-US';
  rec.maxAlternatives = 3;
  if (btn) btn.classList.add('listening');
  if (fb) { fb.style.display = 'block'; fb.innerText = `Đang nghe... Hãy đọc "${target}"`; }

  rec.onresult = (e) => {
    const alts = Array.from(e.results[0]).map(r => r.transcript.toLowerCase().trim());
    const ok = alts.some(a => a.includes(target) || target.includes(a));
    if (fb) fb.innerHTML = ok ? `✅ Chuẩn xác: <b>"${escapeHtml(alts[0])}"</b>` : `⚠️ Máy nghe thành: <b>"${escapeHtml(alts[0])}"</b> — Thử đọc chậm lại âm cuối nhé!`;
  };
  rec.onend = () => { if (btn) btn.classList.remove('listening'); };
  rec.start();
};

window.focusPronunciationBox = () => {
  window.switchLnRightTab('ai');
  document.getElementById('lnPracticeWordInput')?.focus();
};

// ==================== SỔ TỪ VỰNG & QUICK PRONUNCIATION MODAL ====================
function getVocabNotebook() {
  try { return JSON.parse(localStorage.getItem('ielts_ln_vocab_notebook') || '[]'); }
  catch (e) { return []; }
}

window.saveVocabItem = (phrase, ipa, meaning) => {
  const list = getVocabNotebook();
  if (!list.some(v => v.phrase === phrase)) {
    list.unshift({ phrase, ipa, meaning });
    localStorage.setItem('ielts_ln_vocab_notebook', JSON.stringify(list));
  }
  showToast(`📗 Đã lưu "${phrase}" vào Sổ từ vựng!`);
  refreshHomeStats();
};

window.openVocabNotebookModal = () => {
  const list = getVocabNotebook();
  const html = list.length === 0
    ? `<div class="ln-empty-state" style="padding:24px;">Chưa có từ nào trong sổ. Khi luyện nói, bấm <b>+ Sổ</b> ở mục Từ vựng chủ đề để lưu nhé!</div>`
    : list.map(v => `
        <div style="padding:10px 0; border-bottom:1px solid #F1F5F9; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <b style="color:#4F46E5; cursor:pointer;" onclick="window.speakWord('${escapeHtml(v.phrase)}')">🔊 ${escapeHtml(v.phrase)}</b>
            <span style="color:#64748B; font-size:12.5px;">${escapeHtml(v.ipa)}</span>
            <div style="font-size:13px; color:#334155;">${escapeHtml(v.meaning)}</div>
          </div>
        </div>
      `).join('');
  openLnModal('📗 Sổ từ vựng cá nhân', html);
};

window.openQuickPronModal = () => {
  openLnModal('🎙️ Luyện phát âm nhanh', `
    <div style="display:flex; flex-direction:column; gap:12px;">
      <p style="margin:0; font-size:13.5px; color:#475569;">Nhập bất kỳ từ hoặc câu tiếng Anh nào để nghe mẫu chuẩn &amp; đọc thử:</p>
      <input type="text" id="quickPronInput" class="ln-manual-textarea" placeholder="Ví dụ: pronunciation, comfortable, environment...">
      <div style="display:flex; gap:10px;">
        <button type="button" class="ln-btn-primary" onclick="window.speakWord(document.getElementById('quickPronInput').value, 0.85)">🔊 Nghe mẫu</button>
      </div>
    </div>
  `);
};

function openLnModal(title, bodyHtml) {
  document.getElementById('lnModalTitle').innerText = title;
  document.getElementById('lnModalBody').innerHTML = bodyHtml;
  document.getElementById('lnGenericModal')?.classList.remove('hidden');
}
window.closeLnModal = () => {
  document.getElementById('lnGenericModal')?.classList.add('hidden');
};

// ==================== GUIDE & PAST ATTEMPTS ====================
function updateGuideView(guide) {
  const ideas = document.getElementById('guideIdeasText');
  const vocabList = document.getElementById('guideVocabList');
  const outline = document.getElementById('guideOutlineText');
  if (!ideas || !vocabList || !outline) return;
  vocabList.innerHTML = '';
  if (guide) {
    ideas.innerText = guide.suggestedIdeas || '';
    outline.innerText = guide.sampleOutline || '';
    (guide.keyVocab || []).forEach(v => {
      const li = document.createElement('li');
      li.innerText = v;
      vocabList.appendChild(li);
    });
  } else {
    ideas.innerText = 'Hãy áp dụng cấu trúc AREA (Answer - Reason - Example - Alternative) để mở rộng câu trả lời.';
    outline.innerText = '';
  }
}

window.toggleGuide = () => {
  const box = document.getElementById('guideContentBox');
  if (!box) return;
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
};

function getSpeakingStorageKey(key) { return `ielts_spk_attempts_${key}`; }
function getSpeakingAttempts(key) {
  try { return JSON.parse(localStorage.getItem(getSpeakingStorageKey(key)) || '[]'); }
  catch (e) { return []; }
}
function saveSpeakingAttempt(key, data) {
  const arr = getSpeakingAttempts(key);
  arr.unshift(data);
  localStorage.setItem(getSpeakingStorageKey(key), JSON.stringify(arr));
}

function renderWorkspacePastAttemptsBar() {
  const bar = document.getElementById('spkPastAttemptsBar');
  const badge = document.getElementById('lnAttemptCountBadge');
  const attempts = getSpeakingAttempts(activePromptKey);
  if (badge) badge.innerText = attempts.length;
  if (!bar) return;

  if (attempts.length === 0) {
    bar.innerHTML = '<div style="color:#64748B; font-size:13px;">Chưa có lần luyện nào cho câu hỏi này.</div>';
    return;
  }

  bar.innerHTML = attempts.map((att, idx) => `
    <div class="ln-attempt-row" onclick="window.viewPastAttemptDetailSpeaking(${idx})">
      <div>
        <div style="font-weight:800; font-size:13.5px;">Lần ${att.attemptNum || (attempts.length - idx)}</div>
        <div style="font-size:11.5px; color:#64748B;">${escapeHtml(att.timestamp)}</div>
      </div>
      <span class="ln-crit-score">${escapeHtml(att.score)}</span>
    </div>
  `).join('');
}

window.viewPastAttemptDetailSpeaking = (idx) => {
  const attempts = getSpeakingAttempts(activePromptKey);
  const att = attempts[idx];
  if (!att) return;
  document.getElementById('speechTranscript').value = att.transcript || '';
  document.getElementById('result-content').innerHTML = marked.parse(att.aiFeedback || '');
  if (att.structuredResult) renderLuyenNoiStudio(att.structuredResult);
  window.switchLnRightTab('ai');
};

// ==================== DEEP-LINK SUPPORT ====================
function handleUrlDeepLinkSpeaking() {
  const urlParams = new URLSearchParams(window.location.search);
  const attemptId = urlParams.get('attemptId');
  const promptParam = urlParams.get('prompt') || urlParams.get('id');

  if (attemptId) {
    try {
      const found = stateManager.getLocalHistory().find(a => a.id === attemptId);
      if (found) {
        const partMatch = found.testTitle.match(/Part\s*([123])/i);
        const targetPart = partMatch ? parseInt(partMatch[1]) : 1;
        const list = partsCache[targetPart] || [];
        const matched = list.find(it => found.testTitle.includes(it.id) || found.testTitle.includes(it.topic)) || list[0];
        if (matched) {
          currentPart = targetPart;
          currentPromptsData = list;
          window.openQuestionAnswer(matched.id, 0);
          document.getElementById('result-box').style.display = 'block';
          document.getElementById('result-content').innerHTML = marked.parse(found.details || '');
        }
      }
    } catch (e) {}
    return;
  }

  if (promptParam) {
    for (const p of [1, 2, 3]) {
      const m = partsCache[p].find(it => it.id === promptParam);
      if (m) {
        currentPart = p;
        currentPromptsData = partsCache[p];
        window.openQuestionAnswer(m.id, 0);
        break;
      }
    }
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
