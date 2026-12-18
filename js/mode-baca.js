function createBacaTikrarController(deps) {
  const {
    state,
    storage,
    getActiveProfile,
    syncProfileUI,
    renderHome,
    startPageTimerIfNeeded,
    stopPageTimer,
    resetPageTimer,
    requestWakeLock,
    refreshOnlineFlag,
    syncConnectivityUI,
    stopQariAudio,
    stopVoiceRecognition,
    getJuzPageSpec,
    getPageLabelFromSys,
    getJuzMap,
    getSurahData,
    getDoaData,
    showView
  } = deps;

  function buildQariAudioUrl(surahNum, ayahNum, pageAudioMap = {}) {
    const verseKey = `${surahNum}:${ayahNum}`;
    const p = getActiveProfile();
    const activeQariId = (p && p.activeQariId) || state.activeQariId || null;

    // 1. Prioritaskan pilihan qari aktif dari data/qaris.json (jika sudah dimuat)
    if (state.qarisConfig && Array.isArray(state.qarisConfig.qaris) && activeQariId) {
      const found = state.qarisConfig.qaris.find(q => q.id === activeQariId);
      if (found && found.baseUrl) {
        const base = found.baseUrl.endsWith('/') ? found.baseUrl : `${found.baseUrl}/`;
        return `${base}${pad3(surahNum)}${pad3(ayahNum)}.mp3`;
      }
    }

    // 2. Fallback ke audioMap halaman dari juz-XX.json
    if (pageAudioMap && pageAudioMap[verseKey]) {
      return pageAudioMap[verseKey];
    }

    // 3. Fallback default Alafasy
    return `https://verses.quran.com/Alafasy/mp3/${pad3(surahNum)}${pad3(ayahNum)}.mp3`;
  }

  function isOrnamentToken(word) {
    const clean = String(word || '').trim();
    if (!clean) return true;
    return /^۝/.test(clean) || /^[٠-٩۰-۹]+$/.test(clean) || /^[۞۩ۖۗۘۙۚۛۜ]+$/.test(clean);
  }

  function buildReadSession(pageObj) {
    const lines = Array.isArray(pageObj.lines) ? pageObj.lines : [];
    const tokens = [];
    const renderLines = [];
    const audioMap = pageObj.audioMap || {};

    lines.forEach((ln, lineIdx) => {
      if (ln.type === 'header' || ln.type === 'bismillah') {
        renderLines.push({
          type: ln.type,
          text: ln.text || ''
        });
        return;
      }

      const rawWords = String(ln.text || '').trim().split(/\s+/).filter(Boolean);
      const lineTokens = [];

      rawWords.forEach(w => {
        const ornament = isOrnamentToken(w);
        if (ornament) {
          lineTokens.push({ text: w, isOrnament: true });
        } else {
          const idx = tokens.length;
          const tok = {
            idx,
            lineIdx,
            s: Number(ln.s) || 1,
            a: Number(ln.a) || 1,
            text: w,
            norm: normalizeArabicForMatch(w),
            isOrnament: false
          };
          tokens.push(tok);
          lineTokens.push(tok);
        }
      });

      renderLines.push({
        type: 'text',
        lineIdx,
        s: Number(ln.s) || 1,
        a: Number(ln.a) || 1,
        tokens: lineTokens
      });
    });

    return {
      renderLines,
      tokens,
      audioMap,
      totalTextLines: renderLines.filter(l => l.type === 'text').length
    };
  }

  async function openPage(seqNum, sysPage, isDoa = false) {
    stopQariAudio();
    stopVoiceRecognition();
    stopPageTimer();

    const juzObj = state.juzList[state.juzIndex];
    if (!juzObj) return;

    const spec = getJuzPageSpec(juzObj);
    const labelPage = getPageLabelFromSys(juzObj, sysPage, seqNum);
    showView('arena');

    const boardEl = document.getElementById('mushafBoard');
    if (boardEl) {
      boardEl.innerHTML = `<div style="text-align:center;padding:30px;color:var(--slate-blue);font-weight:700;">Memuat halaman ${isDoa ? 'Doa Khotmil Qur\'an' : labelPage}...</div>`;
    }

    try {
      let pageObj = null;
      if (isDoa) {
        pageObj = await getDoaData();
      } else {
        const juzMap = await getJuzMap(juzObj.juz);
        const pages = Array.isArray(juzMap.pages) ? juzMap.pages : [];
        pageObj = pages.find(p => Number(p.page) === Number(sysPage)) || pages[seqNum - 1];
      }

      if (!pageObj) {
        throw new Error(`Halaman ${labelPage} belum tersedia.`);
      }

      const session = buildReadSession(pageObj);
      const profile = getActiveProfile();
      const saved = !isDoa ? storage.getSavedPageState(profile, 'baca', 1, sysPage) : null;

      state.arena = {
        isBacaTikrar: true,
        isDoa,
        juzObj,
        spec,
        seqNum,
        sysPage,
        labelPage,
        pageObj,
        session,
        currentTokenIdx: saved && typeof saved.currentTokenIdx === 'number' ? saved.currentTokenIdx : 0,
        completedLines: saved && Array.isArray(saved.completedLines) ? saved.completedLines : [],
        repeatMode: 1, // 1 | 2 | 'inf'
        repeatLeft: 1,
        selectedAyahKey: null,
        selectedAyahTrans: 'Ketuk kata/ayat untuk melihat arti & tafsir.'
      };

      resetPageTimer(saved && saved.elapsedSeconds ? saved.elapsedSeconds : 0, 'arena');
      requestWakeLock();
      render();
      syncConnectivityUI();

      // Muat terjemahan ayat pertama di latar belakang
      if (session.tokens.length > 0 && !isDoa) {
        const firstTok = session.tokens[state.arena.currentTokenIdx] || session.tokens[0];
        loadAyahTranslation(firstTok.s, firstTok.a);
      }
    } catch (err) {
      if (boardEl) {
        boardEl.innerHTML = `<div class="json-notice"><h3>Gagal Memuat Halaman</h3><p>${err.message}</p></div>`;
      }
    }
  }

  async function loadAyahTranslation(surahNum, ayahNum) {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;
    const key = `${surahNum}:${ayahNum}`;
    a.selectedAyahKey = key;

    try {
      const sData = await getSurahData(surahNum);
      const ayatArr = Array.isArray(sData.ayat) ? sData.ayat : [];
      const found = ayatArr.find(x => Number(x.n) === Number(ayahNum));
      a.selectedAyahTrans = found ? (found.id || found.tafsir || 'Terjemahan belum tersedia.') : 'Terjemahan belum tersedia.';
    } catch (e) {
      a.selectedAyahTrans = 'Terjemahan belum tersimpan untuk surah ini.';
    }

    const titleEl = document.getElementById('bacaTransTitle');
    const bodyEl = document.getElementById('bacaTransBody');
    if (titleEl) titleEl.textContent = `Ayat ${key} • Arti Ayat`;
    if (bodyEl) bodyEl.textContent = a.selectedAyahTrans;
  }

  function render() {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;

    const { juzObj, pageObj, session, labelPage, isDoa, currentTokenIdx } = a;
    const profile = getActiveProfile();
    const tikrarCount = storage.getTikrarForPage(profile, 'baca', 1, a.sysPage);
    const stars = storage.getStarsForPage(profile, 'baca', 1, a.sysPage);

    const setElText = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setElText('arenaTitle', isDoa ? 'Doa Khotmil Qur\'an' : `${pageObj.surahTitle || juzObj.surahName} • hal ${labelPage}`);
    setElText('arenaSubtitle', isDoa ? 'Penutup' : (pageObj.surahAr || juzObj.surahAr));
    setElText('arenaTikrarBadge', `🔁 Tikrar: ${tikrarCount}x`);
    setElText('arenaLineProgress', `${Math.min(a.completedLines.length, session.totalTextLines)}/${session.totalTextLines} baris`);

    const boardEl = document.getElementById('mushafBoard');
    if (boardEl) {
      boardEl.innerHTML = session.renderLines.map(ln => {
        if (ln.type === 'header') {
          return `<div class="mushaf-header-line">${ln.text}</div>`;
        }
        if (ln.type === 'bismillah') {
          return `<div class="mushaf-bismillah-line">${ln.text}</div>`;
        }

        const tokensHtml = ln.tokens.map(tok => {
          if (tok.isOrnament) {
            return `<span class="mushaf-ornament">${tok.text}</span>`;
          }
          // PERBAIKAN UTAMA: Sorot HANYA 1 kata aktif seperti Mode Tasmi',
          // sementara kata lain tetap hitam jelas (tidak ghost & tidak blind).
          const isActive = tok.idx === currentTokenIdx;
          const cls = isActive ? 'mushaf-word active-word-cursor' : 'mushaf-word clear-word';
          return `<span class="${cls}" data-tok="${tok.idx}" onclick="app.baca.onWordTap(${tok.idx})">${tok.text}</span>`;
        }).join(' ');

        return `<div class="mushaf-line" data-line="${ln.lineIdx}">${tokensHtml}</div>`;
      }).join('');
    }

    const panelEl = document.getElementById('arenaBottomPanel');
    if (panelEl) {
      const currentTok = session.tokens[currentTokenIdx];
      const activeKey = currentTok ? `${currentTok.s}:${currentTok.a}` : (a.selectedAyahKey || '-');
      const repLabel = a.repeatMode === 'inf' ? '∞' : `${a.repeatMode}x`;

      panelEl.innerHTML = `
        <div class="baca-trans-box">
          <div class="baca-trans-head">
            <strong id="bacaTransTitle">Ayat ${activeKey} • Arti Ayat</strong>
          </div>
          <div id="bacaTransBody" class="baca-trans-body">${a.selectedAyahTrans}</div>
        </div>
        <div class="baca-controls-row">
          <div class="baca-repeat-group">
            <button type="button" class="mini-pill ${a.repeatMode === 1 ? 'active' : ''}" onclick="app.baca.setRepeatMode(1)">1x</button>
            <button type="button" class="mini-pill ${a.repeatMode === 2 ? 'active' : ''}" onclick="app.baca.setRepeatMode(2)">2x</button>
            <button type="button" class="mini-pill ${a.repeatMode === 'inf' ? 'active' : ''}" onclick="app.baca.setRepeatMode('inf')">∞</button>
          </div>
          <button type="button" class="btn-secondary-pill" onclick="app.baca.playCurrentAyah()">🔁 Ulang ${repLabel}</button>
          <button type="button" class="btn-secondary-pill" onclick="app.baca.advanceWord(1)">▶ Maju</button>
        </div>
        <button type="button" class="btn-primary-navy" onclick="app.toggleVoiceRecognition()">
          🎙️ ${state.isListening ? 'Mendengarkan... (Ketuk untuk Stop)' : 'Baca dengan Suara (Sorotan Jalan Otomatis)'}
        </button>
      `;
    }

    syncProfileUI();
  }

  function updateCursorDOM() {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;
    const words = document.querySelectorAll('#mushafBoard .mushaf-word');
    words.forEach(el => {
      const idx = Number(el.getAttribute('data-tok'));
      el.classList.toggle('active-word-cursor', idx === a.currentTokenIdx);
    });
  }

  function onWordTap(tokIdx) {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;
    const tok = a.session.tokens[tokIdx];
    if (!tok) return;

    a.currentTokenIdx = tokIdx;
    updateCursorDOM();
    loadAyahTranslation(tok.s, tok.a);
    startPageTimerIfNeeded('arena');
  }

  function setRepeatMode(mode) {
    const a = state.arena;
    if (!a) return;
    a.repeatMode = mode;
    a.repeatLeft = mode === 'inf' ? 999999 : Number(mode);
    render();
  }

  function playCurrentAyah() {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;
    if (!refreshOnlineFlag()) {
      syncConnectivityUI();
      return;
    }
    const tok = a.session.tokens[a.currentTokenIdx] || a.session.tokens[0];
    if (!tok) return;

    stopQariAudio();
    const url = buildQariAudioUrl(tok.s, tok.a, a.session.audioMap);
    const audio = new Audio(url);
    state.qariAudio = audio;
    state.isPlayingQari = true;
    a.repeatLeft = a.repeatMode === 'inf' ? 999999 : Number(a.repeatMode || 1);

    audio.onended = () => {
      a.repeatLeft -= 1;
      if (a.repeatLeft > 0 && state.qariAudio === audio) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        state.isPlayingQari = false;
      }
    };
    audio.play().catch(() => {
      state.isPlayingQari = false;
    });
    startPageTimerIfNeeded('arena');
  }

  function advanceWord(step = 1) {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;
    const total = a.session.tokens.length;
    if (total === 0) return;

    const prevTok = a.session.tokens[a.currentTokenIdx];
    const nextIdx = Math.min(total, a.currentTokenIdx + step);

    if (prevTok && !a.completedLines.includes(prevTok.lineIdx)) {
      const stillInLine = a.session.tokens.slice(nextIdx).some(t => t.lineIdx === prevTok.lineIdx);
      if (!stillInLine) {
        a.completedLines.push(prevTok.lineIdx);
        const starsNow = Math.min(3, Math.floor(a.completedLines.length / 5));
        const profile = getActiveProfile();
        if (profile && starsNow > storage.getStarsForPage(profile, 'baca', 1, a.sysPage)) {
          storage.setStarsForPage(profile, 'baca', 1, a.sysPage, starsNow);
        }
      }
    }

    if (nextIdx >= total) {
      const profile = getActiveProfile();
      if (profile) {
        storage.incrementTikrarForPage(profile, 'baca', 1, a.sysPage);
        storage.setStarsForPage(profile, 'baca', 1, a.sysPage, 3);
        storage.clearSavedPageState(profile, 'baca', 1, a.sysPage);
      }
      a.currentTokenIdx = 0;
      a.completedLines = [];
      render();
      showComboToast(3, 'Selesai 1x Tikrar! MasyaAllah');
      return;
    }

    a.currentTokenIdx = nextIdx;
    const nextTok = a.session.tokens[a.currentTokenIdx];
    updateCursorDOM();
    if (prevTok && nextTok && (prevTok.s !== nextTok.s || prevTok.a !== nextTok.a)) {
      loadAyahTranslation(nextTok.s, nextTok.a);
    }
    startPageTimerIfNeeded('arena');
  }

  function handleVoiceTranscript(transcript) {
    const a = state.arena;
    if (!a || !a.isBacaTikrar) return;
    const targetTok = a.session.tokens[a.currentTokenIdx];
    if (!targetTok) return;

    const spokenNorm = normalizeArabicForMatch(transcript);
    if (!spokenNorm) return;

    if (spokenNorm.includes(targetTok.norm) || targetTok.norm.includes(spokenNorm.split(' ').pop())) {
      advanceWord(1);
    }
  }

  return {
    openPage,
    render,
    onWordTap,
    setRepeatMode,
    playCurrentAyah,
    advanceWord,
    handleVoiceTranscript
  };
}
