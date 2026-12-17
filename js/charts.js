/**
 * charts.js — 醫師 10 秒簡報統計運算與 Chart.js 雙圖表渲染（Milestone 2）
 * - 圖表 1：視力成長曲線（左右眼戴鏡矯正視力雙折線圖，支援 0 筆／1 筆紀錄防錯）
 * - 圖表 2：每日遮眼達標柱狀圖（近 14 天左右眼累計分鐘數 + 目標基準虛線）
 * - 每次重繪前嚴格 destroy 舊的 Chart 實例，避免畫布閃爍重疊
 */
(function (global) {
  'use strict';

  const EyeCare = (global.EyeCare = global.EyeCare || {});

  let vaChartInstance = null;
  let dailyChartInstance = null;

  /**
   * 解析視力數值（如 "0.6" -> 0.6；無法解析則回傳 null）
   */
  function parseVaNumber(val) {
    if (val === null || val === undefined) return null;
    const cleaned = String(val).trim();
    if (!cleaned) return null;
    const num = Number.parseFloat(cleaned);
    if (!Number.isFinite(num) || num < 0 || num > 3) return null;
    return num;
  }

  /**
   * 依選擇的區間計算本機日期起訖 { startDate, endDate, totalDays, fallbackUsed, label }
   */
  function resolveReportRange(rangeKey) {
    const { getLocalDateString, addDaysLocal, diffDaysLocal } = EyeCare.DateUtils;
    const today = getLocalDateString();

    if (rangeKey === '7d') {
      const startDate = addDaysLocal(today, -6);
      return { rangeKey: '7d', startDate, endDate: today, totalDays: 7, fallbackUsed: false, label: '近 7 天' };
    }
    if (rangeKey === '30d') {
      const startDate = addDaysLocal(today, -29);
      return { rangeKey: '30d', startDate, endDate: today, totalDays: 30, fallbackUsed: false, label: '近 30 天' };
    }
    if (rangeKey === '60d') {
      const startDate = addDaysLocal(today, -59);
      return { rangeKey: '60d', startDate, endDate: today, totalDays: 60, fallbackUsed: false, label: '近 60 天' };
    }

    // 預設：上次看診日 ～ 今天（若無看診紀錄則自動 fallback 為近 60 天）
    const lastVisitDate = EyeCare.Storage.getLatestClinicVisitDate();
    if (lastVisitDate && lastVisitDate <= today) {
      const totalDays = Math.max(1, diffDaysLocal(lastVisitDate, today) + 1);
      return {
        rangeKey: 'since_last_visit',
        startDate: lastVisitDate,
        endDate: today,
        totalDays,
        fallbackUsed: false,
        label: '上次看診至今',
      };
    }

    const startDate = addDaysLocal(today, -59);
    return {
      rangeKey: 'since_last_visit',
      startDate,
      endDate: today,
      totalDays: 60,
      fallbackUsed: true,
      label: '近 60 天（尚無看診紀錄）',
    };
  }

  /**
   * 計算醫師 10 秒簡報 4 項關鍵指標
   */
  function computeDoctorBriefMetrics(rangeKey) {
    const range = resolveReportRange(rangeKey);
    const settings = EyeCare.Storage.getSettings();
    const logs = EyeCare.Storage.getAllPatchingLogs(false).filter(
      (log) => log.date >= range.startDate && log.date <= range.endDate
    );

    const dailyMap = {};
    let totalLeftMin = 0;
    let totalRightMin = 0;
    const activityCounts = {};

    for (const log of logs) {
      if (!dailyMap[log.date]) {
        dailyMap[log.date] = { left: 0, right: 0 };
      }
      const dur = Number(log.duration_min) || 0;
      if (log.patched_eye === 'left') {
        dailyMap[log.date].left += dur;
        totalLeftMin += dur;
      } else if (log.patched_eye === 'right') {
        dailyMap[log.date].right += dur;
        totalRightMin += dur;
      }

      const acts = String(log.activities || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const act of acts) {
        activityCounts[act] = (activityCounts[act] || 0) + 1;
      }
    }

    const allDates = EyeCare.DateUtils.listLocalDateRange(range.startDate, range.endDate);
    let bothTargetDays = 0;
    for (const d of allDates) {
      const entry = dailyMap[d];
      if (
        entry &&
        entry.left >= settings.left_target_min &&
        entry.right >= settings.right_target_min
      ) {
        bothTargetDays += 1;
      }
    }

    const totalDays = Math.max(1, allDates.length);
    const leftAvgMin = Math.round(totalLeftMin / totalDays);
    const rightAvgMin = Math.round(totalRightMin / totalDays);
    const bothTargetRate = Math.round((bothTargetDays / totalDays) * 100);

    const topActivities = Object.entries(activityCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));

    return {
      range,
      settings,
      totalLogs: logs.length,
      leftAvgMin,
      rightAvgMin,
      bothTargetDays,
      totalDays,
      bothTargetRate,
      topActivities,
    };
  }

  /**
   * 銷毀既有 Chart 實例（防止重繪閃爍與記憶體洩漏）
   */
  function destroyVaChart() {
    if (vaChartInstance) {
      vaChartInstance.destroy();
      vaChartInstance = null;
    }
  }

  function destroyDailyChart() {
    if (dailyChartInstance) {
      dailyChartInstance.destroy();
      dailyChartInstance = null;
    }
  }

  /**
   * 繪製圖表 1：視力成長曲線（左右眼戴鏡矯正視力雙折線圖）
   */
  function renderVisualAcuityChart({ canvas, emptyEl, noteEl }) {
    destroyVaChart();

    if (typeof global.Chart === 'undefined') {
      canvas.parentElement.classList.add('hidden');
      noteEl.classList.add('hidden');
      emptyEl.textContent = '圖表元件（Chart.js）未能載入，請確認網路連線後重新整理頁面。';
      emptyEl.classList.remove('hidden');
      return;
    }

    // 依看診日期由舊到新排序
    const visits = EyeCare.Storage.getAllClinicVisits(false)
      .slice()
      .sort((a, b) => {
        if (a.visit_date !== b.visit_date) {
          return (a.visit_date || '').localeCompare(b.visit_date || '');
        }
        return (a.updated_at || '').localeCompare(b.updated_at || '');
      });

    const validPoints = visits
      .map((v) => ({
        date: v.visit_date,
        right: parseVaNumber(v.va_right_corrected),
        left: parseVaNumber(v.va_left_corrected),
      }))
      .filter((p) => p.right !== null || p.left !== null);

    if (validPoints.length === 0) {
      canvas.parentElement.classList.add('hidden');
      noteEl.classList.add('hidden');
      emptyEl.textContent = '尚無戴鏡矯正視力紀錄，請先至「看診紀錄」頁籤新增看診資料。';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    canvas.parentElement.classList.remove('hidden');

    if (validPoints.length === 1) {
      noteEl.textContent = '目前僅有 1 筆矯正視力紀錄；新增第 2 筆回診資料後，將自動連成視力成長曲線。';
      noteEl.classList.remove('hidden');
    } else {
      noteEl.classList.add('hidden');
    }

    const labels = validPoints.map((p) => p.date);
    const rightData = validPoints.map((p) => p.right);
    const leftData = validPoints.map((p) => p.left);

    const ctx = canvas.getContext('2d');
    vaChartInstance = new global.Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: '右眼戴鏡矯正',
            data: rightData,
            borderColor: '#F5A623',
            backgroundColor: 'rgba(245, 166, 35, 0.16)',
            pointBackgroundColor: '#F5A623',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
            pointRadius: validPoints.length === 1 ? 7 : 5,
            pointHoverRadius: 7,
            borderWidth: 3,
            tension: 0.25,
            spanGaps: true,
          },
          {
            label: '左眼戴鏡矯正',
            data: leftData,
            borderColor: '#4A90E2',
            backgroundColor: 'rgba(74, 144, 226, 0.16)',
            pointBackgroundColor: '#4A90E2',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
            pointRadius: validPoints.length === 1 ? 7 : 5,
            pointHoverRadius: 7,
            borderWidth: 3,
            tension: 0.25,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              usePointStyle: true,
              boxWidth: 10,
              color: '#2D2A26',
              font: { size: 12, weight: '600' },
            },
          },
          tooltip: {
            callbacks: {
              label(context) {
                const v = context.parsed.y;
                return v === null || v === undefined
                  ? `${context.dataset.label}：未填寫`
                  : `${context.dataset.label}：${v.toFixed(2).replace(/0$/, '')}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#6E665C', font: { size: 11 } },
          },
          y: {
            beginAtZero: true,
            suggestedMax: 1.2,
            ticks: {
              stepSize: 0.2,
              color: '#6E665C',
              font: { size: 11 },
            },
            grid: {
              color: 'rgba(110, 102, 92, 0.12)',
            },
          },
        },
      },
    });
  }

  /**
   * 計算特定日期區間的遮眼統計（供「遮眼計時」頁籤篩選區間顯示日均時數與達標天數）
   */
  function computePatchingRangeStats(startDate, endDate) {
    const { getLocalDateString, listLocalDateRange } = EyeCare.DateUtils;
    const today = getLocalDateString();
    let start = startDate || today;
    let end = endDate || today;
    if (start > end) {
      const tmp = start;
      start = end;
      end = tmp;
    }

    const settings = EyeCare.Storage.getSettings();
    const logs = EyeCare.Storage.getPatchingLogsByRange(start, end);
    const allDates = listLocalDateRange(start, end);

    const dailyMap = {};
    let totalLeftMin = 0;
    let totalRightMin = 0;
    for (const log of logs) {
      if (!dailyMap[log.date]) {
        dailyMap[log.date] = { left: 0, right: 0 };
      }
      const dur = Number(log.duration_min) || 0;
      if (log.patched_eye === 'left') {
        dailyMap[log.date].left += dur;
        totalLeftMin += dur;
      } else if (log.patched_eye === 'right') {
        dailyMap[log.date].right += dur;
        totalRightMin += dur;
      }
    }

    let bothTargetDays = 0;
    for (const d of allDates) {
      const entry = dailyMap[d];
      if (
        entry &&
        entry.left >= settings.left_target_min &&
        entry.right >= settings.right_target_min
      ) {
        bothTargetDays += 1;
      }
    }

    const totalDays = Math.max(1, allDates.length);
    return {
      startDate: start,
      endDate: end,
      totalDays,
      totalLeftMin,
      totalRightMin,
      leftAvgMin: Math.round(totalLeftMin / totalDays),
      rightAvgMin: Math.round(totalRightMin / totalDays),
      bothTargetDays,
      bothTargetRate: Math.round((bothTargetDays / totalDays) * 100),
      logs,
    };
  }

  /**
   * 繪製每日遮眼達標柱狀圖 + 目標基準虛線（支援任意本機起訖日期區間）
   */
  function renderDailyPatchingChart({ canvas, emptyEl, startDate, endDate }) {
    destroyDailyChart();

    if (typeof global.Chart === 'undefined') {
      canvas.parentElement.classList.add('hidden');
      emptyEl.textContent = '圖表元件（Chart.js）未能載入，請確認網路連線後重新整理頁面。';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    canvas.parentElement.classList.remove('hidden');

    const { getLocalDateString, addDaysLocal, listLocalDateRange } = EyeCare.DateUtils;
    const today = getLocalDateString();
    let rangeStart = startDate || addDaysLocal(today, -6);
    let rangeEnd = endDate || today;
    if (rangeStart > rangeEnd) {
      const tmp = rangeStart;
      rangeStart = rangeEnd;
      rangeEnd = tmp;
    }

    const dates = listLocalDateRange(rangeStart, rangeEnd);
    const settings = EyeCare.Storage.getSettings();
    const logs = EyeCare.Storage.getAllPatchingLogs(false).filter(
      (log) => log.date >= rangeStart && log.date <= rangeEnd
    );

    const map = {};
    for (const d of dates) {
      map[d] = { left: 0, right: 0 };
    }
    for (const log of logs) {
      if (!map[log.date]) continue;
      const dur = Number(log.duration_min) || 0;
      if (log.patched_eye === 'left') {
        map[log.date].left += dur;
      } else if (log.patched_eye === 'right') {
        map[log.date].right += dur;
      }
    }

    const labels = dates.map((d) => {
      const parts = d.split('-');
      return `${Number(parts[1])}/${Number(parts[2])}`;
    });
    const leftSeries = dates.map((d) => map[d].left);
    const rightSeries = dates.map((d) => map[d].right);

    const maxDaily = Math.max(0, ...leftSeries, ...rightSeries);
    const maxTarget = Math.max(settings.left_target_min, settings.right_target_min);
    const suggestedMax = Math.ceil((Math.max(maxDaily, maxTarget) + 20) / 30) * 30;

    const datasets = [
      {
        type: 'bar',
        label: '遮住左眼（訓右眼）',
        data: leftSeries,
        backgroundColor: 'rgba(74, 144, 226, 0.85)',
        borderRadius: 6,
        maxBarThickness: 18,
        order: 2,
      },
      {
        type: 'bar',
        label: '遮住右眼（訓左眼）',
        data: rightSeries,
        backgroundColor: 'rgba(245, 166, 35, 0.88)',
        borderRadius: 6,
        maxBarThickness: 18,
        order: 2,
      },
    ];

    if (settings.left_target_min === settings.right_target_min) {
      datasets.push({
        type: 'line',
        label: `每日目標 (${settings.left_target_min} 分)`,
        data: dates.map(() => settings.left_target_min),
        borderColor: '#4CAF50',
        borderWidth: 2,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 1,
      });
    } else {
      datasets.push(
        {
          type: 'line',
          label: `遮左眼目標 (${settings.left_target_min} 分)`,
          data: dates.map(() => settings.left_target_min),
          borderColor: '#2F6DB8',
          borderWidth: 2,
          borderDash: [6, 4],
          pointRadius: 0,
          pointHoverRadius: 0,
          fill: false,
          order: 1,
        },
        {
          type: 'line',
          label: `遮右眼目標 (${settings.right_target_min} 分)`,
          data: dates.map(() => settings.right_target_min),
          borderColor: '#C97E0B',
          borderWidth: 2,
          borderDash: [4, 4],
          pointRadius: 0,
          pointHoverRadius: 0,
          fill: false,
          order: 1,
        }
      );
    }

    const ctx = canvas.getContext('2d');
    dailyChartInstance = new global.Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              usePointStyle: true,
              boxWidth: 10,
              color: '#2D2A26',
              font: { size: 12, weight: '600' },
            },
          },
          tooltip: {
            callbacks: {
              label(context) {
                return `${context.dataset.label}：${context.parsed.y} 分鐘`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#6E665C',
              font: { size: 11 },
              autoSkip: true,
              maxTicksLimit: 10,
            },
          },
          y: {
            beginAtZero: true,
            suggestedMax,
            ticks: {
              color: '#6E665C',
              font: { size: 11 },
              callback(value) {
                return `${value}分`;
              },
            },
            grid: {
              color: 'rgba(110, 102, 92, 0.12)',
            },
          },
        },
      },
    });
  }

  EyeCare.Charts = {
    computeDoctorBriefMetrics,
    computePatchingRangeStats,
    renderVisualAcuityChart,
    renderDailyPatchingChart,
    destroyVaChart,
    destroyDailyChart,
  };
})(window);
