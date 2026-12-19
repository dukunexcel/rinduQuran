function createDataLoader(state, refreshOnlineFlag) {
  async function fetchJson(url, offlineMessage, missingMessage) {
    const res = await fetch(`${url}?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(refreshOnlineFlag() ? missingMessage : offlineMessage);
    }
    return res.json();
  }

  async function fetchMasterIndex() {
    try {
      const data = await fetchJson(
        'data/master-index.json',
        'Data daftar juz belum tersimpan di perangkat.',
        'File data/master-index.json belum tersedia.'
      );
      state.juzList = Array.isArray(data.juzList) ? data.juzList : [];
    } catch (e) {
      state.juzList = [];
    }
    return state.juzList;
  }

  async function fetchPageLabels() {
    try {
      const data = await fetchJson(
        'data/page-labels.json',
        'Konfigurasi nomor halaman belum tersimpan.',
        'File data/page-labels.json belum tersedia.'
      );
      state.pageLabelsConfig = data.juzConfig || {};
    } catch (e) {
      state.pageLabelsConfig = {};
    }
    return state.pageLabelsConfig;
  }

  async function getJuzBundle(juzNum) {
    const key = pad2(juzNum);
    if (!state.juzBundleCache) state.juzBundleCache = {};
    if (state.juzBundleCache[key]) return state.juzBundleCache[key];

    const json = await fetchJson(
      `data/juz/juz-${key}.json`,
      `Data Juz ${juzNum} belum tersimpan di perangkat (butuh koneksi internet).`,
      `File data/juz/juz-${key}.json belum tersedia.`
    );
    state.juzBundleCache[key] = json;
    if (Array.isArray(json.pages)) {
      state.juzMapCache[key] = { pages: json.pages };
    }
    return json;
  }

  async function getJuzMap(juzNum) {
    const key = pad2(juzNum);
    if (state.juzMapCache[key]) return state.juzMapCache[key];

    try {
      const bundle = await getJuzBundle(juzNum);
      if (bundle && Array.isArray(bundle.pages)) {
        const mapObj = { pages: bundle.pages };
        state.juzMapCache[key] = mapObj;
        return mapObj;
      }
    } catch (e) {
      // Lanjut ke fallback struktur folder lama jika ada
    }

    const json = await fetchJson(
      `data/juz-map/juz-${key}.json`,
      `Data halaman Juz ${juzNum} belum tersimpan di perangkat (butuh koneksi internet).`,
      `File data/juz-map/juz-${key}.json belum tersedia.`
    );
    state.juzMapCache[key] = json;
    return json;
  }

  async function getSurahData(surahNum) {
    const key = pad3(surahNum);
    if (state.surahCache[key]) return state.surahCache[key];

    if (state.juzBundleCache) {
      for (const bundle of Object.values(state.juzBundleCache)) {
        const trMap = bundle && bundle.translations && bundle.translations[String(Number(surahNum))];
        if (trMap && typeof trMap === 'object') {
          const ayatArr = Object.entries(trMap).map(([n, val]) => ({
            n: Number(n),
            id: (val && val.id) || '',
            tafsir: (val && (val.tafsir || val.id)) || ''
          }));
          const built = { ayat: ayatArr };
          state.surahCache[key] = built;
          return built;
        }
      }
    }

    const json = await fetchJson(
      `data/surah/${key}.json`,
      `Data arti/tafsir surah ${surahNum} belum tersimpan di perangkat.`,
      `File data/surah/${key}.json belum tersedia.`
    );
    state.surahCache[key] = json;
    return json;
  }

  async function getDoaData() {
    if (state.doaCache) return state.doaCache;
    const json = await fetchJson(
      'data/doa-khotmil-quran.json',
      'Data Doa Khotmil Qur\'an belum tersimpan di perangkat.',
      'File data/doa-khotmil-quran.json belum tersedia.'
    );
    state.doaCache = json;
    return json;
  }

  async function getSambungJuzData(juzNum) {
    const key = pad2(juzNum);
    if (!state.sambungCache) state.sambungCache = {};
    if (state.sambungCache[key]) return state.sambungCache[key];

    try {
      const bundle = await getJuzBundle(juzNum);
      if (bundle && Array.isArray(bundle.sambungRows)) {
        const sbObj = { juz: juzNum, rows: bundle.sambungRows };
        state.sambungCache[key] = sbObj;
        return sbObj;
      }
    } catch (e) {
      // Lanjut ke fallback struktur folder lama jika ada
    }

    const json = await fetchJson(
      `data/sambung-halaman/sh-juz-${key}.json`,
      `Data Sambung Halaman Juz ${juzNum} belum tersimpan di perangkat (butuh koneksi internet).`,
      `File data/sambung-halaman/sh-juz-${key}.json belum tersedia.`
    );
    state.sambungCache[key] = json;
    return json;
  }

  async function getInfoUpdates() {
    if (state.infoCache) return state.infoCache;
    const json = await fetchJson(
      'data/info-updates.json',
      'Data informasi pembaruan belum tersimpan di perangkat.',
      'File data/info-updates.json belum tersedia.'
    );
    state.infoCache = json;
    return json;
  }

  // Simpan cache konten bonus agar tidak fetch ulang
  if (!state.bonusContentCache) state.bonusContentCache = {};

  async function fetchBonusMenu() {
    const res = await fetch(`data/bonus-menu.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('data/bonus-menu.json tidak ditemukan');
    return res.json();
  }

  async function fetchBonusContent(id, dataUrl) {
    if (!dataUrl) throw new Error('File JSON konten bonus belum diatur.');
    if (state.bonusContentCache[id]) {
      return state.bonusContentCache[id];
    }
    const res = await fetch(`${dataUrl}?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Gagal memuat ${dataUrl}`);
    const json = await res.json();
    state.bonusContentCache[id] = json;
    return json;
  }

  async function fetchQarisConfig() {
    const res = await fetch(`data/qaris.json?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('data/qaris.json tidak ditemukan');
    return res.json();
  }

  return {
    fetchMasterIndex,
    fetchPageLabels,
    getJuzBundle,
    getJuzMap,
    getSurahData,
    getDoaData,
    getSambungJuzData,
    getInfoUpdates,
    fetchBonusMenu,
    fetchBonusContent,
    fetchQarisConfig
  };
}