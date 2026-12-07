// =========================================================================
// PWA：Service Worker 註冊、更新提示、安裝按鈕、離線狀態、捷徑參數
// =========================================================================
(function () {
  const banner = document.getElementById('update-banner');
  const installBtn = document.getElementById('btn-install');
  const offlineBadge = document.getElementById('badge-offline');
  let deferredPrompt = null;
  let waitingWorker = null;

  // ---- Service Worker ----
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        const showUpdate = (worker) => {
          waitingWorker = worker;
          banner.classList.remove('hidden');
        };
        if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(nw);
          });
        });
        // 每小時檢查一次更新
        setInterval(() => reg.update().catch(() => {}), 3600000);
      }).catch((err) => console.warn('Service Worker 註冊失敗：', err));

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        location.reload();
      });
    });
  }

  document.getElementById('btn-update').addEventListener('click', () => {
    if (waitingWorker) waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    banner.classList.add('hidden');
  });

  // ---- 安裝 App ----
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.classList.remove('hidden');
  });
  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => {
    installBtn.classList.add('hidden');
    if (typeof showToast === 'function') showToast('📲 已安裝到裝置，可從主畫面開啟！');
  });

  // ---- 離線／上線狀態 ----
  function updateOnline() {
    const offline = !navigator.onLine;
    offlineBadge.classList.toggle('hidden', !offline);
  }
  window.addEventListener('online', () => { updateOnline(); if (typeof showToast === 'function') showToast('🌐 已恢復網路連線'); });
  window.addEventListener('offline', () => { updateOnline(); if (typeof showToast === 'function') showToast('📴 目前為離線模式，已快取的內容仍可使用'); });
  updateOnline();

  // ---- App 捷徑參數（manifest shortcuts）----
  const params = new URLSearchParams(location.search);
  if (params.get('action') === 'today' && typeof syncToday === 'function') {
    setTimeout(syncToday, 600);
  }
  const tab = params.get('tab');
  if (tab) {
    const btn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
    if (btn) {
      if (typeof state !== 'undefined' && !state.rightOpen && typeof togglePanel === 'function') togglePanel('right');
      btn.click();
    }
  }
})();
