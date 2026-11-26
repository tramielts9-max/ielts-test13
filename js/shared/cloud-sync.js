/**
 * js/shared/cloud-sync.js - Module đồng bộ dữ liệu tập trung lên Google Drive / Apps Script
 */
import { CONFIG } from '../config.js';

/**
 * Gửi dữ liệu nộp bài (attempt) lên Google Apps Script
 * @param {Object} attempt - Object thông tin bài làm
 * @param {string} [action="save_attempt"] - Hành động gửi lên GAS
 * @returns {Promise<Response>}
 */
export async function syncAttemptToCloud(attempt, action = "save_attempt") {
  const url = CONFIG?.DRIVE_STORAGE_URL;
  if (!url) {
    console.warn("[CloudSync] Chưa cấu hình DRIVE_STORAGE_URL trong CONFIG.");
    return;
  }

  try {
    return await fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, attempt })
    });
  } catch (err) {
    console.warn("[CloudSync] Gửi dữ liệu lên Cloud thất bại:", err);
    throw err;
  }
}

/**
 * Gửi payload tùy biến lên Google Apps Script
 * @param {Object} payload - Dữ liệu bất kỳ gửi lên Cloud
 * @returns {Promise<Response>}
 */
export async function postToCloud(payload) {
  const url = CONFIG?.DRIVE_STORAGE_URL;
  if (!url) {
    console.warn("[CloudSync] Chưa cấu hình DRIVE_STORAGE_URL trong CONFIG.");
    return;
  }

  try {
    return await fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
  } catch (err) {
    console.warn("[CloudSync] POST lên Cloud thất bại:", err);
    throw err;
  }
}
