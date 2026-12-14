/**
 * js/firebase-sync.js
 * BỘ ĐỒNG BỘ THỜI GIAN THỰC FIREBASE FIRESTORE + LAZY MIGRATION TỪ GOOGLE DRIVE
 * - Đọc/ghi tức thì (<150ms) & đẩy sự kiện Real-time (onSnapshot) cho Học sinh, Lộ trình thực tế & Phụ huynh.
 * - Lần đầu tiên nếu Firestore chưa có dữ liệu của học sinh, tự động kéo từ Google Drive về đổ sang Firestore.
 * - Giữ nguyên Google Drive làm bản sao lưu (backup) ở tầng gọi ngoài.
 */

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB5LR_4cdmzzsr8_6gvXNPatE0e2Orj6NI",
  authDomain: "ielts-test-42dfa.firebaseapp.com",
  projectId: "ielts-test-42dfa",
  storageBucket: "ielts-test-42dfa.firebasestorage.app",
  messagingSenderId: "537908721454",
  appId: "1:537908721454:web:392ee416d00cd67956acbf"
};

let dbInstance = null;
let broadcastChannel = null;

function getDb() {
  if (dbInstance) return dbInstance;
  try {
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
    dbInstance = getFirestore(app);
    return dbInstance;
  } catch (e) {
    console.warn("[FirebaseSync] Không thể khởi tạo Firestore:", e);
    return null;
  }
}

function getChannel() {
  if (broadcastChannel || typeof BroadcastChannel === "undefined") return broadcastChannel;
  try {
    broadcastChannel = new BroadcastChannel("ielts_realtime_sync");
  } catch (e) {}
  return broadcastChannel;
}

export function cleanStudentEmail(email) {
  return String(email || "").toLowerCase().trim();
}

export function toLocalDateKey(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseAttemptEpoch(attempt = {}) {
  if (attempt?.epochTime && Number(attempt.epochTime) > 1500000000000) {
    return Number(attempt.epochTime);
  }
  const ts = String(attempt?.timestamp || attempt?.date || "").trim();
  // Định dạng "16:10 - 09/12/2026" hoặc "09/12/2026 16:10" hoặc "09/12/2026"
  const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const hm = ts.match(/(\d{1,2}):(\d{2})/);
    const hh = hm ? parseInt(hm[1], 10) : 12;
    const mm = hm ? parseInt(hm[2], 10) : 0;
    const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10), hh, mm, 0);
    if (!Number.isNaN(d.getTime())) return d.getTime();
  }
  const iso = Date.parse(ts);
  if (!Number.isNaN(iso)) return iso;
  // Fallback từ id dạng attempt_1733731200000
  const idMatch = String(attempt?.id || "").match(/(\d{13})/);
  if (idMatch) return Number(idMatch[1]);
  return 0;
}

export function extractDateKeyFromAttempt(attempt = {}) {
  const ts = String(attempt.timestamp || attempt.date || "");
  // Ưu tiên 1: Chuỗi ngày hiển thị DD/MM/YYYY hoặc YYYY-MM-DD
  const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const ymd = ts.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  if (attempt.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(attempt.dateKey)) return attempt.dateKey;
  const ep = parseAttemptEpoch(attempt);
  if (ep > 0) return toLocalDateKey(new Date(ep));
  return "";
}

/**
 * Loại bỏ các trường undefined để Firestore không báo lỗi khi ghi JSON
 */
function sanitizeForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj === undefined ? null : obj));
}

export const FirebaseSync = {
  cleanEmail: cleanStudentEmail,
  toLocalDateKey,
  parseAttemptEpoch,
  extractDateKeyFromAttempt,

  notifyLocalTabs(type, email, payload = null) {
    const ch = getChannel();
    if (!ch) return;
    try {
      ch.postMessage({ type, email: cleanStudentEmail(email), payload, at: Date.now() });
    } catch (e) {}
  },

  onLocalTabMessage(handler) {
    const ch = getChannel();
    if (!ch || typeof handler !== "function") return () => {};
    const listener = (ev) => {
      if (ev?.data) handler(ev.data);
    };
    ch.addEventListener("message", listener);
    return () => ch.removeEventListener("message", listener);
  },

  async saveRoadmap(email, roadmapData, extraMeta = {}) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return false;
    try {
      const ref = doc(db, "students", clean);
      await setDoc(
        ref,
        sanitizeForFirestore({
          email: clean,
          roadmap: roadmapData,
          updatedAt: new Date().toISOString(),
          ...extraMeta
        }),
        { merge: true }
      );
      this.notifyLocalTabs("roadmap_updated", clean);
      return true;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveRoadmap:", e);
      return false;
    }
  },

  async getRoadmap(email) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return null;
    try {
      const snap = await getDoc(doc(db, "students", clean));
      if (!snap.exists()) return null;
      const data = snap.data();
      return data?.roadmap || null;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getRoadmap:", e);
      return null;
    }
  },

  subscribeRoadmap(email, callback) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        doc(db, "students", clean),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            callback(data?.roadmap || null, data);
          }
        },
        (err) => console.warn("[FirebaseSync] subscribeRoadmap error:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  async saveAttempt(email, attemptData) {
    const clean = cleanStudentEmail(email || attemptData?.studentEmail);
    const db = getDb();
    if (!db || !clean || clean === "guest") return false;
    try {
      const attId = String(attemptData?.id || `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const ep = parseAttemptEpoch(attemptData) || Date.now();
      const dateKey = extractDateKeyFromAttempt({ ...attemptData, epochTime: ep }) || toLocalDateKey(new Date(ep));
      const record = {
        ...sanitizeForFirestore({
          ...attemptData,
          id: attId,
          studentEmail: clean,
          dateKey,
          epochTime: ep,
          syncedAt: new Date().toISOString()
        }),
        serverTime: serverTimestamp()
      };
      await setDoc(doc(db, "students", clean, "attempts", attId), record, { merge: true });
      this.notifyLocalTabs("attempt_saved", clean, record);
      return true;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveAttempt:", e);
      return false;
    }
  },

  async getAttempts(email, maxItems = 300) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest") return [];
    try {
      const q = query(
        collection(db, "students", clean, "attempts"),
        orderBy("epochTime", "desc"),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data());
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getAttempts:", e);
      return [];
    }
  },

  subscribeAttempts(email, callback, maxItems = 300) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || typeof callback !== "function") return () => {};
    try {
      const q = query(
        collection(db, "students", clean, "attempts"),
        orderBy("epochTime", "desc"),
        limit(maxItems)
      );
      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => d.data());
          callback(items);
        },
        (err) => console.warn("[FirebaseSync] subscribeAttempts error:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  /**
   * Lần đầu tiên nếu học sinh chưa có bản ghi trên Firestore -> tự kéo từ Google Drive đổ sang Firestore.
   */
  async migrateFromDriveIfNeeded(email, driveStorageUrl) {
    const clean = cleanStudentEmail(email);
    const db = getDb();
    if (!db || !clean || clean === "guest" || !driveStorageUrl) return { migrated: false };

    try {
      const studentRef = doc(db, "students", clean);
      const snap = await getDoc(studentRef);
      const existingData = snap.exists() ? snap.data() : null;
      if (existingData?.migratedFromDrive) {
        return {
          migrated: false,
          alreadyMigrated: true,
          roadmap: existingData.roadmap || null
        };
      }

      const [roadmapRes, historyRes] = await Promise.all([
        fetch(`${driveStorageUrl}?action=get_student_roadmap&studentEmail=${encodeURIComponent(clean)}&_t=${Date.now()}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`${driveStorageUrl}?action=get_student_history&studentEmail=${encodeURIComponent(clean)}&_t=${Date.now()}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ]);

      const driveRoadmap = roadmapRes?.roadmap || existingData?.roadmap || null;
      const driveAttempts = Array.isArray(historyRes?.attempts) ? historyRes.attempts : [];

      await setDoc(
        studentRef,
        sanitizeForFirestore({
          email: clean,
          ...(driveRoadmap ? { roadmap: driveRoadmap } : {}),
          migratedFromDrive: true,
          migratedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }),
        { merge: true }
      );

      if (driveAttempts.length > 0) {
        // Ghi theo batch tối đa 400 doc/lần
        const chunk = driveAttempts.slice(0, 400);
        const batch = writeBatch(db);
        chunk.forEach((att, idx) => {
          const attId = String(att?.id || `drive_${Date.now()}_${idx}`);
          const ep = parseAttemptEpoch(att) || (Date.now() - 86400000 - idx * 1000);
          const dateKey = extractDateKeyFromAttempt(att) || toLocalDateKey(new Date(ep));
          const attRef = doc(db, "students", clean, "attempts", attId);
          batch.set(
            attRef,
            sanitizeForFirestore({
              ...att,
              id: attId,
              studentEmail: clean,
              dateKey,
              epochTime: ep,
              migratedFromDrive: true
            }),
            { merge: true }
          );
        });
        await batch.commit();
      }

      return {
        migrated: true,
        roadmap: driveRoadmap,
        attemptsCount: driveAttempts.length
      };
    } catch (e) {
      console.warn("[FirebaseSync] migrateFromDriveIfNeeded error:", e);
      return { migrated: false, error: e.message };
    }
  },

  /**
   * ĐỒNG BỘ DANH SÁCH VIDEO LÝ THUYẾT REAL-TIME QUA FIRESTORE (app_data/theory_videos)
   * Có thêm fallback qua Firestore REST API nếu SDK WebChannel bị chậm/chặn.
   */
  async saveTheoryVideos(videos = [], categoryOrders = {}, updatedBy = "") {
    if (!Array.isArray(videos)) return { ok: false, error: "Invalid videos array" };
    const updatedAt = new Date().toISOString();
    const cleanEmail = cleanStudentEmail(updatedBy);
    const payload = sanitizeForFirestore({
      videos,
      categoryOrders: categoryOrders || {},
      updatedBy: cleanEmail,
      updatedAt,
      version: Date.now()
    });

    const db = getDb();
    let sdkError = "";
    if (db) {
      try {
        await setDoc(doc(db, "app_data", "theory_videos"), payload, { merge: true });
        this.notifyLocalTabs("theory_videos_updated", "global", {
          videos: payload.videos,
          categoryOrders: payload.categoryOrders,
          updatedAt: payload.updatedAt
        });
        return { ok: true, updatedAt, count: payload.videos.length, transport: "sdk" };
      } catch (e) {
        sdkError = e?.message || String(e);
        console.warn("[FirebaseSync] SDK saveTheoryVideos lỗi, chuyển sang REST fallback:", e);
      }
    }

    // Fallback qua Firestore REST API (chống trường hợp WebChannel bị chặn)
    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/theory_videos`;
      const restBody = {
        fields: {
          videosJson: { stringValue: JSON.stringify(payload.videos) },
          categoryOrdersJson: { stringValue: JSON.stringify(payload.categoryOrders || {}) },
          updatedBy: { stringValue: cleanEmail },
          updatedAt: { stringValue: updatedAt },
          version: { integerValue: String(payload.version) }
        }
      };
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(restBody)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`REST ${res.status}: ${errText.slice(0, 140)}`);
      }
      this.notifyLocalTabs("theory_videos_updated", "global", {
        videos: payload.videos,
        categoryOrders: payload.categoryOrders,
        updatedAt
      });
      return { ok: true, updatedAt, count: payload.videos.length, transport: "rest" };
    } catch (restErr) {
      console.warn("[FirebaseSync] Lỗi saveTheoryVideos (cả SDK & REST):", restErr);
      return { ok: false, error: sdkError || restErr?.message || String(restErr) };
    }
  },

  _parseTheoryDocData(data) {
    if (!data) return null;
    let videos = Array.isArray(data.videos) ? data.videos : null;
    if (!videos && typeof data.videosJson === "string") {
      try {
        const parsed = JSON.parse(data.videosJson);
        if (Array.isArray(parsed)) videos = parsed;
      } catch (e) {}
    }
    if (!Array.isArray(videos)) return null;

    let categoryOrders = data.categoryOrders || {};
    if ((!categoryOrders || Object.keys(categoryOrders).length === 0) && typeof data.categoryOrdersJson === "string") {
      try {
        categoryOrders = JSON.parse(data.categoryOrdersJson) || {};
      } catch (e) {}
    }

    return {
      videos,
      categoryOrders,
      updatedAt: data.updatedAt || "",
      version: Number(data.version) || 0
    };
  },

  async getTheoryVideos() {
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "app_data", "theory_videos"));
        if (snap.exists()) {
          const parsed = this._parseTheoryDocData(snap.data());
          if (parsed) return parsed;
        }
      } catch (e) {
        console.warn("[FirebaseSync] SDK getTheoryVideos lỗi, thử REST fallback:", e);
      }
    }

    // Fallback qua Firestore REST API
    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/theory_videos`;
      const res = await fetch(restUrl, { method: "GET" });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      const json = await res.json();
      const f = json?.fields || {};
      if (f.videosJson?.stringValue) {
        const videos = JSON.parse(f.videosJson.stringValue);
        const categoryOrders = f.categoryOrdersJson?.stringValue ? JSON.parse(f.categoryOrdersJson.stringValue) : {};
        return {
          videos: Array.isArray(videos) ? videos : [],
          categoryOrders,
          updatedAt: f.updatedAt?.stringValue || "",
          version: Number(f.version?.integerValue || 0)
        };
      }
      return null;
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi getTheoryVideos:", e);
      return null;
    }
  },

  subscribeTheoryVideos(callback) {
    const db = getDb();
    if (!db || typeof callback !== "function") return () => {};
    try {
      return onSnapshot(
        doc(db, "app_data", "theory_videos"),
        (snap) => {
          if (!snap.exists()) return;
          const parsed = this._parseTheoryDocData(snap.data());
          if (parsed) callback(parsed);
        },
        (err) => console.warn("[FirebaseSync] subscribeTheoryVideos error:", err)
      );
    } catch (e) {
      return () => {};
    }
  },

  /**
   * KHO TÀI LIỆU HỌC TẬP (STUDY DOCS) & BẢN GHI CHÚ RIÊNG CỦA HỌC SINH
   */
  async saveStudyDocsCatalog(docs = [], updatedBy = "") {
    if (!Array.isArray(docs)) return { ok: false, error: "Invalid docs array" };
    const updatedAt = new Date().toISOString();
    const cleanEmail = cleanStudentEmail(updatedBy);
    const payload = sanitizeForFirestore({
      docs,
      updatedBy: cleanEmail,
      updatedAt,
      version: Date.now()
    });

    const db = getDb();
    if (db) {
      try {
        await setDoc(doc(db, "app_data", "study_docs_catalog"), payload, { merge: true });
        return { ok: true, updatedAt, count: docs.length };
      } catch (e) {
        console.warn("[FirebaseSync] SDK saveStudyDocsCatalog lỗi, thử REST:", e);
      }
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_docs_catalog`;
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            docsJson: { stringValue: JSON.stringify(payload.docs) },
            updatedBy: { stringValue: cleanEmail },
            updatedAt: { stringValue: updatedAt },
            version: { integerValue: String(payload.version) }
          }
        })
      });
      if (!res.ok) throw new Error(`REST ${res.status}`);
      return { ok: true, updatedAt, count: docs.length };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  async getStudyDocsCatalog() {
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "app_data", "study_docs_catalog"));
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data?.docs)) return data.docs;
          if (typeof data?.docsJson === "string") return JSON.parse(data.docsJson);
        }
      } catch (e) {}
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_docs_catalog`;
      const res = await fetch(restUrl);
      if (!res.ok) return [];
      const json = await res.json();
      if (json?.fields?.docsJson?.stringValue) {
        return JSON.parse(json.fields.docsJson.stringValue);
      }
      return [];
    } catch (e) {
      return [];
    }
  },

  async saveStudyDocContent(docId, htmlContent, updatedBy = "") {
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!cleanId) return { ok: false, error: "Invalid docId" };
    const updatedAt = new Date().toISOString();
    const db = getDb();
    if (db) {
      try {
        await setDoc(doc(db, "app_data", `study_doc_body_${cleanId}`), {
          docId: cleanId,
          html: String(htmlContent || ""),
          updatedBy: cleanStudentEmail(updatedBy),
          updatedAt
        });
        return { ok: true, updatedAt };
      } catch (e) {
        console.warn("[FirebaseSync] SDK saveStudyDocContent lỗi:", e);
      }
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_doc_body_${cleanId}`;
      const res = await fetch(restUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            docId: { stringValue: cleanId },
            html: { stringValue: String(htmlContent || "") },
            updatedBy: { stringValue: cleanStudentEmail(updatedBy) },
            updatedAt: { stringValue: updatedAt }
          }
        })
      });
      if (!res.ok) throw new Error(`REST ${res.status}`);
      return { ok: true, updatedAt };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  },

  async getStudyDocContent(docId) {
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!cleanId) return null;
    const db = getDb();
    if (db) {
      try {
        const snap = await getDoc(doc(db, "app_data", `study_doc_body_${cleanId}`));
        if (snap.exists()) return snap.data()?.html || null;
      } catch (e) {}
    }

    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/app_data/study_doc_body_${cleanId}`;
      const res = await fetch(restUrl);
      if (!res.ok) return null;
      const json = await res.json();
      return json?.fields?.html?.stringValue || null;
    } catch (e) {
      return null;
    }
  },

  async saveStudentDocCopy(email, docId, htmlContent, meta = {}) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const db = getDb();
    if (!db || !clean || clean === "guest" || !cleanId) return { ok: false, localOnly: true };
    try {
      const updatedAt = new Date().toISOString();
      await setDoc(
        doc(db, "students", clean, "doc_copies", cleanId),
        sanitizeForFirestore({
          docId: cleanId,
          email: clean,
          html: String(htmlContent || ""),
          updatedAt,
          ...meta
        }),
        { merge: true }
      );
      return { ok: true, updatedAt };
    } catch (e) {
      console.warn("[FirebaseSync] Lỗi saveStudentDocCopy:", e);
      return { ok: false, error: e?.message || String(e) };
    }
  },

  async getStudentDocCopy(email, docId) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const db = getDb();
    if (!db || !clean || clean === "guest" || !cleanId) return null;
    try {
      const snap = await getDoc(doc(db, "students", clean, "doc_copies", cleanId));
      if (!snap.exists()) return null;
      const data = snap.data();
      return data?.html ? { html: data.html, updatedAt: data.updatedAt || "" } : null;
    } catch (e) {
      return null;
    }
  },

  async deleteStudentDocCopy(email, docId) {
    const clean = cleanStudentEmail(email);
    const cleanId = String(docId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    const db = getDb();
    if (!db || !clean || clean === "guest" || !cleanId) return false;
    try {
      await deleteDoc(doc(db, "students", clean, "doc_copies", cleanId));
      return true;
    } catch (e) {
      return false;
    }
  }
};

if (typeof window !== "undefined") {
  window.FirebaseSync = FirebaseSync;
}
