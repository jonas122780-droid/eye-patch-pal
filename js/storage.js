/**
 * storage.js — LocalStorage 狀態管理與本地時區日期工具（Milestone 1 單機版）
 * 資料結構完全對齊 SPEC.md 第 3 節（Settings / ActiveSession / PatchingLogs / ClinicVisits）
 */
(function (global) {
  'use strict';

  const EyeCare = (global.EyeCare = global.EyeCare || {});

  const STORAGE_KEYS = {
    SETTINGS: 'eyecare_settings_v1',
    ACTIVE_SESSION: 'eyecare_active_session_v1',
    PATCHING_LOGS: 'eyecare_patching_logs_v1',
    CLINIC_VISITS: 'eyecare_clinic_visits_v1',
    SYNC_CONFIG: 'eyecare_sync_config_v1',
  };

  let syncInFlight = false;
  let syncStatusListener = null;
  let lastSyncStatus = 'offline';

  /**
   * 數字補零至 2 位
   */
  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  /**
   * 取得使用者本機時區日期字串 YYYY-MM-DD（嚴禁使用 toISOString().slice(0, 10)）
   */
  function getLocalDateString(dateInput) {
    const d = dateInput instanceof Date ? dateInput : dateInput ? new Date(dateInput) : new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  /**
   * 取得使用者本機時區時間字串 HH:mm
   */
  function getLocalTimeString(dateInput) {
    const d = dateInput instanceof Date ? dateInput : dateInput ? new Date(dateInput) : new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  /**
   * 取得友善的中文日期顯示，例如「2026年12月17日 (四)」
   */
  function formatFriendlyDate(dateInput) {
    const d = dateInput instanceof Date ? dateInput : dateInput ? new Date(dateInput) : new Date();
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 (${weekdays[d.getDay()]})`;
  }

  /**
   * 取得本週（週一至週日）的本機日期起訖字串 { start, end }
   */
  function getCurrentWeekRange(baseDate) {
    const d = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date();
    const day = d.getDay(); // 0=日, 1=一, ..., 6=六
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return {
      start: getLocalDateString(monday),
      end: getLocalDateString(sunday),
    };
  }

  /**
   * 解析 YYYY-MM-DD 為本機午夜 Date 物件（避免 new Date('YYYY-MM-DD') 被當作 UTC）
   */
  function parseLocalDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  /**
   * 本機日期加減天數，回傳 YYYY-MM-DD
   */
  function addDaysLocal(dateStr, deltaDays) {
    const d = parseLocalDate(dateStr) || new Date();
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaDays);
    return getLocalDateString(next);
  }

  /**
   * 計算兩個 YYYY-MM-DD 本機日期相差天數（target - base）
   */
  function diffDaysLocal(baseDateStr, targetDateStr) {
    const base = parseLocalDate(baseDateStr);
    const target = parseLocalDate(targetDateStr);
    if (!base || !target) return 0;
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.round((target.getTime() - base.getTime()) / msPerDay);
  }

  /**
   * 產生起訖區間內每一天的 YYYY-MM-DD 陣列（含首尾）
   */
  function listLocalDateRange(startStr, endStr) {
    const start = parseLocalDate(startStr);
    const end = parseLocalDate(endStr);
    if (!start || !end || start > end) return [];
    const dates = [];
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (cur <= end) {
      dates.push(getLocalDateString(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return dates;
  }

  /**
   * 產生含本機時區偏移的 ISO 時間字串（便於跨裝置時間戳記比對）
   */
  function getNowISO() {
    return new Date().toISOString();
  }

  /**
   * 產生唯一 ID
   */
  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now()}_${rand}`;
  }

  /**
   * 預設系統設定（對齊 SPEC 3.1 + 裝置標籤）
   */
  function getDefaultSettings() {
    return {
      left_target_min: 120,
      right_target_min: 120,
      child_name: '寶貝',
      device_label: '家長手機',
      updated_at: getNowISO(),
    };
  }

  /**
   * 預設進行中計時狀態（對齊 SPEC 3.2；初始 updated_at 為空字串，避免全新裝置覆蓋雲端進行中計時）
   */
  function getDefaultActiveSession() {
    return {
      session_id: '',
      patched_eye: '',
      status: 'idle',
      start_timestamp: 0,
      paused_total_ms: 0,
      last_pause_timestamp: 0,
      updated_by: '',
      updated_at: '',
    };
  }

  /**
   * 安全讀取 JSON
   */
  function readJSON(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (err) {
      console.error('[EyeCare Storage] 讀取失敗:', key, err);
      return fallback;
    }
  }

  /**
   * 安全寫入 JSON
   */
  function writeJSON(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error('[EyeCare Storage] 寫入失敗:', key, err);
      return false;
    }
  }

  /**
   * 系統設定 CRUD
   */
  function getSettings() {
    const saved = readJSON(STORAGE_KEYS.SETTINGS, null);
    if (!saved) {
      const defaults = getDefaultSettings();
      writeJSON(STORAGE_KEYS.SETTINGS, defaults);
      return defaults;
    }
    return {
      ...getDefaultSettings(),
      ...saved,
      left_target_min: Math.max(10, Number(saved.left_target_min) || 120),
      right_target_min: Math.max(10, Number(saved.right_target_min) || 120),
      child_name: (saved.child_name || '寶貝').trim() || '寶貝',
      device_label: (saved.device_label || '家長手機').trim() || '家長手機',
    };
  }

  function saveSettings(partial) {
    const current = getSettings();
    const updated = {
      ...current,
      ...partial,
      left_target_min: Math.max(10, Math.min(720, Math.round(Number(partial.left_target_min ?? current.left_target_min) || 120))),
      right_target_min: Math.max(10, Math.min(720, Math.round(Number(partial.right_target_min ?? current.right_target_min) || 120))),
      child_name: String(partial.child_name ?? current.child_name).trim() || '寶貝',
      device_label: String(partial.device_label ?? current.device_label).trim() || '家長手機',
      updated_at: getNowISO(),
    };
    writeJSON(STORAGE_KEYS.SETTINGS, updated);
    return updated;
  }

  /**
   * ActiveSession CRUD
   */
  function getActiveSession() {
    const saved = readJSON(STORAGE_KEYS.ACTIVE_SESSION, null);
    if (!saved || !['idle', 'running', 'paused'].includes(saved.status)) {
      return getDefaultActiveSession();
    }
    return {
      ...getDefaultActiveSession(),
      ...saved,
      start_timestamp: Number(saved.start_timestamp) || 0,
      paused_total_ms: Number(saved.paused_total_ms) || 0,
      last_pause_timestamp: Number(saved.last_pause_timestamp) || 0,
    };
  }

  function saveActiveSession(session) {
    const settings = getSettings();
    const next = {
      ...getDefaultActiveSession(),
      ...session,
      updated_by: session.updated_by || settings.device_label,
      updated_at: getNowISO(),
    };
    writeJSON(STORAGE_KEYS.ACTIVE_SESSION, next);
    return next;
  }

  /**
   * PatchingLogs CRUD（支援軟刪除 deleted: true/false）
   */
  function getAllPatchingLogs(includeDeleted) {
    const list = readJSON(STORAGE_KEYS.PATCHING_LOGS, []);
    if (!Array.isArray(list)) return [];
    if (includeDeleted) return list;
    return list.filter((item) => !item.deleted);
  }

  function getPatchingLogById(id) {
    const list = getAllPatchingLogs(true);
    return list.find((item) => item.id === id) || null;
  }

  function upsertPatchingLog(logData) {
    const list = getAllPatchingLogs(true);
    const nowIso = getNowISO();
    const isEdit = Boolean(logData.id && list.some((item) => item.id === logData.id));

    const normalized = {
      id: isEdit ? logData.id : generateId('log'),
      date: logData.date || getLocalDateString(),
      patched_eye: logData.patched_eye === 'right' ? 'right' : 'left',
      start_time: logData.start_time || '00:00',
      end_time: logData.end_time || '00:00',
      duration_min: Math.max(1, Math.round(Number(logData.duration_min) || 1)),
      activities: typeof logData.activities === 'string' ? logData.activities : '',
      cooperation: logData.cooperation || '配合度高',
      skin_status: logData.skin_status || '正常',
      notes: typeof logData.notes === 'string' ? logData.notes.trim() : '',
      updated_at: nowIso,
      deleted: Boolean(logData.deleted),
    };

    if (isEdit) {
      const idx = list.findIndex((item) => item.id === normalized.id);
      list[idx] = normalized;
    } else {
      list.push(normalized);
    }

    writeJSON(STORAGE_KEYS.PATCHING_LOGS, list);
    return { record: normalized, isNew: !isEdit };
  }

  function softDeletePatchingLog(id) {
    const list = getAllPatchingLogs(true);
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    list[idx] = {
      ...list[idx],
      deleted: true,
      updated_at: getNowISO(),
    };
    writeJSON(STORAGE_KEYS.PATCHING_LOGS, list);
    return true;
  }

  /**
   * 取得起訖日期區間內的所有未刪除遮眼紀錄，依日期與開始時間由新到舊排序
   */
  function getPatchingLogsByRange(startDateStr, endDateStr) {
    const start = startDateStr || getLocalDateString();
    const end = endDateStr || start;
    return getAllPatchingLogs(false)
      .filter((item) => item.date >= start && item.date <= end)
      .sort((a, b) => {
        if (b.date !== a.date) {
          return (b.date || '').localeCompare(a.date || '');
        }
        if (b.start_time !== a.start_time) {
          return (b.start_time || '').localeCompare(a.start_time || '');
        }
        return (b.updated_at || '').localeCompare(a.updated_at || '');
      });
  }

  /**
   * 取得特定本機日期（預設今天）的所有未刪除遮眼紀錄，依開始時間由新到舊排序
   */
  function getPatchingLogsByDate(dateStr) {
    const targetDate = dateStr || getLocalDateString();
    return getPatchingLogsByRange(targetDate, targetDate);
  }

  /**
   * 統計今日左右眼累計分鐘數
   */
  function getTodaySummary() {
    const today = getLocalDateString();
    const logs = getPatchingLogsByDate(today);
    let leftMin = 0;
    let rightMin = 0;
    for (const log of logs) {
      if (log.patched_eye === 'left') {
        leftMin += Number(log.duration_min) || 0;
      } else if (log.patched_eye === 'right') {
        rightMin += Number(log.duration_min) || 0;
      }
    }
    return {
      date: today,
      leftMin,
      rightMin,
      logs,
    };
  }

  /**
   * 計算本週累積星星數（本週週一至週日內，每完成一筆有效遮眼紀錄即獲得 1 顆星星）
   */
  function getWeeklyStarCount() {
    const { start, end } = getCurrentWeekRange();
    const logs = getAllPatchingLogs(false);
    return logs.filter((item) => item.date >= start && item.date <= end).length;
  }

  /**
   * ClinicVisits CRUD（支援軟刪除 deleted: true/false，對齊 SPEC 3.4）
   */
  function getAllClinicVisits(includeDeleted) {
    const list = readJSON(STORAGE_KEYS.CLINIC_VISITS, []);
    if (!Array.isArray(list)) return [];
    const filtered = includeDeleted ? list : list.filter((item) => !item.deleted);
    return filtered.slice().sort((a, b) => {
      if (b.visit_date !== a.visit_date) {
        return (b.visit_date || '').localeCompare(a.visit_date || '');
      }
      return (b.updated_at || '').localeCompare(a.updated_at || '');
    });
  }

  function getClinicVisitById(id) {
    const list = getAllClinicVisits(true);
    return list.find((item) => item.id === id) || null;
  }

  function upsertClinicVisit(visitData) {
    const list = getAllClinicVisits(true);
    const nowIso = getNowISO();
    const isEdit = Boolean(visitData.id && list.some((item) => item.id === visitData.id));

    const cleanStr = (v) => (typeof v === 'string' ? v.trim() : v !== undefined && v !== null ? String(v).trim() : '');

    const normalized = {
      id: isEdit ? visitData.id : generateId('visit'),
      visit_date: cleanStr(visitData.visit_date) || getLocalDateString(),
      clinic_name: cleanStr(visitData.clinic_name),
      va_right_uncorrected: cleanStr(visitData.va_right_uncorrected),
      va_left_uncorrected: cleanStr(visitData.va_left_uncorrected),
      va_right_corrected: cleanStr(visitData.va_right_corrected),
      va_left_corrected: cleanStr(visitData.va_left_corrected),
      is_cycloplegic: Boolean(visitData.is_cycloplegic),
      rx_right_myopia: cleanStr(visitData.rx_right_myopia),
      rx_right_hyperopia: cleanStr(visitData.rx_right_hyperopia),
      rx_right_astigmatism: cleanStr(visitData.rx_right_astigmatism),
      rx_left_myopia: cleanStr(visitData.rx_left_myopia),
      rx_left_hyperopia: cleanStr(visitData.rx_left_hyperopia),
      rx_left_astigmatism: cleanStr(visitData.rx_left_astigmatism),
      stereopsis: cleanStr(visitData.stereopsis),
      cooperation: cleanStr(visitData.cooperation) || '配合良好',
      doctor_advice: cleanStr(visitData.doctor_advice),
      next_visit_date: cleanStr(visitData.next_visit_date),
      updated_at: nowIso,
      deleted: Boolean(visitData.deleted),
    };

    if (isEdit) {
      const idx = list.findIndex((item) => item.id === normalized.id);
      list[idx] = normalized;
    } else {
      list.push(normalized);
    }

    writeJSON(STORAGE_KEYS.CLINIC_VISITS, list);
    return { record: normalized, isNew: !isEdit };
  }

  function softDeleteClinicVisit(id) {
    const list = getAllClinicVisits(true);
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    list[idx] = {
      ...list[idx],
      deleted: true,
      updated_at: getNowISO(),
    };
    writeJSON(STORAGE_KEYS.CLINIC_VISITS, list);
    return true;
  }

  /**
   * 取得最新一筆有填寫 next_visit_date 的看診紀錄（供下次回診倒數卡片使用）
   */
  function getLatestNextVisitRecord() {
    const visits = getAllClinicVisits(false);
    return visits.find((v) => Boolean(v.next_visit_date && /^\d{4}-\d{2}-\d{2}$/.test(v.next_visit_date))) || null;
  }

  /**
   * 取得最近一次已發生的看診日期（<= 今天，供醫師 10 秒簡報預設區間使用）
   */
  function getLatestClinicVisitDate() {
    const today = getLocalDateString();
    const visits = getAllClinicVisits(false);
    const pastOrToday = visits.find((v) => v.visit_date && v.visit_date <= today);
    if (pastOrToday) return pastOrToday.visit_date;
    return visits.length > 0 ? visits[0].visit_date : null;
  }

  /* ==================== Milestone 3：GAS 雙裝置同步引擎 ==================== */

  function getSyncConfig() {
    const saved = readJSON(STORAGE_KEYS.SYNC_CONFIG, null) || {};
    return {
      gas_url: typeof saved.gas_url === 'string' ? saved.gas_url.trim() : '',
      family_pin: typeof saved.family_pin === 'string' ? saved.family_pin.trim() : '',
      last_sync_at: typeof saved.last_sync_at === 'string' ? saved.last_sync_at : '',
    };
  }

  function saveSyncConfig(partial) {
    const current = getSyncConfig();
    const next = {
      gas_url: String(partial.gas_url ?? current.gas_url).trim(),
      family_pin: String(partial.family_pin ?? current.family_pin).trim(),
      last_sync_at: String(partial.last_sync_at ?? current.last_sync_at),
    };
    writeJSON(STORAGE_KEYS.SYNC_CONFIG, next);
    if (!next.gas_url) {
      emitSyncStatus('offline');
    }
    return next;
  }

  function isCloudConfigured() {
    const cfg = getSyncConfig();
    return Boolean(cfg.gas_url && /^https?:\/\//i.test(cfg.gas_url));
  }

  function setSyncStatusListener(listener) {
    syncStatusListener = typeof listener === 'function' ? listener : null;
    if (syncStatusListener) {
      syncStatusListener(isCloudConfigured() ? lastSyncStatus : 'offline');
    }
  }

  function emitSyncStatus(status, detail) {
    lastSyncStatus = status;
    if (syncStatusListener) {
      syncStatusListener(status, detail);
    }
  }

  /**
   * 比較 ISO 時間字串：a 是否嚴格較新於 b
   */
  function isNewerIso(isoA, isoB) {
    const a = String(isoA || '').trim();
    const b = String(isoB || '').trim();
    if (!a) return false;
    if (!b) return true;
    const ta = Date.parse(a);
    const tb = Date.parse(b);
    if (!Number.isNaN(ta) && !Number.isNaN(tb)) {
      return ta > tb;
    }
    return a > b;
  }

  /**
   * Last-Write-Wins 合併兩份具 id 與 updated_at 的陣列
   */
  function mergeListsLWW(localList, cloudList) {
    const map = {};
    (localList || []).forEach((item) => {
      if (item && item.id) {
        map[item.id] = item;
      }
    });
    (cloudList || []).forEach((item) => {
      if (!item || !item.id) return;
      const existing = map[item.id];
      if (!existing || isNewerIso(item.updated_at, existing.updated_at)) {
        map[item.id] = item;
      }
    });
    return Object.values(map);
  }

  /**
   * 呼叫 Google Apps Script Web App（嚴格使用 POST + text/plain 避開 CORS 預檢）
   */
  async function callGasApi(action, data) {
    const cfg = getSyncConfig();
    if (!cfg.gas_url || !/^https?:\/\//i.test(cfg.gas_url)) {
      return { ok: false, error: 'NOT_CONFIGURED', message: '尚未設定 GAS 同步網址' };
    }
    if (typeof global.navigator !== 'undefined' && global.navigator.onLine === false) {
      return { ok: false, error: 'OFFLINE', message: '目前處於離線狀態，已保留於本機' };
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? global.setTimeout(() => controller.abort(), 15000)
      : null;

    try {
      const response = await global.fetch(cfg.gas_url, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          pin: cfg.family_pin,
          action,
          data: data || {},
        }),
        signal: controller ? controller.signal : undefined,
      });

      if (!response.ok) {
        return {
          ok: false,
          error: 'HTTP_ERROR',
          message: `雲端回應異常（HTTP ${response.status}）`,
        };
      }

      const text = await response.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (parseErr) {
        return {
          ok: false,
          error: 'INVALID_RESPONSE',
          message: '雲端回傳格式非 JSON，請確認 GAS 網址與「所有人可存取」部署權限',
        };
      }

      if (!parsed || parsed.ok !== true) {
        const errCode = (parsed && parsed.error) || 'API_ERROR';
        const friendlyMsg =
          errCode === 'INVALID_PIN'
            ? '家庭 PIN 碼錯誤，請檢查設定'
            : (parsed && parsed.message) || '雲端同步失敗';
        return { ok: false, error: errCode, message: friendlyMsg };
      }

      return parsed;
    } catch (err) {
      const isAbort = err && err.name === 'AbortError';
      return {
        ok: false,
        error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: isAbort
          ? '雲端連線逾時，資料已安全保留於本機'
          : '無法連線至雲端伺服器，已先保留於本機',
      };
    } finally {
      if (timeoutId !== null) {
        global.clearTimeout(timeoutId);
      }
    }
  }

  /**
   * 完整雙向同步（sync）：上傳本地異動並以 Last-Write-Wins 合併雲端資料
   */
  async function syncWithCloud() {
    if (!isCloudConfigured()) {
      emitSyncStatus('offline');
      return { ok: false, error: 'NOT_CONFIGURED', message: '目前為單機模式' };
    }
    if (syncInFlight) {
      return { ok: false, error: 'BUSY', message: '同步進行中' };
    }

    syncInFlight = true;
    emitSyncStatus('syncing');

    try {
      const localSettings = getSettings();
      const localSession = getActiveSession();
      const localLogs = getAllPatchingLogs(true);
      const localVisits = getAllClinicVisits(true);

      const res = await callGasApi('sync', {
        settings: {
          left_target_min: localSettings.left_target_min,
          right_target_min: localSettings.right_target_min,
          child_name: localSettings.child_name,
          updated_at: localSettings.updated_at,
        },
        activeSession: localSession,
        patchingLogs: localLogs,
        clinicVisits: localVisits,
      });

      if (!res.ok) {
        emitSyncStatus('error', res.message);
        return res;
      }

      const cloud = res.data || {};

      // 1. 合併 Settings（保留本機 device_label）
      if (cloud.settings) {
        const latestLocalSettings = getSettings();
        if (isNewerIso(cloud.settings.updated_at, latestLocalSettings.updated_at)) {
          writeJSON(STORAGE_KEYS.SETTINGS, {
            ...latestLocalSettings,
            left_target_min: Math.max(10, Math.round(Number(cloud.settings.left_target_min) || 120)),
            right_target_min: Math.max(10, Math.round(Number(cloud.settings.right_target_min) || 120)),
            child_name: String(cloud.settings.child_name || '寶貝').trim() || '寶貝',
            updated_at: cloud.settings.updated_at,
          });
        }
      }

      // 2. 合併 ActiveSession（跨裝置接力計時）
      if (cloud.activeSession) {
        const latestLocalSession = getActiveSession();
        if (isNewerIso(cloud.activeSession.updated_at, latestLocalSession.updated_at)) {
          writeJSON(STORAGE_KEYS.ACTIVE_SESSION, {
            ...getDefaultActiveSession(),
            ...cloud.activeSession,
            start_timestamp: Number(cloud.activeSession.start_timestamp) || 0,
            paused_total_ms: Number(cloud.activeSession.paused_total_ms) || 0,
            last_pause_timestamp: Number(cloud.activeSession.last_pause_timestamp) || 0,
          });
        }
      }

      // 3. 合併 PatchingLogs（以最新本地資料再做一次 LWW，防止同步期間本機新增資料被覆蓋）
      if (Array.isArray(cloud.patchingLogs)) {
        const mergedLogs = mergeListsLWW(getAllPatchingLogs(true), cloud.patchingLogs);
        writeJSON(STORAGE_KEYS.PATCHING_LOGS, mergedLogs);
      }

      // 4. 合併 ClinicVisits
      if (Array.isArray(cloud.clinicVisits)) {
        const mergedVisits = mergeListsLWW(getAllClinicVisits(true), cloud.clinicVisits);
        writeJSON(STORAGE_KEYS.CLINIC_VISITS, mergedVisits);
      }

      const syncTime = res.server_time || getNowISO();
      saveSyncConfig({ last_sync_at: syncTime });
      emitSyncStatus('synced', syncTime);

      return { ok: true, server_time: syncTime, data: cloud };
    } finally {
      syncInFlight = false;
    }
  }

  /**
   * 即時推送 ActiveSession 至雲端（開始／暫停／繼續／結束時非同步觸發）
   */
  async function pushActiveSessionToCloud(session) {
    if (!isCloudConfigured()) {
      emitSyncStatus('offline');
      return { ok: false, error: 'NOT_CONFIGURED' };
    }

    emitSyncStatus('syncing');
    const res = await callGasApi('update_active', session);
    if (!res.ok) {
      emitSyncStatus('error', res.message);
      return res;
    }

    const cloudSession = res.data && res.data.activeSession;
    if (cloudSession) {
      const latestLocal = getActiveSession();
      if (isNewerIso(cloudSession.updated_at, latestLocal.updated_at)) {
        writeJSON(STORAGE_KEYS.ACTIVE_SESSION, {
          ...getDefaultActiveSession(),
          ...cloudSession,
          start_timestamp: Number(cloudSession.start_timestamp) || 0,
          paused_total_ms: Number(cloudSession.paused_total_ms) || 0,
          last_pause_timestamp: Number(cloudSession.last_pause_timestamp) || 0,
        });
      }
    }

    const syncTime = res.server_time || getNowISO();
    saveSyncConfig({ last_sync_at: syncTime });
    emitSyncStatus('synced', syncTime);
    return res;
  }

  /**
   * 還原備份資料（支援 merge 智慧合併 與 overwrite 完全覆蓋並呼叫 bulk_restore）
   */
  async function restoreBackupData({ mode, settings, patchingLogs, clinicVisits }) {
    const restoreMode = mode === 'overwrite' ? 'overwrite' : 'merge';
    const incomingLogs = Array.isArray(patchingLogs) ? patchingLogs : [];
    const incomingVisits = Array.isArray(clinicVisits) ? clinicVisits : [];
    const currentSettings = getSettings();

    let finalSettings = currentSettings;
    let finalLogs;
    let finalVisits;

    if (restoreMode === 'overwrite') {
      if (settings && typeof settings === 'object') {
        finalSettings = {
          ...currentSettings,
          left_target_min: Math.max(10, Math.min(720, Math.round(Number(settings.left_target_min ?? currentSettings.left_target_min) || 120))),
          right_target_min: Math.max(10, Math.min(720, Math.round(Number(settings.right_target_min ?? currentSettings.right_target_min) || 120))),
          child_name: String(settings.child_name ?? currentSettings.child_name).trim() || '寶貝',
          updated_at: getNowISO(),
        };
      }
      finalLogs = incomingLogs;
      finalVisits = incomingVisits;

      writeJSON(STORAGE_KEYS.SETTINGS, finalSettings);
      writeJSON(STORAGE_KEYS.PATCHING_LOGS, finalLogs);
      writeJSON(STORAGE_KEYS.CLINIC_VISITS, finalVisits);

      if (!isCloudConfigured()) {
        return { ok: true, mode: 'overwrite', cloudSynced: false, cloudMessage: '單機模式：已覆蓋本地資料' };
      }

      emitSyncStatus('syncing');
      const res = await callGasApi('bulk_restore', {
        mode: 'overwrite',
        settings: {
          left_target_min: finalSettings.left_target_min,
          right_target_min: finalSettings.right_target_min,
          child_name: finalSettings.child_name,
          updated_at: finalSettings.updated_at,
        },
        activeSession: getActiveSession(),
        patchingLogs: finalLogs,
        clinicVisits: finalVisits,
      });

      if (res.ok) {
        const syncTime = res.server_time || getNowISO();
        saveSyncConfig({ last_sync_at: syncTime });
        emitSyncStatus('synced', syncTime);
        return { ok: true, mode: 'overwrite', cloudSynced: true, cloudMessage: '已完全覆蓋本地並同步寫回雲端試算表' };
      }

      emitSyncStatus('error', res.message);
      return {
        ok: true,
        mode: 'overwrite',
        cloudSynced: false,
        cloudMessage: `本地已覆蓋，但雲端寫回失敗：${res.message || '請稍後手動同步'}`,
      };
    }

    // 智慧合併（merge）：依 id 與 updated_at 保留較新版本
    if (settings && typeof settings === 'object' && isNewerIso(settings.updated_at, currentSettings.updated_at)) {
      finalSettings = {
        ...currentSettings,
        left_target_min: Math.max(10, Math.min(720, Math.round(Number(settings.left_target_min ?? currentSettings.left_target_min) || 120))),
        right_target_min: Math.max(10, Math.min(720, Math.round(Number(settings.right_target_min ?? currentSettings.right_target_min) || 120))),
        child_name: String(settings.child_name ?? currentSettings.child_name).trim() || '寶貝',
        updated_at: settings.updated_at,
      };
      writeJSON(STORAGE_KEYS.SETTINGS, finalSettings);
    }

    finalLogs = mergeListsLWW(getAllPatchingLogs(true), incomingLogs);
    finalVisits = mergeListsLWW(getAllClinicVisits(true), incomingVisits);
    writeJSON(STORAGE_KEYS.PATCHING_LOGS, finalLogs);
    writeJSON(STORAGE_KEYS.CLINIC_VISITS, finalVisits);

    if (!isCloudConfigured()) {
      return { ok: true, mode: 'merge', cloudSynced: false, cloudMessage: '單機模式：已完成本地智慧合併' };
    }

    const syncRes = await syncWithCloud();
    if (syncRes.ok) {
      return { ok: true, mode: 'merge', cloudSynced: true, cloudMessage: '已完成智慧合併並同步至雲端' };
    }
    return {
      ok: true,
      mode: 'merge',
      cloudSynced: false,
      cloudMessage: `已完成本地智慧合併，但雲端同步失敗：${syncRes.message || '請稍後重試'}`,
    };
  }

  EyeCare.DateUtils = {
    pad2,
    getLocalDateString,
    getLocalTimeString,
    formatFriendlyDate,
    getCurrentWeekRange,
    parseLocalDate,
    addDaysLocal,
    diffDaysLocal,
    listLocalDateRange,
    getNowISO,
  };

  EyeCare.Storage = {
    STORAGE_KEYS,
    generateId,
    getDefaultSettings,
    getDefaultActiveSession,
    getSettings,
    saveSettings,
    getActiveSession,
    saveActiveSession,
    getAllPatchingLogs,
    getPatchingLogById,
    upsertPatchingLog,
    softDeletePatchingLog,
    getPatchingLogsByRange,
    getPatchingLogsByDate,
    getTodaySummary,
    getWeeklyStarCount,
    getAllClinicVisits,
    getClinicVisitById,
    upsertClinicVisit,
    softDeleteClinicVisit,
    getLatestNextVisitRecord,
    getLatestClinicVisitDate,
    getSyncConfig,
    saveSyncConfig,
    isCloudConfigured,
    setSyncStatusListener,
    callGasApi,
    syncWithCloud,
    pushActiveSessionToCloud,
    restoreBackupData,
  };
})(window);
