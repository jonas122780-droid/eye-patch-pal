/**
 * sw.js — 亮眼小隊輕量 Service Worker（Milestone 4）
 *
 * 注意事項：
 * - 所有靜態資源一律使用相對路徑（./），完全相容 GitHub Pages 子目錄部署。
 * - 所有 POST 請求與 Google Apps Script API 一律採 Network-only（略過快取）。
 * - 日後更新前端程式碼時，請務必遞增下方 CACHE_VERSION 版本號。
 */

const CACHE_VERSION = 'eyepatchpal-v3.0.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './css/style.css',
  './js/storage.js',
  './js/timer.js',
  './js/backup.js',
  './js/charts.js',
  './js/summaryCard.js',
  './js/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 所有非 GET（包含對 GAS API 的 POST 請求）一律直接走網路，絕不快取
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Google Apps Script 端點一律略過快取（Network-only）
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  // 同網域靜態資源：導覽請求採 Network-First（離線退回快取）；其他資源採 Cache-First 並背景更新
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request)
          .then((networkResp) => {
            if (networkResp && networkResp.ok) {
              const clone = networkResp.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put('./index.html', clone));
            }
            return networkResp;
          })
          .catch(() => caches.match('./index.html'))
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((networkResp) => {
            if (networkResp && networkResp.ok) {
              const clone = networkResp.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
            }
            return networkResp;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
