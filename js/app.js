/**
 * app.js — 亮眼小隊 UI 渲染、事件綁定、頁籤切換與幼兒獎勵互動（Milestone 1）
 */
(function (global) {
  'use strict';

  const EyeCare = (global.EyeCare = global.EyeCare || {});

  const EYE_LABELS = {
    left: { short: '遮住左眼', full: '遮住左眼（訓練右眼）' },
    right: { short: '遮住右眼', full: '遮住右眼（訓練左眼）' },
  };

  // DOM 參照集中管理
  const dom = {};
  let currentActiveTab = 'timer';
  let currentReportRange = 'since_last_visit';
  let currentLogFilter = 'today';
  let lastAutoSyncAttemptAt = 0;
  let pendingImportPayload = null;
  let currentSummaryCardResult = null;

  function cacheDom() {
    dom.headerChildSubtitle = document.getElementById('headerChildSubtitle');
    dom.syncStatusPill = document.getElementById('syncStatusPill');
    dom.syncStatusText = document.getElementById('syncStatusText');
    dom.openSettingsBtn = document.getElementById('openSettingsBtn');

    // Progress & Stars
    dom.todayDateLabel = document.getElementById('todayDateLabel');
    dom.weeklyStarCount = document.getElementById('weeklyStarCount');
    dom.leftProgressText = document.getElementById('leftProgressText');
    dom.rightProgressText = document.getElementById('rightProgressText');
    dom.leftBatteryBar = document.getElementById('leftBatteryBar');
    dom.rightBatteryBar = document.getElementById('rightBatteryBar');
    dom.leftBatteryFill = document.getElementById('leftBatteryFill');
    dom.rightBatteryFill = document.getElementById('rightBatteryFill');
    dom.allDoneBanner = document.getElementById('allDoneBanner');

    // Eye selector
    dom.eyeSelectorSection = document.getElementById('eyeSelectorSection');
    dom.startLeftEyeBtn = document.getElementById('startLeftEyeBtn');
    dom.startRightEyeBtn = document.getElementById('startRightEyeBtn');
    dom.recommendLeftBadge = document.getElementById('recommendLeftBadge');
    dom.recommendRightBadge = document.getElementById('recommendRightBadge');

    // Active timer
    dom.activeTimerSection = document.getElementById('activeTimerSection');
    dom.activeEyeBadge = document.getElementById('activeEyeBadge');
    dom.timerStateBadge = document.getElementById('timerStateBadge');
    dom.timerClockDisplay = document.getElementById('timerClockDisplay');
    dom.timerStartMeta = document.getElementById('timerStartMeta');
    dom.timerPausedMeta = document.getElementById('timerPausedMeta');
    dom.timerDeviceMeta = document.getElementById('timerDeviceMeta');
    dom.pauseResumeBtn = document.getElementById('pauseResumeBtn');
    dom.finishTimerBtn = document.getElementById('finishTimerBtn');
    dom.discardTimerBtn = document.getElementById('discardTimerBtn');
    dom.discardConfirmBox = document.getElementById('discardConfirmBox');
    dom.confirmDiscardBtn = document.getElementById('confirmDiscardBtn');
    dom.cancelDiscardBtn = document.getElementById('cancelDiscardBtn');

    // Filtered patching stats, daily chart & historical logs (Timer Tab)
    dom.timerStatsRangeDesc = document.getElementById('timerStatsRangeDesc');
    dom.logFilterPills = Array.from(document.querySelectorAll('#logFilterPills .range-pill'));
    dom.logCustomRangeRow = document.getElementById('logCustomRangeRow');
    dom.logFilterStartInput = document.getElementById('logFilterStartInput');
    dom.logFilterEndInput = document.getElementById('logFilterEndInput');
    dom.timerLeftAvgLabel = document.getElementById('timerLeftAvgLabel');
    dom.timerLeftAvg = document.getElementById('timerLeftAvg');
    dom.timerLeftAvgHours = document.getElementById('timerLeftAvgHours');
    dom.timerRightAvgLabel = document.getElementById('timerRightAvgLabel');
    dom.timerRightAvg = document.getElementById('timerRightAvg');
    dom.timerRightAvgHours = document.getElementById('timerRightAvgHours');
    dom.dailyChartHint = document.getElementById('dailyChartHint');
    dom.dailyChartCanvas = document.getElementById('dailyChartCanvas');
    dom.dailyChartEmpty = document.getElementById('dailyChartEmpty');
    dom.todayLogsList = document.getElementById('todayLogsList');
    dom.todayLogsCountLabel = document.getElementById('todayLogsCountLabel');
    dom.openManualLogBtn = document.getElementById('openManualLogBtn');

    // Bottom nav & tabs
    dom.navItems = Array.from(document.querySelectorAll('.nav-item'));
    dom.tabPanels = {
      timer: document.getElementById('tab-timer'),
      clinic: document.getElementById('tab-clinic'),
      report: document.getElementById('tab-report'),
    };

    // Log Modal
    dom.logModalBackdrop = document.getElementById('logModalBackdrop');
    dom.logModalTitle = document.getElementById('logModalTitle');
    dom.closeLogModalBtn = document.getElementById('closeLogModalBtn');
    dom.cancelLogModalBtn = document.getElementById('cancelLogModalBtn');
    dom.patchingLogForm = document.getElementById('patchingLogForm');
    dom.logIdInput = document.getElementById('logIdInput');
    dom.logModeInput = document.getElementById('logModeInput');
    dom.logDateInput = document.getElementById('logDateInput');
    dom.logStartTimeInput = document.getElementById('logStartTimeInput');
    dom.logEndTimeInput = document.getElementById('logEndTimeInput');
    dom.logDurationInput = document.getElementById('logDurationInput');
    dom.durationMinusBtn = document.getElementById('durationMinusBtn');
    dom.durationPlusBtn = document.getElementById('durationPlusBtn');
    dom.activityChips = Array.from(document.querySelectorAll('#activityChipsContainer .chip-btn'));
    dom.logNotesInput = document.getElementById('logNotesInput');
    dom.editDeleteZone = document.getElementById('editDeleteZone');
    dom.requestDeleteLogBtn = document.getElementById('requestDeleteLogBtn');
    dom.deleteLogConfirmBox = document.getElementById('deleteLogConfirmBox');
    dom.confirmDeleteLogBtn = document.getElementById('confirmDeleteLogBtn');
    dom.cancelDeleteLogBtn = document.getElementById('cancelDeleteLogBtn');
    dom.saveLogSubmitBtn = document.getElementById('saveLogSubmitBtn');

    // Settings Modal
    dom.settingsModalBackdrop = document.getElementById('settingsModalBackdrop');
    dom.closeSettingsModalBtn = document.getElementById('closeSettingsModalBtn');
    dom.cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
    dom.settingsForm = document.getElementById('settingsForm');
    dom.settingChildName = document.getElementById('settingChildName');
    dom.settingDeviceLabel = document.getElementById('settingDeviceLabel');
    dom.settingLeftTarget = document.getElementById('settingLeftTarget');
    dom.settingRightTarget = document.getElementById('settingRightTarget');
    dom.settingGasUrl = document.getElementById('settingGasUrl');
    dom.settingFamilyPin = document.getElementById('settingFamilyPin');
    dom.togglePinVisibilityBtn = document.getElementById('togglePinVisibilityBtn');
    dom.lastSyncTimeText = document.getElementById('lastSyncTimeText');
    dom.testAndSyncBtn = document.getElementById('testAndSyncBtn');
    dom.syncTestFeedback = document.getElementById('syncTestFeedback');

    // Celebration Overlay
    dom.celebrationOverlay = document.getElementById('celebrationOverlay');
    dom.celebrationMessage = document.getElementById('celebrationMessage');
    dom.celebrationStarsSummary = document.getElementById('celebrationStarsSummary');
    dom.closeCelebrationBtn = document.getElementById('closeCelebrationBtn');

    // Clinic Visits Tab (Milestone 2)
    dom.nextVisitEmpty = document.getElementById('nextVisitEmpty');
    dom.nextVisitActive = document.getElementById('nextVisitActive');
    dom.nextVisitCountdownText = document.getElementById('nextVisitCountdownText');
    dom.nextVisitDateText = document.getElementById('nextVisitDateText');
    dom.nextVisitAdvicePreview = document.getElementById('nextVisitAdvicePreview');
    dom.exportIcsBtn = document.getElementById('exportIcsBtn');
    dom.openAddClinicBtn = document.getElementById('openAddClinicBtn');
    dom.clinicVisitsCountLabel = document.getElementById('clinicVisitsCountLabel');
    dom.clinicVisitsList = document.getElementById('clinicVisitsList');

    // Clinic Visit Modal
    dom.clinicModalBackdrop = document.getElementById('clinicModalBackdrop');
    dom.clinicModalTitle = document.getElementById('clinicModalTitle');
    dom.closeClinicModalBtn = document.getElementById('closeClinicModalBtn');
    dom.cancelClinicModalBtn = document.getElementById('cancelClinicModalBtn');
    dom.clinicVisitForm = document.getElementById('clinicVisitForm');
    dom.clinicIdInput = document.getElementById('clinicIdInput');
    dom.clinicVisitDateInput = document.getElementById('clinicVisitDateInput');
    dom.clinicNextVisitDateInput = document.getElementById('clinicNextVisitDateInput');
    dom.clinicNameInput = document.getElementById('clinicNameInput');
    dom.clinicVaRightCorrInput = document.getElementById('clinicVaRightCorrInput');
    dom.clinicVaLeftCorrInput = document.getElementById('clinicVaLeftCorrInput');
    dom.clinicVaRightUncorrInput = document.getElementById('clinicVaRightUncorrInput');
    dom.clinicVaLeftUncorrInput = document.getElementById('clinicVaLeftUncorrInput');
    dom.clinicDoctorAdviceInput = document.getElementById('clinicDoctorAdviceInput');
    dom.toggleClinicAdvancedBtn = document.getElementById('toggleClinicAdvancedBtn');
    dom.clinicAdvancedSection = document.getElementById('clinicAdvancedSection');
    dom.clinicAdvancedBadge = document.getElementById('clinicAdvancedBadge');
    dom.clinicIsCycloplegicInput = document.getElementById('clinicIsCycloplegicInput');
    dom.clinicRxRightMyopia = document.getElementById('clinicRxRightMyopia');
    dom.clinicRxRightHyperopia = document.getElementById('clinicRxRightHyperopia');
    dom.clinicRxRightAstigmatism = document.getElementById('clinicRxRightAstigmatism');
    dom.clinicRxLeftMyopia = document.getElementById('clinicRxLeftMyopia');
    dom.clinicRxLeftHyperopia = document.getElementById('clinicRxLeftHyperopia');
    dom.clinicRxLeftAstigmatism = document.getElementById('clinicRxLeftAstigmatism');
    dom.clinicStereopsisInput = document.getElementById('clinicStereopsisInput');
    dom.clinicEditDeleteZone = document.getElementById('clinicEditDeleteZone');
    dom.requestDeleteClinicBtn = document.getElementById('requestDeleteClinicBtn');
    dom.deleteClinicConfirmBox = document.getElementById('deleteClinicConfirmBox');
    dom.confirmDeleteClinicBtn = document.getElementById('confirmDeleteClinicBtn');
    dom.cancelDeleteClinicBtn = document.getElementById('cancelDeleteClinicBtn');
    dom.saveClinicSubmitBtn = document.getElementById('saveClinicSubmitBtn');

    // Report Tab (Milestone 2)
    dom.reportRangeDesc = document.getElementById('reportRangeDesc');
    dom.reportRangePills = Array.from(document.querySelectorAll('#reportRangePills .range-pill'));
    dom.metricLeftAvg = document.getElementById('metricLeftAvg');
    dom.metricLeftAvgHours = document.getElementById('metricLeftAvgHours');
    dom.metricRightAvg = document.getElementById('metricRightAvg');
    dom.metricRightAvgHours = document.getElementById('metricRightAvgHours');
    dom.metricBothRate = document.getElementById('metricBothRate');
    dom.metricBothDays = document.getElementById('metricBothDays');
    dom.metricTopActivities = document.getElementById('metricTopActivities');
    dom.vaChartCanvas = document.getElementById('vaChartCanvas');
    dom.vaChartEmpty = document.getElementById('vaChartEmpty');
    dom.vaChartNote = document.getElementById('vaChartNote');
    dom.exportSummaryCardBtn = document.getElementById('exportSummaryCardBtn');
    dom.summaryCardModalBackdrop = document.getElementById('summaryCardModalBackdrop');
    dom.closeSummaryCardModalBtn = document.getElementById('closeSummaryCardModalBtn');
    dom.summaryCardPreviewImg = document.getElementById('summaryCardPreviewImg');
    dom.downloadSummaryCardBtn = document.getElementById('downloadSummaryCardBtn');
    dom.shareSummaryCardBtn = document.getElementById('shareSummaryCardBtn');

    // Backup & Restore (Milestone 4)
    dom.exportExcelBtn = document.getElementById('exportExcelBtn');
    dom.exportJsonBtn = document.getElementById('exportJsonBtn');
    dom.triggerImportFileBtn = document.getElementById('triggerImportFileBtn');
    dom.importBackupFileInput = document.getElementById('importBackupFileInput');
    dom.importPreviewModalBackdrop = document.getElementById('importPreviewModalBackdrop');
    dom.closeImportModalBtn = document.getElementById('closeImportModalBtn');
    dom.cancelImportModalBtn = document.getElementById('cancelImportModalBtn');
    dom.importFileNameText = document.getElementById('importFileNameText');
    dom.importLogsCountText = document.getElementById('importLogsCountText');
    dom.importVisitsCountText = document.getElementById('importVisitsCountText');
    dom.importSettingsNote = document.getElementById('importSettingsNote');
    dom.confirmImportMergeBtn = document.getElementById('confirmImportMergeBtn');
    dom.requestImportOverwriteBtn = document.getElementById('requestImportOverwriteBtn');
    dom.importOverwriteConfirmBox = document.getElementById('importOverwriteConfirmBox');
    dom.confirmImportOverwriteBtn = document.getElementById('confirmImportOverwriteBtn');
    dom.cancelImportOverwriteBtn = document.getElementById('cancelImportOverwriteBtn');

    // Toast
    dom.toastContainer = document.getElementById('toastContainer');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * 非侵入式 Toast 通知（取代原生 alert）
   */
  function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = `toast${type ? ` toast-${type}` : ''}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    global.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      global.setTimeout(() => {
        toast.remove();
      }, 260);
    }, 2800);
  }

  /**
   * 計算智慧推薦眼別（SPEC 4.1.1）
   * 雙眼皆達標時回傳 null；否則推薦尚未達標且累計時數較少的一眼
   */
  function getRecommendedEye(leftMin, rightMin, leftTarget, rightTarget) {
    const leftDone = leftMin >= leftTarget;
    const rightDone = rightMin >= rightTarget;
    if (leftDone && rightDone) return null;
    if (leftDone && !rightDone) return 'right';
    if (!leftDone && rightDone) return 'left';
    return leftMin <= rightMin ? 'left' : 'right';
  }

  /**
   * 渲染首頁總覽（標題、電量條、本週星星、智慧推薦徽章、今日紀錄）
   */
  function renderDashboard() {
    const settings = EyeCare.Storage.getSettings();
    const summary = EyeCare.Storage.getTodaySummary();
    const weeklyStars = EyeCare.Storage.getWeeklyStarCount();

    // 頂部寶貝稱呼與日期
    dom.headerChildSubtitle.textContent = `${settings.child_name}的每日護眼任務`;
    dom.todayDateLabel.textContent = EyeCare.DateUtils.formatFriendlyDate(new Date());
    dom.weeklyStarCount.textContent = String(weeklyStars);

    // 左眼電量條
    const leftPct = Math.min(100, Math.round((summary.leftMin / settings.left_target_min) * 100));
    const leftDone = summary.leftMin >= settings.left_target_min;
    dom.leftProgressText.textContent = `${summary.leftMin} / ${settings.left_target_min} 分鐘${leftDone ? ' ✓ 達標' : ''}`;
    dom.leftBatteryBar.setAttribute('aria-valuemax', String(settings.left_target_min));
    dom.leftBatteryBar.setAttribute('aria-valuenow', String(summary.leftMin));
    dom.leftBatteryFill.style.width = `${leftPct}%`;
    dom.leftBatteryFill.classList.toggle('is-done', leftDone);

    // 右眼電量條
    const rightPct = Math.min(100, Math.round((summary.rightMin / settings.right_target_min) * 100));
    const rightDone = summary.rightMin >= settings.right_target_min;
    dom.rightProgressText.textContent = `${summary.rightMin} / ${settings.right_target_min} 分鐘${rightDone ? ' ✓ 達標' : ''}`;
    dom.rightBatteryBar.setAttribute('aria-valuemax', String(settings.right_target_min));
    dom.rightBatteryBar.setAttribute('aria-valuenow', String(summary.rightMin));
    dom.rightBatteryFill.style.width = `${rightPct}%`;
    dom.rightBatteryFill.classList.toggle('is-done', rightDone);

    // 雙眼達標提示
    dom.allDoneBanner.classList.toggle('hidden', !(leftDone && rightDone));

    // 智慧推薦徽章與外框高亮
    const recommended = getRecommendedEye(
      summary.leftMin,
      summary.rightMin,
      settings.left_target_min,
      settings.right_target_min
    );

    const recLeft = recommended === 'left';
    const recRight = recommended === 'right';
    dom.startLeftEyeBtn.classList.toggle('is-recommended', recLeft);
    dom.recommendLeftBadge.classList.toggle('hidden', !recLeft);
    dom.startRightEyeBtn.classList.toggle('is-recommended', recRight);
    dom.recommendRightBadge.classList.toggle('hidden', !recRight);

    // 渲染篩選後的歷次統計、柱狀圖與紀錄列表
    renderFilteredLogsAndChart();
  }

  /**
   * 依目前選擇的日期篩選條件，計算起訖日期與圖表顯示範圍
   */
  function resolveLogFilterRange() {
    const { getLocalDateString, addDaysLocal } = EyeCare.DateUtils;
    const today = getLocalDateString();

    if (currentLogFilter === '7d') {
      const start = addDaysLocal(today, -6);
      return { filterStart: start, filterEnd: today, chartStart: start, chartEnd: today, isToday: false };
    }
    if (currentLogFilter === '30d') {
      const start = addDaysLocal(today, -29);
      return { filterStart: start, filterEnd: today, chartStart: start, chartEnd: today, isToday: false };
    }
    if (currentLogFilter === 'custom') {
      let start = dom.logFilterStartInput.value || addDaysLocal(today, -6);
      let end = dom.logFilterEndInput.value || today;
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }
      return { filterStart: start, filterEnd: end, chartStart: start, chartEnd: end, isToday: false };
    }

    // 預設：當日（圖表顯示近 7 日趨勢，避免只有單根長條）
    return {
      filterStart: today,
      filterEnd: today,
      chartStart: addDaysLocal(today, -6),
      chartEnd: today,
      isToday: true,
    };
  }

  /**
   * 渲染「遮眼計時」頁籤的日期篩選統計、每日遮眼柱狀圖與歷次紀錄明細
   */
  function renderFilteredLogsAndChart() {
    dom.logFilterPills.forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.filter === currentLogFilter);
    });
    dom.logCustomRangeRow.classList.toggle('hidden', currentLogFilter !== 'custom');

    const range = resolveLogFilterRange();
    const stats = EyeCare.Charts.computePatchingRangeStats(range.filterStart, range.filterEnd);

    if (range.isToday) {
      dom.timerStatsRangeDesc.textContent = `篩選區間：當日（${range.filterStart}）`;
      dom.timerLeftAvgLabel.textContent = '遮左眼當日累計（訓右眼）';
      dom.timerRightAvgLabel.textContent = '遮右眼當日累計（訓左眼）';
      dom.timerLeftAvg.textContent = `${stats.totalLeftMin} 分`;
      dom.timerLeftAvgHours.textContent = `${(stats.totalLeftMin / 60).toFixed(1)} 小時`;
      dom.timerRightAvg.textContent = `${stats.totalRightMin} 分`;
      dom.timerRightAvgHours.textContent = `${(stats.totalRightMin / 60).toFixed(1)} 小時`;
      dom.dailyChartHint.textContent = `目前篩選「當日」，圖表顯示近 7 日趨勢（${range.chartStart} ～ ${range.chartEnd}）；虛線為每日目標`;
    } else {
      dom.timerStatsRangeDesc.textContent = `篩選區間：${stats.startDate} ～ ${stats.endDate}（共 ${stats.totalDays} 天）`;
      dom.timerLeftAvgLabel.textContent = '遮左眼日均（訓右眼）';
      dom.timerRightAvgLabel.textContent = '遮右眼日均（訓左眼）';
      dom.timerLeftAvg.textContent = `${stats.leftAvgMin} 分`;
      dom.timerLeftAvgHours.textContent = `${(stats.leftAvgMin / 60).toFixed(1)} 小時／天`;
      dom.timerRightAvg.textContent = `${stats.rightAvgMin} 分`;
      dom.timerRightAvgHours.textContent = `${(stats.rightAvgMin / 60).toFixed(1)} 小時／天`;
      dom.dailyChartHint.textContent = `顯示 ${range.chartStart} ～ ${range.chartEnd} 每日累計；虛線為每日目標分鐘數`;
    }

    if (currentActiveTab === 'timer') {
      EyeCare.Charts.renderDailyPatchingChart({
        canvas: dom.dailyChartCanvas,
        emptyEl: dom.dailyChartEmpty,
        startDate: range.chartStart,
        endDate: range.chartEnd,
      });
    }

    renderPatchingLogsList(stats.logs, range);
  }

  /**
   * 渲染篩選後的遮眼紀錄卡片列表（支援歷次所有紀錄點擊編輯／軟刪除）
   */
  function renderPatchingLogsList(logs, range) {
    if (!logs || logs.length === 0) {
      dom.todayLogsCountLabel.textContent = '此區間尚無遮眼紀錄';
      dom.todayLogsList.innerHTML = `
        <div class="logs-empty">
          ${range && range.isToday ? '今天還沒有完成遮眼紀錄喔！' : '所選日期區間內尚無遮眼紀錄。'}<br />
          點擊上方眼鏡按鈕開始計時，或按「＋ 手動補登紀錄」。
        </div>
      `;
      return;
    }

    dom.todayLogsCountLabel.textContent = `共 ${logs.length} 筆紀錄（點擊任一筆可修改或刪除）`;
    dom.todayLogsList.innerHTML = logs
      .map((log) => {
        const isLeft = log.patched_eye === 'left';
        const eyeLabel = isLeft ? EYE_LABELS.left.full : EYE_LABELS.right.full;
        const activities = (log.activities || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        const tags = [];
        for (const act of activities) {
          tags.push(`<span class="mini-tag">${escapeHtml(act)}</span>`);
        }

        if (log.cooperation && log.cooperation !== '配合度高') {
          const cls = log.cooperation === '抗拒哭鬧' ? 'alert-tag' : 'warn-tag';
          tags.push(`<span class="mini-tag ${cls}">${escapeHtml(log.cooperation)}</span>`);
        } else if (log.cooperation) {
          tags.push(`<span class="mini-tag">😊 ${escapeHtml(log.cooperation)}</span>`);
        }

        if (log.skin_status && log.skin_status !== '正常') {
          const cls = log.skin_status === '明顯過敏' ? 'alert-tag' : 'warn-tag';
          tags.push(`<span class="mini-tag ${cls}">皮膚：${escapeHtml(log.skin_status)}</span>`);
        }

        const notesHtml = log.notes
          ? `<p class="log-notes">📝 ${escapeHtml(log.notes)}</p>`
          : '';

        return `
          <button type="button" class="log-item ${isLeft ? 'log-left' : 'log-right'}" data-log-id="${escapeHtml(log.id)}">
            <div class="log-item-top">
              <span class="log-eye-tag">${escapeHtml(eyeLabel)}</span>
              <span class="log-duration">${Number(log.duration_min) || 0} 分鐘</span>
            </div>
            <div class="log-time-row">📅 ${escapeHtml(log.date)}　🕒 ${escapeHtml(log.start_time)} – ${escapeHtml(log.end_time)}</div>
            <div class="log-tags-row">${tags.join('')}</div>
            ${notesHtml}
          </button>
        `;
      })
      .join('');
  }

  /**
   * 更新計時器畫面顯示（每秒刷新）
   */
  function renderTimerTick(session, elapsedMs) {
    if (!session || session.status === 'idle') return;
    dom.timerClockDisplay.textContent = EyeCare.Timer.formatDurationHMS(elapsedMs);

    const totalPausedMs = EyeCare.Timer.getTotalPausedMs(session);
    if (totalPausedMs >= 1000) {
      dom.timerPausedMeta.textContent = `已暫停累計：${EyeCare.Timer.formatPausedText(totalPausedMs)}`;
      dom.timerPausedMeta.classList.remove('hidden');
    } else {
      dom.timerPausedMeta.classList.add('hidden');
    }
  }

  /**
   * 切換選眼區塊 vs 進行中計時區塊
   */
  function renderTimerState(session, elapsedMs) {
    const isActive = session && (session.status === 'running' || session.status === 'paused');

    dom.eyeSelectorSection.classList.toggle('hidden', isActive);
    dom.activeTimerSection.classList.toggle('hidden', !isActive);

    if (!isActive) {
      dom.discardConfirmBox.classList.add('hidden');
      dom.discardTimerBtn.classList.remove('hidden');
      return;
    }

    const isLeft = session.patched_eye === 'left';
    const isPaused = session.status === 'paused';

    dom.activeTimerSection.classList.toggle('theme-left', isLeft);
    dom.activeTimerSection.classList.toggle('theme-right', !isLeft);
    dom.activeEyeBadge.textContent = isLeft ? EYE_LABELS.left.full : EYE_LABELS.right.full;

    dom.timerStateBadge.classList.toggle('is-paused', isPaused);
    dom.timerStateBadge.innerHTML = isPaused
      ? '<span class="pulse-dot"></span>已暫停（午睡／休息中）'
      : '<span class="pulse-dot"></span>計時中';

    dom.pauseResumeBtn.textContent = isPaused ? '▶ 繼續計時' : '⏸ 暫停計時';

    const startTimeText = session.start_timestamp
      ? EyeCare.DateUtils.getLocalTimeString(new Date(session.start_timestamp))
      : '--:--';
    dom.timerStartMeta.textContent = `開始時間：${startTimeText}`;

    if (session.updated_by) {
      dom.timerDeviceMeta.textContent = `📱 操作裝置：${session.updated_by}`;
      dom.timerDeviceMeta.classList.remove('hidden');
    } else {
      dom.timerDeviceMeta.classList.add('hidden');
    }

    renderTimerTick(session, elapsedMs);
  }

  /**
   * 更新頁首同步狀態燈號（單機模式／同步中／已同步／同步失敗）
   */
  function renderSyncStatus(status, detail) {
    dom.syncStatusPill.classList.remove(
      'status-offline',
      'status-syncing',
      'status-synced',
      'status-error'
    );

    if (status === 'syncing') {
      dom.syncStatusPill.classList.add('status-syncing');
      dom.syncStatusText.textContent = '同步中...';
      dom.syncStatusPill.title = '正在與 Google 試算表同步';
    } else if (status === 'synced') {
      dom.syncStatusPill.classList.add('status-synced');
      dom.syncStatusText.textContent = '已同步';
      dom.syncStatusPill.title = '已與雲端同步，點擊可立即重新同步';
    } else if (status === 'error') {
      dom.syncStatusPill.classList.add('status-error');
      dom.syncStatusText.textContent = '同步失敗';
      dom.syncStatusPill.title = detail || '同步失敗，點擊重試或檢查設定';
    } else {
      dom.syncStatusPill.classList.add('status-offline');
      dom.syncStatusText.textContent = '單機模式';
      dom.syncStatusPill.title = '目前為單機模式，點擊前往設定雲端同步';
    }
  }

  /**
   * 重新整理所有畫面（於雲端同步合併完成後呼叫）
   */
  function refreshAllViews() {
    renderDashboard();
    renderClinicTab();
    if (currentActiveTab === 'report') {
      renderReportTab();
    }
    EyeCare.Timer.refreshFromStorage();
  }

  /**
   * 執行背景或手動雲端同步（離線優先，永不阻斷本機操作）
   */
  async function runCloudSync({ showSuccessToast, silentError } = {}) {
    if (!EyeCare.Storage.isCloudConfigured()) {
      renderSyncStatus('offline');
      return { ok: false, error: 'NOT_CONFIGURED' };
    }

    const res = await EyeCare.Storage.syncWithCloud();
    if (res.ok) {
      refreshAllViews();
      if (showSuccessToast) {
        showToast('雲端同步完成！', 'success');
      }
    } else if (!silentError && res.error !== 'BUSY' && res.error !== 'NOT_CONFIGURED') {
      showToast(res.message || '雲端同步失敗，已先保留於本機', 'error');
    }
    return res;
  }

  /**
   * 格式化最後同步時間為本機顯示文字
   */
  function formatLastSyncLabel(isoStr) {
    if (!isoStr) return '尚未同步';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '尚未同步';
    const { getLocalDateString, getLocalTimeString } = EyeCare.DateUtils;
    return `上次同步：${getLocalDateString(d)} ${getLocalTimeString(d)}`;
  }

  function showSyncTestFeedback(message, kind) {
    dom.syncTestFeedback.textContent = message;
    dom.syncTestFeedback.classList.remove('hidden', 'is-success', 'is-error', 'is-info');
    dom.syncTestFeedback.classList.add(`is-${kind || 'info'}`);
  }

  /**
   * 切換底部三頁籤
   */
  function switchTab(tabKey) {
    currentActiveTab = tabKey;
    dom.navItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabKey);
    });
    Object.keys(dom.tabPanels).forEach((key) => {
      dom.tabPanels[key].classList.toggle('active', key === tabKey);
    });

    if (tabKey === 'timer') {
      renderDashboard();
    } else if (tabKey === 'clinic') {
      renderClinicTab();
    } else if (tabKey === 'report') {
      renderReportTab();
    }
  }

  /**
   * 渲染「看診紀錄」頁籤（下次回診倒數卡片 + 歷次看診時間軸）
   */
  function renderClinicTab() {
    const visits = EyeCare.Storage.getAllClinicVisits(false);
    const nextRecord = EyeCare.Storage.getLatestNextVisitRecord();
    const { getLocalDateString, diffDaysLocal, parseLocalDate, formatFriendlyDate } = EyeCare.DateUtils;
    const today = getLocalDateString();

    // 1. 下次回診倒數卡片
    if (!nextRecord) {
      dom.nextVisitEmpty.classList.remove('hidden');
      dom.nextVisitActive.classList.add('hidden');
    } else {
      dom.nextVisitEmpty.classList.add('hidden');
      dom.nextVisitActive.classList.remove('hidden');

      const diff = diffDaysLocal(today, nextRecord.next_visit_date);
      dom.nextVisitCountdownText.classList.remove('is-today', 'is-overdue');
      if (diff === 0) {
        dom.nextVisitCountdownText.textContent = '今天就是回診日！';
        dom.nextVisitCountdownText.classList.add('is-today');
      } else if (diff > 0) {
        dom.nextVisitCountdownText.textContent = `還有 ${diff} 天`;
      } else {
        dom.nextVisitCountdownText.textContent = `已過回診日 ${Math.abs(diff)} 天`;
        dom.nextVisitCountdownText.classList.add('is-overdue');
      }

      const nextDateObj = parseLocalDate(nextRecord.next_visit_date);
      dom.nextVisitDateText.textContent = nextDateObj
        ? formatFriendlyDate(nextDateObj)
        : nextRecord.next_visit_date;

      if (nextRecord.doctor_advice) {
        dom.nextVisitAdvicePreview.textContent = `📝 前次醫囑：${nextRecord.doctor_advice}`;
        dom.nextVisitAdvicePreview.classList.remove('hidden');
      } else {
        dom.nextVisitAdvicePreview.classList.add('hidden');
      }
    }

    // 2. 歷次看診時間軸列表
    if (visits.length === 0) {
      dom.clinicVisitsCountLabel.textContent = '尚無眼科看診紀錄';
      dom.clinicVisitsList.innerHTML = `
        <div class="logs-empty">
          目前還沒有眼科看診紀錄喔！<br />
          點擊右上角「＋ 新增看診紀錄」，記錄每次矯正視力、醫師建議與下次回診日。
        </div>
      `;
      return;
    }

    dom.clinicVisitsCountLabel.textContent = `共 ${visits.length} 筆看診紀錄（點擊可查看完整驗光度數或編輯）`;
    dom.clinicVisitsList.innerHTML = visits
      .map((visit) => {
        const visitDateObj = parseLocalDate(visit.visit_date);
        const dateLabel = visitDateObj ? formatFriendlyDate(visitDateObj) : visit.visit_date;

        const rightCorr = visit.va_right_corrected || '—';
        const leftCorr = visit.va_left_corrected || '—';
        const rightUncorr = visit.va_right_uncorrected ? `裸視 ${escapeHtml(visit.va_right_uncorrected)}` : '';
        const leftUncorr = visit.va_left_uncorrected ? `裸視 ${escapeHtml(visit.va_left_uncorrected)}` : '';

        const coopClass =
          visit.cooperation === '抗拒不配合'
            ? 'alert-tag'
            : visit.cooperation === '略分心'
              ? 'warn-tag'
              : '';

        const metaTags = [];
        if (visit.next_visit_date) {
          metaTags.push(`<span class="mini-tag">📅 下次回診：${escapeHtml(visit.next_visit_date)}</span>`);
        }
        if (visit.stereopsis) {
          metaTags.push(`<span class="mini-tag">👀 立體感：${escapeHtml(visit.stereopsis)}</span>`);
        }
        if (visit.is_cycloplegic) {
          metaTags.push('<span class="mini-tag">💧 散瞳驗光</span>');
        }

        const formatEyeRx = (label, myopia, hyperopia, astigmatism) => {
          const parts = [];
          if (myopia) parts.push(`近視 ${escapeHtml(myopia)}`);
          if (hyperopia) parts.push(`遠視 ${escapeHtml(hyperopia)}`);
          if (astigmatism) parts.push(`散光 ${escapeHtml(astigmatism)}`);
          return parts.length > 0 ? `${label}：${parts.join('／')}` : '';
        };
        const rightRxLine = formatEyeRx(
          '右眼',
          visit.rx_right_myopia,
          visit.rx_right_hyperopia,
          visit.rx_right_astigmatism
        );
        const leftRxLine = formatEyeRx(
          '左眼',
          visit.rx_left_myopia,
          visit.rx_left_hyperopia,
          visit.rx_left_astigmatism
        );
        const rxLines = [rightRxLine, leftRxLine].filter(Boolean);
        const rxHtml =
          rxLines.length > 0
            ? `<div class="clinic-rx-summary">🔬 ${visit.is_cycloplegic ? '散瞳驗光度數' : '驗光度數'}｜${rxLines.join('；')}</div>`
            : '';

        const clinicNameHtml = visit.clinic_name
          ? `<div class="clinic-name-pill">📍 ${escapeHtml(visit.clinic_name)}</div>`
          : '';

        const adviceHtml = visit.doctor_advice
          ? `<p class="clinic-advice-text">🩺 ${escapeHtml(visit.doctor_advice)}</p>`
          : '';

        return `
          <button type="button" class="clinic-item" data-visit-id="${escapeHtml(visit.id)}">
            <div class="clinic-item-head">
              <span class="clinic-date-badge">🏥 ${escapeHtml(dateLabel)}</span>
              <span class="mini-tag ${coopClass}">${escapeHtml(visit.cooperation || '配合良好')}</span>
            </div>
            ${clinicNameHtml}
            <div class="va-compare-grid">
              <div class="va-pill va-pill-right">
                <span class="va-pill-label">右眼戴鏡矯正</span>
                <span class="va-pill-value">${escapeHtml(rightCorr)}</span>
                ${rightUncorr ? `<span class="va-pill-uncorr">${rightUncorr}</span>` : ''}
              </div>
              <div class="va-pill va-pill-left">
                <span class="va-pill-label">左眼戴鏡矯正</span>
                <span class="va-pill-value">${escapeHtml(leftCorr)}</span>
                ${leftUncorr ? `<span class="va-pill-uncorr">${leftUncorr}</span>` : ''}
              </div>
            </div>
            ${rxHtml}
            ${adviceHtml}
            ${metaTags.length > 0 ? `<div class="clinic-meta-row">${metaTags.join('')}</div>` : ''}
          </button>
        `;
      })
      .join('');
  }

  /**
   * 渲染「簡報備份」頁籤（醫師 10 秒簡報 + Chart.js 雙圖表）
   */
  function renderReportTab() {
    const metrics = EyeCare.Charts.computeDoctorBriefMetrics(currentReportRange);

    // 區間按鈕 active 狀態
    dom.reportRangePills.forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.range === currentReportRange);
    });

    const fallbackHint = metrics.range.fallbackUsed ? '（尚無看診紀錄，自動顯示近 60 天）' : '';
    dom.reportRangeDesc.textContent = `統計區間：${metrics.range.startDate} ～ ${metrics.range.endDate}（共 ${metrics.totalDays} 天）${fallbackHint}`;

    // 4 項關鍵指標
    dom.metricLeftAvg.textContent = `${metrics.leftAvgMin} 分`;
    dom.metricLeftAvgHours.textContent = `${(metrics.leftAvgMin / 60).toFixed(1)} 小時／天`;

    dom.metricRightAvg.textContent = `${metrics.rightAvgMin} 分`;
    dom.metricRightAvgHours.textContent = `${(metrics.rightAvgMin / 60).toFixed(1)} 小時／天`;

    dom.metricBothRate.textContent = `${metrics.bothTargetRate}%`;
    dom.metricBothDays.textContent = `${metrics.bothTargetDays} / ${metrics.totalDays} 天達標`;

    if (metrics.topActivities.length === 0) {
      dom.metricTopActivities.innerHTML = '<span class="metric-sub">此區間尚無活動標籤紀錄</span>';
    } else {
      dom.metricTopActivities.innerHTML = metrics.topActivities
        .map(
          (item, idx) => `
          <div class="top-act-row">
            <span>${idx + 1}. ${escapeHtml(item.name)}</span>
            <span class="top-act-count">${item.count} 次</span>
          </div>
        `
        )
        .join('');
    }

    // 渲染視力成長曲線圖（內部會先 destroy 舊實例）
    EyeCare.Charts.renderVisualAcuityChart({
      canvas: dom.vaChartCanvas,
      emptyEl: dom.vaChartEmpty,
      noteEl: dom.vaChartNote,
    });
  }

  /**
   * 切換看診表單進階區塊（散瞳驗光與立體感）
   */
  function setClinicAdvancedExpanded(expanded) {
    dom.toggleClinicAdvancedBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    dom.clinicAdvancedSection.classList.toggle('hidden', !expanded);
  }

  /**
   * 開啟新增／編輯看診紀錄彈窗
   */
  function openClinicModal(visit) {
    const isEdit = Boolean(visit && visit.id);
    dom.clinicIdInput.value = isEdit ? visit.id : '';
    dom.clinicModalTitle.textContent = isEdit ? '編輯眼科看診紀錄' : '新增眼科看診紀錄';
    dom.saveClinicSubmitBtn.textContent = isEdit ? '💾 儲存修改' : '💾 儲存看診紀錄';

    dom.clinicVisitDateInput.value = isEdit ? visit.visit_date : EyeCare.DateUtils.getLocalDateString();
    dom.clinicNextVisitDateInput.value = isEdit ? visit.next_visit_date || '' : '';
    dom.clinicNameInput.value = isEdit ? visit.clinic_name || '' : '';
    dom.clinicVaRightCorrInput.value = isEdit ? visit.va_right_corrected || '' : '';
    dom.clinicVaLeftCorrInput.value = isEdit ? visit.va_left_corrected || '' : '';
    dom.clinicVaRightUncorrInput.value = isEdit ? visit.va_right_uncorrected || '' : '';
    dom.clinicVaLeftUncorrInput.value = isEdit ? visit.va_left_uncorrected || '' : '';
    dom.clinicDoctorAdviceInput.value = isEdit ? visit.doctor_advice || '' : '';

    const coopRadios = dom.clinicVisitForm.querySelectorAll('input[name="clinic_cooperation"]');
    const targetCoop = isEdit && visit.cooperation ? visit.cooperation : '配合良好';
    coopRadios.forEach((radio) => {
      radio.checked = radio.value === targetCoop;
    });

    dom.clinicIsCycloplegicInput.checked = Boolean(isEdit && visit.is_cycloplegic);
    dom.clinicRxRightMyopia.value = isEdit ? visit.rx_right_myopia || '' : '';
    dom.clinicRxRightHyperopia.value = isEdit ? visit.rx_right_hyperopia || '' : '';
    dom.clinicRxRightAstigmatism.value = isEdit ? visit.rx_right_astigmatism || '' : '';
    dom.clinicRxLeftMyopia.value = isEdit ? visit.rx_left_myopia || '' : '';
    dom.clinicRxLeftHyperopia.value = isEdit ? visit.rx_left_hyperopia || '' : '';
    dom.clinicRxLeftAstigmatism.value = isEdit ? visit.rx_left_astigmatism || '' : '';
    dom.clinicStereopsisInput.value = isEdit ? visit.stereopsis || '' : '';

    // 驗光度數區塊預設摺疊，若編輯資料有填寫則顯示「已填寫」徽章提示
    const hasAdvancedData = Boolean(
      isEdit &&
        (visit.is_cycloplegic ||
          visit.rx_right_myopia ||
          visit.rx_right_hyperopia ||
          visit.rx_right_astigmatism ||
          visit.rx_left_myopia ||
          visit.rx_left_hyperopia ||
          visit.rx_left_astigmatism ||
          visit.stereopsis)
    );
    dom.clinicAdvancedBadge.classList.toggle('hidden', !hasAdvancedData);
    setClinicAdvancedExpanded(false);

    dom.clinicEditDeleteZone.classList.toggle('hidden', !isEdit);
    dom.requestDeleteClinicBtn.classList.remove('hidden');
    dom.deleteClinicConfirmBox.classList.add('hidden');

    dom.clinicModalBackdrop.classList.remove('hidden');
  }

  function closeClinicModal() {
    dom.clinicModalBackdrop.classList.add('hidden');
  }

  /**
   * 設定表單中單選按鈕的值
   */
  function setRadioValue(name, value) {
    const radios = dom.patchingLogForm.querySelectorAll(`input[name="${name}"]`);
    radios.forEach((radio) => {
      radio.checked = radio.value === value;
    });
  }

  function getRadioValue(name, fallback) {
    const checked = dom.patchingLogForm.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : fallback;
  }

  /**
   * 設定活動多選標籤狀態
   */
  function setSelectedActivities(activitiesStr) {
    const selectedSet = new Set(
      String(activitiesStr || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    dom.activityChips.forEach((chip) => {
      chip.classList.toggle('selected', selectedSet.has(chip.dataset.activity));
    });
  }

  function getSelectedActivitiesString() {
    return dom.activityChips
      .filter((chip) => chip.classList.contains('selected'))
      .map((chip) => chip.dataset.activity)
      .join(',');
  }

  /**
   * 依開始與結束時間計算分鐘差（用於手動補登／編輯調整時間時自動更新）
   */
  function calcMinutesBetween(startHHmm, endHHmm) {
    if (!startHHmm || !endHHmm) return null;
    const [sh, sm] = startHHmm.split(':').map(Number);
    const [eh, em] = endHHmm.split(':').map(Number);
    if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;
    const startTotal = sh * 60 + sm;
    const endTotal = eh * 60 + em;
    let diff = endTotal - startTotal;
    if (diff <= 0) {
      diff += 24 * 60;
    }
    return Math.max(1, diff);
  }

  /**
   * 開啟紀錄彈窗（支援 finish / manual / edit 三種模式）
   */
  function openLogModal(mode, data) {
    dom.logModeInput.value = mode;
    dom.logIdInput.value = data.id || '';

    if (mode === 'finish') {
      dom.logModalTitle.textContent = '結束計時並儲存紀錄';
      dom.saveLogSubmitBtn.textContent = '⭐ 完成並儲存';
    } else if (mode === 'edit') {
      dom.logModalTitle.textContent = '修改遮眼紀錄';
      dom.saveLogSubmitBtn.textContent = '💾 儲存修改';
    } else {
      dom.logModalTitle.textContent = '手動補登遮眼紀錄';
      dom.saveLogSubmitBtn.textContent = '⭐ 新增紀錄';
    }

    setRadioValue('patched_eye', data.patched_eye === 'right' ? 'right' : 'left');
    dom.logDateInput.value = data.date || EyeCare.DateUtils.getLocalDateString();
    dom.logStartTimeInput.value = data.start_time || '09:00';
    dom.logEndTimeInput.value = data.end_time || '09:30';
    dom.logDurationInput.value = String(Math.max(1, Math.round(Number(data.duration_min) || 1)));

    setSelectedActivities(data.activities || '');
    setRadioValue('cooperation', data.cooperation || '配合度高');
    setRadioValue('skin_status', data.skin_status || '正常');
    dom.logNotesInput.value = data.notes || '';

    // 編輯模式才顯示刪除區塊
    const isEdit = mode === 'edit';
    dom.editDeleteZone.classList.toggle('hidden', !isEdit);
    dom.requestDeleteLogBtn.classList.remove('hidden');
    dom.deleteLogConfirmBox.classList.add('hidden');

    dom.logModalBackdrop.classList.remove('hidden');
  }

  function closeLogModal() {
    dom.logModalBackdrop.classList.add('hidden');
  }

  /**
   * 打開手動補登彈窗（預設帶入推薦眼別與最近 30 分鐘時段）
   */
  function handleOpenManualLog() {
    const settings = EyeCare.Storage.getSettings();
    const summary = EyeCare.Storage.getTodaySummary();
    const recommended = getRecommendedEye(
      summary.leftMin,
      summary.rightMin,
      settings.left_target_min,
      settings.right_target_min
    );

    const now = new Date();
    const thirtyMinAgo = new Date(now.getTime() - 30 * 60 * 1000);

    openLogModal('manual', {
      patched_eye: recommended || 'left',
      date: EyeCare.DateUtils.getLocalDateString(now),
      start_time: EyeCare.DateUtils.getLocalTimeString(thirtyMinAgo),
      end_time: EyeCare.DateUtils.getLocalTimeString(now),
      duration_min: 30,
      activities: '',
      cooperation: '配合度高',
      skin_status: '正常',
      notes: '',
    });
  }

  /**
   * 顯示幼兒正向激勵星星動畫
   */
  function showCelebration(record) {
    const settings = EyeCare.Storage.getSettings();
    const weeklyStars = EyeCare.Storage.getWeeklyStarCount();
    const eyeShort = record.patched_eye === 'right' ? '遮右眼' : '遮左眼';

    dom.celebrationMessage.textContent = `太棒了！${settings.child_name}完成 ${record.duration_min} 分鐘${eyeShort}任務，獲得 1 顆亮眼星星！`;
    dom.celebrationStarsSummary.textContent = `⭐ 本週已累積 ${weeklyStars} 顆星星`;
    dom.celebrationOverlay.classList.remove('hidden');
  }

  function closeCelebration() {
    dom.celebrationOverlay.classList.add('hidden');
  }

  /**
   * 開啟／關閉系統設定與同步彈窗
   */
  function openSettingsModal() {
    const settings = EyeCare.Storage.getSettings();
    const syncCfg = EyeCare.Storage.getSyncConfig();

    dom.settingChildName.value = settings.child_name;
    dom.settingDeviceLabel.value = settings.device_label;
    dom.settingLeftTarget.value = String(settings.left_target_min);
    dom.settingRightTarget.value = String(settings.right_target_min);
    dom.settingGasUrl.value = syncCfg.gas_url;
    dom.settingFamilyPin.value = syncCfg.family_pin;
    dom.settingFamilyPin.type = 'password';
    dom.togglePinVisibilityBtn.textContent = '顯示';
    dom.lastSyncTimeText.textContent = formatLastSyncLabel(syncCfg.last_sync_at);
    dom.syncTestFeedback.classList.add('hidden');
    dom.settingsModalBackdrop.classList.remove('hidden');
  }

  function closeSettingsModal() {
    dom.settingsModalBackdrop.classList.add('hidden');
  }

  /**
   * 讀取並驗證設定表單欄位，成功回傳 true 並寫入 localStorage
   */
  function persistSettingsFormValues() {
    const childName = dom.settingChildName.value.trim();
    const deviceLabel = dom.settingDeviceLabel.value.trim();
    const leftTarget = Math.round(Number(dom.settingLeftTarget.value));
    const rightTarget = Math.round(Number(dom.settingRightTarget.value));
    const gasUrl = dom.settingGasUrl.value.trim();
    const familyPin = dom.settingFamilyPin.value.trim();

    if (!childName) {
      showToast('請輸入寶貝稱呼', 'error');
      return false;
    }
    if (!Number.isFinite(leftTarget) || leftTarget < 10 || !Number.isFinite(rightTarget) || rightTarget < 10) {
      showToast('每日目標分鐘數需至少 10 分鐘', 'error');
      return false;
    }
    if (gasUrl && !/^https?:\/\//i.test(gasUrl)) {
      showToast('GAS 網址需以 https:// 開頭', 'error');
      return false;
    }

    EyeCare.Storage.saveSettings({
      child_name: childName,
      device_label: deviceLabel || '家長手機',
      left_target_min: leftTarget,
      right_target_min: rightTarget,
    });

    EyeCare.Storage.saveSyncConfig({
      gas_url: gasUrl,
      family_pin: familyPin,
    });

    return true;
  }

  function closeSummaryCardModal() {
    dom.summaryCardModalBackdrop.classList.add('hidden');
    dom.summaryCardPreviewImg.removeAttribute('src');
    currentSummaryCardResult = null;
  }

  function openSummaryCardModal() {
    try {
      const result = EyeCare.SummaryCard.generateSummaryCard(currentReportRange);
      let pngFile = null;
      let canShareFile = false;

      if (
        typeof global.File === 'function' &&
        global.navigator &&
        typeof global.navigator.share === 'function' &&
        typeof global.navigator.canShare === 'function'
      ) {
        try {
          pngFile = EyeCare.SummaryCard.dataUrlToPngFile(result.dataUrl, result.filename);
          canShareFile = Boolean(global.navigator.canShare({ files: [pngFile] }));
        } catch (shareCheckErr) {
          canShareFile = false;
        }
      }

      currentSummaryCardResult = {
        ...result,
        pngFile,
      };

      dom.summaryCardPreviewImg.src = result.dataUrl;
      dom.shareSummaryCardBtn.classList.toggle('hidden', !canShareFile);
      dom.summaryCardModalBackdrop.classList.remove('hidden');
    } catch (err) {
      console.error('[EyeCare SummaryCard] 產生圖卡失敗:', err);
      showToast('產生看診摘要圖卡時發生錯誤，請稍後重試', 'error');
    }
  }

  function closeImportPreviewModal() {
    pendingImportPayload = null;
    dom.importPreviewModalBackdrop.classList.add('hidden');
    dom.importOverwriteConfirmBox.classList.add('hidden');
    dom.requestImportOverwriteBtn.classList.remove('hidden');
    dom.confirmImportMergeBtn.disabled = false;
    dom.confirmImportOverwriteBtn.disabled = false;
  }

  function openImportPreviewModal(parsed) {
    pendingImportPayload = parsed;
    dom.importFileNameText.textContent = `📄 ${parsed.fileName}`;
    dom.importLogsCountText.textContent = `${parsed.activeLogsCount} 筆`;
    dom.importVisitsCountText.textContent = `${parsed.activeVisitsCount} 筆`;
    dom.importSettingsNote.textContent = parsed.hasSettings
      ? '✓ 檔案包含「系統設定」（寶貝稱呼與左右眼每日目標）。'
      : '此檔案未包含系統設定，將保留目前的本機設定。';
    dom.importOverwriteConfirmBox.classList.add('hidden');
    dom.requestImportOverwriteBtn.classList.remove('hidden');
    dom.confirmImportMergeBtn.disabled = false;
    dom.confirmImportOverwriteBtn.disabled = false;
    dom.importPreviewModalBackdrop.classList.remove('hidden');
  }

  async function executeRestore(mode) {
    if (!pendingImportPayload) return;
    dom.confirmImportMergeBtn.disabled = true;
    dom.confirmImportOverwriteBtn.disabled = true;

    try {
      const result = await EyeCare.Storage.restoreBackupData({
        mode,
        settings: pendingImportPayload.settings,
        patchingLogs: pendingImportPayload.patchingLogs,
        clinicVisits: pendingImportPayload.clinicVisits,
      });

      closeImportPreviewModal();
      refreshAllViews();
      showToast(result.cloudMessage || '備份還原完成！', result.cloudSynced || !EyeCare.Storage.isCloudConfigured() ? 'success' : 'error');
    } catch (err) {
      console.error('[EyeCare Restore] 還原失敗:', err);
      dom.confirmImportMergeBtn.disabled = false;
      dom.confirmImportOverwriteBtn.disabled = false;
      showToast('還原過程發生錯誤，請確認備份檔內容', 'error');
    }
  }

  /**
   * 綁定所有 UI 事件
   */
  function bindEvents() {
    // 底部頁籤切換
    dom.navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
      });
    });

    // 正面眼鏡防呆按鈕（開始計時）
    dom.startLeftEyeBtn.addEventListener('click', () => {
      EyeCare.Timer.start('left');
      showToast('已開始計時：遮住左眼（訓練右眼）', 'success');
    });

    dom.startRightEyeBtn.addEventListener('click', () => {
      EyeCare.Timer.start('right');
      showToast('已開始計時：遮住右眼（訓練左眼）', 'success');
    });

    // 暫停／繼續計時
    dom.pauseResumeBtn.addEventListener('click', () => {
      const session = EyeCare.Storage.getActiveSession();
      if (session.status === 'running') {
        EyeCare.Timer.pause();
        showToast('計時已暫停，孩子醒來後再按繼續喔！');
      } else if (session.status === 'paused') {
        EyeCare.Timer.resume();
        showToast('已繼續計時！', 'success');
      }
    });

    // 結束計時並開啟結算彈窗
    dom.finishTimerBtn.addEventListener('click', () => {
      const snapshot = EyeCare.Timer.buildFinishSnapshot();
      if (!snapshot) {
        showToast('目前沒有進行中的計時', 'error');
        return;
      }
      openLogModal('finish', snapshot);
    });

    // 放棄本次計時（兩段式防誤觸）
    dom.discardTimerBtn.addEventListener('click', () => {
      dom.discardTimerBtn.classList.add('hidden');
      dom.discardConfirmBox.classList.remove('hidden');
    });

    dom.cancelDiscardBtn.addEventListener('click', () => {
      dom.discardConfirmBox.classList.add('hidden');
      dom.discardTimerBtn.classList.remove('hidden');
    });

    dom.confirmDiscardBtn.addEventListener('click', () => {
      EyeCare.Timer.reset();
      showToast('已放棄本次計時');
    });

    // 手動補登按鈕
    dom.openManualLogBtn.addEventListener('click', handleOpenManualLog);

    // 歷次遮眼紀錄日期篩選切換
    dom.logFilterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        currentLogFilter = pill.dataset.filter || 'today';
        if (currentLogFilter === 'custom') {
          const { getLocalDateString, addDaysLocal } = EyeCare.DateUtils;
          const today = getLocalDateString();
          if (!dom.logFilterStartInput.value) {
            dom.logFilterStartInput.value = addDaysLocal(today, -6);
          }
          if (!dom.logFilterEndInput.value) {
            dom.logFilterEndInput.value = today;
          }
        }
        renderFilteredLogsAndChart();
      });
    });

    const handleCustomRangeChange = () => {
      if (currentLogFilter !== 'custom') return;
      if (
        dom.logFilterStartInput.value &&
        dom.logFilterEndInput.value &&
        dom.logFilterStartInput.value > dom.logFilterEndInput.value
      ) {
        showToast('起始日期不可晚於結束日期，已自動對調顯示', 'error');
      }
      renderFilteredLogsAndChart();
    };
    dom.logFilterStartInput.addEventListener('change', handleCustomRangeChange);
    dom.logFilterEndInput.addEventListener('change', handleCustomRangeChange);

    // 點擊今日紀錄列表任一筆進入編輯
    dom.todayLogsList.addEventListener('click', (event) => {
      const card = event.target.closest('.log-item');
      if (!card) return;
      const logId = card.dataset.logId;
      const record = EyeCare.Storage.getPatchingLogById(logId);
      if (!record || record.deleted) return;
      openLogModal('edit', record);
    });

    // 活動多選標籤切換
    dom.activityChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chip.classList.toggle('selected');
      });
    });

    // 分鐘數微調按鈕 (-5 / +5)
    dom.durationMinusBtn.addEventListener('click', () => {
      const cur = Number(dom.logDurationInput.value) || 1;
      dom.logDurationInput.value = String(Math.max(1, cur - 5));
    });

    dom.durationPlusBtn.addEventListener('click', () => {
      const cur = Number(dom.logDurationInput.value) || 0;
      dom.logDurationInput.value = String(Math.min(720, cur + 5));
    });

    // 手動調整開始／結束時間時，於 manual 模式自動換算分鐘數
    const handleTimeChange = () => {
      if (dom.logModeInput.value === 'finish') return;
      const diff = calcMinutesBetween(dom.logStartTimeInput.value, dom.logEndTimeInput.value);
      if (diff !== null) {
        dom.logDurationInput.value = String(Math.min(720, diff));
      }
    };
    dom.logStartTimeInput.addEventListener('change', handleTimeChange);
    dom.logEndTimeInput.addEventListener('change', handleTimeChange);

    // 關閉紀錄彈窗
    dom.closeLogModalBtn.addEventListener('click', closeLogModal);
    dom.cancelLogModalBtn.addEventListener('click', closeLogModal);
    dom.logModalBackdrop.addEventListener('click', (event) => {
      if (event.target === dom.logModalBackdrop) closeLogModal();
    });

    // 儲存紀錄（結束計時 / 手動補登 / 編輯）
    dom.patchingLogForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const mode = dom.logModeInput.value;
      const dateVal = dom.logDateInput.value.trim();
      const startTime = dom.logStartTimeInput.value.trim();
      const endTime = dom.logEndTimeInput.value.trim();
      const durationMin = Math.round(Number(dom.logDurationInput.value));

      if (!dateVal) {
        showToast('請選擇日期', 'error');
        return;
      }
      if (!startTime || !endTime) {
        showToast('請填寫開始與結束時間', 'error');
        return;
      }
      if (!Number.isFinite(durationMin) || durationMin < 1) {
        showToast('有效遮眼時間至少需為 1 分鐘', 'error');
        return;
      }

      const payload = {
        id: mode === 'edit' ? dom.logIdInput.value : undefined,
        date: dateVal,
        patched_eye: getRadioValue('patched_eye', 'left'),
        start_time: startTime,
        end_time: endTime,
        duration_min: durationMin,
        activities: getSelectedActivitiesString(),
        cooperation: getRadioValue('cooperation', '配合度高'),
        skin_status: getRadioValue('skin_status', '正常'),
        notes: dom.logNotesInput.value.trim(),
        deleted: false,
      };

      const { record, isNew } = EyeCare.Storage.upsertPatchingLog(payload);

      if (mode === 'finish') {
        EyeCare.Timer.reset();
      }

      closeLogModal();
      renderDashboard();
      if (currentActiveTab === 'report') {
        renderReportTab();
      }
      runCloudSync({ showSuccessToast: false, silentError: true });

      if (isNew) {
        showCelebration(record);
      } else {
        showToast('已更新遮眼紀錄', 'success');
      }
    });

    // 編輯模式刪除紀錄（兩段式防誤觸）
    dom.requestDeleteLogBtn.addEventListener('click', () => {
      dom.requestDeleteLogBtn.classList.add('hidden');
      dom.deleteLogConfirmBox.classList.remove('hidden');
    });

    dom.cancelDeleteLogBtn.addEventListener('click', () => {
      dom.deleteLogConfirmBox.classList.add('hidden');
      dom.requestDeleteLogBtn.classList.remove('hidden');
    });

    dom.confirmDeleteLogBtn.addEventListener('click', () => {
      const id = dom.logIdInput.value;
      if (!id) return;
      const ok = EyeCare.Storage.softDeletePatchingLog(id);
      if (ok) {
        closeLogModal();
        renderDashboard();
        if (currentActiveTab === 'report') {
          renderReportTab();
        }
        runCloudSync({ showSuccessToast: false, silentError: true });
        showToast('已刪除該筆遮眼紀錄');
      } else {
        showToast('找不到要刪除的紀錄', 'error');
      }
    });

    // 幼兒正向激勵動畫關閉
    dom.closeCelebrationBtn.addEventListener('click', closeCelebration);
    dom.celebrationOverlay.addEventListener('click', (event) => {
      if (event.target === dom.celebrationOverlay) closeCelebration();
    });

    // 頁首同步狀態按鈕：已設定時立即同步，單機模式時開啟設定
    dom.syncStatusPill.addEventListener('click', () => {
      if (EyeCare.Storage.isCloudConfigured()) {
        runCloudSync({ showSuccessToast: true, silentError: false });
      } else {
        openSettingsModal();
      }
    });

    // 系統設定與同步彈窗
    dom.openSettingsBtn.addEventListener('click', openSettingsModal);
    dom.closeSettingsModalBtn.addEventListener('click', closeSettingsModal);
    dom.cancelSettingsBtn.addEventListener('click', closeSettingsModal);
    dom.settingsModalBackdrop.addEventListener('click', (event) => {
      if (event.target === dom.settingsModalBackdrop) closeSettingsModal();
    });

    dom.togglePinVisibilityBtn.addEventListener('click', () => {
      const isPassword = dom.settingFamilyPin.type === 'password';
      dom.settingFamilyPin.type = isPassword ? 'text' : 'password';
      dom.togglePinVisibilityBtn.textContent = isPassword ? '隱藏' : '顯示';
    });

    dom.testAndSyncBtn.addEventListener('click', async () => {
      if (!persistSettingsFormValues()) return;
      if (!EyeCare.Storage.isCloudConfigured()) {
        showSyncTestFeedback('請先填入 Google Apps Script 部署網址再進行連線測試。', 'error');
        return;
      }

      dom.testAndSyncBtn.disabled = true;
      dom.testAndSyncBtn.textContent = '🔄 連線同步中...';
      showSyncTestFeedback('正在驗證 PIN 碼並與 Google 試算表同步...', 'info');

      const res = await runCloudSync({ showSuccessToast: false, silentError: true });
      dom.testAndSyncBtn.disabled = false;
      dom.testAndSyncBtn.textContent = '🔄 測試連線並立即同步';

      if (res.ok) {
        const cfg = EyeCare.Storage.getSyncConfig();
        dom.lastSyncTimeText.textContent = formatLastSyncLabel(cfg.last_sync_at);
        showSyncTestFeedback('✅ 連線成功！已完成雙向資料同步。', 'success');
        showToast('連線成功並已完成同步！', 'success');
      } else {
        const errMsg = res.message || '同步失敗，請檢查 GAS 網址、部署權限與 PIN 碼。';
        showSyncTestFeedback(`❌ ${errMsg}`, 'error');
        showToast(errMsg, 'error');
      }
    });

    dom.settingsForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!persistSettingsFormValues()) return;

      closeSettingsModal();
      renderDashboard();
      if (currentActiveTab === 'report') {
        renderReportTab();
      }
      if (EyeCare.Storage.isCloudConfigured()) {
        runCloudSync({ showSuccessToast: false, silentError: true });
        showToast('設定已儲存，正在背景同步至雲端', 'success');
      } else {
        renderSyncStatus('offline');
        showToast('系統設定已儲存（單機模式）', 'success');
      }
    });

    // ==================== Milestone 2：看診紀錄與行事曆事件 ====================
    dom.openAddClinicBtn.addEventListener('click', () => {
      openClinicModal(null);
    });

    dom.clinicVisitsList.addEventListener('click', (event) => {
      const card = event.target.closest('.clinic-item');
      if (!card) return;
      const visit = EyeCare.Storage.getClinicVisitById(card.dataset.visitId);
      if (!visit || visit.deleted) return;
      openClinicModal(visit);
    });

    dom.toggleClinicAdvancedBtn.addEventListener('click', () => {
      const isExpanded = dom.toggleClinicAdvancedBtn.getAttribute('aria-expanded') === 'true';
      setClinicAdvancedExpanded(!isExpanded);
    });

    dom.closeClinicModalBtn.addEventListener('click', closeClinicModal);
    dom.cancelClinicModalBtn.addEventListener('click', closeClinicModal);
    dom.clinicModalBackdrop.addEventListener('click', (event) => {
      if (event.target === dom.clinicModalBackdrop) closeClinicModal();
    });

    dom.clinicVisitForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const visitDate = dom.clinicVisitDateInput.value.trim();
      if (!visitDate) {
        showToast('請選擇看診日期', 'error');
        return;
      }

      const checkedCoop = dom.clinicVisitForm.querySelector('input[name="clinic_cooperation"]:checked');
      const payload = {
        id: dom.clinicIdInput.value || undefined,
        visit_date: visitDate,
        clinic_name: dom.clinicNameInput.value.trim(),
        next_visit_date: dom.clinicNextVisitDateInput.value.trim(),
        va_right_corrected: dom.clinicVaRightCorrInput.value.trim(),
        va_left_corrected: dom.clinicVaLeftCorrInput.value.trim(),
        va_right_uncorrected: dom.clinicVaRightUncorrInput.value.trim(),
        va_left_uncorrected: dom.clinicVaLeftUncorrInput.value.trim(),
        cooperation: checkedCoop ? checkedCoop.value : '配合良好',
        doctor_advice: dom.clinicDoctorAdviceInput.value.trim(),
        is_cycloplegic: Boolean(dom.clinicIsCycloplegicInput.checked),
        rx_right_myopia: dom.clinicRxRightMyopia.value.trim(),
        rx_right_hyperopia: dom.clinicRxRightHyperopia.value.trim(),
        rx_right_astigmatism: dom.clinicRxRightAstigmatism.value.trim(),
        rx_left_myopia: dom.clinicRxLeftMyopia.value.trim(),
        rx_left_hyperopia: dom.clinicRxLeftHyperopia.value.trim(),
        rx_left_astigmatism: dom.clinicRxLeftAstigmatism.value.trim(),
        stereopsis: dom.clinicStereopsisInput.value.trim(),
        deleted: false,
      };

      const { isNew } = EyeCare.Storage.upsertClinicVisit(payload);
      closeClinicModal();
      renderClinicTab();
      if (currentActiveTab === 'report') {
        renderReportTab();
      }
      runCloudSync({ showSuccessToast: false, silentError: true });
      showToast(isNew ? '已新增眼科看診紀錄' : '已更新眼科看診紀錄', 'success');
    });

    // 看診紀錄兩段式軟刪除
    dom.requestDeleteClinicBtn.addEventListener('click', () => {
      dom.requestDeleteClinicBtn.classList.add('hidden');
      dom.deleteClinicConfirmBox.classList.remove('hidden');
    });

    dom.cancelDeleteClinicBtn.addEventListener('click', () => {
      dom.deleteClinicConfirmBox.classList.add('hidden');
      dom.requestDeleteClinicBtn.classList.remove('hidden');
    });

    dom.confirmDeleteClinicBtn.addEventListener('click', () => {
      const id = dom.clinicIdInput.value;
      if (!id) return;
      const ok = EyeCare.Storage.softDeleteClinicVisit(id);
      if (ok) {
        closeClinicModal();
        renderClinicTab();
        if (currentActiveTab === 'report') {
          renderReportTab();
        }
        runCloudSync({ showSuccessToast: false, silentError: true });
        showToast('已刪除該筆看診紀錄');
      } else {
        showToast('找不到要刪除的看診紀錄', 'error');
      }
    });

    // 一鍵匯出下次回診 .ics 行事曆檔案
    dom.exportIcsBtn.addEventListener('click', () => {
      const nextRecord = EyeCare.Storage.getLatestNextVisitRecord();
      if (!nextRecord || !nextRecord.next_visit_date) {
        showToast('尚未設定下次回診日期', 'error');
        return;
      }
      try {
        const settings = EyeCare.Storage.getSettings();
        const filename = EyeCare.Backup.downloadClinicVisitIcs({
          nextVisitDate: nextRecord.next_visit_date,
          childName: settings.child_name,
          doctorAdvice: nextRecord.doctor_advice,
          visitDate: nextRecord.visit_date,
        });
        showToast(`已匯出行事曆檔案：${filename}`, 'success');
      } catch (err) {
        console.error('[EyeCare ICS] 匯出失敗:', err);
        showToast('行事曆檔案產生失敗，請確認回診日期格式', 'error');
      }
    });

    // ==================== Milestone 2：醫師 10 秒簡報區間切換 ====================
    dom.reportRangePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        currentReportRange = pill.dataset.range || 'since_last_visit';
        renderReportTab();
      });
    });

    // ==================== 匯出看診摘要圖卡預覽／下載／分享 ====================
    dom.exportSummaryCardBtn.addEventListener('click', openSummaryCardModal);
    dom.closeSummaryCardModalBtn.addEventListener('click', closeSummaryCardModal);
    dom.summaryCardModalBackdrop.addEventListener('click', (event) => {
      if (event.target === dom.summaryCardModalBackdrop) closeSummaryCardModal();
    });

    dom.downloadSummaryCardBtn.addEventListener('click', () => {
      if (!currentSummaryCardResult || !currentSummaryCardResult.dataUrl) return;
      const link = document.createElement('a');
      link.href = currentSummaryCardResult.dataUrl;
      link.download = currentSummaryCardResult.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast(`已下載圖卡：${currentSummaryCardResult.filename}`, 'success');
    });

    dom.shareSummaryCardBtn.addEventListener('click', async () => {
      if (!currentSummaryCardResult || !currentSummaryCardResult.pngFile) return;
      try {
        const settings = EyeCare.Storage.getSettings();
        await global.navigator.share({
          files: [currentSummaryCardResult.pngFile],
          title: `${settings.child_name} 視力矯正回診摘要`,
          text: `${settings.child_name}的視力矯正回診摘要圖卡`,
        });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.warn('[EyeCare Share] 分享未完成:', err);
        showToast('無法開啟系統分享，請改用「下載圖片」或長按圖片儲存', 'error');
      }
    });

    // ==================== Milestone 4：Excel / JSON 備份與還原 ====================
    dom.exportExcelBtn.addEventListener('click', () => {
      try {
        const filename = EyeCare.Backup.exportExcelBackup();
        showToast(`已匯出 Excel 檔案：${filename}`, 'success');
      } catch (err) {
        console.error('[EyeCare Export XLSX]', err);
        showToast(err && err.message ? err.message : 'Excel 匯出失敗', 'error');
      }
    });

    dom.exportJsonBtn.addEventListener('click', () => {
      try {
        const filename = EyeCare.Backup.exportJsonBackup();
        showToast(`已匯出 JSON 備份：${filename}`, 'success');
      } catch (err) {
        console.error('[EyeCare Export JSON]', err);
        showToast('JSON 備份匯出失敗', 'error');
      }
    });

    dom.triggerImportFileBtn.addEventListener('click', () => {
      dom.importBackupFileInput.value = '';
      dom.importBackupFileInput.click();
    });

    dom.importBackupFileInput.addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      try {
        const parsed = await EyeCare.Backup.parseBackupFile(file);
        openImportPreviewModal(parsed);
      } catch (err) {
        console.error('[EyeCare Import Parse]', err);
        showToast(err && err.message ? err.message : '無法解析此備份檔案', 'error');
      } finally {
        dom.importBackupFileInput.value = '';
      }
    });

    dom.closeImportModalBtn.addEventListener('click', closeImportPreviewModal);
    dom.cancelImportModalBtn.addEventListener('click', closeImportPreviewModal);
    dom.importPreviewModalBackdrop.addEventListener('click', (event) => {
      if (event.target === dom.importPreviewModalBackdrop) closeImportPreviewModal();
    });

    dom.confirmImportMergeBtn.addEventListener('click', () => {
      executeRestore('merge');
    });

    dom.requestImportOverwriteBtn.addEventListener('click', () => {
      dom.requestImportOverwriteBtn.classList.add('hidden');
      dom.importOverwriteConfirmBox.classList.remove('hidden');
    });

    dom.cancelImportOverwriteBtn.addEventListener('click', () => {
      dom.importOverwriteConfirmBox.classList.add('hidden');
      dom.requestImportOverwriteBtn.classList.remove('hidden');
    });

    dom.confirmImportOverwriteBtn.addEventListener('click', () => {
      executeRestore('overwrite');
    });

    // 跨午夜或切回前景時同步刷新今日日期、統計並背景拉取雲端最新接力狀態
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        renderDashboard();
        if (currentActiveTab === 'clinic') {
          renderClinicTab();
        } else if (currentActiveTab === 'report') {
          renderReportTab();
        }
        const now = Date.now();
        if (EyeCare.Storage.isCloudConfigured() && now - lastAutoSyncAttemptAt > 3000) {
          lastAutoSyncAttemptAt = now;
          runCloudSync({ showSuccessToast: false, silentError: true });
        }
      }
    });

    // 恢復網路連線時自動補同步
    global.addEventListener('online', () => {
      if (EyeCare.Storage.isCloudConfigured()) {
        runCloudSync({ showSuccessToast: false, silentError: true });
      }
    });

    // ESC 鍵關閉彈窗（桌機測試友善）
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!dom.celebrationOverlay.classList.contains('hidden')) {
        closeCelebration();
      } else if (!dom.summaryCardModalBackdrop.classList.contains('hidden')) {
        closeSummaryCardModal();
      } else if (!dom.importPreviewModalBackdrop.classList.contains('hidden')) {
        closeImportPreviewModal();
      } else if (!dom.clinicModalBackdrop.classList.contains('hidden')) {
        closeClinicModal();
      } else if (!dom.logModalBackdrop.classList.contains('hidden')) {
        closeLogModal();
      } else if (!dom.settingsModalBackdrop.classList.contains('hidden')) {
        closeSettingsModal();
      }
    });
  }

  /**
   * 註冊輕量 Service Worker（僅於 https 或 localhost 啟用，避免 file:// 報錯）
   */
  function registerServiceWorker() {
    if (!('serviceWorker' in global.navigator)) return;
    const isSecureContext =
      global.location.protocol === 'https:' ||
      global.location.hostname === 'localhost' ||
      global.location.hostname === '127.0.0.1';
    if (!isSecureContext) return;

    global.addEventListener('load', () => {
      global.navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((err) => {
        console.warn('[EyeCare SW] 註冊未成功:', err);
      });
    });
  }

  /**
   * 應用程式啟動入口
   */
  function initApp() {
    cacheDom();
    bindEvents();
    registerServiceWorker();
    EyeCare.Storage.setSyncStatusListener(renderSyncStatus);
    renderDashboard();
    renderClinicTab();

    EyeCare.Timer.init({
      onTick: renderTimerTick,
      onStateChange: renderTimerState,
      onActiveSyncResult(res) {
        if (res && !res.ok && res.error === 'INVALID_PIN') {
          showToast('家庭 PIN 碼錯誤，計時已保留於本機，請檢查設定', 'error');
        }
      },
    });

    // APP 啟動時若已設定雲端連線，自動背景拉取最新 ActiveSession 與紀錄
    if (EyeCare.Storage.isCloudConfigured()) {
      lastAutoSyncAttemptAt = Date.now();
      runCloudSync({ showSuccessToast: false, silentError: true });
    }
  }

  document.addEventListener('DOMContentLoaded', initApp);
})(window);
