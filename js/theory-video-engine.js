/**
 * js/theory-video-engine.js - HẠ TẦNG QUẢN LÝ VIDEO LÝ THUYẾT & CHIẾN THUẬT IELTS MASTER
 * TÍCH HỢP CHUYỂN ĐỔI THÀNH ĐỐT SỐNG LỘ TRÌNH (CURRICULUM NODES) KÈM CHỈ TIÊU 5 BÀI TẬP
 * BẢN FULL ĐẦY ĐỦ 100% - BẢO TOÀN NGUYÊN VẸN MỌI TÍNH NĂNG CŨ VÀ TƯƠNG THÍCH HOÀN TOÀN
 * - BỔ SUNG ÁNH XẠ TỰ ĐỘNG DẠNG BÀI VIDEO -> SKILL TAGS CHUẨN CỦA KHO READING 101-320
 */

import { CONFIG } from './config.js';
import { stateManager } from './state.js';
import { FirebaseSync } from './firebase-sync.js?v=20261213';

const THEORY_STORAGE_KEY = 'tram_theory_videos_data';
const COMPLETED_STORAGE_KEY = 'tram_theory_completed_vids';
const WATCH_PROGRESS_KEY = 'tram_theory_watch_progress';
const CATEGORY_ORDER_KEY = 'tram_theory_category_order';

// THỨ TỰ ƯU TIÊN SƯ PHẠM CHO TAB TẤT CẢ
const SKILL_PRIORITY = {
  'listening': 1,
  'pre_listening': 2,
  'reading': 3,
  'pre_reading': 4,
  'writing_t1': 5,
  'pre_writing_t1': 6,
  'writing_t2': 7,
  'pre_writing_t2': 8,
  'speaking': 9,
  'pre_speaking': 10,
  'grammar': 11,
  'vocab': 12
};

// 19 BÀI GIẢNG READING CAMBRIDGE GỐC CỦA THẦY PHÚC (ĐÃ ĐƯỢC GÁN SẴN MÃ ĐỐT LỘ TRÌNH & CHỈ TIÊU 5 BÀI)
const REAL_DEFAULT_VIDEOS = [
  {
    "id": "vid_1793938556045",
    "roadmapNodeId": "S3_TH_READ_01",
    "stage": "S3",
    "skillKey": "reading",
    "category": "TRUE/FALSE/NOT GIVEN",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 1,
    "title": "GIẢI QUYẾT DẠNG TRUE/ FALSE/ NOT GIVEN 🟢✔️🔴✖️🟡❓ - Record chữa số 1 - Cam 20 Test 1 + 2",
    "youtubeUrl": "https://youtu.be/EqJJGQRQzlM?si=7ub6FMwVD-HhOdNN",
    "youtubeId": "EqJJGQRQzlM",
    "duration": "9:06",
    "description": "Hướng dẫn nhận diện xu hướng thông tin và cách phân biệt ranh giới giữa False và Not Given.",
    "isPublished": true,
    "updatedAt": "2026-11-06T06:06:26.440Z"
  },
  {
    "id": "vid_1793944663879",
    "roadmapNodeId": "S3_TH_READ_02",
    "stage": "S3",
    "skillKey": "reading",
    "category": "TRUE/FALSE/NOT GIVEN",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 2,
    "title": "GIẢI QUYẾT DẠNG TRUE/FALSE/NOT GIVEN 🟢✔️🔴✖️🟡❓ - Record chữa số 2 - Cam 20 Test 3 Part 1",
    "youtubeUrl": "https://youtu.be/ciiJ9Zl8e8A?si=lhJzZGTlGItNzaHo",
    "youtubeId": "ciiJ9Zl8e8A",
    "duration": "5:55",
    "description": "Chiến thuật định vị keyword không biến đổi trong đoạn văn ngắn Part 1.",
    "isPublished": true,
    "updatedAt": "2026-11-06T05:57:43.879Z"
  },
  {
    "id": "vid_1793945245900",
    "roadmapNodeId": "S3_TH_READ_03",
    "stage": "S3",
    "skillKey": "reading",
    "category": "TRUE/FALSE/NOT GIVEN",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 3,
    "title": "GIẢI QUYẾT DẠNG TRUE/FALSE/NOT GIVEN 🟢✔️🔴✖️🟡❓ - Record chữa số 3 - Cam 20 Test 4 Part 1",
    "youtubeUrl": "https://youtu.be/KomJsbkfBTg?si=cQO7c5-cKnRRfZkm",
    "youtubeId": "KomJsbkfBTg",
    "duration": "7:11",
    "description": "Kỹ thuật quét câu hỏi theo trật tự thời gian và bắt bẫy từ chỉ mức độ tuyệt đối.",
    "isPublished": true,
    "updatedAt": "2026-11-06T06:07:25.900Z"
  },
  {
    "id": "vid_1793954925618",
    "roadmapNodeId": "S3_TH_READ_04",
    "stage": "S3",
    "skillKey": "reading",
    "category": "TRUE/FALSE/NOT GIVEN",
    "targetExerciseTag": "READ_CAM19",
    "targetExerciseCount": 5,
    "order": 4,
    "title": "GIẢI QUYẾT DẠNG TRUE/FALSE/NOT GIVEN 🟢✔️🔴✖️🟡❓ - Record chữa số 4 - Cam 19 Test 1 Part 1",
    "youtubeUrl": "https://youtu.be/nx4mTf7BfBE?si=kAEFXdAqhe_TyL8e",
    "youtubeId": "nx4mTf7BfBE",
    "duration": "13:40",
    "description": "Tư duy T/F/NG chuẩn Cambridge – dạng câu hỏi gây lú nhất IELTS Reading, công thức nhận biết không cần từ vựng cao.",
    "isPublished": true,
    "updatedAt": "2026-11-06T08:48:45.618Z"
  },
  {
    "id": "vid_1793954982173",
    "roadmapNodeId": "S3_TH_READ_05",
    "stage": "S3",
    "skillKey": "reading",
    "category": "TRUE/FALSE/NOT GIVEN",
    "targetExerciseTag": "READ_CAM19",
    "targetExerciseCount": 5,
    "order": 5,
    "title": "GIẢI QUYẾT DẠNG TRUE/FALSE/NOT GIVEN 🟢✔️🔴✖️🟡❓ - Record chữa số 5 - Cam 19 Test 2 Part 1",
    "youtubeUrl": "https://youtu.be/uGBo29zh9Nk?si=hC4yMp9tgg8O6X2r",
    "youtubeId": "uGBo29zh9Nk",
    "duration": "11:57",
    "description": "Cách đối chiếu thông tin để tránh nhầm TRUE thành NOT GIVEN, 3 bẫy Cambridge hay gài.",
    "isPublished": true,
    "updatedAt": "2026-11-06T08:49:42.173Z"
  },
  {
    "id": "vid_1793955393465",
    "roadmapNodeId": "S3_TH_READ_06",
    "stage": "S3",
    "skillKey": "reading",
    "category": "GAP FILL",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 6,
    "title": "GIẢI QUYẾT DẠNG GAP FILL ▢▢▢✏️ - Record chữa Part 1 Cam 20 Test 1 + 2",
    "youtubeUrl": "https://youtu.be/6_TnwvW9r8Y?si=C28_ssiVKemx0yTW",
    "youtubeId": "6_TnwvW9r8Y",
    "duration": "14:30",
    "description": "Cách nhận diện từ loại để đoán trước đáp án, soi keyword trước khi đọc bài.",
    "isPublished": true,
    "updatedAt": "2026-11-06T08:56:33.465Z"
  },
  {
    "id": "vid_1793955492405",
    "roadmapNodeId": "S3_TH_READ_07",
    "stage": "S3",
    "skillKey": "reading",
    "category": "GAP FILL",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 7,
    "title": "GIẢI QUYẾT DẠNG GAP FILL ▢▢▢✏️ Record chữa số 2 Part 1 Cam 20 Test 3",
    "youtubeUrl": "https://youtu.be/_0hAIuiU1uI?si=QQH6452qCSobcTpP",
    "youtubeId": "_0hAIuiU1uI",
    "duration": "10:01",
    "description": "Những bẫy paraphrase thường xuất hiện trong Cambridge, cách chọn nhanh không bị nhiễu.",
    "isPublished": true,
    "updatedAt": "2026-11-06T08:58:12.405Z"
  },
  {
    "id": "vid_1793955555973",
    "roadmapNodeId": "S3_TH_READ_08",
    "stage": "S3",
    "skillKey": "reading",
    "category": "GAP FILL",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 8,
    "title": "GIẢI QUYẾT DẠNG GAP FILL ▢▢▢✏️ - Record chữa số 3 - Part 1 Cam 20 Test 4",
    "youtubeUrl": "https://youtu.be/eylyuYVQ1Ys?si=ZJZag-psCPR5GEzP",
    "youtubeId": "eylyuYVQ1Ys",
    "duration": "7:44",
    "description": "Quy trình làm Gap Fill chuẩn chỉ, không đoán mò, không mất phương hướng.",
    "isPublished": true,
    "updatedAt": "2026-11-06T08:59:15.973Z"
  },
  {
    "id": "vid_1793955933167",
    "roadmapNodeId": "S3_TH_READ_09",
    "stage": "S3",
    "skillKey": "reading",
    "category": "GAP FILL",
    "targetExerciseTag": "READ_CAM19",
    "targetExerciseCount": 5,
    "order": 9,
    "title": "GIẢI QUYẾT DẠNG GAP FILL ▢▢▢✏️ - Record chữa số 4 - Part 1 Test 1 Cam 19",
    "youtubeUrl": "https://youtu.be/Nc4F4V0BzNo?si=k3c7rDUkvsV_xbZK",
    "youtubeId": "Nc4F4V0BzNo",
    "duration": "14:09",
    "description": "Phương pháp bám đuôi cấu trúc ngữ pháp để điền đúng số lượng từ quy định.",
    "isPublished": true,
    "updatedAt": "2026-11-06T09:05:33.167Z"
  },
  {
    "id": "vid_1793959572483",
    "roadmapNodeId": "S3_TH_READ_10",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MATCHING INFORMATION",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 10,
    "title": "GIẢI QUYẾT DẠNG MATCHING INFORMATION🩸🩸🩸 - Record chữa Part 2 Cam 20 Test 1",
    "youtubeUrl": "https://youtu.be/9Xniwwk6BFM?si=syHvzbeDBkQSmlpk",
    "youtubeId": "9Xniwwk6BFM",
    "duration": "6:40",
    "description": "Cách skim đoạn văn để nắm ý nhanh, bắt KEYWORD chuẩn mà không cần vốn từ vựng quá cao.",
    "isPublished": true,
    "updatedAt": "2026-11-06T10:09:14.390Z"
  },
  {
    "id": "vid_1793959680915",
    "roadmapNodeId": "S3_TH_READ_11",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MATCHING INFORMATION",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 11,
    "title": "GIẢI QUYẾT DẠNG MATCHING INFORMATION 🕵️🕵️‍♂️🕵️‍♀️ - Record số 2 chữa Cam 20 Test 2 + 3 part 2",
    "youtubeUrl": "https://youtu.be/6q4JFIsxIcU?si=zufwZTf7yHG5K04-",
    "youtubeId": "6q4JFIsxIcU",
    "duration": "11:42",
    "description": "Chiến lược tránh nhầm Matching Information với Matching Heading khi nhiều câu cùng trỏ về một đoạn.",
    "isPublished": true,
    "updatedAt": "2026-11-06T10:08:00.915Z"
  },
  {
    "id": "vid_1793959932537",
    "roadmapNodeId": "S3_TH_READ_12",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MULTIPLE CHOICES 1 ANSWER",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 12,
    "title": "GIẢI QUYẾT DẠNG MULTIPLE CHOICES 1 ANSWER 🟥💊 vs 🟦💊 - Record chữa cam 20 test 1 part 3",
    "youtubeUrl": "https://youtu.be/h-SH64hPfAg?si=Vl3iU06e1kknVCRq",
    "youtubeId": "h-SH64hPfAg",
    "duration": "8:00",
    "description": "Xác định ý chính của câu hỏi trước khi nhìn đáp án, chiến lược loại trừ đáp án bẫy.",
    "isPublished": true,
    "updatedAt": "2026-11-06T10:12:12.537Z"
  },
  {
    "id": "vid_1793960005730",
    "roadmapNodeId": "S3_TH_READ_13",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MULTIPLE CHOICES 1 ANSWER",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 13,
    "title": "GIẢI QUYẾT DẠNG MULTIPLE CHOICES 1 ANSWER Ⓐ Ⓑ Ⓒ Ⓓ - Record chữa cam 20 test 2 part 3",
    "youtubeUrl": "https://youtu.be/SHVcagazics?si=-bPHvAN6Vaxuynix",
    "youtubeId": "SHVcagazics",
    "duration": "9:02",
    "description": "Tư duy so sánh từng lựa chọn với văn bản gốc để không bị đọc lan man mất thời gian.",
    "isPublished": true,
    "updatedAt": "2026-11-06T10:13:25.730Z"
  },
  {
    "id": "vid_1793963228573",
    "roadmapNodeId": "S3_TH_READ_14",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MULTIPLE CHOICES 1 ANSWER",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 14,
    "title": "GIẢI QUYẾT DẠNG MULTIPLE CHOICES 1 ANSWER Ⓐ Ⓑ Ⓒ Ⓓ - Record chữa cam 20 test 3 part 3",
    "youtubeUrl": "https://youtu.be/Gzwa4HO5_Ys?si=VQZbwqO-gN4Bc5RV",
    "youtubeId": "Gzwa4HO5_Ys",
    "duration": "11:26",
    "description": "Cách xử lý câu hỏi suy luận tác giả trong bài đọc dài Part 3.",
    "isPublished": true,
    "updatedAt": "2026-11-06T11:07:08.573Z"
  },
  {
    "id": "vid_1793963297866",
    "roadmapNodeId": "S3_TH_READ_15",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MULTIPLE CHOICES 1 ANSWER",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 15,
    "title": "GIẢI QUYẾT DẠNG MULTIPLE CHOICES 1 ANSWER 🟥💊 vs 🟦💊 - Record chữa cam 20 test 1 part 3",
    "youtubeUrl": "https://youtu.be/h-SH64hPfAg?si=Ld-9Yw3kaOeXN3UB",
    "youtubeId": "h-SH64hPfAg",
    "duration": "8:00",
    "description": "Kỹ thuật gạch chân từ khóa trung tâm và phát hiện phương án làm nhiễu.",
    "isPublished": true,
    "updatedAt": "2026-11-06T11:08:17.866Z"
  },
  {
    "id": "vid_1793963400996",
    "roadmapNodeId": "S3_TH_READ_16",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MULTIPLE CHOICES 2 ANSWERS",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 16,
    "title": "GIẢI QUYẾT DẠNG MULTIPLE CHOICES 2 ANSWERS ⓵➋➌⓸⓹- Record số 1 chữa Cam 20 Test 2 Part 2",
    "youtubeUrl": "https://youtu.be/IjVxij7imJ4?si=945yuTYVk358m2aU",
    "youtubeId": "IjVxij7imJ4",
    "duration": "6:15",
    "description": "Cách chia câu hỏi thành 2 lớp thông tin để chọn trọn vẹn 2 đáp án chính xác.",
    "isPublished": true,
    "updatedAt": "2026-11-06T11:10:00.996Z"
  },
  {
    "id": "vid_1793963520525",
    "roadmapNodeId": "S3_TH_READ_17",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MATCHING NAMES",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 17,
    "title": "GIẢI QUYẾT DẠNG MATCHING NAMES 🧠🧠🧠 - Record chữa Cam 20 Test 3 Part 3",
    "youtubeUrl": "https://youtu.be/gReP8iN26FU?si=uzF9y232ve18sB4i",
    "youtubeId": "gReP8iN26FU",
    "duration": "18:34",
    "description": "Kỹ thuật lia theo danh sách tên nhà khoa học, bắt trúng quan điểm đồng ý hoặc phản đối.",
    "isPublished": true,
    "updatedAt": "2026-11-06T11:12:00.525Z"
  },
  {
    "id": "vid_1793963587858",
    "roadmapNodeId": "S3_TH_READ_18",
    "stage": "S3",
    "skillKey": "reading",
    "category": "MATCHING NAMES",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 18,
    "title": "GIẢI QUYẾT DẠNG MATCHING NAMES 🧠🧠🧠 - Record chữa Cam 20 Test 1 Part 2",
    "youtubeUrl": "https://youtu.be/goilQ23az2g?si=J3TPKCfJ29NtrqdK",
    "youtubeId": "goilQ23az2g",
    "duration": "8:31",
    "description": "Phân biệt rõ ràng khi nào các chuyên gia đồng tình, dè dặt hoặc giữ lập trường trung lập.",
    "isPublished": true,
    "updatedAt": "2026-11-06T11:13:07.858Z"
  },
  {
    "id": "vid_1793964222799",
    "roadmapNodeId": "S4_TH_READ_19",
    "stage": "S4",
    "skillKey": "reading",
    "category": "YES/NO/NOT GIVEN",
    "targetExerciseTag": "READ_CAM20",
    "targetExerciseCount": 5,
    "order": 19,
    "title": "GIẢI QUYẾT DẠNG YES/NO/NOT GIVEN 🟩🟥🟨 ( KHÓ, PHÂN LOẠI) - Record chữa Part 3 Test 1 Cam 20",
    "youtubeUrl": "https://youtu.be/_QKopM5Mfxk?si=liawvLmnz3FtYvwQ",
    "youtubeId": "_QKopM5Mfxk",
    "duration": "14:41",
    "description": "Tư duy phân loại nâng cao: Khi ý đúng nhưng phạm vi sai (scope shift) hoặc thiếu mấu chốt.",
    "isPublished": true,
    "updatedAt": "2026-11-06T11:23:42.799Z"
  }
];

class TheoryVideoEngine {
  constructor() {
    this._listeners = new Set();
    this._cloudReady = false;
    this._cloudCount = null;
    this._lastCloudSyncAt = '';
    this._lastSyncStatus = 'init';
    this._lastSyncError = '';
    this.videos = this.loadLocalVideos();
    this.categoryOrders = this.loadCategoryOrders();
    this.initRealtimeSync();
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  notifyChange(meta = {}) {
    this._listeners.forEach((fn) => {
      try {
        fn({
          videos: this.videos,
          categoryOrders: this.categoryOrders,
          syncStatus: this._lastSyncStatus,
          lastCloudSyncAt: this._lastCloudSyncAt,
          ...meta
        });
      } catch (e) {
        console.warn("⚠️ [TheoryEngine] Lỗi callback listener:", e);
      }
    });
  }

  normalizeVideoList(rawList = []) {
    if (!Array.isArray(rawList)) return [];
    return rawList.map((v, idx) => {
      const urlTs = this.extractYoutubeTimestamps(v.youtubeUrl || '');
      const hasStart = v.startSec !== undefined && v.startSec !== null && v.startSec !== '';
      const hasEnd = v.endSec !== undefined && v.endSec !== null && v.endSec !== '';
      const startSec = hasStart ? this.parseTimeToSeconds(v.startSec) : urlTs.startSec;
      const rawEnd = hasEnd ? this.parseTimeToSeconds(v.endSec) : urlTs.endSec;
      const endSec = rawEnd > startSec ? rawEnd : 0;

      return {
        ...v,
        roadmapNodeId: v.roadmapNodeId || this.generateDefaultNodeId(v),
        stage: v.stage || this.inferDefaultStage(v.skillKey),
        targetExerciseCount: parseInt(v.targetExerciseCount, 10) || 5,
        targetExerciseTag: v.targetExerciseTag || v.category || '',
        category: this.normalizeCategory(v.category),
        order: parseInt(v.order, 10) || (idx + 1),
        startSec,
        endSec,
        isPublished: v.isPublished !== false,
        updatedAt: v.updatedAt || new Date().toISOString()
      };
    });
  }

  // Phân tích mọi định dạng thời gian: "2711", "2711s", "45m11s", "1h2m3s", "45:11", "1:05:30" -> số giây
  parseTimeToSeconds(input = '') {
    if (typeof input === 'number' && Number.isFinite(input)) {
      return Math.max(0, Math.floor(input));
    }
    const clean = String(input || '').trim().toLowerCase();
    if (!clean) return 0;
    if (/^\d+$/.test(clean)) return parseInt(clean, 10);
    if (/^\d+s$/.test(clean)) return parseInt(clean, 10);

    // Dạng YouTube: 1h2m3s / 45m11s / 1h30m
    if (/[hms]/.test(clean)) {
      const h = clean.match(/(\d+)\s*h/);
      const m = clean.match(/(\d+)\s*m/);
      const s = clean.match(/(\d+)\s*s/);
      const total = (h ? parseInt(h[1], 10) * 3600 : 0) +
                    (m ? parseInt(m[1], 10) * 60 : 0) +
                    (s ? parseInt(s[1], 10) : 0);
      if (total > 0) return total;
    }

    // Dạng hh:mm:ss hoặc mm:ss
    if (clean.includes(':')) {
      const parts = clean.split(':').map(n => parseInt(n, 10) || 0);
      if (parts.length === 3) return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
      if (parts.length === 2) return Math.max(0, parts[0] * 60 + parts[1]);
    }

    return 0;
  }

  formatSecondsToTime(sec = 0) {
    const total = Math.max(0, Math.floor(Number(sec) || 0));
    if (total <= 0) return '';
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // Tự động bóc tách mốc bắt đầu (t / start) & kết thúc (end) từ link YouTube
  extractYoutubeTimestamps(url = '') {
    const clean = String(url || '').trim();
    if (!clean) return { startSec: 0, endSec: 0 };

    let startSec = 0;
    let endSec = 0;
    try {
      const u = new URL(clean);
      const tParam = u.searchParams.get('t') || u.searchParams.get('start') || '';
      const endParam = u.searchParams.get('end') || '';
      if (tParam) startSec = this.parseTimeToSeconds(tParam);
      if (endParam) endSec = this.parseTimeToSeconds(endParam);

      // Hỗ trợ dạng #t=45m11s hoặc #t=2711
      if (!startSec && u.hash) {
        const hashMatch = u.hash.match(/(?:^|[#&])(?:t|start)=([^&]+)/i);
        if (hashMatch && hashMatch[1]) {
          startSec = this.parseTimeToSeconds(hashMatch[1]);
        }
      }
    } catch (e) {
      const tMatch = clean.match(/[?&#](?:t|start)=([^&#]+)/i);
      const eMatch = clean.match(/[?&#]end=([^&#]+)/i);
      if (tMatch && tMatch[1]) startSec = this.parseTimeToSeconds(tMatch[1]);
      if (eMatch && eMatch[1]) endSec = this.parseTimeToSeconds(eMatch[1]);
    }

    return {
      startSec: Math.max(0, startSec),
      endSec: endSec > startSec ? endSec : 0
    };
  }

  getClipBounds(video = {}) {
    const urlTs = this.extractYoutubeTimestamps(video?.youtubeUrl || '');
    const hasStart = video?.startSec !== undefined && video?.startSec !== null && video?.startSec !== '';
    const hasEnd = video?.endSec !== undefined && video?.endSec !== null && video?.endSec !== '';
    const startSec = hasStart ? this.parseTimeToSeconds(video.startSec) : urlTs.startSec;
    const rawEnd = hasEnd ? this.parseTimeToSeconds(video.endSec) : urlTs.endSec;
    const endSec = rawEnd > startSec ? rawEnd : 0;
    return { startSec, endSec };
  }

  parseDurationToSeconds(dur = '') {
    return this.parseTimeToSeconds(dur);
  }

  getNextOrderForSkill(skillKey = 'reading') {
    const list = this.videos.filter(v => !skillKey || skillKey === 'all' || v.skillKey === skillKey);
    if (list.length === 0) return 1;
    const maxOrder = list.reduce((max, v) => Math.max(max, parseInt(v.order, 10) || 0), 0);
    return maxOrder + 1;
  }

  normalizeSkillOrders(skillKey = null) {
    const skills = skillKey && skillKey !== 'all'
      ? [skillKey]
      : Array.from(new Set(this.videos.map(v => v.skillKey || 'reading')));

    skills.forEach((sk) => {
      const group = this.videos
        .filter(v => (v.skillKey || 'reading') === sk)
        .sort((a, b) => (parseInt(a.order, 10) || 9999) - (parseInt(b.order, 10) || 9999));
      group.forEach((v, idx) => {
        v.order = idx + 1;
      });
    });
  }

  isCurrentUserAdmin() {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const user = stateManager?.getUser?.() || {};
      const email = String(user.email || '').toLowerCase().trim();
      return Boolean(
        params?.has('admin') ||
        (email && (CONFIG.ADMIN_EMAILS || []).includes(email)) ||
        (email && email.includes('admin'))
      );
    } catch (e) {
      return false;
    }
  }

  initRealtimeSync() {
    this.syncFromCloud();

    try {
      this._unsubFirestore = FirebaseSync.subscribeTheoryVideos((cloudData) => {
        if (!cloudData || !Array.isArray(cloudData.videos)) return;
        const normalized = this.normalizeVideoList(cloudData.videos);
        const currentStr = JSON.stringify(this.videos);
        const nextStr = JSON.stringify(normalized);
        const ordersChanged = cloudData.categoryOrders &&
          JSON.stringify(cloudData.categoryOrders) !== JSON.stringify(this.categoryOrders);

        this._cloudReady = true;
        this._cloudCount = normalized.length;
        this._lastCloudSyncAt = cloudData.updatedAt || new Date().toISOString();
        this._lastSyncStatus = 'synced';

        if (currentStr !== nextStr || ordersChanged) {
          if (cloudData.categoryOrders) {
            this.saveCategoryOrders(cloudData.categoryOrders);
          }
          this.saveLocalVideos(normalized);
          this.notifyChange({ source: 'firestore_realtime' });
        }
      });

      this._unsubLocalTab = FirebaseSync.onLocalTabMessage((msg) => {
        if (msg?.type === 'theory_videos_updated' && Array.isArray(msg?.payload?.videos)) {
          const normalized = this.normalizeVideoList(msg.payload.videos);
          if (msg.payload.categoryOrders) {
            this.saveCategoryOrders(msg.payload.categoryOrders);
          }
          this.saveLocalVideos(normalized);
          this.notifyChange({ source: 'local_tab' });
        }
      });

      if (typeof window !== 'undefined') {
        window.addEventListener('storage', (ev) => {
          if (ev.key === THEORY_STORAGE_KEY && ev.newValue) {
            try {
              const parsed = JSON.parse(ev.newValue);
              if (Array.isArray(parsed)) {
                this.videos = this.normalizeVideoList(parsed);
                this.notifyChange({ source: 'storage_event' });
              }
            } catch (e) {}
          }
        });
      }
    } catch (e) {
      console.warn("⚠️ [TheoryEngine] Không thể bật real-time sync:", e);
    }
  }

  // Chuẩn hóa tên Dạng bài
  normalizeCategory(cat = '') {
    if (!cat) return 'CHUNG';
    return cat.trim().replace(/\s*\/\s*/g, '/').toUpperCase();
  }

  loadCategoryOrders() {
    try {
      const raw = localStorage.getItem(CATEGORY_ORDER_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  saveCategoryOrders(orders) {
    try {
      this.categoryOrders = orders;
      localStorage.setItem(CATEGORY_ORDER_KEY, JSON.stringify(orders));
    } catch (e) {}
  }

  loadLocalVideos() {
    try {
      const raw = localStorage.getItem(THEORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return this.normalizeVideoList(parsed);
        }
      }
    } catch (e) {
      console.warn("⚠️ [TheoryEngine] Lỗi đọc bộ nhớ cục bộ, sử dụng dữ liệu mặc định.");
    }
    this.saveLocalVideos(REAL_DEFAULT_VIDEOS);
    return [...REAL_DEFAULT_VIDEOS];
  }

  saveLocalVideos(data) {
    try {
      localStorage.setItem(THEORY_STORAGE_KEY, JSON.stringify(data));
      this.videos = data;
    } catch (e) {
      console.error("❌ [TheoryEngine] Lỗi ghi LocalStorage:", e);
    }
  }

  // Tự sinh mã Đốt Lộ trình nếu người dùng không gõ mã
  generateDefaultNodeId(v) {
    const stage = v.stage || this.inferDefaultStage(v.skillKey);
    const skill = (v.skillKey || 'theory').substring(0, 4).toUpperCase();
    const orderStr = String(v.order || 1).padStart(2, '0');
    return `${stage}_TH_${skill}_${orderStr}`;
  }

  inferDefaultStage(skillKey = '') {
    const k = (skillKey || '').toLowerCase();
    if (k === 'grammar' || k.includes('pre_')) return 'S1';
    if (k === 'reading' || k === 'listening') return 'S3';
    return 'S4';
  }

  // Ánh xạ tên Dạng bài Video Lý thuyết sang Skill Tags chuẩn của bộ Reading 101-320
  inferReadingSkillTags(category = '', title = '', targetExerciseTag = '') {
    const combined = `${this.normalizeCategory(category)} ${String(title || '').toUpperCase()} ${String(targetExerciseTag || '').toUpperCase()}`;
    const skillTags = [];

    if (combined.includes('TRUE/FALSE/NOT GIVEN') || combined.includes('TRUE / FALSE') || combined.includes('T/F/NG') || combined.includes('TFNG')) {
      skillTags.push('TFNG');
    }
    if (combined.includes('YES/NO/NOT GIVEN') || combined.includes('YES / NO') || combined.includes('Y/N/NG') || combined.includes('YNNG')) {
      skillTags.push('YNNG');
    }
    if (combined.includes('SUMMARY_BOX') || combined.includes('SUMMARY BOX') || combined.includes('WORD BOX')) {
      skillTags.push('SUMMARY_BOX');
    }
    if (combined.includes('SUMMARY_COMP') || combined.includes('SUMMARY COMPLETION')) {
      skillTags.push('SUMMARY_COMP');
    }
    if (combined.includes('NOTE_COMP') || combined.includes('NOTE COMPLETION') || combined.includes('NOTES COMPLETION')) {
      skillTags.push('NOTE_COMP');
    }
    if (combined.includes('GAP FILL') || combined.includes('GAP-FILL') || combined.includes('GAP_FILL')) {
      skillTags.push('NOTE_COMP', 'SUMMARY_COMP', 'SUMMARY_BOX');
    }
    if (combined.includes('MATCHING INFORMATION') || combined.includes('MATCH_INFO')) {
      skillTags.push('MATCH_INFO');
    }
    if (combined.includes('MATCHING NAMES') || combined.includes('MATCHING FEATURES') || combined.includes('MATCH_FEATURES')) {
      skillTags.push('MATCH_FEATURES');
    }
    if (combined.includes('MATCHING SENTENCE ENDINGS') || combined.includes('MATCHING ENDINGS') || combined.includes('MATCH_ENDINGS')) {
      skillTags.push('MATCH_ENDINGS');
    }
    if (combined.includes('MATCHING HEADINGS') || combined.includes('MATCH_HEADINGS')) {
      skillTags.push('MATCH_HEADINGS');
    }
    if (combined.includes('MULTIPLE CHOICES 2 ANSWERS') || combined.includes('MULTIPLE CHOICE 2') || combined.includes('CHOOSE TWO') || combined.includes('MCQ_TWO')) {
      skillTags.push('MCQ_TWO');
    } else if (combined.includes('MULTIPLE CHOICES 1 ANSWER') || combined.includes('MULTIPLE CHOICE') || combined.includes('MCQ')) {
      skillTags.push('MCQ');
    }

    return Array.from(new Set(skillTags));
  }

  extractYoutubeId(url) {
    if (!url) return '';
    const cleanUrl = url.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(cleanUrl)) return cleanUrl;
    const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/;
    const match = cleanUrl.match(regExp);
    return (match && match[1]) ? match[1] : '';
  }

  getThumbnailUrl(youtubeId) {
    if (!youtubeId) return '';
    return `https://img.youtube.com/vi/${youtubeId}/mqdefault.jpg`;
  }

  // LẤY DANH SÁCH DẠNG BÀI KÈM SỐ ĐẾM BÀI HỌC VÀ THỨ TỰ SẮP XẾP
  getSubCategories(skillKey = 'all', isAdmin = false) {
    let list = this.videos;
    if (!isAdmin) {
      list = list.filter(v => v.isPublished !== false);
    }
    if (skillKey && skillKey !== 'all') {
      list = list.filter(v => v.skillKey === skillKey);
    }

    const counts = {};
    list.forEach(v => {
      const cat = this.normalizeCategory(v.category);
      counts[cat] = (counts[cat] || 0) + 1;
    });

    let cats = Object.keys(counts);

    // Áp dụng thứ tự sắp xếp dạng bài đã lưu
    const savedOrder = this.categoryOrders[skillKey] || [];
    if (savedOrder.length > 0) {
      cats.sort((a, b) => {
        let idxA = savedOrder.indexOf(a);
        let idxB = savedOrder.indexOf(b);
        if (idxA === -1) idxA = 999;
        if (idxB === -1) idxB = 999;
        return idxA - idxB;
      });
    }

    return cats.map(name => ({
      name,
      count: counts[name]
    }));
  }

  // LỌC VIDEO KÈM SUB-CATEGORY, PHÂN QUYỀN BẢN NHÁP & SẮP XẾP ĐẦY ĐỦ
  getVideos(skillKey = 'all', subCategory = 'all', searchQuery = '', isAdmin = false, sortBy = 'order_asc') {
    let list = [...this.videos];

    if (!isAdmin) {
      list = list.filter(v => v.isPublished !== false);
    }

    if (skillKey && skillKey !== 'all') {
      list = list.filter(v => v.skillKey === skillKey);
    }

    if (subCategory && subCategory !== 'all') {
      const normSub = this.normalizeCategory(subCategory);
      list = list.filter(v => this.normalizeCategory(v.category) === normSub);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(v => 
        (v.title && v.title.toLowerCase().includes(q)) ||
        (v.category && v.category.toLowerCase().includes(q)) ||
        (v.description && v.description.toLowerCase().includes(q))
      );
    }

    const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
    const getTime = (v) => {
      const t = Date.parse(v?.updatedAt || '');
      return Number.isNaN(t) ? 0 : t;
    };

    list.sort((a, b) => {
      switch (sortBy) {
        case 'order_desc': {
          if (skillKey === 'all') {
            const pA = SKILL_PRIORITY[a.skillKey] || 99;
            const pB = SKILL_PRIORITY[b.skillKey] || 99;
            if (pA !== pB) return pA - pB;
          }
          return (parseInt(b.order, 10) || 0) - (parseInt(a.order, 10) || 0);
        }
        case 'title_asc':
          return collator.compare(a.title || '', b.title || '');
        case 'title_desc':
          return collator.compare(b.title || '', a.title || '');
        case 'updated_desc':
          return getTime(b) - getTime(a);
        case 'updated_asc':
          return getTime(a) - getTime(b);
        case 'duration_asc':
          return this.parseDurationToSeconds(a.duration) - this.parseDurationToSeconds(b.duration);
        case 'duration_desc':
          return this.parseDurationToSeconds(b.duration) - this.parseDurationToSeconds(a.duration);
        case 'category_asc': {
          const catCmp = collator.compare(a.category || '', b.category || '');
          if (catCmp !== 0) return catCmp;
          return (parseInt(a.order, 10) || 999) - (parseInt(b.order, 10) || 999);
        }
        case 'order_asc':
        default: {
          if (skillKey === 'all') {
            const pA = SKILL_PRIORITY[a.skillKey] || 99;
            const pB = SKILL_PRIORITY[b.skillKey] || 99;
            if (pA !== pB) return pA - pB;
          }
          return (parseInt(a.order, 10) || 999) - (parseInt(b.order, 10) || 999);
        }
      }
    });

    return list;
  }

  // DI CHUYỂN DẠNG BÀI CHO 1 VIDEO
  async moveVideoCategory(videoId, newCategory) {
    const v = this.videos.find(item => item.id === videoId);
    if (!v) return;
    v.category = this.normalizeCategory(newCategory);
    v.updatedAt = new Date().toISOString();
    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    return true;
  }

  // DI CHUYỂN DẠNG BÀI HÀNG LOẠT (BATCH MOVE)
  async batchMoveCategory(videoIds = [], newCategory) {
    if (!videoIds.length || !newCategory) return;
    const targetCat = this.normalizeCategory(newCategory);
    let changed = false;

    this.videos.forEach(v => {
      if (videoIds.includes(v.id)) {
        v.category = targetCat;
        v.updatedAt = new Date().toISOString();
        changed = true;
      }
    });

    if (changed) {
      this.saveLocalVideos(this.videos);
      await this.syncToCloud();
    }
    return true;
  }

  // ĐỔI TÊN DẠNG BÀI TOÀN HỆ THỐNG (RENAME CATEGORY)
  async renameCategory(skillKey, oldName, newName) {
    if (!oldName || !newName) return;
    const normOld = this.normalizeCategory(oldName);
    const normNew = this.normalizeCategory(newName);
    if (normOld === normNew) return;

    this.videos.forEach(v => {
      if ((skillKey === 'all' || v.skillKey === skillKey) && this.normalizeCategory(v.category) === normOld) {
        v.category = normNew;
        v.updatedAt = new Date().toISOString();
      }
    });

    // Cập nhật mảng thứ tự
    if (this.categoryOrders[skillKey]) {
      this.categoryOrders[skillKey] = this.categoryOrders[skillKey].map(c => c === normOld ? normNew : c);
      this.saveCategoryOrders(this.categoryOrders);
    }

    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    return true;
  }

  // XÓA DẠNG BÀI (CHUYỂN TOÀN BỘ BÀI SANG DẠNG MẶC ĐỊNH HOẶC CHUNG)
  async deleteCategory(skillKey, catName, fallbackCat = 'CHUNG') {
    if (!catName) return;
    const normCat = this.normalizeCategory(catName);
    const targetFallback = this.normalizeCategory(fallbackCat);

    this.videos.forEach(v => {
      if ((skillKey === 'all' || v.skillKey === skillKey) && this.normalizeCategory(v.category) === normCat) {
        v.category = targetFallback;
        v.updatedAt = new Date().toISOString();
      }
    });

    if (this.categoryOrders[skillKey]) {
      this.categoryOrders[skillKey] = this.categoryOrders[skillKey].filter(c => c !== normCat);
      this.saveCategoryOrders(this.categoryOrders);
    }

    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    return true;
  }

  // SẮP XẾP THỨ TỰ HIỂN THỊ CÁC NÚT DẠNG BÀI
  async moveCategoryOrder(skillKey, catName, direction) {
    const list = this.getSubCategories(skillKey, true).map(c => c.name);
    const idx = list.indexOf(catName);
    if (idx === -1) return;

    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;

    const temp = list[idx];
    list[idx] = list[targetIdx];
    list[targetIdx] = temp;

    const orders = { ...this.categoryOrders };
    orders[skillKey] = list;
    this.saveCategoryOrders(orders);
    await this.syncToCloud();
    this.notifyChange({ source: 'local_mutation' });
    return list;
  }

  async togglePublishStatus(videoId) {
    const v = this.videos.find(item => item.id === videoId);
    if (!v) return;
    v.isPublished = !(v.isPublished !== false);
    v.updatedAt = new Date().toISOString();
    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    this.notifyChange({ source: 'local_mutation' });
    return v.isPublished;
  }

  // LƯU BÀI GIẢNG MỚI HOẶC CẬP NHẬT (TỰ ĐỘNG ĐÁNH SỐ THỨ TỰ + ĐỒNG BỘ FIRESTORE)
  async saveVideo(videoData) {
    const youtubeId = this.extractYoutubeId(videoData.youtubeUrl);
    if (!youtubeId) throw new Error("Đường dẫn YouTube không hợp lệ!");

    const skillKey = videoData.skillKey || 'reading';
    const existingIdx = videoData.id ? this.videos.findIndex(v => v.id === videoData.id) : -1;
    const existing = existingIdx >= 0 ? this.videos[existingIdx] : null;
    const prevSkillKey = existing?.skillKey || null;

    // Tính số thứ tự tự động nếu để trống
    const parsedOrder = parseInt(videoData.order, 10);
    const hasExplicitOrder = !Number.isNaN(parsedOrder) && parsedOrder > 0;
    const autoOrder = existing && prevSkillKey === skillKey
      ? (parseInt(existing.order, 10) || this.getNextOrderForSkill(skillKey))
      : this.getNextOrderForSkill(skillKey);
    const targetOrder = hasExplicitOrder ? parsedOrder : autoOrder;

    const stage = videoData.stage || this.inferDefaultStage(skillKey);
    const autoNodeId = this.generateDefaultNodeId({ ...videoData, skillKey, order: targetOrder, stage });

    // Mốc cắt đầu / cuối (ưu tiên ô nhập thủ công; nếu để trống thì tự bóc từ link YouTube ?t= / start= / end=)
    const urlTs = this.extractYoutubeTimestamps(videoData.youtubeUrl);
    const startInputRaw = videoData.startSec !== undefined && videoData.startSec !== null ? String(videoData.startSec).trim() : '';
    const endInputRaw = videoData.endSec !== undefined && videoData.endSec !== null ? String(videoData.endSec).trim() : '';
    const startSec = startInputRaw !== '' ? this.parseTimeToSeconds(startInputRaw) : urlTs.startSec;
    const rawEndSec = endInputRaw !== '' ? this.parseTimeToSeconds(endInputRaw) : urlTs.endSec;
    if (rawEndSec > 0 && rawEndSec <= startSec) {
      throw new Error("Mốc kết thúc phải lớn hơn mốc bắt đầu!");
    }
    const endSec = rawEndSec > startSec ? rawEndSec : 0;

    let finalDuration = (videoData.duration || '').trim();
    if (!finalDuration && endSec > startSec) {
      finalDuration = this.formatSecondsToTime(endSec - startSec);
    }
    if (!finalDuration) finalDuration = '15:00';

    const payload = {
      id: videoData.id || `vid_${Date.now()}`,
      roadmapNodeId: (videoData.roadmapNodeId || autoNodeId).trim().toUpperCase(),
      stage: stage,
      skillKey: skillKey,
      category: this.normalizeCategory(videoData.category || 'CHUNG'),
      targetExerciseTag: (videoData.targetExerciseTag || videoData.category || '').trim(),
      targetExerciseCount: parseInt(videoData.targetExerciseCount, 10) || 5,
      order: targetOrder,
      title: (videoData.title || 'Bài giảng lý thuyết').trim(),
      youtubeUrl: videoData.youtubeUrl.trim(),
      youtubeId: youtubeId,
      startSec: startSec,
      endSec: endSec,
      duration: finalDuration,
      description: (videoData.description || '').trim(),
      isPublished: videoData.isPublished !== false,
      updatedAt: new Date().toISOString()
    };

    let updated = this.videos.filter(v => v.id !== payload.id);

    // Chèn đúng vị trí thứ tự trong cùng phân hệ kỹ năng và tự động đánh lại số 1..N
    const sameSkill = updated
      .filter(v => v.skillKey === skillKey)
      .sort((a, b) => (parseInt(a.order, 10) || 9999) - (parseInt(b.order, 10) || 9999));
    const otherSkills = updated.filter(v => v.skillKey !== skillKey);

    const insertIdx = Math.max(0, Math.min(targetOrder - 1, sameSkill.length));
    sameSkill.splice(insertIdx, 0, payload);
    sameSkill.forEach((v, i) => { v.order = i + 1; });

    this.videos = [...otherSkills, ...sameSkill];
    if (prevSkillKey && prevSkillKey !== skillKey) {
      this.normalizeSkillOrders(prevSkillKey);
    }

    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    this.notifyChange({ source: 'local_mutation' });
    return payload;
  }

  async deleteVideo(videoId) {
    const target = this.videos.find(v => v.id === videoId);
    const skillKey = target?.skillKey || null;
    this.videos = this.videos.filter(v => v.id !== videoId);
    if (skillKey) {
      this.normalizeSkillOrders(skillKey);
    }
    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    this.notifyChange({ source: 'local_mutation' });
    return true;
  }

  async moveVideo(videoId, direction, visibleIds = null) {
    if (Array.isArray(visibleIds) && visibleIds.length > 1) {
      const idx = visibleIds.indexOf(videoId);
      if (idx < 0) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= visibleIds.length) return;
      const nextIds = [...visibleIds];
      const temp = nextIds[idx];
      nextIds[idx] = nextIds[targetIdx];
      nextIds[targetIdx] = temp;
      await this.reorderVideos(nextIds);
      return;
    }

    const target = this.videos.find(v => v.id === videoId);
    if (!target) return;
    const groupIds = this.getVideos(target.skillKey, 'all', '', true, 'order_asc').map(v => v.id);
    const idx = groupIds.indexOf(videoId);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= groupIds.length) return;
    const temp = groupIds[idx];
    groupIds[idx] = groupIds[targetIdx];
    groupIds[targetIdx] = temp;
    await this.reorderVideos(groupIds);
  }

  async reorderVideos(orderedIds = []) {
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) return;
    const map = new Map(this.videos.map(v => [v.id, v]));
    const orderedVideos = orderedIds.map(id => map.get(id)).filter(Boolean);
    if (orderedVideos.length === 0) return;

    // Nhóm các video theo phân hệ kỹ năng để tự động đánh lại số thứ tự 1..N chuẩn xác
    const bySkill = new Map();
    orderedVideos.forEach((v) => {
      const sk = v.skillKey || 'reading';
      if (!bySkill.has(sk)) bySkill.set(sk, []);
      bySkill.get(sk).push(v);
    });

    bySkill.forEach((subset, sk) => {
      const allInSkill = this.videos.filter(v => (v.skillKey || 'reading') === sk);
      if (subset.length === allInSkill.length) {
        // Sắp xếp toàn bộ phân hệ: đánh số 1, 2, 3...
        subset.forEach((v, idx) => { v.order = idx + 1; });
      } else {
        // Đang lọc theo dạng bài con: giữ nguyên các slot thứ tự hiện có của nhóm này và điền lại theo thứ tự mới
        const slots = subset
          .map(v => parseInt(v.order, 10) || 9999)
          .sort((a, b) => a - b);
        subset.forEach((v, idx) => { v.order = slots[idx]; });
        this.normalizeSkillOrders(sk);
      }
    });

    this.saveLocalVideos(this.videos);
    await this.syncToCloud();
    this.notifyChange({ source: 'local_mutation' });
  }

  isCompleted(videoId) {
    try {
      const arr = JSON.parse(localStorage.getItem(COMPLETED_STORAGE_KEY) || '[]');
      return arr.includes(videoId);
    } catch (e) { return false; }
  }

  toggleCompleted(videoId) {
    try {
      let arr = JSON.parse(localStorage.getItem(COMPLETED_STORAGE_KEY) || '[]');
      let nowDone = false;
      if (arr.includes(videoId)) {
        arr = arr.filter(id => id !== videoId);
        nowDone = false;
      } else {
        arr.push(videoId);
        nowDone = true;
      }
      localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(arr));

      // Ghi nhận lịch sử có mốc giờ (epochTime) để Auto-Verify theo từng buổi học & Live Auto-Capture
      if (nowDone) {
        this.recordTheoryCompletionAttempt(videoId);
      }
      return nowDone;
    } catch (e) { return false; }
  }

  recordTheoryCompletionAttempt(videoId) {
    try {
      const v = (this.videos || []).find(item => item.id === videoId);
      const user = stateManager?.getUser?.() || {};
      const email = (user.email || localStorage.getItem('ielts_student_email') || 'guest').toLowerCase().trim();
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const tsStr = `${pad(now.getHours())}:${pad(now.getMinutes())} ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
      const attempt = {
        id: `THEORY_${videoId}_${Date.now()}`,
        moduleType: 'theory_video',
        testTitle: v ? `🎬 [LÝ THUYẾT] ${v.title}` : `🎬 Video Lý thuyết (${videoId})`,
        score: 'Đã xem',
        band: 'Lý thuyết',
        pageUrl: `theory-studio.html?id=${videoId}`,
        nodeId: v ? (v.roadmapNodeId || this.generateDefaultNodeId(v)).trim().toUpperCase() : videoId,
        videoId,
        timestamp: tsStr,
        epochTime: Date.now(),
        studentEmail: email
      };

      const pushUnique = (key) => {
        try {
          const list = JSON.parse(localStorage.getItem(key) || '[]');
          const arr = Array.isArray(list) ? list : [];
          arr.unshift(attempt);
          localStorage.setItem(key, JSON.stringify(arr.slice(0, 600)));
        } catch (err) {}
      };

      pushUnique('ielts_local_history');
      if (email && email !== 'guest') {
        pushUnique(`ielts_history_${email}`);
      }
    } catch (e) {}
  }

  saveWatchProgress(videoId, seconds) {
    if (!videoId || seconds < 5) return;
    try {
      const map = JSON.parse(localStorage.getItem(WATCH_PROGRESS_KEY) || '{}');
      map[videoId] = Math.floor(seconds);
      localStorage.setItem(WATCH_PROGRESS_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  getWatchProgress(videoId) {
    try {
      const map = JSON.parse(localStorage.getItem(WATCH_PROGRESS_KEY) || '{}');
      return map[videoId] || 0;
    } catch (e) { return 0; }
  }

  async syncToCloud() {
    try {
      const user = stateManager?.getUser?.() || {};
      const res = await FirebaseSync.saveTheoryVideos(
        this.videos,
        this.categoryOrders,
        user.email || ''
      );
      if (res?.ok) {
        this._cloudReady = true;
        this._cloudCount = this.videos.length;
        this._lastSyncStatus = 'synced';
        this._lastSyncError = '';
        this._lastCloudSyncAt = res.updatedAt || new Date().toISOString();
        this.notifyChange({ source: 'cloud_pushed' });
        return { ok: true, count: this.videos.length, updatedAt: this._lastCloudSyncAt, transport: res.transport };
      }
      this._lastSyncStatus = 'error';
      this._lastSyncError = res?.error || 'Không thể ghi lên Firebase Cloud';
      this.notifyChange({ source: 'cloud_error' });
      return { ok: false, error: this._lastSyncError };
    } catch (e) {
      this._lastSyncStatus = 'error';
      this._lastSyncError = e?.message || String(e);
      console.warn("⚠️ [TheoryEngine] Lỗi syncToCloud:", e);
      this.notifyChange({ source: 'cloud_error' });
      return { ok: false, error: this._lastSyncError };
    }
  }

  async syncFromCloud() {
    try {
      const cloudData = await FirebaseSync.getTheoryVideos();
      if (cloudData && Array.isArray(cloudData.videos) && cloudData.videos.length > 0) {
        const normalized = this.normalizeVideoList(cloudData.videos);
        this._cloudCount = normalized.length;

        // Bảo vệ dữ liệu Admin: nếu máy Admin đang có NHIỀU bài hơn Cloud (VD: 31 bài ở máy, 19 bài mặc định trên Cloud)
        // thì gộp bài mới từ máy Admin rồi tự động đẩy lên Cloud thay vì ghi đè mất bài!
        if (this.isCurrentUserAdmin() && this.videos.length > normalized.length) {
          const mergedMap = new Map(normalized.map(v => [v.id, v]));
          this.videos.forEach(v => mergedMap.set(v.id, v));
          const mergedList = this.normalizeVideoList(Array.from(mergedMap.values()));
          this.saveLocalVideos(mergedList);
          const pushRes = await this.syncToCloud();
          this.notifyChange({ source: 'firestore_admin_merged' });
          return { ok: Boolean(pushRes?.ok), count: mergedList.length, merged: true };
        }

        if (cloudData.categoryOrders) {
          this.saveCategoryOrders(cloudData.categoryOrders);
        }
        this.saveLocalVideos(normalized);
        this._cloudReady = true;
        this._lastSyncStatus = 'synced';
        this._lastCloudSyncAt = cloudData.updatedAt || new Date().toISOString();
        this.notifyChange({ source: 'firestore_initial' });
        return { ok: true, count: normalized.length };
      }

      // Lần đầu khởi tạo Cloud: nếu máy hiện tại (Admin hoặc đã nạp thêm bài) đã có bài giảng -> tự đẩy lên Firestore ngay!
      this._cloudCount = 0;
      if (!cloudData && (this.isCurrentUserAdmin() || this.videos.length > REAL_DEFAULT_VIDEOS.length)) {
        const pushRes = await this.syncToCloud();
        if (pushRes?.ok) {
          this.notifyChange({ source: 'firestore_migrated' });
        }
        return pushRes;
      }

      this.notifyChange({ source: 'firestore_empty' });
      return { ok: false, empty: true };
    } catch (e) {
      console.warn("⚠️ [TheoryEngine] Lỗi syncFromCloud:", e);
      this._lastSyncStatus = 'error';
      this._lastSyncError = e?.message || String(e);
      this.notifyChange({ source: 'cloud_error' });
      return { ok: false, error: e?.message || String(e) };
    }
  }

  // NHẬP FILE JSON DỰ PHÒNG & TỰ ĐỘNG ĐỒNG BỘ LÊN CLOUD (PHƯƠNG ÁN DỰ PHÒNG 100%)
  async importFromJSON(rawInput, mode = 'merge') {
    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      parsed = JSON.parse(rawInput);
    }
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.videos) ? parsed.videos : null);
    if (!list || list.length === 0) {
      throw new Error("File JSON không hợp lệ hoặc không có bài giảng nào!");
    }

    const cleaned = [];
    list.forEach((item, idx) => {
      const ytId = item?.youtubeId || this.extractYoutubeId(item?.youtubeUrl || '');
      if (!ytId) return;
      cleaned.push({
        ...item,
        id: item.id || `vid_imp_${Date.now()}_${idx}`,
        youtubeId: ytId,
        youtubeUrl: item.youtubeUrl || `https://youtu.be/${ytId}`,
        skillKey: item.skillKey || 'reading',
        category: this.normalizeCategory(item.category || 'CHUNG'),
        title: (item.title || 'Bài giảng lý thuyết').trim(),
        isPublished: item.isPublished !== false,
        updatedAt: item.updatedAt || new Date().toISOString()
      });
    });

    if (cleaned.length === 0) {
      throw new Error("Không tìm thấy bài giảng có link YouTube hợp lệ trong file JSON!");
    }

    if (mode === 'replace') {
      this.videos = this.normalizeVideoList(cleaned);
    } else {
      const byId = new Map(this.videos.map(v => [v.id, v]));
      cleaned.forEach(v => byId.set(v.id, v));
      this.videos = this.normalizeVideoList(Array.from(byId.values()));
    }

    this.normalizeSkillOrders();
    this.saveLocalVideos(this.videos);
    const syncRes = await this.syncToCloud();
    this.notifyChange({ source: 'json_import' });
    return {
      importedCount: cleaned.length,
      totalCount: this.videos.length,
      syncRes
    };
  }

  exportJSON() {
    const jsonStr = JSON.stringify(this.videos, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `video-theory-manifest-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // =========================================================================
  // CẦU NỐI VÀNG: BIẾN TOÀN BỘ VIDEO THÀNH ĐỐT SỐNG LỘ TRÌNH (CURRICULUM NODES)
  // TỰ ĐỘNG CHUI VÀO BẢNG TỔNG BÀI TẬP VÀ GẮN CHUẨN TAG DẠNG BÀI ĐỂ GIAO ĐÚNG DẠNG
  // =========================================================================
  getCurriculumTheoryNodes() {
    const publishedVideos = this.videos.filter(v => v.isPublished !== false);
    return publishedVideos.map(v => {
      // Phân tích thời lượng ra số phút (mặc định 15 phút nếu lỗi)
      let parsedMins = 15;
      if (v.duration && v.duration.includes(':')) {
        const parts = v.duration.split(':');
        const m = parseInt(parts[0], 10) || 15;
        parsedMins = Math.max(5, m);
      }

      const domain = (v.skillKey || 'reading').toUpperCase();
      const nodeId = (v.roadmapNodeId || this.generateDefaultNodeId(v)).trim().toUpperCase();
      const normalizedCat = this.normalizeCategory(v.category);
      const skillTags = domain === 'READING'
        ? this.inferReadingSkillTags(normalizedCat, v.title, v.targetExerciseTag)
        : [];
      const mergedTags = Array.from(new Set([
        normalizedCat,
        v.targetExerciseTag || normalizedCat,
        ...skillTags,
        `SKILL_${domain}`,
        "THEORY_VIDEO_NODE"
      ].filter(Boolean)));

      return {
        id: nodeId,
        stage: v.stage || this.inferDefaultStage(v.skillKey),
        domain: domain,
        type: "THEORY",
        title: `🎬 [LÝ THUYẾT] ${v.title}`,
        url: `theory-studio.html?id=${v.id}`,
        duration: {
          fast: Math.round(parsedMins * 0.8),
          normal: parsedMins,
          slow: Math.round(parsedMins * 1.3)
        },
        coachHours: 0,
        tags: mergedTags,
        categoryTag: normalizedCat,
        targetSkillTag: skillTags[0] || '',
        targetSkillTags: skillTags,
        benefit: v.description || `Nắm vững toàn bộ chiến thuật, bản chất và bẫy đề thi dạng bài ${v.category} từ Thầy Phúc.`,
        isTheoryVideo: true,
        videoId: v.id,
        youtubeId: v.youtubeId,
        youtubeUrl: v.youtubeUrl,
        targetExerciseCount: v.targetExerciseCount || 5,
        targetExerciseTag: v.targetExerciseTag || v.category
      };
    });
  }
}

export const theoryVideoEngine = new TheoryVideoEngine();
if (typeof window !== 'undefined') {
  window.theoryVideoEngine = theoryVideoEngine;
}
