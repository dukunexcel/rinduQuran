function createGamesController(deps) {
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
    getSambungJuzData,
    getDoaData,
    showView
  } = deps;

  function bumpCombo(sess) {
    if (!sess) return;
    sess.comboStreak = (sess.comboStreak || 0) + 1;
    if (sess.comboStreak >= 2) {
      showComboToast(sess.comboStreak);
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
    } else {
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('tap');
    }
  }

  function resetCombo(sess) {
    if (!sess) return;
    sess.comboStreak = 0;
    if (typeof app !== 'undefined' && app.playSfx) app.playSfx('wrong');
  }

  function restoreDock() {
    const dock = document.getElementById('bottomDock');
    if (!dock) return;
    const mode = (state.arena && state.arena.mode) || state.gameMode;
    const isDoa = Boolean(state.arena && state.arena.isDoa);

    const profile = getActiveProfile();
    const qariList = (state.qarisConfig && Array.isArray(state.qarisConfig.qaris))
      ? state.qarisConfig.qaris
      : [];
    const activeQariId = (profile && profile.activeQariId)
      || state.activeQariId
      || (qariList[0] ? qariList[0].id : '');

    const qariControlsHtml = isDoa
      ? ''
      : `
        ${
          qariList.length > 0
            ? `<select id="gameQariSelect" class="bulb-pill qari-select-pill" onchange="app.setActiveQari(this.value)" title="Pilih Qari">
                ${qariList.map(q => `<option value="${q.id}" ${q.id === activeQariId ? 'selected' : ''}>${q.name}</option>`).join('')}
              </select>`
            : ''
        }
        <button type="button" class="bulb-pill qari-pill" id="qariPlayBtn" onclick="app.playCurrentAyahAudio()">🔊 Dengarkan</button>
      `;

    if (mode === 'suara') {
      dock.innerHTML = `
        <div class="dock-top dock-top-right">
          <div class="dock-actions">
            ${qariControlsHtml}
            <button type="button" class="bulb-pill" id="hintBtn" onclick="app.games.useHint()" title="Buka kata aktif">💡 ∞</button>
          </div>
        </div>
        <div class="voice-panel">
          <button type="button" class="mic-btn-big" id="micToggleBtn" onclick="app.toggleVoiceRecognition()">🎙️ Mulai Baca Halaman Ini</button>
          <div class="live-transcript-box arabic" id="liveTranscriptBox">...</div>
        </div>
      `;
    } else {
      dock.innerHTML = `
        <div class="dock-top dock-top-right">
          <div class="dock-actions">
            ${qariControlsHtml}
            <button type="button" class="bulb-pill" id="hintBtn" onclick="app.games.useHint()" title="Buka kata aktif">💡 ∞</button>
          </div>
        </div>
        <div class="tiles-grid" id="tilesGrid"></div>
      `;
    }
    syncConnectivityUI();
  }

  async function openPageArena(seqNum, sysPage, isDoa = false) {
    stopQariAudio();
    stopVoiceRecognition();
    requestWakeLock();

    const activeMode = state.gameMode === 'baca' ? 'ayat' : state.gameMode;
    const activeLevel = state.level === 2 ? 2 : 1;
    if (activeMode === 'suara' && !refreshOnlineFlag()) {
      syncConnectivityUI();
      return;
    }

    const profile = getActiveProfile();
    const saved = storage.getSavedPageState(profile, activeMode, activeLevel, sysPage);
    resetPageTimer(saved ? (saved.elapsedSeconds || 0) : 0, 'arena');

    const juzObj = state.juzList[state.juzIndex];
    if (!juzObj || !profile) return;

    const labelPage = isDoa ? 'Doa' : getPageLabelFromSys(juzObj, sysPage, seqNum);
    showView('arena');
    syncProfileUI();

    document.getElementById('arenaHeaderTitle').textContent = isDoa
      ? `Doa Khotmil Qur'an • Juz ${juzObj.juz}`
      : `${juzObj.surahName} • hal ${labelPage}`;
    document.getElementById('arenaHeaderAr').textContent = isDoa ? 'دُعَاءُ خَتْمِ الْقُرْآنِ' : juzObj.surahAr;
    document.getElementById('mushafCard').innerHTML = `<div style="text-align:center;padding:40px 10px;color:var(--slate-blue);font-weight:600;">Memuat tampilan...</div>`;

    try {
      const tokens = [];
      let renderedLines = [];
      let audioMap = {};

      if (isDoa) {
        const doaData = await getDoaData();
        if (doaData.title) {
          document.getElementById('arenaHeaderTitle').textContent = `${doaData.title} • Juz ${juzObj.juz}`;
        }
        if (doaData.titleAr) {
          document.getElementById('arenaHeaderAr').textContent = doaData.titleAr;
        }

        const rawLines = Array.isArray(doaData.lines) ? doaData.lines : [];
        renderedLines = rawLines.map((ln, i) => {
          const lineObj = typeof ln === 'string' ? { line: i + 1, type: 'text', text: ln } : ln;
          if (lineObj.type === 'header' || lineObj.type === 'bismillah') {
            return { line: lineObj.line || i + 1, type: lineObj.type, text: lineObj.text, wordIndices: [] };
          }
          const rawWords = String(lineObj.text || '').trim().split(/\s+/).filter(Boolean);
          const wordIndices = [];
          rawWords.forEach(w => {
            if (w.startsWith('۝') || isWaqafOrOrnament(w)) {
              wordIndices.push({ isOrnament: true, isWaqaf: !w.startsWith('۝'), text: w });
            } else {
              const tokenIdx = tokens.length;
              tokens.push({ text: w, line: lineObj.line || i + 1, revealed: false });
              wordIndices.push({ isOrnament: false, tokenIdx });
            }
          });
          return { line: lineObj.line || i + 1, type: 'text', wordIndices };
        });
      } else {
        const juzMap = await getJuzMap(juzObj.juz);
        const pageEntry = (juzMap.pages || []).find(p => p.page === sysPage);
        if (!pageEntry) {
          throw new Error(`Halaman sistem ${sysPage} (label hal ${labelPage}) belum dipetakan di data/juz/juz-${pad2(juzObj.juz)}.json`);
        }

        if (pageEntry.surahTitle) {
          document.getElementById('arenaHeaderTitle').textContent = `${pageEntry.surahTitle} • hal ${labelPage}`;
        }
        if (pageEntry.surahAr) {
          document.getElementById('arenaHeaderAr').textContent = pageEntry.surahAr;
        }
        audioMap = pageEntry.audioMap || {};

        renderedLines = (pageEntry.lines || []).map(ln => {
          if (ln.type === 'header' || ln.type === 'bismillah') {
            return { line: ln.line, type: ln.type, text: ln.text, wordIndices: [] };
          }
          const rawWords = String(ln.text || '').trim().split(/\s+/).filter(Boolean);
          const wordIndices = [];
          rawWords.forEach(w => {
            if (w.startsWith('۝') || isWaqafOrOrnament(w)) {
              wordIndices.push({
                isOrnament: true,
                isWaqaf: !w.startsWith('۝'),
                text: w
              });
            } else {
              const tokenIdx = tokens.length;
              tokens.push({
                text: w,
                line: ln.line,
                surah: ln.s || juzObj.surahNum,
                ayah: ln.a || 1,
                revealed: false
              });
              wordIndices.push({ isOrnament: false, tokenIdx });
            }
          });
          return { line: ln.line, type: 'text', wordIndices };
        });
      }

      let startCursor = 0;
      let startHearts = 5;
      if (saved && saved.cursor > 0 && saved.cursor < tokens.length && saved.hearts > 0) {
        startCursor = saved.cursor;
        startHearts = saved.hearts;
        for (let i = 0; i < startCursor; i++) {
          tokens[i].revealed = true;
        }
      }

      state.arena = {
        isBacaTikrar: false,
        mode: activeMode,
        level: activeLevel,
        isDoa,
        seqNum,
        pageNum: sysPage,
        labelPage,
        juzObj,
        audioMap,
        renderedLines,
        tokens,
        cursor: startCursor,
        hearts: startHearts,
        comboStreak: 0
      };

      restoreDock();
      renderArena();
    } catch (err) {
      document.getElementById('mushafCard').innerHTML = `
        <div class="json-notice">
          <h3 style="color:var(--red-alert);margin-bottom:6px;">${refreshOnlineFlag() ? 'Data Belum Tersedia' : 'Tidak Ada Koneksi Internet'}</h3>
          <p style="font-size:0.86rem;color:var(--slate-blue);">${err.message}</p>
        </div>
      `;
      document.getElementById('bottomDock').innerHTML = '';
    }
  }

  function stepPage(delta) {
    const ar = state.arena;
    if (!ar) return;
    if (state.timerStarted) {
      stopPageTimer();
      saveCurrentArenaState();
    }
    const spec = getJuzPageSpec(ar.juzObj);
    const nextSeq = ar.seqNum + delta;
    const nextItem = spec.pages.find(p => p.seqNum === nextSeq);
    if (!nextItem) return;
    openPageArena(nextItem.seqNum, nextItem.sysPage, Boolean(nextItem.isDoa));
  }

  function saveCurrentArenaState() {
    const profile = getActiveProfile();
    const ar = state.arena;
    if (!profile || !ar || ar.isBacaTikrar) return;
    if (ar.hearts <= 0 || ar.cursor >= ar.tokens.length) return;
    if (ar.cursor === 0 && state.elapsedSeconds === 0 && ar.hearts === 5) return;

    storage.savePageState(profile, ar.mode, ar.level, ar.pageNum, {
      cursor: ar.cursor,
      hearts: ar.hearts,
      elapsedSeconds: state.elapsedSeconds,
      gameMode: ar.mode,
      level: ar.level
    });
  }

  function resetCurrentPage() {
    stopQariAudio();
    stopVoiceRecognition();
    resetPageTimer(0, 'arena');
    const ar = state.arena;
    const profile = getActiveProfile();
    if (!ar) return;
    storage.clearSavedPageState(profile, ar.mode, ar.level, ar.pageNum);
    ar.tokens.forEach(t => { t.revealed = false; });
    ar.cursor = 0;
    ar.hearts = 5;
    ar.comboStreak = 0;
    restoreDock();
    renderArena();
  }

function renderArena() {
    const ar = state.arena;
    if (!ar || ar.isBacaTikrar) return;
    const activeLevel = ar.level || state.level;
    const hideStyle = activeLevel === 2 ? 'blind' : 'ghost';
    const profile = getActiveProfile();

    const statusRow = document.querySelector('#view-arena .arena-status-row');
    if (statusRow && !document.getElementById('heartsDisplay')) {
      statusRow.innerHTML = `
        <div class="hearts-box" id="heartsDisplay">❤️❤️❤️❤️❤️</div>
        <div class="pill pill-timer" id="arenaTimerPill" style="padding:4px 12px;font-size:0.82rem;">
          <span>⏱️</span>
          <span id="arenaTimerDisplay">${formatMMSS(state.elapsedSeconds)}</span>
        </div>
        <button type="button" class="btn-reset-pill" onclick="app.games.resetCurrentPage()">↻ Reset</button>
      `;
    }

    const starsTop = document.getElementById('arenaStarsTop');
    if (starsTop) starsTop.textContent = storage.getTotalStars(profile);

    const heartsEl = document.getElementById('heartsDisplay');
    if (heartsEl) heartsEl.textContent = '❤️'.repeat(ar.hearts) + '🤍'.repeat(5 - ar.hearts);

    const frame = document.getElementById('mushafCard');
    frame.classList.remove('arti-mode');
    frame.classList.toggle('doa-scroll-mode', Boolean(ar.isDoa));

    frame.innerHTML = ar.renderedLines.map(ln => {
      if (ln.type === 'header') return `<div class="mushaf-line-row mushaf-line-header arabic">${ln.text}</div>`;
      if (ln.type === 'bismillah') return `<div class="mushaf-line-row mushaf-line-bismillah arabic">${ln.text}</div>`;

      const wordsHtml = ln.wordIndices.map(item => {
        if (item.isOrnament) {
          if (item.isWaqaf) return `<span style="color:var(--terracotta);margin:0 1px;">${item.text}</span>`;
          return `<span class="ayah-end-mark">${item.text.replace('۝', '')}</span>`;
        }
        const tok = ar.tokens[item.tokenIdx];
        let cls = `m-word ${hideStyle} `;
        if (tok.revealed) cls += 'revealed';
        else if (item.tokenIdx === ar.cursor) cls += 'active-cursor';
        return `<span id="aw-${item.tokenIdx}" class="${cls}">${tok.text}</span>`;
      }).join(' ');

      return `<div class="mushaf-line-row arabic">${wordsHtml}</div>`;
    }).join('');

    renderArenaBottomControls();
    syncConnectivityUI();
  }

  function renderArenaBottomControls() {
    const ar = state.arena;
    const profile = getActiveProfile();
    const mode = ar.mode;
    const lvl = ar.level;

    if (ar.hearts <= 0) {
      stopVoiceRecognition();
      stopPageTimer();
      storage.clearSavedPageState(profile, mode, lvl, ar.pageNum);
      document.getElementById('bottomDock').innerHTML = `
        <div style="text-align:center;padding:8px;">
          <div style="font-size:0.98rem;font-weight:800;color:var(--red-alert);margin-bottom:8px;">💔 Nyawa habis! Yuk coba ulangi lagi.</div>
          <button type="button" class="btn-reset-pill" style="padding:8px 18px;font-size:0.86rem;" onclick="app.games.resetCurrentPage()">↻ Ulangi Halaman Ini</button>
        </div>
      `;
      return;
    }

    if (ar.cursor >= ar.tokens.length) {
      stopVoiceRecognition();
      stopPageTimer();
      storage.clearSavedPageState(profile, mode, lvl, ar.pageNum);
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('done');
      const finalTime = formatMMSS(state.elapsedSeconds);
      const earnedStars = ar.hearts >= 5 ? 3 : (ar.hearts >= 3 ? 2 : 1);
      if (profile) {
        storage.recordGamePageStars(profile, mode, lvl, ar.pageNum, earnedStars);
        syncProfileUI();
      }

      const spec = getJuzPageSpec(ar.juzObj);
      const hasNext = Boolean(spec.pages.find(item => item.seqNum === ar.seqNum + 1));

      document.getElementById('bottomDock').innerHTML = `
        <div style="text-align:center;padding:4px;">
          <div style="font-size:1.05rem;font-weight:800;color:var(--navy-deep);margin-bottom:3px;">🎉 MasyaAllah! ${ar.isDoa ? 'Doa' : 'Hal ' + ar.labelPage} Selesai!</div>
          <div style="font-size:1.05rem;margin-bottom:6px;">
            <span class="star-glyph">${'★'.repeat(earnedStars)}</span> • ⏱️ ${finalTime}
          </div>
          <div style="display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn-reset-pill" style="padding:7px 14px;" onclick="app.games.resetCurrentPage()">↻ Ulangi</button>
            ${
              hasNext
                ? `<button type="button" class="btn-primary-navy" style="width:auto;padding:7px 16px;font-size:0.84rem;" onclick="app.games.stepPage(1)">Berikutnya ‹</button>`
                : `<button type="button" class="btn-primary-navy" style="width:auto;padding:7px 16px;font-size:0.84rem;" onclick="app.showView('home');app.renderHome(false);">Beranda</button>`
            }
          </div>
        </div>
      `;
      return;
    }

    if (mode === 'suara') return;

    const grid = document.getElementById('tilesGrid');
    if (!grid) return;

    const remaining = ar.tokens
      .slice(ar.cursor)
      .filter(tok => !isWaqafOrOrnament(tok.text));

    const uniqueChoices = [];
    for (const tok of remaining) {
      if (!uniqueChoices.includes(tok.text)) uniqueChoices.push(tok.text);
      if (uniqueChoices.length >= 6) break;
    }

    const shuffled = uniqueChoices.sort(() => Math.random() - 0.5);
    grid.innerHTML = shuffled.map(w => `
      <div class="word-tile" onclick="app.games.pickArenaTile(this, '${w.replace(/'/g, "\\'")}')">${w}</div>
    `).join('');
  }

  function pickArenaTile(el, chosen) {
    startPageTimerIfNeeded('arena');
    const ar = state.arena;
    if (!ar || ar.cursor >= ar.tokens.length) return;

    if (chosen === ar.tokens[ar.cursor].text) {
      ar.tokens[ar.cursor].revealed = true;
      ar.cursor++;
      bumpCombo(ar);
      renderArena();
    } else {
      resetCombo(ar);
      ar.hearts = Math.max(0, ar.hearts - 1);
      el.classList.remove('shake-wrong');
      void el.offsetWidth;
      el.classList.add('shake-wrong');
      document.getElementById('heartsDisplay').textContent = '❤️'.repeat(ar.hearts) + '🤍'.repeat(5 - ar.hearts);
      if (ar.hearts === 0) renderArenaBottomControls();
    }
  }

  function useHint() {
    startPageTimerIfNeeded('arena');
    const ar = state.arena;
    if (!ar || ar.cursor >= ar.tokens.length) return;
    ar.tokens[ar.cursor].revealed = true;
    ar.cursor++;
    renderArena();
  }

  function handleVoiceTranscript(latestTranscript, isFinal = false) {
    const ar = state.arena;
    if (!ar || ar.isBacaTikrar || ar.cursor >= ar.tokens.length || ar.hearts <= 0) return;

    while (ar.cursor < ar.tokens.length && normalizeArabic(ar.tokens[ar.cursor].text) === '') {
      ar.tokens[ar.cursor].revealed = true;
      ar.cursor++;
    }

    const liveBox = document.getElementById('liveTranscriptBox');
    if (liveBox && latestTranscript.trim()) {
      liveBox.textContent = latestTranscript.trim();
      liveBox.scrollLeft = liveBox.scrollWidth;
    }

    const fullSpokenNorm = normalizeArabic(latestTranscript);
    if (!fullSpokenNorm) return;

    const spokenWords = fullSpokenNorm.split(/\s+/).filter(Boolean);
    const recentWords = spokenWords.slice(-2);
    const currentTargetNorm = normalizeArabic(ar.tokens[ar.cursor].text);

    let matched = matchMuqattaat(currentTargetNorm, fullSpokenNorm);
    if (!matched) {
      matched = recentWords.some(spoken => isWordMatched(spoken, currentTargetNorm, fullSpokenNorm));
    }

    if (matched) {
      ar.tokens[ar.cursor].revealed = true;
      ar.cursor++;
      ar.lastWrongTranscript = '';
      ar.comboStreak = (ar.comboStreak || 0) + 1;
      if (ar.comboStreak >= 2) {
        showComboToast(ar.comboStreak);
        if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
      } else {
        if (typeof app !== 'undefined' && app.playSfx) app.playSfx('tap');
      }
      renderArena();
      if (ar.cursor >= ar.tokens.length) {
        stopVoiceRecognition();
      }
    } else if (isFinal) {
      // Cegah penalti ganda untuk hasil final yang sama persis
      const now = Date.now();
      if (ar.lastWrongTranscript === fullSpokenNorm && now - (ar.lastWrongAt || 0) < 1200) {
        return;
      }
      ar.lastWrongTranscript = fullSpokenNorm;
      ar.lastWrongAt = now;

      resetCombo(ar);
      ar.hearts = Math.max(0, ar.hearts - 1);

      const heartsEl = document.getElementById('heartsDisplay');
      if (heartsEl) {
        heartsEl.textContent = '❤️'.repeat(ar.hearts) + '🤍'.repeat(5 - ar.hearts);
      }

      // Penanda kesalahan visual pada kotak transkrip & kata yang sedang aktif
      if (liveBox) {
        liveBox.classList.remove('shake-wrong');
        void liveBox.offsetWidth;
        liveBox.classList.add('shake-wrong');
      }
      const activeWordEl = document.getElementById(`aw-${ar.cursor}`);
      if (activeWordEl) {
        activeWordEl.classList.remove('shake-wrong');
        void activeWordEl.offsetWidth;
        activeWordEl.classList.add('shake-wrong');
      }

      if (ar.hearts === 0) {
        stopVoiceRecognition();
        renderArenaBottomControls();
      }
    }
  }

  function saveCurrentSambungState() {
    const profile = getActiveProfile();
    const sb = state.sambung;
    if (!profile || !sb) return;
    if (sb.hearts <= 0 || sb.activeRowIdx >= sb.rows.length) return;
    if (sb.activeRowIdx === 0 && state.elapsedSeconds === 0 && sb.hearts === 5) return;

    storage.saveSambungState(profile, sb.juzObj.juz, {
      activeRowIdx: sb.activeRowIdx,
      hearts: sb.hearts,
      solvedIndices: sb.rows.map(r => Boolean(r.solved)),
      elapsedSeconds: state.elapsedSeconds
    });
  }

  async function openSambungHalaman(preferredStartIdx = null) {
    requestWakeLock();
    const juzObj = state.juzList[state.juzIndex];
    const profile = getActiveProfile();
    if (!juzObj || !profile) return;

    showView('sambung');
    const key = pad2(juzObj.juz);
    document.getElementById('sambungHeaderTitle').textContent = `Sambung Halaman • Juz ${juzObj.juz}`;
    document.getElementById('sambungHeaderAr').textContent = juzObj.surahAr;

    const saved = storage.getSavedSambungState(profile, juzObj.juz);
    resetPageTimer(saved ? (saved.elapsedSeconds || 0) : 0, 'sambung');

    const errBox = document.getElementById('sambungErrorArea');
    const bodyBox = document.getElementById('sambungBodyArea');

    try {
      const data = await getSambungJuzData(juzObj.juz);
      if (!data.rows || data.rows.length === 0) {
        throw new Error(`Array "rows" pada juz-${key}.json masih kosong`);
      }

      const rows = data.rows.map((r, idx) => ({
        sysPage: r.p,
        labelPage: getPageLabelFromSys(juzObj, r.p, idx + 1),
        awalFull: String(r.awal || '').trim(),
        akhirFull: String(r.akhir || '').trim(),
        awalShort: shortenArabicSnippet(r.awal, 4, 28),
        akhirShort: shortenArabicSnippet(r.akhir, 4, 28),
        solved: false
      }));

      let activeIdx = 0;
      let hearts = 5;

      if (saved && Array.isArray(saved.solvedIndices)) {
        rows.forEach((r, idx) => {
          if (saved.solvedIndices[idx]) r.solved = true;
        });
        activeIdx = Math.min(rows.length, saved.activeRowIdx || 0);
        hearts = saved.hearts || 5;
      }

      if (typeof preferredStartIdx === 'number' && preferredStartIdx >= 0 && preferredStartIdx < rows.length) {
        activeIdx = preferredStartIdx;
      }

      errBox.classList.add('hidden');
      bodyBox.classList.remove('hidden');

      state.sambung = {
        juzObj,
        level: state.level === 2 ? 2 : 1,
        rows,
        activeRowIdx: activeIdx,
        hearts,
        comboStreak: 0
      };
      renderSambungHalaman();
    } catch (err) {
      bodyBox.classList.add('hidden');
      errBox.classList.remove('hidden');
      errBox.innerHTML = `
        <div class="json-notice">
          <h3 style="color:var(--red-alert);margin-bottom:6px;">${refreshOnlineFlag() ? 'File Sambung Halaman Belum Tersedia' : 'Tidak Ada Koneksi Internet'}</h3>
          <p style="font-size:0.86rem;color:var(--slate-blue);">${err.message}</p>
        </div>
      `;
    }
  }

  function resetSambungHalaman() {
    resetPageTimer(0, 'sambung');
    const sb = state.sambung;
    const profile = getActiveProfile();
    if (!sb) return;
    storage.clearSavedSambungState(profile, sb.juzObj.juz);
    sb.rows.forEach(r => { r.solved = false; });
    sb.activeRowIdx = 0;
    sb.hearts = 5;
    sb.comboStreak = 0;
    renderSambungHalaman();
  }

  function renderSambungHalaman() {
    const sb = state.sambung;
    if (!sb) return;
    const total = sb.rows.length;
    const solvedCount = sb.rows.filter(r => r.solved).length;
    const isBlind = sb.level === 2;

    document.getElementById('sambungHeartsDisplay').textContent = '❤️'.repeat(sb.hearts) + '🤍'.repeat(5 - sb.hearts);
    document.getElementById('sambungProgressText').textContent = `Selesai: ${solvedCount}/${total} halaman`;

    document.getElementById('matrixBody').innerHTML = sb.rows.map((r, idx) => {
      const isCurrent = idx === sb.activeRowIdx && !r.solved;
      const baitClass = r.solved ? 'solved-bait' : (isCurrent ? 'active-bait' : '');

      const leftContent = isBlind ? '••••••' : r.akhirShort;
      const leftClass = isBlind ? 'nadhom-hemistich filled' : 'nadhom-hemistich arabic filled';
      const leftHtml = `<div class="${leftClass}">${leftContent}</div>`;

      const rightHtml = r.solved
        ? `<div id="nbait-${idx}" class="nadhom-hemistich arabic solved-slot">${r.awalShort}</div>`
        : `<div id="nbait-${idx}" class="nadhom-hemistich blank-slot ${isCurrent ? 'current-target' : ''}">${isCurrent ? '✎ Pilih Awal Ayat' : '...'}</div>`;

      return `
        <div class="nadhom-bait ${baitClass}">
          ${leftHtml}
          <div class="nadhom-center-badge">
            <span class="n-seq">${idx + 1}/${total}</span>
            <span class="n-hal">hal ${r.labelPage}</span>
          </div>
          ${rightHtml}
        </div>
      `;
    }).join('');

    renderSambungChoices();
  }

  function renderSambungChoices() {
    const sb = state.sambung;
    const profile = getActiveProfile();
    const total = sb.rows.length;
    const pool = document.getElementById('sambungChoicesGrid');
    const label = document.getElementById('sambungPromptLabel');

    if (sb.hearts <= 0) {
      stopPageTimer();
      storage.clearSavedSambungState(profile, sb.juzObj.juz);
      label.textContent = '💔 Nyawa habis! Yuk ulangi halaman.';
      pool.innerHTML = `
        <button type="button" class="btn-reset-pill" style="padding:9px;justify-content:center;grid-column:span 3;" onclick="app.games.resetSambungHalaman()">↻ Ulangi Sambung Halaman</button>
      `;
      return;
    }

    if (sb.activeRowIdx >= total) {
      stopPageTimer();
      storage.clearSavedSambungState(profile, sb.juzObj.juz);
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('done');
      const earnedStars = sb.hearts >= 5 ? 3 : (sb.hearts >= 3 ? 2 : 1);
      if (profile) {
        const spec = getJuzPageSpec(sb.juzObj);
        spec.pages.forEach(pgItem => {
          if (!pgItem.isDoa) {
            storage.recordGamePageStars(profile, 'sambung', sb.level, pgItem.sysPage, earnedStars);
          }
        });
        syncProfileUI();
      }

      label.textContent = `🎉 MasyaAllah! Seluruh Halaman Juz ${sb.juzObj.juz} Lengkap!`;
      pool.innerHTML = `
        <button type="button" class="btn-reset-pill" style="padding:9px;justify-content:center;grid-column:span 1;" onclick="app.games.resetSambungHalaman()">↻ Ulangi</button>
        <button type="button" class="btn-primary-navy" style="padding:9px;font-size:0.86rem;grid-column:span 2;" onclick="app.showView('home');app.renderHome(false);">Menu Utama</button>
      `;
      return;
    }

    const activeRow = sb.rows[sb.activeRowIdx];
    const prevClue = sb.activeRowIdx > 0
      ? ` • Petunjuk akhir hal ${sb.rows[sb.activeRowIdx - 1].labelPage}`
      : ' • Pembuka Juz';
    label.textContent = `Hal ${activeRow.labelPage} (${sb.activeRowIdx + 1}/${total})${prevClue}:`;

    const correctFull = activeRow.awalFull;
    const optionMap = new Map();
    optionMap.set(correctFull, activeRow.awalShort);

    const candidateIndices = [];
    for (let offset = 1; offset < total && optionMap.size < 6; offset++) {
      const nextI = sb.activeRowIdx + offset;
      const prevI = sb.activeRowIdx - offset;
      if (nextI < total) candidateIndices.push(nextI);
      if (prevI >= 0) candidateIndices.push(prevI);
    }

    for (const cIdx of candidateIndices) {
      if (optionMap.size >= 6) break;
      const cand = sb.rows[cIdx];
      if (cand.awalFull && !optionMap.has(cand.awalFull)) {
        optionMap.set(cand.awalFull, cand.awalShort);
      }
    }

    const options = Array.from(optionMap.entries())
      .map(([full, short]) => ({ full, short }))
      .sort(() => Math.random() - 0.5);

    pool.innerHTML = options.map(opt => `
      <div class="word-tile arabic" onclick="app.games.pickSambungChoice(this, '${opt.full.replace(/'/g, "\\'")}')">${opt.short}</div>
    `).join('');
  }

  function pickSambungChoice(el, chosenFull) {
    startPageTimerIfNeeded('sambung');
    const sb = state.sambung;
    if (!sb || sb.activeRowIdx >= sb.rows.length) return;
    const activeRow = sb.rows[sb.activeRowIdx];

    if (chosenFull === activeRow.awalFull) {
      activeRow.solved = true;
      sb.activeRowIdx++;
      bumpCombo(sb);
      renderSambungHalaman();
    } else {
      resetCombo(sb);
      sb.hearts = Math.max(0, sb.hearts - 1);
      el.classList.remove('shake-wrong');
      void el.offsetWidth;
      el.classList.add('shake-wrong');
      document.getElementById('sambungHeartsDisplay').textContent = '❤️'.repeat(sb.hearts) + '🤍'.repeat(5 - sb.hearts);
      if (sb.hearts === 0) renderSambungChoices();
    }
  }

  function useSambungHint() {
    startPageTimerIfNeeded('sambung');
    const sb = state.sambung;
    if (!sb || sb.activeRowIdx >= sb.rows.length) return;
    sb.rows[sb.activeRowIdx].solved = true;
    sb.activeRowIdx++;
    renderSambungHalaman();
  }

  return {
    restoreDock,
    openPageArena,
    stepPage,
    saveCurrentArenaState,
    resetCurrentPage,
    renderArena,
    renderArenaBottomControls,
    pickArenaTile,
    useHint,
    handleVoiceTranscript,
    saveCurrentSambungState,
    openSambungHalaman,
    resetSambungHalaman,
    renderSambungHalaman,
    renderSambungChoices,
    pickSambungChoice,
    useSambungHint
  };
}