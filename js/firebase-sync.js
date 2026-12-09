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
  collection,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch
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

export function extractDateKeyFromAttempt(attempt = {}) {
  if (attempt.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(attempt.dateKey)) return attempt.dateKey;
  if (attempt.epochTime) return toLocalDateKey(new Date(Number(attempt.epochTime)));
  const ts = String(attempt.timestamp || attempt.date || "");
  // Định dạng DD/MM/YYYY
  const dmy = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const ymd = ts.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  return toLocalDateKey(new Date());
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
      const dateKey = extractDateKeyFromAttempt(attemptData);
      const record = sanitizeForFirestore({
        ...attemptData,
        id: attId,
        studentEmail: clean,
        dateKey,
        epochTime: Number(attemptData?.epochTime || Date.now()),
        syncedAt: new Date().toISOString()
      });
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
          const dateKey = extractDateKeyFromAttempt(att);
          const attRef = doc(db, "students", clean, "attempts", attId);
          batch.set(
            attRef,
            sanitizeForFirestore({
              ...att,
              id: attId,
              studentEmail: clean,
              dateKey,
              epochTime: Number(att?.epochTime || Date.now() - idx * 1000),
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
  }
};

if (typeof window !== "undefined") {
  window.FirebaseSync = FirebaseSync;
}
