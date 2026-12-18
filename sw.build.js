/**
 * NHÀ MÁY NGỌC SƠN THANH HÓA - Service Worker
 * Cho phép ứng dụng hoạt động hoàn toàn OFFLINE trên Android/iOS
 * Chiến lược: Cache First - cập nhật nền (stale-while-revalidate)
 */

const CACHE_NAME = 'nha-may-ngoc-son-b53699b347c';
const APP_SHELL = [
  './',
  './index.html',
  './styles-46d87139b5.css',
  './assets/main-56LO4URV.js',
  './assets/chunk-2IMNWGES.js',
  './assets/chunk-2WCQX25U.js',
  './assets/chunk-33YHANOQ.js',
  './assets/chunk-4CPJIRQH.js',
  './assets/chunk-5SFFUVPG.js',
  './assets/chunk-5U3ELALP.js',
  './assets/chunk-5ZZ2BHZF.js',
  './assets/chunk-BC6DMQ2N.js',
  './assets/chunk-D3I7NUAA.js',
  './assets/chunk-DBDAX2IC.js',
  './assets/chunk-DKJKI6OL.js',
  './assets/chunk-FGMUVFG3.js',
  './assets/chunk-HY5JBCDI.js',
  './assets/chunk-HYH64NKU.js',
  './assets/chunk-IYEUJZOP.js',
  './assets/chunk-JKCUWZF4.js',
  './assets/chunk-K3USAMSK.js',
  './assets/chunk-KHKWNZ7A.js',
  './assets/chunk-KNQ76PY4.js',
  './assets/chunk-LLXD6NIR.js',
  './assets/chunk-TN2IN2SO.js',
  './assets/chunk-XRWCSTWL.js',
  './manifest.json',
  './firebase-config.js',
  './vendor/chart.umd.js',
  './vendor/chartjs-plugin-zoom.min.js',
  './vendor/firebase-app-compat.js',
  './vendor/firebase-auth-compat.js',
  './vendor/firebase-firestore-compat.js',
  './vendor/hammer.min.js',
  './vendor/lucide.min.js',
  './vendor/xlsx.full.min.js',
  './icons/backup-bamboo/icon-192.png',
  './icons/backup-bamboo/icon-512.png',
  './icons/backup-bamboo/icon-maskable-192.png',
  './icons/backup-bamboo/icon-maskable-512.png',
  './icons/bambu-wordmark.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/loading/FX sheet.png',
  './icons/loading/bamboo.png',
  './icons/loading/character.png',
  './icons/loading/tre-sprite.png'
];

// Tự động thêm tất cả font woff2 vào APP_SHELL
// (các font được tải về local trong thư mục fonts/)
const FONT_FILES = [
  './fonts/font_1.woff2',
  './fonts/font_10.woff2',
  './fonts/font_11.woff2',
  './fonts/font_12.woff2',
  './fonts/font_13.woff2',
  './fonts/font_2.woff2',
  './fonts/font_3.woff2',
  './fonts/font_4.woff2',
  './fonts/font_5.woff2',
  './fonts/font_6.woff2',
  './fonts/font_7.woff2',
  './fonts/font_8.woff2',
  './fonts/font_9.woff2',
  './fonts/fonts.css'
];

const ALL_CACHE_URLS = [...APP_SHELL, ...FONT_FILES];

// ─── INSTALL: Pre-cache toàn bộ ứng dụng ───────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Đang cache toàn bộ tài nguyên ứng dụng...');
        return Promise.allSettled(
          ALL_CACHE_URLS.map((url) => cache.add(url))
        );
      })
      .then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE: Dọn cache cũ ─────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// ─── FETCH: Network First cho HTML/JS/CSS, Cache First cho tài nguyên tĩnh ───
// Lý do: tránh trường hợp Service Worker trả về index.html / app cũ từ cache
// khiến trang trắng vĩnh viễn sau khi cập nhật code.
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Chỉ xử lý GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Bỏ qua các request không phải http/https
  if (!url.protocol.startsWith('http')) return;
  // Bỏ qua request tới Firebase cloud (không cache)
  if (url.hostname.includes('googleapis.com') || url.hostname.includes('gstatic.com')) return;

  const isStatic = /\.(png|jpg|jpeg|gif|woff|woff2|ttf|ico)$/i.test(url.pathname)
    || url.pathname.includes('/vendor/')
    || url.pathname.includes('/fonts/');

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);

      // Tài nguyên tĩnh hiếm đổi: Cache First + revalidate nền
      if (isStatic && cached) {
        fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
        }).catch(() => {});
        return cached;
      }

      // Code ứng dụng: Network First -> offline mới rơi về cache.
      // SỬA LỖI 18/10/2026: GitHub Pages trả Cache-Control max-age=600 → `fetch`
      // mặc định có thể lấy bản JS trong HTTP CACHE (cũ) dù mạng tốt. Nay đọc
      // thẳng server (no-store) để máy KHÔNG chạy bundle cũ sau khi deploy.
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      } catch (err) {
        if (cached) return cached;   // OFFLINE -> dùng bản đã cache
        throw err;                   // Không có gì cả -> để trang báo lỗi tự nhiên
      }
    })()
  );
});

// ─── MESSAGE: Cập nhật cache thủ công ───────────────────────────
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});