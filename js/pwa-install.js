// js/pwa-install.js
// Banner instal PWA dinamis (Android/Desktop + panduan iOS) dan ikon status Service Worker dinamis.

const pwaController = {
  deferredPrompt: null,
  waitingWorker: null,
  swState: 'idle', // 'idle' | 'ready' | 'installable' | 'installed' | 'update' | 'offline'
  DISMISS_KEY: 'fun_tahfidh_install_dismissed_at',
  DISMISS_DAYS: 7,

  isStandalone() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  },

  isIosSafari() {
    const ua = window.navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
    return isIos && isSafari;
  },

  isDismissedRecently() {
    try {
      const ts = Number(localStorage.getItem(this.DISMISS_KEY) || 0);
      if (!ts) return false;
      const elapsedDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
      return elapsedDays < this.DISMISS_DAYS;
    } catch (e) {
      return false;
    }
  },

  rememberDismiss() {
    try {
      localStorage.setItem(this.DISMISS_KEY, String(Date.now()));
    } catch (e) {}
  },

  getIcons() {
    return {
      install: `<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>`,
      update: `<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9 9 0 0 0-6.36 2.64L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9 9 0 0 0 6.36-2.64L21 16"/><path d="M16 16h5v5"/></svg>`,
      ready: `<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`,
      installed: `<svg viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="3"/><path d="M9.5 12l1.8 1.8 3.5-3.6"/></svg>`,
      offline: `<svg viewBox="0 0 24 24"><path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.85a10 10 0 0 1 5.17-2.69"/><path d="M16.72 11.06A10 10 0 0 1 19 12.85"/><path d="M12 20h.01"/></svg>`
    };
  },

  computeState() {
    if (this.waitingWorker) return 'update';
    if (!navigator.onLine) return 'offline';
    if (this.deferredPrompt) return 'installable';
    if (this.isStandalone()) return 'installed';
    return this.swState === 'ready' ? 'ready' : 'idle';
  },

  syncSwIcon() {
    const mode = this.computeState();
    const icons = this.getIcons();
    const metaMap = {
      update: {
        svg: icons.update,
        title: 'Pembaruan tersedia — ketuk untuk memuat versi terbaru',
        cls: 'is-update',
        badge: true
      },
      installable: {
        svg: icons.install,
        title: 'Pasang Fun Tahfidh ke layar utama',
        cls: 'is-installable',
        badge: true
      },
      offline: {
        svg: icons.offline,
        title: 'Mode Offline — data tersimpan tetap bisa dipakai',
        cls: 'is-offline',
        badge: false
      },
      installed: {
        svg: icons.installed,
        title: 'Aplikasi terpasang & siap dipakai',
        cls: 'is-installed',
        badge: false
      },
      ready: {
        svg: icons.ready,
        title: 'Service Worker aktif (siap offline)',
        cls: 'is-ready',
        badge: false
      },
      idle: {
        svg: icons.ready,
        title: 'Status aplikasi & offline',
        cls: '',
        badge: false
      }
    };

    const meta = metaMap[mode] || metaMap.idle;
    document.querySelectorAll('.pwa-sw-btn').forEach((btn) => {
      btn.classList.remove('is-update', 'is-installable', 'is-offline', 'is-installed', 'is-ready');
      if (meta.cls) btn.classList.add(meta.cls);
      btn.title = meta.title;
      btn.setAttribute('aria-label', meta.title);
      btn.innerHTML = `${meta.svg}${meta.badge ? '<span class="pwa-sw-dot" aria-hidden="true"></span>' : ''}`;
    });
  },

  handleSwIconClick() {
    const mode = this.computeState();
    if (mode === 'update') {
      this.applyUpdate();
      return;
    }
    if (mode === 'installable') {
      this.showInstallBanner(true);
      return;
    }
    if (mode === 'offline') {
      if (typeof showComboToast === 'function') showComboToast(2, 'Mode Offline Aktif');
      return;
    }
    if (this.isIosSafari() && !this.isStandalone()) {
      this.showInstallBanner(true);
      return;
    }
    if (typeof showComboToast === 'function') {
      showComboToast(2, mode === 'installed' ? 'Fun Tahfidh Terpasang' : 'Cache Offline Siap');
    }
  },

  showInstallBanner(force = false) {
    const banner = document.getElementById('pwaInstallBanner');
    if (!banner) return;
    if (this.isStandalone()) {
      banner.classList.add('hidden');
      return;
    }
    if (!force && this.isDismissedRecently()) return;

    const descEl = document.getElementById('pwaInstallDesc');
    const actionBtn = document.getElementById('pwaInstallBtn');

    if (this.deferredPrompt) {
      if (descEl) descEl.textContent = 'Pasang ke layar utama agar lebih cepat & nyaman saat offline.';
      if (actionBtn) {
        actionBtn.classList.remove('hidden');
        actionBtn.textContent = 'Pasang';
      }
      banner.classList.remove('hidden');
      return;
    }

    if (this.isIosSafari()) {
      if (descEl) descEl.textContent = 'Di Safari: ketuk Bagikan (↑), lalu pilih Tambah ke Layar Utama.';
      if (actionBtn) actionBtn.classList.add('hidden');
      banner.classList.remove('hidden');
    }
  },

  dismissInstallBanner() {
    const banner = document.getElementById('pwaInstallBanner');
    if (banner) banner.classList.add('hidden');
    this.rememberDismiss();
  },

  async triggerInstall() {
    if (!this.deferredPrompt) {
      this.showInstallBanner(true);
      return;
    }
    const promptEvent = this.deferredPrompt;
    this.deferredPrompt = null;
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted') {
        const banner = document.getElementById('pwaInstallBanner');
        if (banner) banner.classList.add('hidden');
        if (typeof showComboToast === 'function') showComboToast(3, 'Aplikasi Terpasang!');
      } else {
        this.dismissInstallBanner();
      }
    } catch (e) {
      this.dismissInstallBanner();
    } finally {
      this.syncSwIcon();
    }
  },

  showUpdateBanner() {
    const banner = document.getElementById('pwaUpdateBanner');
    if (banner) banner.classList.remove('hidden');
    this.syncSwIcon();
  },

  dismissUpdateBanner() {
    const banner = document.getElementById('pwaUpdateBanner');
    if (banner) banner.classList.add('hidden');
  },

  applyUpdate() {
    if (!this.waitingWorker) return;
    this.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  },

  init() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.syncSwIcon();
      this.showInstallBanner(false);
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      const banner = document.getElementById('pwaInstallBanner');
      if (banner) banner.classList.add('hidden');
      this.syncSwIcon();
    });

    window.addEventListener('online', () => this.syncSwIcon());
    window.addEventListener('offline', () => this.syncSwIcon());

    if (this.isIosSafari() && !this.isStandalone() && !this.isDismissedRecently()) {
      setTimeout(() => this.showInstallBanner(false), 1800);
    }

    if ('serviceWorker' in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });

      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./sw.js')
          .then((reg) => {
            this.swState = 'ready';
            this.syncSwIcon();

            if (reg.waiting) {
              this.waitingWorker = reg.waiting;
              this.showUpdateBanner();
            }

            reg.addEventListener('updatefound', () => {
              const newWorker = reg.installing;
              if (!newWorker) return;
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  this.waitingWorker = newWorker;
                  this.showUpdateBanner();
                }
              });
            });
          })
          .catch(() => {
            this.syncSwIcon();
          });
      });
    } else {
      this.syncSwIcon();
    }
  }
};

window.addEventListener('DOMContentLoaded', () => pwaController.init());
