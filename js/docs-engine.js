/**
 * js/docs-engine.js
 * KHO TÀI LIỆU HỌC TẬP ĐA PHÂN HỆ + GHÉP NỐI THÔNG MINH VỚI VIDEO LÝ THUYẾT
 * - Đọc danh mục tĩnh từ assets/docs/manifest.json + tài liệu Admin tải lên từ Firebase Firestore.
 * - Lưu bản chỉnh sửa/highlight cá nhân của từng học sinh theo email (không bao giờ ảnh hưởng bản gốc của Thầy).
 */

import { FirebaseSync } from './firebase-sync.js?v=20261214';
import { stateManager } from './state.js';

const LOCAL_CLOUD_CATALOG_KEY = 'tram_study_docs_cloud_catalog';

const SKILL_PRIORITY = {
  writing_t1: 1,
  writing_t2: 2,
  reading: 3,
  listening: 4,
  speaking: 5,
  grammar: 6,
  vocab: 7,
  pre_reading: 8,
  pre_listening: 9,
  pre_writing_t1: 10,
  pre_writing_t2: 11,
  pre_speaking: 12
};

export const DOC_SKILL_LABELS = {
  all: 'Tất Cả',
  writing_t1: 'Writing T1',
  writing_t2: 'Writing T2',
  reading: 'Reading',
  listening: 'Listening',
  speaking: 'Speaking',
  grammar: 'Ngữ Pháp',
  vocab: 'Từ Vựng',
  pre_reading: 'Pre-Reading',
  pre_listening: 'Pre-Listening',
  pre_writing_t1: 'Pre-Writing T1',
  pre_writing_t2: 'Pre-Writing T2',
  pre_speaking: 'Pre-Speaking'
};

class StudyDocsEngine {
  constructor() {
    this.staticDocs = [];
    this.cloudDocs = [];
    this.docs = [];
    this._contentCache = new Map();
    this._loaded = false;
    this._loadPromise = null;
    this._listeners = new Set();
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  notifyChange() {
    this._listeners.forEach((fn) => {
      try { fn(this.docs); } catch (e) {}
    });
  }

  normalizeText(str = '') {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  getCurrentEmail() {
    try {
      const user = stateManager?.getUser?.() || {};
      const email = String(user.email || localStorage.getItem('ielts_student_email') || 'guest').toLowerCase().trim();
      return email || 'guest';
    } catch (e) {
      return 'guest';
    }
  }

  _mergeCatalog() {
    const byId = new Map();
    this.staticDocs.forEach((d) => byId.set(d.id, d));
    this.cloudDocs.forEach((d) => byId.set(d.id, d));
    this.docs = Array.from(byId.values()).sort((a, b) => {
      const pA = SKILL_PRIORITY[a.skillKey] || 99;
      const pB = SKILL_PRIORITY[b.skillKey] || 99;
      if (pA !== pB) return pA - pB;
      return (parseInt(a.order, 10) || 999) - (parseInt(b.order, 10) || 999);
    });
  }

  async init(force = false) {
    if (this._loaded && !force) return this.docs;
    if (this._loadPromise && !force) return this._loadPromise;

    this._loadPromise = (async () => {
      // 1. Nạp danh mục tĩnh từ assets/docs/manifest.json
      try {
        const res = await fetch(`assets/docs/manifest.json?v=20261214`);
        if (res.ok) {
          const arr = await res.json();
          if (Array.isArray(arr)) this.staticDocs = arr;
        }
      } catch (e) {
        console.warn('[DocsEngine] Không thể tải manifest.json:', e);
      }

      // 2. Nạp cache local của danh mục cloud trước để hiển thị tức thì
      try {
        const cached = JSON.parse(localStorage.getItem(LOCAL_CLOUD_CATALOG_KEY) || '[]');
        if (Array.isArray(cached)) this.cloudDocs = cached;
      } catch (e) {}

      this._mergeCatalog();
      this._loaded = true;
      this.notifyChange();

      // 3. Đồng bộ danh mục tài liệu Admin đã tải thêm từ Firebase Cloud
      try {
        const remote = await FirebaseSync.getStudyDocsCatalog();
        if (Array.isArray(remote)) {
          this.cloudDocs = remote;
          try { localStorage.setItem(LOCAL_CLOUD_CATALOG_KEY, JSON.stringify(remote)); } catch (e) {}
          this._mergeCatalog();
          this.notifyChange();
        }
      } catch (e) {}

      return this.docs;
    })();

    return this._loadPromise;
  }

  getDocs(skillKey = 'all', category = 'all', searchQuery = '') {
    let list = [...this.docs].filter((d) => d.isPublished !== false);
    if (skillKey && skillKey !== 'all') {
      list = list.filter((d) => d.skillKey === skillKey);
    }
    if (category && category !== 'all') {
      const normCat = this.normalizeText(category);
      list = list.filter((d) => this.normalizeText(d.category) === normCat);
    }
    if (searchQuery && searchQuery.trim()) {
      const q = this.normalizeText(searchQuery);
      list = list.filter((d) => {
        const hay = this.normalizeText(`${d.title} ${d.category} ${d.summary || ''} ${(d.matchKeywords || []).join(' ')}`);
        return hay.includes(q);
      });
    }
    return list;
  }

  getDocById(docId) {
    return this.docs.find((d) => d.id === docId) || null;
  }

  getAvailableSkills() {
    const counts = {};
    this.docs.forEach((d) => {
      if (d.isPublished === false) return;
      counts[d.skillKey] = (counts[d.skillKey] || 0) + 1;
    });
    return Object.keys(counts)
      .sort((a, b) => (SKILL_PRIORITY[a] || 99) - (SKILL_PRIORITY[b] || 99))
      .map((key) => ({ key, label: DOC_SKILL_LABELS[key] || key, count: counts[key] }));
  }

  getCategories(skillKey = 'all') {
    const list = this.getDocs(skillKey, 'all', '');
    const map = new Map();
    list.forEach((d) => {
      const c = (d.category || 'CHUNG').toUpperCase();
      map.set(c, (map.get(c) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }

  /**
   * GHÉP NỐI THÔNG MINH: Gợi ý tài liệu khớp nhất với Video Lý Thuyết đang xem
   */
  getSuggestedDocsForVideo(video) {
    const allDocs = this.getDocs('all');
    if (!video || allDocs.length === 0) {
      return { suggested: [], sameSkill: [], others: allDocs };
    }

    const vSkill = (video.skillKey || '').toLowerCase();
    const vCat = this.normalizeText(video.category || '');
    const vTitle = this.normalizeText(video.title || '');
    const vCombined = `${vCat} ${vTitle}`;

    const scored = allDocs.map((doc) => {
      let score = 0;
      const dSkill = (doc.skillKey || '').toLowerCase();
      const dCat = this.normalizeText(doc.category || '');
      const kws = (doc.matchKeywords || []).map((k) => this.normalizeText(k)).filter(Boolean);

      if (Array.isArray(doc.pairedVideoIds) && doc.pairedVideoIds.includes(video.id)) {
        score += 150;
      }
      if (dSkill === vSkill) {
        score += 20;
        if (dCat && vCat && (dCat === vCat || dCat.includes(vCat) || vCat.includes(dCat))) {
          score += 100;
        }
      }
      for (const kw of kws) {
        if (kw.length >= 3 && vCombined.includes(kw)) {
          score += (dSkill === vSkill) ? 80 : 40;
          break;
        }
      }
      return { doc, score };
    });

    const suggested = scored
      .filter((x) => x.score >= 70)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.doc);

    const suggestedIds = new Set(suggested.map((d) => d.id));
    const sameSkill = scored
      .filter((x) => !suggestedIds.has(x.doc.id) && (x.doc.skillKey || '').toLowerCase() === vSkill)
      .map((x) => x.doc);

    const usedIds = new Set([...suggestedIds, ...sameSkill.map((d) => d.id)]);
    const others = allDocs.filter((d) => !usedIds.has(d.id));

    return { suggested, sameSkill, others };
  }

  async loadOriginalContent(docItem) {
    if (!docItem) return '';
    if (this._contentCache.has(docItem.id)) {
      return this._contentCache.get(docItem.id);
    }

    let html = '';
    if (docItem.sourceType === 'cloud') {
      html = (await FirebaseSync.getStudyDocContent(docItem.id)) || '';
    } else if (docItem.contentUrl) {
      const res = await fetch(`${docItem.contentUrl}?v=20261214`);
      if (res.ok) html = await res.text();
    }

    if (html) this._contentCache.set(docItem.id, html);
    return html;
  }

  _studentCopyKey(docId) {
    return `tram_doc_copy_${this.getCurrentEmail()}_${docId}`;
  }

  hasLocalStudentCopy(docId) {
    try {
      return Boolean(localStorage.getItem(this._studentCopyKey(docId)));
    } catch (e) {
      return false;
    }
  }

  async loadStudentCopy(docId) {
    const key = this._studentCopyKey(docId);
    let localCopy = null;
    try {
      const raw = localStorage.getItem(key);
      if (raw) localCopy = JSON.parse(raw);
    } catch (e) {}

    const email = this.getCurrentEmail();
    let cloudCopy = null;
    if (email && email !== 'guest') {
      cloudCopy = await FirebaseSync.getStudentDocCopy(email, docId);
    }

    if (cloudCopy && localCopy) {
      const tCloud = Date.parse(cloudCopy.updatedAt || '') || 0;
      const tLocal = Date.parse(localCopy.updatedAt || '') || 0;
      const winner = tCloud >= tLocal ? cloudCopy : localCopy;
      try { localStorage.setItem(key, JSON.stringify(winner)); } catch (e) {}
      return winner;
    }

    if (cloudCopy) {
      try { localStorage.setItem(key, JSON.stringify(cloudCopy)); } catch (e) {}
      return cloudCopy;
    }

    return localCopy;
  }

  async saveStudentCopy(docId, htmlContent) {
    const updatedAt = new Date().toISOString();
    const record = { html: String(htmlContent || ''), updatedAt };
    try {
      localStorage.setItem(this._studentCopyKey(docId), JSON.stringify(record));
    } catch (e) {}

    const email = this.getCurrentEmail();
    if (email && email !== 'guest') {
      const syncRes = await FirebaseSync.saveStudentDocCopy(email, docId, record.html);
      return { ok: true, syncedCloud: Boolean(syncRes?.ok), updatedAt };
    }
    return { ok: true, syncedCloud: false, updatedAt };
  }

  async resetStudentCopy(docId) {
    try {
      localStorage.removeItem(this._studentCopyKey(docId));
    } catch (e) {}
    const email = this.getCurrentEmail();
    if (email && email !== 'guest') {
      await FirebaseSync.deleteStudentDocCopy(email, docId);
    }
    return true;
  }

  /**
   * ADMIN: Thêm tài liệu mới trực tiếp trên web (từ file .docx đã convert) và đồng bộ Cloud
   */
  async addCloudDoc({ title, skillKey, category, summary, matchKeywords, htmlContent, imageCount = 0 }) {
    const id = `doc_cloud_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const plain = String(htmlContent || '').replace(/<[^>]+>/g, ' ');
    const wordCount = plain.split(/\s+/).filter(Boolean).length;
    const sameSkillCount = this.docs.filter((d) => d.skillKey === skillKey).length;

    const meta = {
      id,
      skillKey: skillKey || 'writing_t1',
      category: String(category || 'CHUNG').trim().toUpperCase(),
      title: String(title || 'Tài liệu mới').trim(),
      order: sameSkillCount + 1,
      summary: String(summary || '').trim(),
      matchKeywords: Array.isArray(matchKeywords)
        ? matchKeywords
        : String(matchKeywords || category || title).split(',').map((s) => s.trim()).filter(Boolean),
      imageCount,
      wordCount,
      isPublished: true,
      sourceType: 'cloud',
      updatedAt: nowIso
    };

    const email = this.getCurrentEmail();
    const bodyRes = await FirebaseSync.saveStudyDocContent(id, htmlContent, email);
    if (!bodyRes?.ok) {
      throw new Error(`Không thể lưu nội dung tài liệu lên Cloud: ${bodyRes?.error || 'Lỗi dung lượng/mạng'}`);
    }

    this.cloudDocs = [...this.cloudDocs.filter((d) => d.id !== id), meta];
    try { localStorage.setItem(LOCAL_CLOUD_CATALOG_KEY, JSON.stringify(this.cloudDocs)); } catch (e) {}
    const catRes = await FirebaseSync.saveStudyDocsCatalog(this.cloudDocs, email);
    if (!catRes?.ok) {
      throw new Error(`Không thể cập nhật danh mục tài liệu trên Cloud: ${catRes?.error || ''}`);
    }

    this._contentCache.set(id, htmlContent);
    this._mergeCatalog();
    this.notifyChange();
    return meta;
  }

  async deleteCloudDoc(docId) {
    this.cloudDocs = this.cloudDocs.filter((d) => d.id !== docId);
    try { localStorage.setItem(LOCAL_CLOUD_CATALOG_KEY, JSON.stringify(this.cloudDocs)); } catch (e) {}
    await FirebaseSync.saveStudyDocsCatalog(this.cloudDocs, this.getCurrentEmail());
    this._contentCache.delete(docId);
    this._mergeCatalog();
    this.notifyChange();
    return true;
  }
}

export const studyDocsEngine = new StudyDocsEngine();
if (typeof window !== 'undefined') {
  window.studyDocsEngine = studyDocsEngine;
}
