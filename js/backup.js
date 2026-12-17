/**
 * backup.js — 行事曆 (.ics)、SheetJS Excel (.xlsx) 與 JSON 備份還原引擎（Milestone 2 & 4）
 * - .ics：嚴格遵守 RFC 5545 標準（CRLF 換行、本機日期全天事件）
 * - .xlsx：匯出單檔三工作表（遮眼紀錄／看診紀錄／系統設定），匯入同時相容中英文欄名與工作表名稱
 * - .json：完整匯出與還原本地資料表
 */
(function (global) {
  'use strict';

  const EyeCare = (global.EyeCare = global.EyeCare || {});

  /* ==================== 1. 行事曆 (.ics) 匯出 ==================== */

  function escapeIcsText(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function toIcsDateValue(dateStr) {
    return String(dateStr || '').replace(/-/g, '');
  }

  function formatUtcDtstamp(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const { pad2 } = EyeCare.DateUtils;
    return (
      d.getUTCFullYear() +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      'Z'
    );
  }

  function buildClinicVisitIcs({ nextVisitDate, childName, doctorAdvice, visitDate }) {
    if (!nextVisitDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextVisitDate)) {
      throw new Error('無效的下次回診日期格式');
    }

    const startVal = toIcsDateValue(nextVisitDate);
    const nextDayStr = EyeCare.DateUtils.addDaysLocal(nextVisitDate, 1);
    const endVal = toIcsDateValue(nextDayStr);
    const dtstamp = formatUtcDtstamp(new Date());
    const uid = `eyecare-visit-${startVal}-${Date.now()}@eyepatchpal.local`;

    const displayName = (childName || '寶貝').trim() || '寶貝';
    const summary = `${displayName} 兒童眼科回診`;

    const descLines = [
      `亮眼小隊提醒：${displayName} 今日安排兒童眼科回診。`,
      '提醒攜帶：眼鏡、健保卡，並於門診前開啟「亮眼小隊 → 簡報備份」提供醫師 10 秒簡報。',
    ];
    if (visitDate) {
      descLines.push(`前次看診日期：${visitDate}`);
    }
    if (doctorAdvice && doctorAdvice.trim()) {
      descLines.push(`前次醫師建議：${doctorAdvice.trim()}`);
    }

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EyePatchPal//ClinicVisit//ZH-TW',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${startVal}`,
      `DTEND;VALUE=DATE:${endVal}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
      'STATUS:CONFIRMED',
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`明天是 ${displayName} 兒童眼科回診日`)}`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ];

    return lines.join('\r\n') + '\r\n';
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    global.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function downloadClinicVisitIcs(params) {
    const icsContent = buildClinicVisitIcs(params);
    const filename = `眼科回診_${toIcsDateValue(params.nextVisitDate)}.ics`;
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  /* ==================== 2. Excel (.xlsx) 與 JSON 匯出 ==================== */

  function getTodayStamp() {
    return EyeCare.DateUtils.getLocalDateString(new Date()).replace(/-/g, '');
  }

  /**
   * 匯出單一 .xlsx（包含「遮眼紀錄」、「看診紀錄」、「系統設定」三張工作表）
   */
  function exportExcelBackup() {
    if (typeof global.XLSX === 'undefined') {
      throw new Error('Excel 匯出套件（SheetJS）尚未載入，請確認網路連線後重試。');
    }

    const XLSX = global.XLSX;
    const settings = EyeCare.Storage.getSettings();
    const patchingLogs = EyeCare.Storage.getAllPatchingLogs(false).sort((a, b) =>
      `${b.date} ${b.start_time}`.localeCompare(`${a.date} ${a.start_time}`)
    );
    const clinicVisits = EyeCare.Storage.getAllClinicVisits(false);

    // 工作表 1：遮眼紀錄
    const logRows = patchingLogs.map((log) => ({
      紀錄ID: log.id,
      日期: log.date,
      遮蓋眼別: log.patched_eye === 'right' ? '遮右眼（訓左眼）' : '遮左眼（訓右眼）',
      開始時間: log.start_time,
      結束時間: log.end_time,
      有效分鐘數: Number(log.duration_min) || 1,
      用眼活動: log.activities || '',
      配合度: log.cooperation || '配合度高',
      眼周皮膚狀態: log.skin_status || '正常',
      備註: log.notes || '',
      最後更新時間: log.updated_at || '',
      已刪除: log.deleted ? '是' : '否',
    }));

    const logHeaders = [
      '紀錄ID',
      '日期',
      '遮蓋眼別',
      '開始時間',
      '結束時間',
      '有效分鐘數',
      '用眼活動',
      '配合度',
      '眼周皮膚狀態',
      '備註',
      '最後更新時間',
      '已刪除',
    ];
    const wsLogs = XLSX.utils.json_to_sheet(logRows, { header: logHeaders });
    wsLogs['!cols'] = [
      { wch: 24 },
      { wch: 12 },
      { wch: 16 },
      { wch: 10 },
      { wch: 10 },
      { wch: 11 },
      { wch: 24 },
      { wch: 14 },
      { wch: 14 },
      { wch: 28 },
      { wch: 24 },
      { wch: 8 },
    ];

    // 工作表 2：看診紀錄
    const visitRows = clinicVisits.map((v) => ({
      紀錄ID: v.id,
      看診日期: v.visit_date,
      就診診所: v.clinic_name || '',
      右眼裸視: v.va_right_uncorrected || '',
      左眼裸視: v.va_left_uncorrected || '',
      右眼戴鏡矯正: v.va_right_corrected || '',
      左眼戴鏡矯正: v.va_left_corrected || '',
      此次為散瞳驗光: v.is_cycloplegic ? '是' : '否',
      右眼近視: v.rx_right_myopia || '',
      右眼遠視: v.rx_right_hyperopia || '',
      右眼散光: v.rx_right_astigmatism || '',
      左眼近視: v.rx_left_myopia || '',
      左眼遠視: v.rx_left_hyperopia || '',
      左眼散光: v.rx_left_astigmatism || '',
      立體感檢查: v.stereopsis || '',
      量測配合度: v.cooperation || '配合良好',
      醫師建議: v.doctor_advice || '',
      下次回診日期: v.next_visit_date || '',
      最後更新時間: v.updated_at || '',
      已刪除: v.deleted ? '是' : '否',
    }));

    const visitHeaders = [
      '紀錄ID',
      '看診日期',
      '就診診所',
      '右眼裸視',
      '左眼裸視',
      '右眼戴鏡矯正',
      '左眼戴鏡矯正',
      '此次為散瞳驗光',
      '右眼近視',
      '右眼遠視',
      '右眼散光',
      '左眼近視',
      '左眼遠視',
      '左眼散光',
      '立體感檢查',
      '量測配合度',
      '醫師建議',
      '下次回診日期',
      '最後更新時間',
      '已刪除',
    ];
    const wsVisits = XLSX.utils.json_to_sheet(visitRows, { header: visitHeaders });
    wsVisits['!cols'] = [
      { wch: 24 },
      { wch: 12 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 14 },
      { wch: 12 },
      { wch: 32 },
      { wch: 13 },
      { wch: 24 },
      { wch: 8 },
    ];

    // 工作表 3：系統設定
    const settingRows = [
      { 設定項目: 'left_target_min', 項目說明: '遮左眼每日目標（分鐘）', 設定值: String(settings.left_target_min) },
      { 設定項目: 'right_target_min', 項目說明: '遮右眼每日目標（分鐘）', 設定值: String(settings.right_target_min) },
      { 設定項目: 'child_name', 項目說明: '寶貝稱呼', 設定值: settings.child_name },
      { 設定項目: 'updated_at', 項目說明: '最後更新時間', 設定值: settings.updated_at || EyeCare.DateUtils.getNowISO() },
    ];
    const wsSettings = XLSX.utils.json_to_sheet(settingRows, {
      header: ['設定項目', '項目說明', '設定值'],
    });
    wsSettings['!cols'] = [{ wch: 20 }, { wch: 24 }, { wch: 26 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsLogs, '遮眼紀錄');
    XLSX.utils.book_append_sheet(wb, wsVisits, '看診紀錄');
    XLSX.utils.book_append_sheet(wb, wsSettings, '系統設定');

    const filename = `視力矯正紀錄_${getTodayStamp()}.xlsx`;
    XLSX.writeFile(wb, filename);
    return filename;
  }

  /**
   * 匯出完整 JSON 備份檔
   */
  function exportJsonBackup() {
    const settings = EyeCare.Storage.getSettings();
    const payload = {
      app: 'EyePatchPal',
      schema_version: 1,
      exported_at: EyeCare.DateUtils.getNowISO(),
      settings: {
        left_target_min: settings.left_target_min,
        right_target_min: settings.right_target_min,
        child_name: settings.child_name,
        updated_at: settings.updated_at,
      },
      patchingLogs: EyeCare.Storage.getAllPatchingLogs(true),
      clinicVisits: EyeCare.Storage.getAllClinicVisits(true),
    };

    const filename = `視力矯正紀錄_${getTodayStamp()}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerBlobDownload(blob, filename);
    return filename;
  }

  /* ==================== 3. Excel (.xlsx) 與 JSON 匯入解析 ==================== */

  function pickCell(row, keys) {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
        return row[k];
      }
    }
    return '';
  }

  function normalizeBool(val) {
    if (val === true || val === 1) return true;
    const s = String(val || '').trim().toLowerCase();
    return s === 'true' || s === '是' || s === '1' || s === 'yes';
  }

  function normalizePatchedEye(val) {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'right' || s.includes('遮右') || s === '右' || s === '右眼') {
      return 'right';
    }
    return 'left';
  }

  function normalizeDateCell(val) {
    if (val === null || val === undefined || val === '') return '';
    if (typeof val === 'number' && global.XLSX && global.XLSX.SSF) {
      const parsed = global.XLSX.SSF.parse_date_code(val);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        const { pad2 } = EyeCare.DateUtils;
        return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
      }
    }
    const str = String(val).trim();
    const match = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (match) {
      const { pad2 } = EyeCare.DateUtils;
      return `${match[1]}-${pad2(Number(match[2]))}-${pad2(Number(match[3]))}`;
    }
    return str;
  }

  function normalizeTimeCell(val) {
    if (val === null || val === undefined || val === '') return '00:00';
    if (typeof val === 'number' && val >= 0 && val < 1) {
      const totalMin = Math.round(val * 24 * 60);
      const h = Math.floor(totalMin / 60) % 24;
      const m = totalMin % 60;
      const { pad2 } = EyeCare.DateUtils;
      return `${pad2(h)}:${pad2(m)}`;
    }
    const str = String(val).trim();
    const match = str.match(/^(\d{1,2}):(\d{1,2})/);
    if (match) {
      const { pad2 } = EyeCare.DateUtils;
      return `${pad2(Number(match[1]))}:${pad2(Number(match[2]))}`;
    }
    return str;
  }

  function normalizePatchingRow(row, index) {
    const dateVal = normalizeDateCell(pickCell(row, ['date', '日期']));
    if (!dateVal) return null;
    const rawId = String(pickCell(row, ['id', '紀錄ID', 'ID']) || '').trim();
    const nowIso = EyeCare.DateUtils.getNowISO();

    return {
      id: rawId || `log_imp_${Date.now()}_${index}`,
      date: dateVal,
      patched_eye: normalizePatchedEye(pickCell(row, ['patched_eye', '遮蓋眼別', '眼別'])),
      start_time: normalizeTimeCell(pickCell(row, ['start_time', '開始時間'])),
      end_time: normalizeTimeCell(pickCell(row, ['end_time', '結束時間'])),
      duration_min: Math.max(
        1,
        Math.round(Number(pickCell(row, ['duration_min', '有效分鐘數', '分鐘數'])) || 1)
      ),
      activities: String(pickCell(row, ['activities', '用眼活動', '活動']) || '').trim(),
      cooperation: String(pickCell(row, ['cooperation', '配合度']) || '配合度高').trim(),
      skin_status: String(pickCell(row, ['skin_status', '眼周皮膚狀態', '皮膚狀態']) || '正常').trim(),
      notes: String(pickCell(row, ['notes', '備註']) || '').trim(),
      updated_at: String(pickCell(row, ['updated_at', '最後更新時間']) || nowIso).trim(),
      deleted: normalizeBool(pickCell(row, ['deleted', '已刪除'])),
    };
  }

  function normalizeClinicRow(row, index) {
    const visitDate = normalizeDateCell(pickCell(row, ['visit_date', '看診日期', '日期']));
    if (!visitDate) return null;
    const rawId = String(pickCell(row, ['id', '紀錄ID', 'ID']) || '').trim();
    const nowIso = EyeCare.DateUtils.getNowISO();

    return {
      id: rawId || `visit_imp_${Date.now()}_${index}`,
      visit_date: visitDate,
      clinic_name: String(pickCell(row, ['clinic_name', '就診診所', '診所']) || '').trim(),
      va_right_uncorrected: String(pickCell(row, ['va_right_uncorrected', '右眼裸視', '右眼裸視視力']) || '').trim(),
      va_left_uncorrected: String(pickCell(row, ['va_left_uncorrected', '左眼裸視', '左眼裸視視力']) || '').trim(),
      va_right_corrected: String(pickCell(row, ['va_right_corrected', '右眼戴鏡矯正', '右眼矯正視力']) || '').trim(),
      va_left_corrected: String(pickCell(row, ['va_left_corrected', '左眼戴鏡矯正', '左眼矯正視力']) || '').trim(),
      is_cycloplegic: normalizeBool(pickCell(row, ['is_cycloplegic', '此次為散瞳驗光', '散瞳驗光'])),
      rx_right_myopia: String(pickCell(row, ['rx_right_myopia', '右眼近視']) || '').trim(),
      rx_right_hyperopia: String(pickCell(row, ['rx_right_hyperopia', '右眼遠視']) || '').trim(),
      rx_right_astigmatism: String(pickCell(row, ['rx_right_astigmatism', '右眼散光', 'rx_right_cyl', '右眼散光度數(CYL)']) || '').trim(),
      rx_left_myopia: String(pickCell(row, ['rx_left_myopia', '左眼近視']) || '').trim(),
      rx_left_hyperopia: String(pickCell(row, ['rx_left_hyperopia', '左眼遠視']) || '').trim(),
      rx_left_astigmatism: String(pickCell(row, ['rx_left_astigmatism', '左眼散光', 'rx_left_cyl', '左眼散光度數(CYL)']) || '').trim(),
      stereopsis: String(pickCell(row, ['stereopsis', '立體感檢查', '立體感']) || '').trim(),
      cooperation: String(pickCell(row, ['cooperation', '量測配合度', '配合度']) || '配合良好').trim(),
      doctor_advice: String(pickCell(row, ['doctor_advice', '醫師建議', '醫師建議與處置']) || '').trim(),
      next_visit_date: normalizeDateCell(pickCell(row, ['next_visit_date', '下次回診日期', '下次回診日'])),
      updated_at: String(pickCell(row, ['updated_at', '最後更新時間']) || nowIso).trim(),
      deleted: normalizeBool(pickCell(row, ['deleted', '已刪除'])),
    };
  }

  function parseSettingsSheetRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const result = {};
    const keyMap = {
      left_target_min: 'left_target_min',
      '遮左眼每日目標（分鐘）': 'left_target_min',
      right_target_min: 'right_target_min',
      '遮右眼每日目標（分鐘）': 'right_target_min',
      child_name: 'child_name',
      寶貝稱呼: 'child_name',
      updated_at: 'updated_at',
      最後更新時間: 'updated_at',
    };

    rows.forEach((row) => {
      const rawKey = String(pickCell(row, ['key', '設定項目', '項目說明']) || '').trim();
      const rawVal = pickCell(row, ['value', '設定值']);
      const mapped = keyMap[rawKey];
      if (!mapped || rawVal === '') return;
      if (mapped === 'left_target_min' || mapped === 'right_target_min') {
        result[mapped] = Math.max(10, Math.round(Number(rawVal) || 120));
      } else {
        result[mapped] = String(rawVal).trim();
      }
    });

    return Object.keys(result).length > 0 ? result : null;
  }

  function findSheetByNames(wb, candidateNames) {
    for (const name of candidateNames) {
      if (wb.Sheets[name]) return wb.Sheets[name];
    }
    const lowerMap = {};
    wb.SheetNames.forEach((n) => {
      lowerMap[n.trim().toLowerCase()] = wb.Sheets[n];
    });
    for (const name of candidateNames) {
      const found = lowerMap[name.toLowerCase()];
      if (found) return found;
    }
    return null;
  }

  /**
   * 解析上傳的 .xlsx 或 .json 備份檔，回傳正規化預覽資料
   */
  async function parseBackupFile(file) {
    if (!file) {
      throw new Error('請選擇要匯入的檔案');
    }

    const fileName = file.name || 'backup';
    const lowerName = fileName.toLowerCase();

    if (lowerName.endsWith('.json')) {
      const text = await file.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        throw new Error('JSON 檔案格式不正確，無法解析');
      }

      const rawLogs = Array.isArray(parsed.patchingLogs)
        ? parsed.patchingLogs
        : Array.isArray(parsed.patching_logs)
          ? parsed.patching_logs
          : [];
      const rawVisits = Array.isArray(parsed.clinicVisits)
        ? parsed.clinicVisits
        : Array.isArray(parsed.clinic_visits)
          ? parsed.clinic_visits
          : [];

      const patchingLogs = rawLogs.map(normalizePatchingRow).filter(Boolean);
      const clinicVisits = rawVisits.map(normalizeClinicRow).filter(Boolean);
      const settings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : null;

      return {
        fileName,
        fileType: 'json',
        settings,
        patchingLogs,
        clinicVisits,
        activeLogsCount: patchingLogs.filter((r) => !r.deleted).length,
        activeVisitsCount: clinicVisits.filter((r) => !r.deleted).length,
        hasSettings: Boolean(settings),
      };
    }

    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      if (typeof global.XLSX === 'undefined') {
        throw new Error('Excel 解析套件（SheetJS）尚未載入，請確認網路連線後重試。');
      }

      const buffer = await file.arrayBuffer();
      const wb = global.XLSX.read(buffer, { type: 'array' });

      const logsSheet = findSheetByNames(wb, ['遮眼紀錄', 'PatchingLogs']);
      const visitsSheet = findSheetByNames(wb, ['看診紀錄', 'ClinicVisits']);
      const settingsSheet = findSheetByNames(wb, ['系統設定', 'Settings']);

      if (!logsSheet && !visitsSheet && !settingsSheet) {
        throw new Error('此 Excel 檔中找不到「遮眼紀錄」、「看診紀錄」或「系統設定」工作表');
      }

      const rawLogs = logsSheet ? global.XLSX.utils.sheet_to_json(logsSheet, { defval: '' }) : [];
      const rawVisits = visitsSheet ? global.XLSX.utils.sheet_to_json(visitsSheet, { defval: '' }) : [];
      const rawSettings = settingsSheet ? global.XLSX.utils.sheet_to_json(settingsSheet, { defval: '' }) : [];

      const patchingLogs = rawLogs.map(normalizePatchingRow).filter(Boolean);
      const clinicVisits = rawVisits.map(normalizeClinicRow).filter(Boolean);
      const settings = parseSettingsSheetRows(rawSettings);

      return {
        fileName,
        fileType: 'xlsx',
        settings,
        patchingLogs,
        clinicVisits,
        activeLogsCount: patchingLogs.filter((r) => !r.deleted).length,
        activeVisitsCount: clinicVisits.filter((r) => !r.deleted).length,
        hasSettings: Boolean(settings),
      };
    }

    throw new Error('僅支援 .xlsx 或 .json 格式的備份檔案');
  }

  EyeCare.Backup = {
    buildClinicVisitIcs,
    downloadClinicVisitIcs,
    exportExcelBackup,
    exportJsonBackup,
    parseBackupFile,
  };
})(window);
