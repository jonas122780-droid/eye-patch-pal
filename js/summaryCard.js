/**
 * summaryCard.js — 純原生 HTML5 Canvas 離屏繪製高解析度直式「看診摘要圖卡」(1080 x 1620 px)
 * - 零外部依賴、零建置工具、全本機時區日期時間
 * - 依「簡報備份」頁籤目前選擇的統計區間即時運算
 */
(function (global) {
  'use strict';

  const EyeCare = (global.EyeCare = global.EyeCare || {});

  const CARD_WIDTH = 1080;
  const CARD_HEIGHT = 1620;
  const FONT_FAMILY = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

  /**
   * 繪製圓角矩形路徑（相容不支援 ctx.roundRect 的舊版瀏覽器）
   */
  function traceRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function fillStrokeRoundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
    traceRoundRect(ctx, x, y, w, h, r);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth || 2;
      ctx.stroke();
    }
  }

  /**
   * 中文友善自動換行繪製（支援 \n 換行，最多 maxLines 行，超出補省略號 …）
   */
  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const raw = String(text || '').trim();
    if (!raw) return 0;

    const paragraphs = raw.split(/\r?\n/);
    const lines = [];
    let truncated = false;

    for (let p = 0; p < paragraphs.length; p++) {
      const para = paragraphs[p];
      if (!para) {
        lines.push('');
        continue;
      }
      let currentLine = '';
      for (const ch of Array.from(para)) {
        const testLine = currentLine + ch;
        if (ctx.measureText(testLine).width > maxWidth && currentLine.length > 0) {
          lines.push(currentLine);
          currentLine = ch;
          if (lines.length >= maxLines) {
            truncated = true;
            break;
          }
        } else {
          currentLine = testLine;
        }
      }
      if (truncated) break;
      if (currentLine) {
        lines.push(currentLine);
        if (lines.length >= maxLines && p < paragraphs.length - 1) {
          truncated = true;
          break;
        }
      }
    }

    const finalLines = lines.slice(0, maxLines);
    if (truncated && finalLines.length > 0) {
      let last = finalLines[finalLines.length - 1];
      while (last.length > 0 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      finalLines[finalLines.length - 1] = `${last}…`;
    }

    finalLines.forEach((line, idx) => {
      ctx.fillText(line, x, y + idx * lineHeight);
    });

    return finalLines.length;
  }

  /**
   * 單行文字超長截斷（補省略號 …）
   */
  function fitSingleLine(ctx, text, maxWidth) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let out = str;
    while (out.length > 0 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  /**
   * 解析視力數值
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
   * 彙整圖卡所需之完整數據（依目前統計區間即時運算）
   */
  function collectSummaryData(rangeKey) {
    const metrics = EyeCare.Charts.computeDoctorBriefMetrics(rangeKey);
    const { range, settings } = metrics;
    const rangeLogs = EyeCare.Storage.getAllPatchingLogs(false).filter(
      (log) => log.date >= range.startDate && log.date <= range.endDate
    );

    const activeDatesSet = new Set();
    let behaviorIssueCount = 0;
    let skinIssueCount = 0;

    for (const log of rangeLogs) {
      if (log.date) activeDatesSet.add(log.date);
      if (log.cooperation === '會偷看或拉扯' || log.cooperation === '抗拒哭鬧') {
        behaviorIssueCount += 1;
      }
      if (log.skin_status === '輕微泛紅' || log.skin_status === '明顯過敏') {
        skinIssueCount += 1;
      }
    }

    const allVisits = EyeCare.Storage.getAllClinicVisits(false);
    const latestVisit = allVisits.length > 0 ? allVisits[0] : null;

    // 視力折線圖資料點（依看診日期由舊到新）
    const vaPoints = allVisits
      .slice()
      .sort((a, b) => {
        if (a.visit_date !== b.visit_date) {
          return (a.visit_date || '').localeCompare(b.visit_date || '');
        }
        return (a.updated_at || '').localeCompare(b.updated_at || '');
      })
      .map((v) => ({
        date: v.visit_date,
        right: parseVaNumber(v.va_right_corrected),
        left: parseVaNumber(v.va_left_corrected),
      }))
      .filter((p) => p.right !== null || p.left !== null);

    const now = new Date();
    const generatedAtText = `${EyeCare.DateUtils.getLocalDateString(now)} ${EyeCare.DateUtils.getLocalTimeString(now)}`;
    const filenameDate = EyeCare.DateUtils.getLocalDateString(now).replace(/-/g, '');

    return {
      metrics,
      settings,
      range,
      activeRecordDays: activeDatesSet.size,
      behaviorIssueCount,
      skinIssueCount,
      vaPoints,
      latestVisit,
      generatedAtText,
      filename: `看診摘要_${filenameDate}.png`,
    };
  }

  /**
   * 繪製標題區小眼鏡圖示
   */
  function drawMiniGlasses(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    // 左鏡片
    fillStrokeRoundRect(ctx, 0, 4, 34, 28, 10, '#EDF4FC', '#4A90E2', 4);
    // 右鏡片
    fillStrokeRoundRect(ctx, 44, 4, 34, 28, 10, '#FEF5E6', '#F5A623', 4);
    // 鼻樑
    ctx.strokeStyle = '#5D554B';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(34, 17);
    ctx.quadraticCurveTo(39, 12, 44, 17);
    ctx.stroke();
    // 瞳孔
    ctx.fillStyle = '#4A90E2';
    ctx.beginPath();
    ctx.arc(17, 18, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F5A623';
    ctx.beginPath();
    ctx.arc(61, 18, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * (a) 繪製標題區
   */
  function drawHeaderSection(ctx, data) {
    const x = 52;
    const y = 44;
    const w = 976;
    const h = 152;

    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#FFFDF8');
    grad.addColorStop(1, '#EDF4FC');
    fillStrokeRoundRect(ctx, x, y, w, h, 28, grad, '#C7DFF9', 2.5);

    drawMiniGlasses(ctx, x + 32, y + 34);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 42px ${FONT_FAMILY}`;
    ctx.fillText('視力矯正回診摘要', x + 128, y + 28);

    // 孩子稱呼徽章（右上）
    const childLabel = `寶貝：${data.settings.child_name}`;
    ctx.font = `700 26px ${FONT_FAMILY}`;
    const badgeText = fitSingleLine(ctx, childLabel, 260);
    const badgeW = Math.max(150, ctx.measureText(badgeText).width + 44);
    const badgeX = x + w - 32 - badgeW;
    fillStrokeRoundRect(ctx, badgeX, y + 28, badgeW, 50, 25, '#FFFFFF', '#F3D078', 2.5);
    ctx.fillStyle = '#B76E00';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, badgeX + badgeW / 2, y + 40);

    // 統計起訖日期與總天數
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5D554B';
    ctx.font = `600 25px ${FONT_FAMILY}`;
    const rangeLine = `統計區間：${data.range.startDate} ～ ${data.range.endDate}（共 ${data.range.totalDays} 天）`;
    ctx.fillText(fitSingleLine(ctx, rangeLine, w - 64), x + 32, y + 98);
  }

  /**
   * (b) 繪製遮眼執行總覽（2x2 數據卡片＋附註列）
   */
  function drawOverviewSection(ctx, data) {
    const x = 52;
    const y = 220;
    const w = 976;
    const h = 420;

    fillStrokeRoundRect(ctx, x, y, w, h, 28, '#FFFFFF', '#E8E0D5', 2);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText('遮眼執行總覽', x + 32, y + 26);

    const tileW = 446;
    const tileH = 122;
    const gapX = 20;
    const gapY = 18;
    const startX = x + 32;
    const startY = y + 76;

    const { metrics, settings } = data;

    // Tile 1：遮左眼日均（訓右眼）
    fillStrokeRoundRect(ctx, startX, startY, tileW, tileH, 20, '#EDF4FC', '#C7DFF9', 2);
    ctx.fillStyle = '#2F6DB8';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillText('遮住左眼日均（訓練右眼）', startX + 22, startY + 18);
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 36px ${FONT_FAMILY}`;
    ctx.fillText(`${metrics.leftAvgMin} / ${settings.left_target_min} 分`, startX + 22, startY + 52);
    ctx.fillStyle = '#6E665C';
    ctx.font = `600 20px ${FONT_FAMILY}`;
    ctx.fillText(`平均 ${(metrics.leftAvgMin / 60).toFixed(1)} 小時／天`, startX + 22, startY + 94);

    // Tile 2：遮右眼日均（訓左眼）
    const t2X = startX + tileW + gapX;
    fillStrokeRoundRect(ctx, t2X, startY, tileW, tileH, 20, '#FEF5E6', '#F7DAB0', 2);
    ctx.fillStyle = '#C97E0B';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillText('遮住右眼日均（訓練左眼）', t2X + 22, startY + 18);
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 36px ${FONT_FAMILY}`;
    ctx.fillText(`${metrics.rightAvgMin} / ${settings.right_target_min} 分`, t2X + 22, startY + 52);
    ctx.fillStyle = '#6E665C';
    ctx.font = `600 20px ${FONT_FAMILY}`;
    ctx.fillText(`平均 ${(metrics.rightAvgMin / 60).toFixed(1)} 小時／天`, t2X + 22, startY + 94);

    // Tile 3：雙眼皆達標天數比例與有效記錄天數
    const t3Y = startY + tileH + gapY;
    fillStrokeRoundRect(ctx, startX, t3Y, tileW, tileH, 20, '#EBF7EC', '#C5E8C7', 2);
    ctx.fillStyle = '#388E3C';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillText('雙眼皆達標天數比例', startX + 22, t3Y + 18);
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 36px ${FONT_FAMILY}`;
    ctx.fillText(`${metrics.bothTargetRate}%`, startX + 22, t3Y + 52);
    ctx.fillStyle = '#5D554B';
    ctx.font = `600 20px ${FONT_FAMILY}`;
    ctx.fillText(
      `雙眼達標 ${metrics.bothTargetDays} 天｜有效記錄 ${data.activeRecordDays} 天`,
      startX + 22,
      t3Y + 94
    );

    // Tile 4：最常進行的用眼活動前 3 名
    fillStrokeRoundRect(ctx, t2X, t3Y, tileW, tileH, 20, '#FAF6F0', '#E8E0D5', 2);
    ctx.fillStyle = '#6E665C';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillText('最常進行的用眼活動 Top 3', t2X + 22, t3Y + 16);

    if (metrics.topActivities.length === 0) {
      ctx.fillStyle = '#8C8377';
      ctx.font = `600 22px ${FONT_FAMILY}`;
      ctx.fillText('此區間尚無活動標籤紀錄', t2X + 22, t3Y + 62);
    } else {
      ctx.font = `700 21px ${FONT_FAMILY}`;
      metrics.topActivities.forEach((act, idx) => {
        const rowY = t3Y + 46 + idx * 24;
        ctx.fillStyle = '#2D2A26';
        ctx.textAlign = 'left';
        ctx.fillText(fitSingleLine(ctx, `${idx + 1}. ${act.name}`, 310), t2X + 22, rowY);
        ctx.fillStyle = '#6E665C';
        ctx.textAlign = 'right';
        ctx.fillText(`${act.count} 次`, t2X + tileW - 22, rowY);
      });
      ctx.textAlign = 'left';
    }

    // 附註列：配合度異常與皮膚狀況統計
    const noteY = t3Y + tileH + 18;
    fillStrokeRoundRect(ctx, startX, noteY, w - 64, 52, 14, '#FFF9E8', '#F3DC9F', 1.8);
    ctx.fillStyle = '#7A5610';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    const noteText = `觀察附註：會偷看／拉扯／抗拒共 ${data.behaviorIssueCount} 次　｜　眼周泛紅／過敏共 ${data.skinIssueCount} 次`;
    ctx.fillText(fitSingleLine(ctx, noteText, w - 96), startX + 20, noteY + 14);
  }

  /**
   * (c) 直接於 Canvas 繪製左右眼「戴鏡矯正視力」雙折線圖
   */
  function drawVisualAcuitySection(ctx, data) {
    const x = 52;
    const y = 664;
    const w = 976;
    const h = 442;

    fillStrokeRoundRect(ctx, x, y, w, h, 28, '#FFFFFF', '#E8E0D5', 2);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText('視力成長曲線（戴鏡矯正視力）', x + 32, y + 26);

    // 圖例（右上）
    ctx.font = `700 22px ${FONT_FAMILY}`;
    // 左眼圖例
    ctx.fillStyle = '#4A90E2';
    ctx.beginPath();
    ctx.arc(x + w - 252, y + 40, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2D2A26';
    ctx.fillText('左眼', x + w - 236, y + 29);
    // 右眼圖例
    ctx.fillStyle = '#F5A623';
    ctx.beginPath();
    ctx.arc(x + w - 134, y + 40, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2D2A26';
    ctx.fillText('右眼', x + w - 118, y + 29);

    const plotX = x + 94;
    const plotY = y + 88;
    const plotW = w - 138;
    const plotH = 286;

    // 無有效矯正視力紀錄時顯示友善提示，絕不報錯
    if (!data.vaPoints || data.vaPoints.length === 0) {
      fillStrokeRoundRect(ctx, x + 32, plotY, w - 64, plotH + 36, 20, '#FAF8F5', '#E8E0D5', 1.8);
      ctx.fillStyle = '#6E665C';
      ctx.font = `700 26px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText('尚無戴鏡矯正視力紀錄', x + w / 2, plotY + 122);
      ctx.font = `500 22px ${FONT_FAMILY}`;
      ctx.fillText('請先至「看診紀錄」頁籤新增戴鏡矯正視力，即可自動繪製成長曲線', x + w / 2, plotY + 168);
      ctx.textAlign = 'left';
      return;
    }

    // 繪製 Y 軸刻度與水平格線（0.0 ～ 1.2，每格 0.2）
    const yMin = 0.0;
    const yMax = 1.2;
    const steps = 6;
    ctx.font = `600 20px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    for (let i = 0; i <= steps; i++) {
      const val = (yMax * (steps - i)) / steps;
      const lineY = plotY + (plotH * i) / steps;

      ctx.strokeStyle = i === steps ? '#C8BFB2' : '#ECE6DC';
      ctx.lineWidth = i === steps ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(plotX, lineY);
      ctx.lineTo(plotX + plotW, lineY);
      ctx.stroke();

      ctx.fillStyle = '#6E665C';
      ctx.fillText(val.toFixed(1), plotX - 14, lineY);
    }

    const points = data.vaPoints;
    const count = points.length;
    const padX = count === 1 ? plotW / 2 : 46;
    const usableW = Math.max(1, plotW - padX * 2);

    const getX = (idx) => (count === 1 ? plotX + plotW / 2 : plotX + padX + (usableW * idx) / (count - 1));
    const getY = (val) => {
      const clamped = Math.max(yMin, Math.min(yMax, val));
      return plotY + plotH - ((clamped - yMin) / (yMax - yMin)) * plotH;
    };

    // 繪製單一折線與資料點
    const drawSeries = (key, color, isLeft) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      let started = false;
      points.forEach((p, idx) => {
        if (p[key] === null) return;
        const px = getX(idx);
        const py = getY(p[key]);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      });
      if (started) ctx.stroke();

      // 資料點與數值標籤
      ctx.font = `800 20px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      points.forEach((p, idx) => {
        if (p[key] === null) return;
        const px = getX(idx);
        const py = getY(p[key]);

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();

        // 避免左右眼數值接近時標籤重疊
        const otherVal = isLeft ? p.right : p.left;
        const closeToOther = otherVal !== null && Math.abs(p[key] - otherVal) < 0.12;
        let offsetY = -24;
        if (closeToOther) {
          offsetY = isLeft ? -24 : 26;
        } else if (py < plotY + 28) {
          offsetY = 26;
        }

        const labelStr = p[key].toFixed(2).replace(/0$/, '');
        ctx.fillStyle = isLeft ? '#2F6DB8' : '#C97E0B';
        ctx.fillText(labelStr, px, py + offsetY);
      });
    };

    drawSeries('left', '#4A90E2', true);
    drawSeries('right', '#F5A623', false);

    // X 軸日期標籤（自動避免過密重疊）
    ctx.fillStyle = '#6E665C';
    ctx.font = `600 19px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const maxLabels = 7;
    const step = count > maxLabels ? Math.ceil(count / maxLabels) : 1;

    points.forEach((p, idx) => {
      if (idx !== 0 && idx !== count - 1 && idx % step !== 0) return;
      const parts = String(p.date || '').split('-');
      const shortDate = parts.length === 3 ? `${parts[0].slice(2)}/${parts[1]}/${parts[2]}` : p.date;
      ctx.fillText(shortDate, getX(idx), plotY + plotH + 16);
    });

    if (count === 1) {
      ctx.fillStyle = '#8C8377';
      ctx.font = `500 18px ${FONT_FAMILY}`;
      ctx.fillText('（目前為 1 筆紀錄，新增第 2 筆回診後將連成趨勢折線）', plotX + plotW / 2, plotY + plotH + 42);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  /**
   * 組合單眼驗光度數文字
   */
  function formatEyeRxText(label, myopia, hyperopia, astigmatism) {
    const parts = [];
    if (myopia) parts.push(`近視 ${myopia}`);
    if (hyperopia) parts.push(`遠視 ${hyperopia}`);
    if (astigmatism) parts.push(`散光 ${astigmatism}`);
    return parts.length > 0 ? `${label}：${parts.join('／')}` : `${label}：未填寫`;
  }

  /**
   * (d) 繪製最近一次看診紀錄摘要卡片
   */
  function drawLatestVisitSection(ctx, data) {
    const x = 52;
    const y = 1130;
    const w = 976;
    const h = 412;

    fillStrokeRoundRect(ctx, x, y, w, h, 28, '#FFFFFF', '#E8E0D5', 2);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2D2A26';
    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText('最近一次看診紀錄摘要', x + 32, y + 26);

    const visit = data.latestVisit;
    if (!visit) {
      fillStrokeRoundRect(ctx, x + 32, y + 82, w - 64, 298, 20, '#FAF8F5', '#E8E0D5', 1.8);
      ctx.fillStyle = '#6E665C';
      ctx.font = `700 26px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText('尚無眼科看診紀錄', x + w / 2, y + 194);
      ctx.font = `500 22px ${FONT_FAMILY}`;
      ctx.fillText('於「看診紀錄」頁籤新增後，將自動顯示最新診所、度數與醫囑', x + w / 2, y + 240);
      ctx.textAlign = 'left';
      return;
    }

    // 散瞳驗光標籤（右上）
    const cycloText = visit.is_cycloplegic ? '散瞳驗光' : '一般驗光';
    const cycloBg = visit.is_cycloplegic ? '#EDF4FC' : '#F4EFE8';
    const cycloBorder = visit.is_cycloplegic ? '#BBD6F5' : '#E8E0D5';
    const cycloColor = visit.is_cycloplegic ? '#2F6DB8' : '#6E665C';
    ctx.font = `700 21px ${FONT_FAMILY}`;
    const pillW = ctx.measureText(cycloText).width + 36;
    const pillX = x + w - 32 - pillW;
    fillStrokeRoundRect(ctx, pillX, y + 24, pillW, 40, 20, cycloBg, cycloBorder, 2);
    ctx.fillStyle = cycloColor;
    ctx.textAlign = 'center';
    ctx.fillText(cycloText, pillX + pillW / 2, y + 33);
    ctx.textAlign = 'left';

    // 第一列：就診日期與診所
    const clinicText = visit.clinic_name ? `就診診所：${visit.clinic_name}` : '就診診所：未填寫';
    ctx.fillStyle = '#5D554B';
    ctx.font = `700 23px ${FONT_FAMILY}`;
    ctx.fillText(
      fitSingleLine(ctx, `就診日期：${visit.visit_date}　｜　${clinicText}`, w - 64),
      x + 32,
      y + 76
    );

    // 第二列：左右眼矯正視力 + 驗光度數卡片（並排）
    const boxY = y + 116;
    const boxW = 446;
    const boxH = 104;

    // 右眼卡片
    fillStrokeRoundRect(ctx, x + 32, boxY, boxW, boxH, 18, '#FEF5E6', '#F7DAB0', 2);
    ctx.fillStyle = '#C97E0B';
    ctx.font = `700 21px ${FONT_FAMILY}`;
    ctx.fillText(`右眼戴鏡矯正：${visit.va_right_corrected || '未填寫'}`, x + 52, boxY + 18);
    ctx.fillStyle = '#2D2A26';
    ctx.font = `600 20px ${FONT_FAMILY}`;
    const rightRxStr = formatEyeRxText(
      '驗光',
      visit.rx_right_myopia,
      visit.rx_right_hyperopia,
      visit.rx_right_astigmatism
    );
    ctx.fillText(fitSingleLine(ctx, rightRxStr, boxW - 40), x + 52, boxY + 58);

    // 左眼卡片
    const leftBoxX = x + 32 + boxW + 20;
    fillStrokeRoundRect(ctx, leftBoxX, boxY, boxW, boxH, 18, '#EDF4FC', '#C7DFF9', 2);
    ctx.fillStyle = '#2F6DB8';
    ctx.font = `700 21px ${FONT_FAMILY}`;
    ctx.fillText(`左眼戴鏡矯正：${visit.va_left_corrected || '未填寫'}`, leftBoxX + 20, boxY + 18);
    ctx.fillStyle = '#2D2A26';
    ctx.font = `600 20px ${FONT_FAMILY}`;
    const leftRxStr = formatEyeRxText(
      '驗光',
      visit.rx_left_myopia,
      visit.rx_left_hyperopia,
      visit.rx_left_astigmatism
    );
    ctx.fillText(fitSingleLine(ctx, leftRxStr, boxW - 40), leftBoxX + 20, boxY + 58);

    // 第三列：醫師建議（自動換行，最多 4 行，超出加省略號）
    const adviceY = boxY + boxH + 16;
    fillStrokeRoundRect(ctx, x + 32, adviceY, w - 64, 152, 18, '#FAF8F5', '#E8E0D5', 1.8);
    ctx.fillStyle = '#6E665C';
    ctx.font = `700 20px ${FONT_FAMILY}`;
    ctx.fillText('醫師建議與處置：', x + 52, adviceY + 14);

    ctx.fillStyle = '#2D2A26';
    ctx.font = `500 21px ${FONT_FAMILY}`;
    const adviceContent = visit.doctor_advice || '尚無填寫醫師建議';
    drawWrappedText(ctx, adviceContent, x + 52, adviceY + 44, w - 104, 26, 4);
  }

  /**
   * (e) 繪製頁尾
   */
  function drawFooterSection(ctx, data) {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8C8377';
    ctx.font = `600 22px ${FONT_FAMILY}`;
    ctx.fillText(
      `亮眼小隊 EyePatchPal　｜　圖卡產生時間：${data.generatedAtText}`,
      CARD_WIDTH / 2,
      1582
    );
  }

  /**
   * 離屏繪製 1080 x 1620 PNG 圖卡，回傳 { dataUrl, filename, generatedAtText }
   */
  function generateSummaryCard(rangeKey) {
    const data = collectSummaryData(rangeKey);
    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH;
    canvas.height = CARD_HEIGHT;
    const ctx = canvas.getContext('2d');

    // 整體底色（護眼米白）
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    drawHeaderSection(ctx, data);
    drawOverviewSection(ctx, data);
    drawVisualAcuitySection(ctx, data);
    drawLatestVisitSection(ctx, data);
    drawFooterSection(ctx, data);

    const dataUrl = canvas.toDataURL('image/png');
    return {
      dataUrl,
      filename: data.filename,
      generatedAtText: data.generatedAtText,
    };
  }

  /**
   * 將 PNG DataURL 轉為 File 物件（供 Web Share API 使用）
   */
  function dataUrlToPngFile(dataUrl, filename) {
    const parts = dataUrl.split(',');
    const byteString = global.atob(parts[1]);
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'image/png' });
    return new File([blob], filename, { type: 'image/png' });
  }

  EyeCare.SummaryCard = {
    CARD_WIDTH,
    CARD_HEIGHT,
    collectSummaryData,
    generateSummaryCard,
    dataUrlToPngFile,
  };
})(window);
