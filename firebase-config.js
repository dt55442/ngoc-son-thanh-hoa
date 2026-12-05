// ============================================
// FIREBASE CONFIG - Chế độ ONLINE (đồng bộ Cloud)
// ============================================
// Ghi rõ: cấu hình này KHÔNG phải "mật khẩu nhạy cảm", nhưng nên giữ riêng tư.
// Ứng dụng vẫn chạy được OFFLINE (localStorage) khi không có kết nối/SDK.
// ============================================

window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyD5WRlDdQfRyaxXpkvBOlU9JbPziRL3nHA",
  authDomain: "quan-ly-nan-tre.firebaseapp.com",
  projectId: "quan-ly-nan-tre",
  storageBucket: "quan-ly-nan-tre.firebasestorage.app",
  messagingSenderId: "340370865322",
  appId: "1:340370865322:web:9b0b39ef401fe56349a4d3",
  environment: "production",
  // Email chủ sở hữu hệ thống - luôn có quyền Admin (phải KHỚP với isOwner() trong firestore.rules)
  ownerEmail: "dt55442@gmail.com"
};

window.__BAMBU_CLOUD_SYNC_FROZEN__ = false;
window.__BAMBOO_FIREBASE_READY__ = false;
window.__BAMBU_FIREBASE_INIT_ERROR__ = null;

(function () {
  try {
    if (window.firebase && window.firebase.initializeApp) {
      // Khởi tạo Firebase app (chỉ 1 lần)
      if (!window.firebase.apps || window.firebase.apps.length === 0) {
        window.firebase.initializeApp(window.FIREBASE_CONFIG);
      }
      window.__BAMBOO_FIREBASE_READY__ = true;
    } else {
      window.__BAMBOO_FIREBASE_READY__ = false;
      window.__BAMBU_FIREBASE_INIT_ERROR__ = 'Firebase SDK unavailable';
    }
  } catch (e) {
    window.__BAMBOO_FIREBASE_READY__ = false;
    window.__BAMBU_FIREBASE_INIT_ERROR__ = (e && e.message) ? e.message : String(e);
  }
})();