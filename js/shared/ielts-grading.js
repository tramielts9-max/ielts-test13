/**
 * js/shared/ielts-grading.js
 * Nguồn chấm điểm & quy đổi Band Score chuẩn duy nhất cho cả IELTS Reading & Listening.
 */

export function normalizeStrict(raw) {
  let s = String(raw ?? '')
    .replace(/[\u2018\u2019\u02BC`]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  // Bỏ dấu chấm kết thúc câu nếu không phải số thập phân
  if (s.length > 1 && s.endsWith('.') && !/\d\.$/.test(s)) {
    s = s.slice(0, -1).trim();
  }
  return s;
}

export function stripDiacritics(str) {
  try {
    return String(str).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch (e) {
    return String(str);
  }
}

export function normalizeLoose(raw) {
  return stripDiacritics(normalizeStrict(raw))
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCompact(raw) {
  return stripDiacritics(normalizeStrict(raw)).replace(/[\s\-']+/g, '');
}

export function isSingleExpectedMatch(userRaw, expRaw, isChoiceInput = false) {
  const cleanUser = normalizeStrict(userRaw);
  const cleanExp = normalizeStrict(expRaw);
  if (!cleanUser || !cleanExp) return false;

  // 1. Khớp chính xác sau chuẩn hóa cơ bản
  if (cleanUser === cleanExp) return true;

  // 2. Khớp lỏng (bỏ dấu thanh như café/cafe, gạch nối <-> khoảng trắng như swim-bladder/swim bladder)
  const looseUser = normalizeLoose(userRaw);
  const looseExp = normalizeLoose(expRaw);
  if (looseUser && looseUser === looseExp) return true;

  // 3. Khớp từ ghép có gạch nối / apostrophe / số điện thoại có khoảng trắng
  //    (VD: wi-fi <-> wifi, sub-arctic <-> subarctic, King's <-> Kings, 0412 665 903 <-> 0412665903)
  const hasJoinChar = /[\-']/.test(cleanExp) || /[\-']/.test(cleanUser) || (/^[\d\s]+$/.test(cleanExp) && /^[\d\s]+$/.test(cleanUser));
  if (hasJoinChar) {
    const compactUser = normalizeCompact(userRaw);
    const compactExp = normalizeCompact(expRaw);
    if (compactUser && compactUser === compactExp) return true;
  }

  // 4. Khớp chữ cái đứng đầu cho radio/choice (VD: user = "a", expected = "A. Something")
  if (isChoiceInput && /^[a-z]$/i.test(cleanUser)) {
    const expLead = cleanExp.match(/^([a-z])[\.\:\)\s]/i);
    if (expLead && expLead[1].toLowerCase() === cleanUser) return true;
  }

  return false;
}

export function isAnswerCorrect(userRaw, expected, isChoiceInput = false) {
  const cleanUser = normalizeStrict(userRaw);
  if (!cleanUser) return false;

  if (Array.isArray(expected)) {
    return expected.some(item => isSingleExpectedMatch(userRaw, item, isChoiceInput));
  }
  return isSingleExpectedMatch(userRaw, expected, isChoiceInput);
}

export function formatExpectedDisplay(expected) {
  if (Array.isArray(expected)) {
    return Array.from(new Set(expected.map(a => String(a ?? '').trim()).filter(Boolean))).join(' / ');
  }
  return String(expected ?? '').trim();
}

/**
 * Hợp nhất đầy đủ map đáp án từ data.answers và data.questions[k].finalAnswer
 * để không bỏ sót câu nào nếu data.answers thiếu key lẻ.
 */
export function deriveCompleteAnswers(data) {
  const base = (data && data.answers && typeof data.answers === 'object') ? { ...data.answers } : {};
  const questions = (data && data.questions && typeof data.questions === 'object') ? data.questions : {};

  for (const [qKey, qObj] of Object.entries(questions)) {
    if (!(qKey in base) || base[qKey] === undefined || base[qKey] === null || base[qKey] === '') {
      if (qObj && qObj.finalAnswer !== undefined && qObj.finalAnswer !== null && qObj.finalAnswer !== '') {
        base[qKey] = qObj.finalAnswer;
      }
    }
  }
  return base;
}

/**
 * Nhận diện thống nhất nhóm Choose TWO giữa giao diện (builder) và bộ chấm điểm (evaluator).
 */
export function isGroupChooseTwo(group, questionsMap = {}) {
  if (!group || !Array.isArray(group.questionIds) || group.questionIds.length < 2) return false;

  const gType = String(group.type || '').toLowerCase();
  const gMeta = (String(group.title || '') + ' ' + String(group.instructions || ''))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();

  const isMapGroup = gType === 'map' || !!group.imageUrl;
  const isGapFillGroup = gType === 'table' || gType === 'notes' || !!group.tableHtml || (!!group.template && !group.options);
  const isMatchingDragDrop = (gType === 'matching' || gType === 'flowchart') && Array.isArray(group.options);
  const isMatchingParagraphs = gType.includes('matching_info') || gType.includes('matching_paragraphs') ||
    gMeta.includes('which paragraph') || gMeta.includes('contains the following information') || gMeta.includes('which section');
  const isMatchingEndings = gType.includes('matching_endings') || gMeta.includes('complete each sentence with the correct ending');

  if (isMapGroup || isGapFillGroup || isMatchingDragDrop || isMatchingParagraphs || isMatchingEndings) {
    return false;
  }

  if (
    gType.includes('mcq_two') ||
    gType.includes('mcq_multi') ||
    gType.includes('choose_two') ||
    gMeta.includes('choose two') ||
    gMeta.includes('choose 2')
  ) {
    return true;
  }

  const firstGroupQ = questionsMap?.[group.questionIds[0]] || null;
  const chooseTwoOptions = (Array.isArray(group.options) && group.options.length >= 4)
    ? group.options
    : ((firstGroupQ && Array.isArray(firstGroupQ.options) && firstGroupQ.options.length >= 4) ? firstGroupQ.options : null);

  if (group.questionIds.length === 2 && Array.isArray(chooseTwoOptions)) {
    return true;
  }

  return false;
}

/**
 * Chấm toàn bộ đáp án của một bộ testData (dùng cho cả chấm trực tiếp trên DOM và chấm Nộp Tổng từ localStorage).
 * @param {object} testData - { answers, groups, questions }
 * @param {function} readUserFn - (qKey) => { userVal, isChoice?, ...extra }
 */
export function evaluateTestAnswers(testData, readUserFn) {
  const answers = deriveCompleteAnswers(testData);
  const groups = Array.isArray(testData?.groups) ? testData.groups : [];
  const questionsMap = (testData && testData.questions && typeof testData.questions === 'object') ? testData.questions : {};

  const pairedQIds = new Set();
  const pairs = [];

  // 1. Gom nhóm Choose TWO theo metadata group
  groups.forEach(group => {
    if (isGroupChooseTwo(group, questionsMap)) {
      pairs.push(group.questionIds);
      group.questionIds.forEach(id => pairedQIds.add(id));
    }
  });

  // 2. Fallback an toàn: chỉ gom cặp các câu CHƯA thuộc nhóm nào nếu đáp án là mảng >= 2 CHỮ CÁI ĐƠN (VD: ["B","D"])
  //    và có từ 2 câu trở lên cùng chia sẻ mảng chữ cái đó (tuyệt đối không gom nhầm gap-fill synonym như ["69","sixty-nine"]).
  const arrayGroups = {};
  for (const qKey in answers) {
    if (pairedQIds.has(qKey)) continue;
    const val = answers[qKey];
    if (Array.isArray(val) && val.length >= 2 && val.every(v => /^[A-Z]$/i.test(String(v).trim()))) {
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

  const results = {};

  // 3. Chấm các nhóm Choose TWO (không phân biệt thứ tự, không tính trùng 1 đáp án 2 lần)
  pairs.forEach(qIdList => {
    const firstExp = answers[qIdList[0]];
    const officialList = Array.isArray(firstExp)
      ? firstExp.map(a => String(a).trim().toUpperCase()).filter(Boolean)
      : qIdList.map(id => String(answers[id] ?? '').trim().toUpperCase()).filter(Boolean);

    const officialCount = {};
    officialList.forEach(ans => {
      officialCount[ans] = (officialCount[ans] || 0) + 1;
    });
    const usedCount = {};
    const expDisplay = Array.from(new Set(officialList)).join(' / ');

    qIdList.forEach(qKey => {
      if (!(qKey in answers)) return;
      const readRes = readUserFn(qKey) || {};
      const userVal = String(readRes.userVal ?? '').trim();
      const upperVal = userVal.toUpperCase();
      const allowed = officialCount[upperVal] || 0;
      const used = usedCount[upperVal] || 0;

      let isCorrect = false;
      let duplicateChoice = false;
      if (upperVal && allowed > used) {
        isCorrect = true;
        usedCount[upperVal] = used + 1;
      } else if (upperVal && allowed > 0 && used >= allowed) {
        duplicateChoice = true;
      }

      results[qKey] = {
        ...readRes,
        expected: answers[qKey],
        expStr: expDisplay || formatExpectedDisplay(answers[qKey]),
        userVal,
        isCorrect,
        isChooseTwo: true,
        duplicateChoice,
        officialList
      };
    });
  });

  // 4. Chấm các câu hỏi độc lập còn lại
  for (const qKey in answers) {
    if (pairedQIds.has(qKey)) continue;
    const expected = answers[qKey];
    const readRes = readUserFn(qKey) || {};
    const userVal = String(readRes.userVal ?? '').trim();
    const isChoice = !!readRes.isChoice;

    const isCorrect = isAnswerCorrect(userVal, expected, isChoice);
    const expStr = formatExpectedDisplay(expected);

    results[qKey] = {
      ...readRes,
      expected,
      expStr,
      userVal,
      isCorrect,
      isChooseTwo: false,
      duplicateChoice: false
    };
  }

  let score = 0;
  const qKeys = Object.keys(answers);
  qKeys.forEach(k => {
    if (results[k]?.isCorrect) score++;
  });

  return {
    results,
    score,
    total: qKeys.length,
    qKeys
  };
}

/**
 * Bảng quy đổi IELTS Band Score - Academic Reading (thang 40 câu)
 * 39-40: 9.0 | 37-38: 8.5 | 35-36: 8.0 | 33-34: 7.5 | 30-32: 7.0
 * 27-29: 6.5 | 23-26: 6.0 | 19-22: 5.5 | 15-18: 5.0 | 13-14: 4.5 | 10-12: 4.0
 */
export function calculateReadingBandScore(score, total = 40) {
  if (!total || total <= 0) return '0.0';
  const scaled = total === 40 ? score : Math.round((score / total) * 40);
  if (scaled >= 39) return '9.0';
  if (scaled >= 37) return '8.5';
  if (scaled >= 35) return '8.0';
  if (scaled >= 33) return '7.5';
  if (scaled >= 30) return '7.0';
  if (scaled >= 27) return '6.5';
  if (scaled >= 23) return '6.0';
  if (scaled >= 19) return '5.5';
  if (scaled >= 15) return '5.0';
  if (scaled >= 13) return '4.5';
  if (scaled >= 10) return '4.0';
  if (scaled >= 8) return '3.5';
  if (scaled >= 6) return '3.0';
  if (scaled >= 4) return '2.5';
  if (scaled >= 2) return '2.0';
  if (scaled >= 1) return '1.0';
  return '0.0';
}

/**
 * Bảng quy đổi IELTS Band Score - Listening (thang 40 câu)
 * 39-40: 9.0 | 37-38: 8.5 | 35-36: 8.0 | 32-34: 7.5 | 30-31: 7.0
 * 26-29: 6.5 | 23-25: 6.0 | 18-22: 5.5 | 16-17: 5.0 | 13-15: 4.5 | 10-12: 4.0
 */
export function calculateListeningBandScore(score, total = 40) {
  if (!total || total <= 0) return '0.0';
  const scaled = total === 40 ? score : Math.round((score / total) * 40);
  if (scaled >= 39) return '9.0';
  if (scaled >= 37) return '8.5';
  if (scaled >= 35) return '8.0';
  if (scaled >= 32) return '7.5';
  if (scaled >= 30) return '7.0';
  if (scaled >= 26) return '6.5';
  if (scaled >= 23) return '6.0';
  if (scaled >= 18) return '5.5';
  if (scaled >= 16) return '5.0';
  if (scaled >= 13) return '4.5';
  if (scaled >= 10) return '4.0';
  if (scaled >= 8) return '3.5';
  if (scaled >= 6) return '3.0';
  if (scaled >= 4) return '2.5';
  if (scaled >= 2) return '2.0';
  if (scaled >= 1) return '1.0';
  return '0.0';
}
