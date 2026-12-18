/**
 * NHÀ MÁY NGỌC SƠN THANH HÓA - Service Worker
 * Cho phép ứng dụng hoạt động hoàn toàn OFFLINE trên Android/iOS
 * Chiến lược: Cache First - cập nhật nền (stale-while-revalidate)
 */

const CACHE_NAME = 'nha-may-ngoc-son-v606';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './js/main.js',
  './js/module-loader.js', // Giai đoạn 2: lazy-load module theo tab
  './js/cleanup.js', // Giai đoạn 3: resource management
  './js/cleanup2.js', // Giai đoạn 3: cleanup functions
  './js/virtual-scroll.js', // Giai đoạn 3: virtual scrolling
  './js/capacity-worker.js', // Giai đoạn 3: web worker for capacity
  './js/xlsx-lazy.js', // NẠP TRỄ SheetJS (boot nhanh — 11/2026); xlsx.full.min.js vẫn precache để dùng OFFLINE
  './js/loading.js',
  './js/repo.js',
  './js/storage-audit.js', // CÔNG CỤ "BỘ NHỚ MÁY" — đo + dọn bộ nhớ localStorage (17/11/2026)
  './js/monthly-domain.js',
  './js/record-merge.js',
  './js/storage-diagnostics.js',
  './js/storage-adapter.js',
  './js/state.js',
  './js/sys-settings.js',
  './js/storage.js',
  './js/auth.js',
  './js/auth-ui.js',
  './js/cloud.js',
  './js/photo-sync.js',
  './js/autobackup.js',
  './js/history.js',
  './js/utils.js',
  './js/x2-pool.js',
  './js/x2-phu-pham.js',
  './js/lunar.js',
  './js/events.js',
  './js/kanban.js',
  './js/kiln.js',
  './js/capacity.js',
  './js/leadership-dashboard.js',
  './js/trace.js',
  './js/dashboard.js',
  './js/batch-modals.js',
  './js/export-xlsx.js',
  './js/report-specs.js',
  './js/rate-center.js',
  './js/report-center.js',
  './js/planning.js',
  './js/press.js',
  './js/materials.js',
  './js/chart-stems.js',
  './js/suppliers.js',
  './js/qc.js',
  './js/mech-work.js',
  './js/qc-final.js',
  './js/qc-press.js',
  './js/x2-incidents.js',
  './js/hr.js',
  './js/hr-payroll.js',
  './js/hr-overtime.js',
  './js/hr-ci.js',
'./js/hr-board.js',
'./js/hr-employees.js',
'./js/hr-leaves.js',
'./js/hr-attendance.js',
'./js/hr-shell.js',
  './js/theme.js',
  './firebase-config.js',
  './manifest.json',
  './vendor/lucide.min.js',
  './vendor/chart.umd.js',
  './vendor/hammer.min.js',
  './vendor/chartjs-plugin-zoom.min.js',
  './vendor/xlsx.full.min.js',
  './vendor/firebase-app-compat.js',
  './vendor/firebase-auth-compat.js',
  './vendor/firebase-firestore-compat.js',
  './fonts/fonts.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/bambu-wordmark.svg',
  './icons/loading/tre-sprite.png'
];

// Tự động thêm tất cả font woff2 vào APP_SHELL
// (các font được tải về local trong thư mục fonts/)
const FONT_FILES = [
  './fonts/font_1.woff2', './fonts/font_2.woff2', './fonts/font_3.woff2',
  './fonts/font_4.woff2', './fonts/font_5.woff2', './fonts/font_6.woff2',
  './fonts/font_7.woff2', './fonts/font_8.woff2', './fonts/font_9.woff2',
  './fonts/font_10.woff2', './fonts/font_11.woff2', './fonts/font_12.woff2',
  './fonts/font_13.woff2'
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