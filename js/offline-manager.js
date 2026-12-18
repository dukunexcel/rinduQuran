const OFFLINE_CACHE_NAME = 'fun-tahfidh-offline-v1';

function createOfflineManager(state, callbacks) {
  const { onConnectivityChange, onOutsideTap } = callbacks;

  function refreshOnlineFlag() {
    if (state.forcedOffline) {
      state.isOnline = false;
      return false;
    }
    const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    state.isOnline = Boolean(navOnline);
    return state.isOnline;
  }

  function setForcedOffline(forceOffline) {
    state.forcedOffline = Boolean(forceOffline);
    refreshOnlineFlag();
    if (typeof onConnectivityChange === 'function') {
      onConnectivityChange(state.isOnline);
    }
  }

  function syncConnectivityUI() {
    const online = refreshOnlineFlag();
    const banner = document.getElementById('offlineBanner');
    if (banner) {
      banner.classList.toggle('hidden', online);
    }

    const suaraHubBtn = document.getElementById('hubSuaraBtn');
    const suaraTag = document.getElementById('suaraOfflineTag');
    if (suaraHubBtn) {
      suaraHubBtn.classList.toggle('disabled-offline', !online);
      suaraHubBtn.setAttribute('aria-disabled', String(!online));
    }
    if (suaraTag) {
      suaraTag.classList.toggle('hidden', online);
    }

    const isDoa = Boolean(state.arena && state.arena.isDoa);
    const isBaca = Boolean(state.arena && state.arena.isBacaTikrar);

    document.querySelectorAll('#qariPlayBtn, .qari-pill').forEach(btn => {
      if (isDoa) {
        btn.classList.add('hidden');
        return;
      }
      btn.classList.remove('hidden');
      btn.classList.toggle('disabled-offline', !online);
      btn.disabled = !online;
      if (!online) {
        btn.classList.remove('playing');
        btn.textContent = isBaca ? '🔇 Offline' : '🔇 Dengarkan';
      } else if (!isBaca && !state.isPlayingQari) {
        btn.textContent = '🔊 Dengarkan';
      }
    });

    const micBtn = document.getElementById('micToggleBtn');
    if (micBtn) {
      micBtn.classList.toggle('disabled-offline', !online);
      micBtn.disabled = !online;
      if (!online) {
        micBtn.innerHTML = '🚫 Suara Butuh Internet';
      } else if (!state.isListening) {
        micBtn.innerHTML = isBaca
          ? '🎙️ Baca dengan Suara'
          : '🎙️ Mulai Baca Halaman Ini';
      }
    }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (state.wakeLock && !state.wakeLock.released) return;
      state.wakeLock = await navigator.wakeLock.request('screen');
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
      });
    } catch (e) {
      // Abaikan jika browser membatasi Wake Lock
    }
  }

  async function downloadJuzPackage(juzObj, juzPages, onProgress) {
    if (!refreshOnlineFlag()) {
      throw new Error('Tidak ada koneksi internet untuk mengunduh paket juz.');
    }
    if (!('caches' in window)) {
      throw new Error('Browser tidak mendukung Cache Storage offline.');
    }

    const cache = await caches.open(OFFLINE_CACHE_NAME);
    const key = pad2(juzObj.juz);
    const bundleUrl = `data/juz/juz-${key}.json`;
    const urlsToCache = [];

    const juzRes = await fetch(bundleUrl, { cache: 'no-store' });
    if (!juzRes.ok) {
      throw new Error(`File ${bundleUrl} tidak ditemukan.`);
    }

    const juzJson = await juzRes.clone().json();
    await cache.put(bundleUrl, juzRes);

    const audioUrls = new Set();
    (juzJson.pages || []).forEach(pg => {
      (pg.lines || []).forEach(ln => {
        if (ln.s && ln.a) {
          const vKey = `${ln.s}:${ln.a}`;
          const mapped = pg.audioMap && pg.audioMap[vKey];
          audioUrls.add(mapped || `https://verses.quran.com/Alafasy/mp3/${pad3(ln.s)}${pad3(ln.a)}.mp3`);
        }
      });
    });

    audioUrls.forEach(u => urlsToCache.push(u));
    const uniqueUrls = Array.from(new Set(urlsToCache));
    let done = 0;

    for (const url of uniqueUrls) {
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (resp && resp.ok) {
          await cache.put(url, resp);
        }
      } catch (e) {
        // Lewati URL eksternal jika gagal saat batch unduh
      }
      done++;
      if (typeof onProgress === 'function') {
        onProgress(done, uniqueUrls.length);
      }
    }

    return uniqueUrls.length;
  }

  function setupListeners() {
    refreshOnlineFlag();
    syncConnectivityUI();

    const notify = () => {
      refreshOnlineFlag();
      if (typeof onConnectivityChange === 'function') {
        onConnectivityChange(state.isOnline);
      }
      syncConnectivityUI();
    };

    window.addEventListener('online', notify);
    window.addEventListener('offline', notify);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        notify();
        requestWakeLock();
      }
    });

    const handleGesture = (ev) => {
      if (!state.wakeLock) requestWakeLock();
      if (typeof onOutsideTap === 'function') onOutsideTap(ev);
    };
    document.addEventListener('pointerdown', handleGesture, { passive: true });
    document.addEventListener('touchstart', handleGesture, { passive: true });
  }

  return {
    refreshOnlineFlag,
    setForcedOffline,
    syncConnectivityUI,
    requestWakeLock,
    downloadJuzPackage,
    setupListeners
  };
}
