/**
 * timer.js — 鎖屏安全時間戳記計時器引擎
 * 嚴格遵守 SPEC.md 4.1.2：
 * - 嚴禁使用 setInterval 逐秒 +1 累計秒數
 * - running: elapsedMs = Date.now() - start_timestamp - paused_total_ms
 * - paused:  elapsedMs = last_pause_timestamp - start_timestamp - paused_total_ms
 * - 監聽 visibilitychange 與 focus，解鎖返回立即重算
 */
(function (global) {
  'use strict';

  const EyeCare = (global.EyeCare = global.EyeCare || {});

  let tickIntervalId = null;
  let onTickCallback = null;
  let onStateChangeCallback = null;
  let onActiveSyncResultCallback = null;

  /**
   * 非同步推送 ActiveSession 至雲端（離線優先：永不阻斷本機計時）
   */
  function syncActiveInBackground(session) {
    if (!EyeCare.Storage || typeof EyeCare.Storage.pushActiveSessionToCloud !== 'function') {
      return;
    }
    if (!EyeCare.Storage.isCloudConfigured()) {
      return;
    }
    EyeCare.Storage.pushActiveSessionToCloud(session).then((res) => {
      if (typeof onActiveSyncResultCallback === 'function') {
        onActiveSyncResultCallback(res);
      }
      if (res && res.ok) {
        refreshFromStorage();
      }
    });
  }

  /**
   * 依目前 localStorage 的 ActiveSession 重新整理計時器狀態（跨裝置接力用）
   */
  function refreshFromStorage() {
    const session = EyeCare.Storage.getActiveSession();
    ensureTicker();
    emitTick();
    emitStateChange(session);
    return session;
  }

  /**
   * 依時間戳記公式即時計算實際經過毫秒數
   */
  function getElapsedMs(session, nowMs) {
    if (!session || session.status === 'idle' || !session.start_timestamp) {
      return 0;
    }
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    const pausedTotal = Number(session.paused_total_ms) || 0;

    if (session.status === 'running') {
      return Math.max(0, now - session.start_timestamp - pausedTotal);
    }
    if (session.status === 'paused') {
      const pauseRef = session.last_pause_timestamp || now;
      return Math.max(0, pauseRef - session.start_timestamp - pausedTotal);
    }
    return 0;
  }

  /**
   * 計算目前已累計的總暫停毫秒數（含正在暫停中的這一段）
   */
  function getTotalPausedMs(session, nowMs) {
    if (!session || session.status === 'idle') return 0;
    const basePaused = Number(session.paused_total_ms) || 0;
    if (session.status === 'paused' && session.last_pause_timestamp) {
      const now = typeof nowMs === 'number' ? nowMs : Date.now();
      return basePaused + Math.max(0, now - session.last_pause_timestamp);
    }
    return basePaused;
  }

  /**
   * 將毫秒格式化為 HH:MM:SS
   */
  function formatDurationHMS(ms) {
    const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const { pad2 } = EyeCare.DateUtils;
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }

  /**
   * 將毫秒格式化為友善的「X 分 Y 秒」
   */
  function formatPausedText(ms) {
    const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
    if (totalSeconds < 60) {
      return `${totalSeconds} 秒`;
    }
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return seconds > 0 ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分鐘`;
  }

  function stopTicker() {
    if (tickIntervalId !== null) {
      global.clearInterval(tickIntervalId);
      tickIntervalId = null;
    }
  }

  function emitTick() {
    if (typeof onTickCallback === 'function') {
      const session = EyeCare.Storage.getActiveSession();
      onTickCallback(session, getElapsedMs(session));
    }
  }

  function emitStateChange(session) {
    if (typeof onStateChangeCallback === 'function') {
      onStateChangeCallback(session, getElapsedMs(session));
    }
  }

  function ensureTicker() {
    stopTicker();
    const session = EyeCare.Storage.getActiveSession();
    if (session.status === 'running' || session.status === 'paused') {
      // 僅用於刷新畫面顯示，實際秒數完全由 Date.now() 時間戳記公式計算
      tickIntervalId = global.setInterval(emitTick, 250);
    }
  }

  /**
   * 開始新一次計時
   */
  function start(patchedEye) {
    const eye = patchedEye === 'right' ? 'right' : 'left';
    const now = Date.now();
    const session = EyeCare.Storage.saveActiveSession({
      session_id: EyeCare.Storage.generateId('sess'),
      patched_eye: eye,
      status: 'running',
      start_timestamp: now,
      paused_total_ms: 0,
      last_pause_timestamp: 0,
    });
    ensureTicker();
    emitStateChange(session);
    syncActiveInBackground(session);
    return session;
  }

  /**
   * 暫停計時（例如孩子午睡）
   */
  function pause() {
    const current = EyeCare.Storage.getActiveSession();
    if (current.status !== 'running') return current;
    const now = Date.now();
    const session = EyeCare.Storage.saveActiveSession({
      ...current,
      status: 'paused',
      last_pause_timestamp: now,
    });
    ensureTicker();
    emitStateChange(session);
    syncActiveInBackground(session);
    return session;
  }

  /**
   * 繼續計時
   */
  function resume() {
    const current = EyeCare.Storage.getActiveSession();
    if (current.status !== 'paused') return current;
    const now = Date.now();
    const pausedDelta = current.last_pause_timestamp
      ? Math.max(0, now - current.last_pause_timestamp)
      : 0;
    const session = EyeCare.Storage.saveActiveSession({
      ...current,
      status: 'running',
      paused_total_ms: (Number(current.paused_total_ms) || 0) + pausedDelta,
      last_pause_timestamp: 0,
    });
    ensureTicker();
    emitStateChange(session);
    syncActiveInBackground(session);
    return session;
  }

  /**
   * 取得結算快照（不立刻清除 session，讓使用者取消結算彈窗時還能回到計時畫面）
   */
  function buildFinishSnapshot() {
    const session = EyeCare.Storage.getActiveSession();
    if (session.status === 'idle' || !session.start_timestamp) {
      return null;
    }
    const now = Date.now();
    const elapsedMs = getElapsedMs(session, now);
    const effectiveEndMs =
      session.status === 'paused' && session.last_pause_timestamp
        ? session.last_pause_timestamp
        : now;
    const durationMin = Math.max(1, Math.round(elapsedMs / 60000));
    const { getLocalDateString, getLocalTimeString } = EyeCare.DateUtils;

    return {
      session_id: session.session_id,
      patched_eye: session.patched_eye,
      date: getLocalDateString(new Date(session.start_timestamp)),
      start_time: getLocalTimeString(new Date(session.start_timestamp)),
      end_time: getLocalTimeString(new Date(effectiveEndMs)),
      duration_min: durationMin,
      elapsed_ms: elapsedMs,
    };
  }

  /**
   * 重設並結束當前 ActiveSession（於儲存紀錄或放棄計時時呼叫）
   */
  function reset() {
    stopTicker();
    const session = EyeCare.Storage.saveActiveSession(
      EyeCare.Storage.getDefaultActiveSession()
    );
    emitStateChange(session);
    syncActiveInBackground(session);
    return session;
  }

  /**
   * 初始化計時器並綁定鎖屏／切回前景重算監聽
   */
  function init({ onTick, onStateChange, onActiveSyncResult }) {
    onTickCallback = onTick;
    onStateChangeCallback = onStateChange;
    onActiveSyncResultCallback = onActiveSyncResult;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshFromStorage();
      }
    });

    global.addEventListener('focus', () => {
      emitTick();
    });

    refreshFromStorage();
  }

  EyeCare.Timer = {
    init,
    start,
    pause,
    resume,
    reset,
    refreshFromStorage,
    buildFinishSnapshot,
    getElapsedMs,
    getTotalPausedMs,
    formatDurationHMS,
    formatPausedText,
  };
})(window);
