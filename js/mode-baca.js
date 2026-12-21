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

  function resolveVerseAudioUrl(sess, targetKey, sNum, aNum) {
    const profile = getActiveProfile();
    const activeQariId = (profile && profile.activeQariId) || state.activeQariId || null;
    const fallbackUrl = (sess.audioMap && sess.audioMap[targetKey])
      ? sess.audioMap[targetKey]
      : `https://verses.quran.com/Alafasy/mp3/${pad3(sNum)}${pad3(aNum)}.mp3`;

    if (state.qarisConfig && Array.isArray(state.qarisConfig.qaris) && activeQariId) {
      const found = state.qarisConfig.qaris.find(q => q.id === activeQariId);
      if (found && found.baseUrl) {
        const base = found.baseUrl.endsWith('/') ? found.baseUrl : `${found.baseUrl}/`;
        return `${base}${pad3(sNum)}${pad3(aNum)}.mp3`;
      }
    }

    return fallbackUrl;
  }

  function shuffleList(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildBonusArtiWords(doaData) {
    const rawLines = Array.isArray(doaData && doaData.lines) ? doaData.lines : [];
    const parts = [];
    rawLines.forEach(ln => {
      if (ln && typeof ln === 'object' && ln.arti) {
        parts.push(String(ln.arti).trim());
      }
    });
    const fullText = parts.join(' ').trim();
    if (!fullText) return [];
    const words = fullText.split(/\s+/).filter(Boolean);
    if (words.length > 10) {
      const chunks = [];
      for (let i = 0; i < words.length; i += 2) {
        chunks.push(words.slice(i, i + 2).join(' '));
      }
      return chunks;
    }
    return words;
  }

  function buildBonusTiles(sess) {
    if (sess.bonusPhase === 'arti') {
      const remaining = sess.artiWords.slice(sess.artiCursor).map((text, idx) => ({
        text,
        targetIdx: sess.artiCursor + idx
      }));
      return shuffleList(remaining.slice(0, 12));
    }
    const remaining = sess.tokens.slice(sess.cursor).map((tok, idx) => ({
      text: tok.text,
      targetIdx: sess.cursor + idx
    }));
    return shuffleList(remaining.slice(0, 12));
  }

  const PRAISE_WORDS = [
    'Bagus!',
    'Mantap!',
    'MasyaAllah!',
    'Excellent!',
    'Luar Biasa!',
    'Keren!',
    'Mumtaz!'
  ];

  function pickPraise(streak) {
    if (streak >= 5) return `🔥 Combo x${streak}! MasyaAllah!`;
    if (streak >= 3) return `⚡ Combo x${streak}! ${PRAISE_WORDS[Math.floor(Math.random() * PRAISE_WORDS.length)]}`;
    return `✨ ${PRAISE_WORDS[Math.floor(Math.random() * PRAISE_WORDS.length)]}`;
  }

  function buildReadSession(juzObj, seqNum, sysPage, labelPage, isDoa, pageEntry, surahDataMap, doaData, saved) {
    const tokens = [];
    const renderedLines = [];
    let audioMap = {};
    let headerTitle = isDoa
      ? (state.activeBonusMeta
          ? `${state.activeBonusMeta.title} • BONUS`
          : `${(doaData && doaData.title) || "Doa Khotmil Qur'an"} • Juz ${juzObj.juz}`)
      : `${juzObj.surahName} • hal ${labelPage}`;
    let headerAr = isDoa
      ? (doaData && doaData.titleAr) || (state.activeBonusMeta && state.activeBonusMeta.titleAr) || 'دُعَاءُ خَتْمِ الْقُرْآنِ'
      : juzObj.surahAr;

    if (isDoa) {
      const rawLines = Array.isArray(doaData && doaData.lines) ? doaData.lines : [];
      rawLines.forEach((ln, idx) => {
        const lineObj = typeof ln === 'string'
          ? { line: idx + 1, type: 'text', text: ln }
          : ln;
        const lineNum = Number(lineObj.line) || (idx + 1);

        if (lineObj.type === 'header' || lineObj.type === 'bismillah') {
          renderedLines.push({ line: lineNum, type: lineObj.type, text: lineObj.text, wordIndices: [] });
          return;
        }

        const words = String(lineObj.text || '').trim().split(/\s+/).filter(Boolean);
        const wordIndices = [];
        words.forEach(w => {
          if (w.startsWith('۝') || isWaqafOrOrnament(w)) {
            wordIndices.push({ isOrnament: true, isWaqaf: !w.startsWith('۝'), text: w });
          } else {
            const tokenIdx = tokens.length;
            tokens.push({
              text: w,
              line: lineNum,
              surah: 0,
              ayah: lineNum,
              verseKey: `doa:${lineNum}`,
              translationId: lineObj.arti || '',
              tafsirShort: lineObj.tafsir || lineObj.arti || ''
            });
            wordIndices.push({ isOrnament: false, tokenIdx });
          }
        });

        renderedLines.push({ line: lineNum, type: 'text', wordIndices });
      });
    } else {
      if (pageEntry.surahTitle) headerTitle = `${pageEntry.surahTitle} • hal ${labelPage}`;
      if (pageEntry.surahAr) headerAr = pageEntry.surahAr;
      audioMap = pageEntry.audioMap || {};

      let activeSurah = juzObj.surahNum;
      let activeAyah = null;

      (pageEntry.lines || []).forEach((ln, idx) => {
        const lineNum = Number(ln.line) || (idx + 1);
        if (ln.type === 'header' || ln.type === 'bismillah') {
          if (ln.type === 'header' && ln.s) {
            activeSurah = ln.s;
            activeAyah = 1;
          }
          renderedLines.push({ line: lineNum, type: ln.type, text: ln.text, wordIndices: [] });
          return;
        }

        if (ln.s && ln.s !== activeSurah) {
          activeSurah = ln.s;
          activeAyah = ln.a || 1;
        } else if (activeAyah === null) {
          activeAyah = ln.a || 1;
        }

        const words = String(ln.text || '').trim().split(/\s+/).filter(Boolean);
        const wordIndices = [];
        words.forEach(w => {
          if (w.startsWith('۝') || isWaqafOrOrnament(w)) {
            wordIndices.push({ isOrnament: true, isWaqaf: !w.startsWith('۝'), text: w });
            if (w.startsWith('۝')) {
              activeAyah = Number(activeAyah || 1) + 1;
            }
          } else {
            const verseKey = `${activeSurah}:${activeAyah}`;
            const surahObj = surahDataMap[String(activeSurah)];
            const ayObj = surahObj && Array.isArray(surahObj.ayat)
              ? surahObj.ayat.find(item => Number(item.n) === Number(activeAyah))
              : null;

            const tokenIdx = tokens.length;
            tokens.push({
              text: w,
              line: lineNum,
              surah: activeSurah,
              ayah: activeAyah,
              verseKey,
              translationId: (ayObj && ayObj.id) || '',
              tafsirShort: (ayObj && (ayObj.tafsir || ayObj.id)) || ''
            });
            wordIndices.push({ isOrnament: false, tokenIdx });
          }
        });

        renderedLines.push({ line: lineNum, type: 'text', wordIndices });
      });
    }

    const totalLines = Math.max(1, renderedLines.filter(r => r.type === 'text').length);
    const startCursor = saved && typeof saved.cursor === 'number' && saved.cursor >= 0 && saved.cursor < tokens.length
      ? saved.cursor
      : 0;
    const defaultVerseKey = tokens[startCursor]
      ? tokens[startCursor].verseKey
      : (tokens[0] ? tokens[0].verseKey : null);

    const isBonusDoa = Boolean(isDoa && state.activeBonusMeta);
    const bonusLevel = isBonusDoa ? (state.bonusLevel || 1) : 1;
    const artiWords = isBonusDoa ? buildBonusArtiWords(doaData) : [];

    const newSess = {
      isBacaTikrar: true,
      isDoa,
      seqNum,
      pageNum: sysPage,
      labelPage,
      juzObj,
      headerTitle,
      headerAr,
      audioMap,
      renderedLines,
      tokens,
      totalLines,
      cursor: (isBonusDoa && (bonusLevel === 2 || bonusLevel === 4)) ? 0 : startCursor,
      completedLines: saved && typeof saved.completedLines === 'number' ? saved.completedLines : 0,
      lastAwardedStarMilestone: saved && typeof saved.lastAwardedStarMilestone === 'number' ? saved.lastAwardedStarMilestone : 0,
      selectedVerseKey: (saved && saved.selectedVerseKey) || defaultVerseKey,
      infoTab: (saved && saved.infoTab) || 'arti',
      showInfoPanel: false,
      showRangePanel: false,
      rangeStartKey: defaultVerseKey,
      rangeEndKey: defaultVerseKey,
      playQueue: [],
      playQueueIdx: 0,
      repeatTarget: (saved && saved.repeatTarget) || 1,
      repeatRemaining: 0,
      isRepeatingVerse: false,
      isPausedAudio: false,

      isBonusDoa,
      bonusLevel,
      bonusPhase: 'arab',
      streak: 0,
      artiWords,
      artiCursor: 0,
      bonusTiles: []
    };

    if (isBonusDoa && (bonusLevel === 2 || bonusLevel === 4)) {
      newSess.bonusTiles = buildBonusTiles(newSess);
    }

    return newSess;
  }

  function getCompletedLinesFromCursor(sess) {
    if (!sess || sess.tokens.length === 0) return 0;
    if (sess.cursor >= sess.tokens.length) return Math.min(15, sess.totalLines);

    const activeTok = sess.tokens[sess.cursor];
    const currentLineNum = activeTok ? activeTok.line : 1;
    const textLines = sess.renderedLines
      .filter(r => r.type === 'text')
      .map(r => r.line)
      .sort((a, b) => a - b);

    const idx = textLines.indexOf(currentLineNum);
    const doneCount = idx >= 0 ? idx : 0;
    return Math.min(15, Math.max(sess.completedLines || 0, doneCount));
  }

  function syncLinePointsAndStars(sess, forceComplete = false) {
    const profile = getActiveProfile();
    if (!profile || !sess) return;

    const lvl = sess.isBonusDoa ? sess.bonusLevel : 1;
    const linesDone = forceComplete ? 15 : Math.min(15, getCompletedLinesFromCursor(sess));
    sess.completedLines = linesDone;

    const milestone = Math.floor(linesDone / 5);
    if (milestone > sess.lastAwardedStarMilestone && !forceComplete) {
      sess.lastAwardedStarMilestone = milestone;
      showComboToast(milestone * 2, `${milestone * 5} Baris Tuntas • +1 ★!`);
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
    }

    if (sess.isBonusDoa) {
      const entry = storage.getPageEntry(profile, 'baca', lvl, sess.pageNum);
      entry.linesDone = Math.max(entry.linesDone || 0, linesDone);
      entry.stars = forceComplete ? 3 : Math.max(entry.stars || 0, Math.floor(linesDone / 5));
      if (forceComplete) {
        entry.tikrarCount = (Number(entry.tikrarCount) || 0) + 1;
      }
      storage.saveProfiles();
    } else {
      storage.updateBacaLineProgress(profile, sess.pageNum, linesDone, forceComplete);
    }

    if (forceComplete) {
      storage.clearSavedPageState(profile, 'baca', lvl, sess.pageNum);
      stopPageTimer();
    } else {
      storage.savePageState(profile, 'baca', lvl, sess.pageNum, {
        cursor: sess.cursor,
        completedLines: sess.completedLines,
        lastAwardedStarMilestone: sess.lastAwardedStarMilestone,
        selectedVerseKey: sess.selectedVerseKey,
        infoTab: sess.infoTab,
        repeatTarget: sess.repeatTarget,
        elapsedSeconds: state.elapsedSeconds
      });
    }
    syncProfileUI();
  }

  function advanceCursor(sess, steps = 1) {
    if (!sess || sess.tokens.length === 0) return;
    if (sess.cursor >= sess.tokens.length) return;
    startPageTimerIfNeeded('arena');

    const prevLines = getCompletedLinesFromCursor(sess);
    sess.cursor = Math.min(sess.tokens.length, sess.cursor + Math.max(1, steps));

    const nextTok = sess.tokens[Math.min(sess.cursor, sess.tokens.length - 1)];
    if (nextTok && !sess.isRepeatingVerse) {
      sess.selectedVerseKey = nextTok.verseKey;
    }

    const nowLines = sess.cursor >= sess.tokens.length ? 15 : getCompletedLinesFromCursor(sess);
    if (nowLines > prevLines) {
      showComboToast(2, `Baris ${Math.min(15, nowLines)} Tuntas • +1 Poin`);
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
    }

    if (sess.cursor >= sess.tokens.length) {
      syncLinePointsAndStars(sess, true);
      showComboToast(4, '1 Tikrar Selesai • +3 ★!');
      if (typeof app !== 'undefined' && app.playSfx) app.playSfx('done');
      stopVoiceRecognition();
    } else {
      syncLinePointsAndStars(sess, false);
    }

    render();
  }

  function jumpToToken(tokenIdx) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    if (sess.isBonusDoa && (sess.bonusLevel === 2 || sess.bonusLevel === 4)) return;
    if (tokenIdx < 0 || tokenIdx >= sess.tokens.length) return;
    sess.cursor = tokenIdx;
    sess.selectedVerseKey = sess.tokens[tokenIdx].verseKey;
    render();
  }

  function stepCursor(delta) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || sess.tokens.length === 0) return;

    if (sess.isDoa) {
      const nextIdx = Math.max(0, Math.min(sess.tokens.length - 1, sess.cursor + delta));
      sess.cursor = nextIdx;
      sess.selectedVerseKey = sess.tokens[nextIdx].verseKey;
      render();
      return;
    }

    const keys = getUniqueVerseKeys(sess);
    if (keys.length === 0) return;

    const currentKey = sess.selectedVerseKey || (sess.tokens[sess.cursor] && sess.tokens[sess.cursor].verseKey) || keys[0];
    let currentIdx = keys.indexOf(currentKey);
    if (currentIdx < 0) currentIdx = 0;

    const nextIdx = Math.max(0, Math.min(keys.length - 1, currentIdx + delta));
    const nextKey = keys[nextIdx];
    const firstTokenIdx = sess.tokens.findIndex(t => t.verseKey === nextKey);

    if (firstTokenIdx >= 0) {
      sess.cursor = firstTokenIdx;
      sess.selectedVerseKey = nextKey;
    }

    render();
  }

  function tapBonusTile(tileIdx) {
    const sess = state.arena;
    if (!sess || !sess.isBonusDoa || !sess.bonusTiles[tileIdx]) return;
    startPageTimerIfNeeded('arena');

    const chosen = sess.bonusTiles[tileIdx];

    if (sess.bonusPhase === 'arab') {
      const expected = sess.tokens[sess.cursor];
      if (!expected) return;
      if (normalizeArabic(chosen.text) === normalizeArabic(expected.text)) {
        sess.cursor++;
        sess.streak = (sess.streak || 0) + 1;
        if (sess.cursor >= sess.tokens.length) {
          if (sess.artiWords.length > 0) {
            sess.bonusPhase = 'arti';
            sess.artiCursor = 0;
            showComboToast(2, 'Arab Tuntas! Lanjut Susun Arti');
            if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
          } else {
            sess.bonusPhase = 'done';
            syncLinePointsAndStars(sess, true);
            showComboToast(4, 'Selesai! +3 ★');
            if (typeof app !== 'undefined' && app.playSfx) app.playSfx('done');
          }
        } else if (sess.streak === 1 || sess.streak % 2 === 0 || sess.streak >= 3) {
          showComboToast(Math.min(4, Math.ceil(sess.streak / 2)), pickPraise(sess.streak));
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
        } else {
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('tap');
        }
        sess.bonusTiles = buildBonusTiles(sess);
        render();
      } else {
        sess.streak = 0;
        if (typeof app !== 'undefined' && app.playSfx) app.playSfx('wrong');
        const btn = document.getElementById(`bt-${tileIdx}`);
        if (btn) {
          btn.classList.add('wrong-shake');
          setTimeout(() => btn.classList.remove('wrong-shake'), 320);
        }
      }
      return;
    }

    if (sess.bonusPhase === 'arti') {
      const expected = sess.artiWords[sess.artiCursor];
      if (!expected) return;
      if (chosen.text === expected) {
        sess.artiCursor++;
        sess.streak = (sess.streak || 0) + 1;
        if (sess.artiCursor >= sess.artiWords.length) {
          sess.bonusPhase = 'done';
          syncLinePointsAndStars(sess, true);
          showComboToast(4, 'Arab & Arti Tuntas! +3 ★');
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('done');
        } else if (sess.streak === 1 || sess.streak % 2 === 0 || sess.streak >= 3) {
          showComboToast(Math.min(4, Math.ceil(sess.streak / 2)), pickPraise(sess.streak));
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
        } else {
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('tap');
        }
        sess.bonusTiles = buildBonusTiles(sess);
        render();
      } else {
        sess.streak = 0;
        if (typeof app !== 'undefined' && app.playSfx) app.playSfx('wrong');
        const btn = document.getElementById(`bt-${tileIdx}`);
        if (btn) {
          btn.classList.add('wrong-shake');
          setTimeout(() => btn.classList.remove('wrong-shake'), 320);
        }
      }
    }
  }

  function useBonusHint() {
    const sess = state.arena;
    if (!sess || !sess.isBonusDoa) return;
    startPageTimerIfNeeded('arena');

    if (sess.bonusPhase === 'arab' && sess.cursor < sess.tokens.length) {
      sess.cursor++;
      if (sess.cursor >= sess.tokens.length) {
        if (sess.artiWords.length > 0) {
          sess.bonusPhase = 'arti';
          sess.artiCursor = 0;
        } else {
          sess.bonusPhase = 'done';
          syncLinePointsAndStars(sess, true);
        }
      }
    } else if (sess.bonusPhase === 'arti' && sess.artiCursor < sess.artiWords.length) {
      sess.artiCursor++;
      if (sess.artiCursor >= sess.artiWords.length) {
        sess.bonusPhase = 'done';
        syncLinePointsAndStars(sess, true);
      }
    }
    sess.bonusTiles = buildBonusTiles(sess);
    render();
  }

  function selectVerse(verseKey) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || !verseKey) return;
    sess.selectedVerseKey = verseKey;
    render();
  }

  function setInfoTab(tab) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    sess.infoTab = tab === 'tafsir' ? 'tafsir' : 'arti';
    sess.showInfoPanel = true;
    render();
  }

  function toggleInfoPanel() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    sess.showInfoPanel = !sess.showInfoPanel;
    if (sess.showInfoPanel) {
      sess.showRangePanel = false;
    }
    render();
  }

  function setRepeatCount(count) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    sess.repeatTarget = count;
    render();
  }

  function triggerVerseRepeat() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || sess.isDoa) return;
    if (!refreshOnlineFlag()) {
      syncConnectivityUI();
      return;
    }

    const targetKey = sess.selectedVerseKey || (sess.tokens[sess.cursor] && sess.tokens[sess.cursor].verseKey);
    if (!targetKey) return;

    const matchingIndices = sess.tokens
      .map((t, idx) => (t.verseKey === targetKey ? idx : -1))
      .filter(idx => idx >= 0);

    if (matchingIndices.length === 0) return;

    startPageTimerIfNeeded('arena');
    stopQariAudio();

    sess.selectedVerseKey = targetKey;
    sess.cursor = matchingIndices[0];
    sess.isRepeatingVerse = true;
    sess.repeatRemaining = sess.repeatTarget === 'inf' ? Infinity : Math.max(1, Number(sess.repeatTarget) || 1);

    const firstTok = sess.tokens[matchingIndices[0]];
    const sNum = firstTok.surah || sess.juzObj.surahNum;
    const aNum = firstTok.ayah || 1;
    const audioUrl = resolveVerseAudioUrl(sess, targetKey, sNum, aNum);

    const playOnce = () => {
      if (!state.arena || !state.arena.isBacaTikrar || !sess.isRepeatingVerse) return;
      const audio = new Audio(audioUrl);
      state.qariAudio = audio;
      state.isPlayingQari = true;
      syncConnectivityUI();

      audio.play().catch(() => {
        stopRepeatLoop();
      });

      audio.onended = () => {
        if (!sess.isRepeatingVerse) {
          stopRepeatLoop();
          return;
        }
        if (sess.repeatTarget === 'inf') {
          playOnce();
          return;
        }
        sess.repeatRemaining = Math.max(0, sess.repeatRemaining - 1);
        if (sess.repeatRemaining > 0) {
          playOnce();
        } else {
          stopRepeatLoop();
        }
      };
    };

    render();
    playOnce();
  }

  function togglePlayPausePage() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || sess.isDoa) return;

    if (sess.isRepeatingVerse && !sess.isPausedAudio && state.qariAudio) {
      state.qariAudio.pause();
      sess.isPausedAudio = true;
      state.isPlayingQari = false;
      syncConnectivityUI();
      render();
      return;
    }

    if (sess.isRepeatingVerse && sess.isPausedAudio && state.qariAudio) {
      sess.isPausedAudio = false;
      state.isPlayingQari = true;
      state.qariAudio.play().catch(() => stopRepeatLoop());
      syncConnectivityUI();
      render();
      return;
    }

    triggerPageRepeat();
  }

  function stopRepeatLoop() {
    const sess = state.arena;
    if (sess) {
      sess.isRepeatingVerse = false;
      sess.isPausedAudio = false;
      sess.repeatRemaining = 0;
      sess.playQueue = [];
      sess.playQueueIdx = 0;
    }
    state.isPlayingQari = false;
    stopQariAudio();
    syncConnectivityUI();
    render();
  }

  function getUniqueVerseKeys(sess) {
    const keys = [];
    if (!sess || !Array.isArray(sess.tokens)) return keys;
    sess.tokens.forEach(tok => {
      if (tok.verseKey && !tok.verseKey.startsWith('doa:') && !keys.includes(tok.verseKey)) {
        keys.push(tok.verseKey);
      }
    });
    return keys;
  }

  function toggleRangePanel() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || sess.isDoa) return;
    sess.showRangePanel = !sess.showRangePanel;
    if (sess.showRangePanel) {
      sess.showInfoPanel = false;
      const keys = getUniqueVerseKeys(sess);
      if (keys.length > 0) {
        if (!keys.includes(sess.rangeStartKey)) sess.rangeStartKey = keys[0];
        if (!keys.includes(sess.rangeEndKey)) sess.rangeEndKey = keys[keys.length - 1];
      }
    }
    render();
  }

  function setRangeBoundary(which, verseKey) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    const keys = getUniqueVerseKeys(sess);
    if (!keys.includes(verseKey)) return;
    if (which === 'start') {
      sess.rangeStartKey = verseKey;
      if (keys.indexOf(sess.rangeEndKey) < keys.indexOf(verseKey)) {
        sess.rangeEndKey = verseKey;
      }
    } else {
      sess.rangeEndKey = verseKey;
      if (keys.indexOf(sess.rangeStartKey) > keys.indexOf(verseKey)) {
        sess.rangeStartKey = verseKey;
      }
    }
    render();
  }

  function startAudioQueue(sess, verseKeys) {
    if (!sess || sess.isDoa || !Array.isArray(verseKeys) || verseKeys.length === 0) return;
    if (!refreshOnlineFlag()) {
      syncConnectivityUI();
      return;
    }

    startPageTimerIfNeeded('arena');
    stopQariAudio();

    sess.playQueue = verseKeys;
    sess.playQueueIdx = 0;
    sess.isRepeatingVerse = true;
    sess.isPausedAudio = false;
    sess.repeatRemaining = sess.repeatTarget === 'inf' ? Infinity : Math.max(1, Number(sess.repeatTarget) || 1);

    const playCurrentInQueue = () => {
      if (!state.arena || !state.arena.isBacaTikrar || !sess.isRepeatingVerse) return;
      const currentKey = sess.playQueue[sess.playQueueIdx];
      if (!currentKey) {
        stopRepeatLoop();
        return;
      }

      const firstIdx = sess.tokens.findIndex(t => t.verseKey === currentKey);
      if (firstIdx >= 0) {
        sess.cursor = firstIdx;
        sess.selectedVerseKey = currentKey;
      }

      const tok = firstIdx >= 0 ? sess.tokens[firstIdx] : {};
      const sNum = tok.surah || sess.juzObj.surahNum;
      const aNum = tok.ayah || 1;
      const audioUrl = resolveVerseAudioUrl(sess, currentKey, sNum, aNum);

      const audio = new Audio(audioUrl);
      state.qariAudio = audio;
      state.isPlayingQari = true;
      sess.isPausedAudio = false;

      render();
      syncConnectivityUI();

      audio.play().catch(() => {
        stopRepeatLoop();
      });

      audio.onended = () => {
        if (!sess.isRepeatingVerse) {
          stopRepeatLoop();
          return;
        }
        if (sess.playQueueIdx + 1 < sess.playQueue.length) {
          sess.playQueueIdx++;
          playCurrentInQueue();
          return;
        }
        if (sess.repeatTarget === 'inf') {
          sess.playQueueIdx = 0;
          playCurrentInQueue();
          return;
        }
        sess.repeatRemaining = Math.max(0, sess.repeatRemaining - 1);
        if (sess.repeatRemaining > 0) {
          sess.playQueueIdx = 0;
          playCurrentInQueue();
        } else {
          stopRepeatLoop();
        }
      };
    };

    playCurrentInQueue();
  }

  function triggerPageRepeat() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || sess.isDoa) return;
    const keys = getUniqueVerseKeys(sess);
    startAudioQueue(sess, keys);
  }

  function triggerRangeRepeat() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar || sess.isDoa) return;
    const keys = getUniqueVerseKeys(sess);
    const startIdx = Math.max(0, keys.indexOf(sess.rangeStartKey));
    const endIdx = Math.max(startIdx, keys.indexOf(sess.rangeEndKey));
    startAudioQueue(sess, keys.slice(startIdx, endIdx + 1));
  }

  function handleVoiceTranscript(latestTranscript) {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    if (sess.isBonusDoa && (sess.bonusLevel === 2 || sess.bonusLevel === 4)) return;

    // Lv. 3 Fase Arti: cocokkan suara Bahasa Indonesia
    if (sess.isBonusDoa && sess.bonusLevel === 3 && sess.bonusPhase === 'arti') {
      const liveBox = document.getElementById('liveTranscriptBox');
      if (liveBox && latestTranscript.trim()) {
        liveBox.textContent = latestTranscript.trim();
        liveBox.scrollLeft = liveBox.scrollWidth;
      }
      const expected = String(sess.artiWords[sess.artiCursor] || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim();
      const spoken = latestTranscript
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim();
      const firstExpectedWord = expected.split(/\s+/)[0] || '';
      if (firstExpectedWord && spoken.includes(firstExpectedWord)) {
        sess.artiCursor++;
        sess.streak = (sess.streak || 0) + 1;
        showComboToast(Math.min(4, Math.ceil(sess.streak / 2)), pickPraise(sess.streak));
        if (sess.artiCursor >= sess.artiWords.length) {
          sess.bonusPhase = 'done';
          syncLinePointsAndStars(sess, true);
          stopVoiceRecognition();
          showComboToast(4, '🎉 Arab & Arti Tuntas! +3 ★');
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('done');
        } else {
          if (typeof app !== 'undefined' && app.playSfx) app.playSfx('ok');
        }
        render();
      }
      return;
    }

    if (sess.cursor >= sess.tokens.length) return;

    while (sess.cursor < sess.tokens.length && normalizeArabic(sess.tokens[sess.cursor].text) === '') {
      sess.cursor++;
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
    const currentTargetNorm = normalizeArabic(sess.tokens[sess.cursor].text);

    if (matchMuqattaat(currentTargetNorm, fullSpokenNorm)) {
      advanceCursor(sess, 1);
      return;
    }

    const matched = recentWords.some(spoken => isWordMatched(spoken, currentTargetNorm, fullSpokenNorm));
    if (matched) {
      advanceCursor(sess, 1);
    }
  }

  function render() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;

    const profile = getActiveProfile();
    const lvl = sess.isBonusDoa ? sess.bonusLevel : 1;
    const entry = storage.getPageEntry(profile, 'baca', lvl, sess.pageNum);
    const currentLines = sess.cursor >= sess.tokens.length ? 15 : getCompletedLinesFromCursor(sess);
    const activeStars = Math.max(entry.stars || 0, Math.floor(currentLines / 5));

    document.getElementById('arenaHeaderTitle').textContent = sess.headerTitle;
    document.getElementById('arenaHeaderAr').textContent = sess.headerAr;
    document.getElementById('arenaStarsTop').textContent = storage.getTotalStars(profile);

    const statusRow = document.querySelector('#view-arena .arena-status-row');
    if (statusRow) {
      statusRow.innerHTML = `
        <div class="pill pill-tikrar" title="Jumlah putaran tikrar halaman ini">
          <span>🔁</span>
          <span>${entry.tikrarCount || 0}x</span>
        </div>
        <div class="pill pill-star" title="Poin baris & bintang (1 ★ tiap 5 baris)">
          <span class="star-glyph">${'★'.repeat(activeStars)}${'★'.repeat(3 - activeStars).replace(/★/g, '<span style="color:var(--mist-gray)">★</span>')}</span>
          <span>${currentLines}/15</span>
        </div>
        <div class="pill pill-timer ${state.timerStarted && state.timerTarget === 'arena' ? 'running' : ''}" id="arenaTimerPill" style="padding:4px 9px;font-size:0.78rem;">
          <span>⏱️</span>
          <span id="arenaTimerDisplay">${formatMMSS(state.elapsedSeconds)}</span>
        </div>
        <button type="button" class="btn-reset-pill" onclick="app.baca.startNewTikrarRound()" title="Ulang halaman dari awal">↻ Reset</button>
      `;
    }

    const frame = document.getElementById('mushafCard');
    frame.classList.remove('arti-mode');
    frame.classList.toggle('doa-scroll-mode', Boolean(sess.isDoa));

    if (sess.isBonusDoa) {
      const contentHtml = sess.renderedLines.map(ln => {
        if (ln.type === 'header' || ln.type === 'bismillah') {
          return `<div class="mushaf-line-row mushaf-line-${ln.type} arabic">${ln.text}</div>`;
        }

        const blockWordsHtml = (ln.wordIndices || []).map(item => {
          if (item.isOrnament) {
            if (item.isWaqaf) {
              return `<span style="color:var(--terracotta);margin:0 1px;">${item.text}</span>`;
            }
            return `<span class="ayah-end-mark">${item.text.replace('۝', '')}</span>`;
          }

          const idx = item.tokenIdx;
          const tok = sess.tokens[idx];
          const classes = ['m-word', 'read-plain'];
          const isSolved = idx < sess.cursor || sess.bonusPhase === 'arti' || sess.bonusPhase === 'done';

          if (sess.bonusLevel === 1) {
            if (idx === sess.cursor && sess.cursor < sess.tokens.length) classes.push('read-highlight');
          } else if (sess.bonusLevel === 2 || sess.bonusLevel === 3) {
            if (!isSolved) {
              classes.push('bonus-ghost');
              if (sess.bonusLevel === 3 && idx === sess.cursor) classes.push('read-highlight');
            }
          } else if (sess.bonusLevel === 4) {
            if (!isSolved) classes.push('bonus-blind');
          }
          return `<span id="aw-${idx}" class="${classes.join(' ')}" onclick="app.baca.jumpToToken(${idx})">${tok.text}</span>`;
        }).join(' ');

        return `<div class="doa-justify-block arabic" style="margin-bottom:10px;">${blockWordsHtml}</div>`;
      }).join('');

      let artiHtml = '';
      if (sess.artiWords.length > 0) {
        const artiWordsHtml = sess.artiWords.map((w, idx) => {
          const isSolvedArti = sess.bonusPhase === 'done' || (sess.bonusPhase === 'arti' && idx < sess.artiCursor);
          let cls = 'arti-word';
          if (sess.bonusLevel === 2 && !isSolvedArti) cls += ' arti-ghost';
          else if (sess.bonusLevel === 4 && !isSolvedArti) cls += ' arti-blind';
          else cls += ' arti-solved';
          return `<span class="${cls}">${w}</span>`;
        }).join(' ');

        artiHtml = `<div class="doa-arti-block"><span class="arti-prefix">Artinya:</span> ${artiWordsHtml}</div>`;
      }

      frame.innerHTML = `${contentHtml}${artiHtml}`;
      renderBonusBottomDock(sess, entry);
      syncConnectivityUI();
      return;
    }

    const activeToken = sess.tokens[Math.min(sess.cursor, Math.max(0, sess.tokens.length - 1))];
    const selectedKey = sess.selectedVerseKey || (activeToken ? activeToken.verseKey : null);

    frame.innerHTML = sess.renderedLines.map(ln => {
      if (ln.type === 'header') {
        return `<div class="mushaf-line-row mushaf-line-header arabic">${ln.text}</div>`;
      }
      if (ln.type === 'bismillah') {
        return `<div class="mushaf-line-row mushaf-line-bismillah arabic">${ln.text}</div>`;
      }

      const wordsHtml = ln.wordIndices.map(item => {
        if (item.isOrnament) {
          if (item.isWaqaf) {
            return `<span style="color:var(--terracotta);margin:0 1px;">${item.text}</span>`;
          }
          return `<span class="ayah-end-mark">${item.text.replace('۝', '')}</span>`;
        }

        const tok = sess.tokens[item.tokenIdx];
        const classes = ['m-word', 'read-plain'];
        if (item.tokenIdx === sess.cursor && sess.cursor < sess.tokens.length) {
          classes.push('read-highlight');
        }

        return `<span id="aw-${item.tokenIdx}" class="${classes.join(' ')}" onclick="app.baca.jumpToToken(${item.tokenIdx})">${tok.text}</span>`;
      }).join(' ');

      return `<div class="mushaf-line-row arabic">${wordsHtml}</div>`;
    }).join('');

    renderBottomDock(sess, selectedKey, entry);
    syncConnectivityUI();
  }

  function renderBottomDock(sess, selectedKey, entry) {
    const dock = document.getElementById('bottomDock');
    if (!dock) return;

    const sampleTok = sess.tokens.find(t => t.verseKey === selectedKey) || sess.tokens[0] || {};
    const verseLabel = selectedKey && selectedKey.startsWith('doa:')
      ? `Baris ${selectedKey.replace('doa:', '')}`
      : (selectedKey || '-');
    const detailText = sess.infoTab === 'tafsir'
      ? (sampleTok.tafsirShort || sampleTok.translationId || 'Tafsir ringkas untuk ayat ini belum tersedia.')
      : (sampleTok.translationId || 'Terjemahan ayat ini belum tersedia.');

    const isFinished = sess.cursor >= sess.tokens.length;

    const infoBoxHtml = sess.showInfoPanel
      ? `
        <div class="ayah-detail-box" id="ayahDetailBox">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;gap:6px;">
            <strong style="color:var(--teak);font-size:0.74rem;">Ayat ${verseLabel} • ${sess.infoTab === 'tafsir' ? 'Tafsir Ringkas' : 'Arti Ayat'}</strong>
            <div style="display:inline-flex;gap:4px;">
              <button type="button" class="loop-chip ${sess.infoTab === 'arti' ? 'active' : ''}" onclick="app.baca.setInfoTab('arti')">Arti</button>
              <button type="button" class="loop-chip ${sess.infoTab === 'tafsir' ? 'active' : ''}" onclick="app.baca.setInfoTab('tafsir')">Tafsir</button>
              <button type="button" class="loop-chip" onclick="app.baca.toggleInfoPanel()" title="Tutup">✕</button>
            </div>
          </div>
          <div>${detailText}</div>
        </div>
      `
      : '';

    const allKeys = getUniqueVerseKeys(sess);
    const rangeBoxHtml = (!sess.isDoa && sess.showRangePanel && allKeys.length > 0)
      ? `
        <div class="ayah-detail-box" id="rangeSelectBox">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="color:var(--teak);font-size:0.74rem;">Rentang Ayat</strong>
            <div style="display:inline-flex;align-items:center;gap:4px;">
              <select class="loop-chip" onchange="app.baca.setRangeBoundary('start', this.value)">
                ${allKeys.map(k => `<option value="${k}" ${k === sess.rangeStartKey ? 'selected' : ''}>${k}</option>`).join('')}
              </select>
              <span style="font-size:0.72rem;font-weight:700;">s.d.</span>
              <select class="loop-chip" onchange="app.baca.setRangeBoundary('end', this.value)">
                ${allKeys.map(k => `<option value="${k}" ${k === sess.rangeEndKey ? 'selected' : ''}>${k}</option>`).join('')}
              </select>
              <button type="button" class="loop-chip active" onclick="app.baca.triggerRangeRepeat()">▶ Putar</button>
              <button type="button" class="loop-chip" onclick="app.baca.toggleRangePanel()" title="Tutup">✕</button>
            </div>
          </div>
        </div>
      `
      : '';
    const profile = getActiveProfile();
    const qariList = (state.qarisConfig && Array.isArray(state.qarisConfig.qaris)) ? state.qarisConfig.qaris : [];
    const activeQariId = (profile && profile.activeQariId) || state.activeQariId || (qariList[0] ? qariList[0].id : '');
    const qariSelectHtml = (!sess.isDoa && qariList.length > 0)
      ? `
        <select class="bulb-pill" onchange="app.setActiveQari(this.value)" title="Pilih Qari" style="padding:3px 6px;max-width:118px;font-size:0.72rem;">
          ${qariList.map(q => `<option value="${q.id}" ${q.id === activeQariId ? 'selected' : ''}>${q.name}</option>`).join('')}
        </select>
      `
      : '';
    dock.innerHTML = `
      ${infoBoxHtml}
      ${rangeBoxHtml}

      <div class="ayah-action-row" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;">
        <div style="display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;">
          ${qariSelectHtml}
          ${
            sess.isDoa
              ? ''
              : `
                <button type="button" class="bulb-pill qari-pill" id="qariPlayBtn" onclick="app.baca.togglePlayPausePage()">
                  ${sess.isRepeatingVerse ? (sess.isPausedAudio ? '▶ Play' : '⏸ Pause') : '▶ Play'}
                </button>
                ${
                  sess.isRepeatingVerse
                    ? `<button type="button" class="bulb-pill" onclick="app.baca.stopRepeatLoop()" title="Berhenti">⏹ Stop</button>`
                    : ''
                }
              `
          }
          <div class="loop-group" title="Pilih jumlah ulang">
            <button type="button" class="loop-chip ${sess.repeatTarget === 1 ? 'active' : ''}" onclick="app.baca.setRepeatCount(1)">1x</button>
            <button type="button" class="loop-chip ${sess.repeatTarget === 2 ? 'active' : ''}" onclick="app.baca.setRepeatCount(2)">2x</button>
            <button type="button" class="loop-chip ${sess.repeatTarget === 'inf' ? 'active' : ''}" onclick="app.baca.setRepeatCount('inf')">∞</button>
          </div>
        </div>

        <div style="display:inline-flex;align-items:center;gap:4px;">
          <button type="button" class="bulb-pill ${sess.showInfoPanel ? 'active' : ''}" onclick="app.baca.toggleInfoPanel()" title="Arti & Tafsir">🌐</button>
          <button type="button" class="bulb-pill" onclick="app.baca.stepCursor(1)" title="Ayat berikutnya">◀</button>
          <button type="button" class="bulb-pill" onclick="app.baca.stepCursor(-1)" title="Ayat sebelumnya">▶</button>
        </div>
      </div>

      ${
        isFinished
          ? `
            <div style="text-align:center;padding:4px 2px;">
              <div style="font-size:0.95rem;font-weight:800;color:var(--navy-deep);margin-bottom:4px;">
                🎉 1 Tikrar Tuntas! Total Tikrar Hal ${sess.labelPage}: ${entry.tikrarCount || 1}x • ★★★
              </div>
              <div style="display:flex;gap:8px;justify-content:center;">
                <button type="button" class="btn-primary-navy" style="width:auto;padding:7px 14px;font-size:0.82rem;" onclick="app.baca.startNewTikrarRound()">🔁 Ulang Tikrar Lagi</button>
                <button type="button" class="btn-reset-pill" style="padding:7px 12px;" onclick="app.showView('home');app.renderHome(false);">Kembali</button>
              </div>
            </div>
          `
          : `
            <div class="voice-panel">
              <button type="button" class="mic-btn-big ${state.isListening ? 'listening' : ''}" id="micToggleBtn" onclick="app.toggleVoiceRecognition()">
                ${state.isListening ? '⏹️ Stop Mendengarkan' : '🎙️ Baca dengan Suara'}
              </button>
              <div class="live-transcript-box arabic" id="liveTranscriptBox">...</div>
            </div>
          `
      }
    `;
  }

  function renderBonusBottomDock(sess, entry) {
    const dock = document.getElementById('bottomDock');
    if (!dock) return;

    const isDone = sess.bonusPhase === 'done' || (sess.bonusLevel !== 2 && sess.bonusLevel !== 4 && sess.cursor >= sess.tokens.length);
    if (isDone) {
      dock.innerHTML = `
        <div style="text-align:center;padding:6px 2px;">
          <div style="font-size:0.92rem;font-weight:800;color:var(--navy-deep);margin-bottom:6px;">
            🎉 Tuntas Lv.${sess.bonusLevel}! Total: ${entry.tikrarCount || 1}x • ★★★
          </div>
          <div style="display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn-primary-navy" style="width:auto;padding:7px 14px;font-size:0.82rem;" onclick="app.baca.startNewTikrarRound()">🔁 Ulang Lagi</button>
            <button type="button" class="btn-reset-pill" style="padding:7px 12px;" onclick="app.handleArenaTopLeftBtn()">Kembali</button>
          </div>
        </div>
      `;
      return;
    }

    if (sess.bonusLevel === 2 || sess.bonusLevel === 4) {
      const phaseLabel = sess.bonusPhase === 'arti'
        ? `Fase 2/2: Susun Arti (${sess.artiCursor}/${sess.artiWords.length})`
        : `Fase 1/2: Susun Arab (${sess.cursor}/${sess.tokens.length})`;
      const isArabicPhase = sess.bonusPhase === 'arab';

      dock.innerHTML = `
        <div class="bonus-susun-header">
          <span>${phaseLabel}</span>
          <button type="button" class="bulb-pill" onclick="app.baca.useBonusHint()" title="Buka kata berikutnya">💡 Hint</button>
        </div>
        <div class="bonus-tiles-grid">
          ${sess.bonusTiles.map((t, i) => `
            <button type="button" id="bt-${i}" class="bonus-tile ${isArabicPhase ? 'arabic' : ''}" onclick="app.baca.tapBonusTile(${i})">${t.text}</button>
          `).join('')}
        </div>
      `;
      return;
    }

    dock.innerHTML = `
      <div class="bonus-mic-row">
        <button type="button" class="bulb-pill nav-sq-btn" onclick="app.baca.stepCursor(1)" title="Kata berikutnya">◀</button>
        <button type="button" class="mic-btn-big ${state.isListening ? 'listening' : ''}" id="micToggleBtn" onclick="app.toggleVoiceRecognition()">
          ${state.isListening ? '⏹️ Stop' : '🎙️ Baca dengan Suara'}
        </button>
        <button type="button" class="bulb-pill nav-sq-btn" onclick="app.baca.stepCursor(-1)" title="Kata sebelumnya">▶</button>
      </div>
      <div class="live-transcript-box arabic" id="liveTranscriptBox">...</div>
    `;
  }

  function startNewTikrarRound() {
    const sess = state.arena;
    if (!sess || !sess.isBacaTikrar) return;
    stopQariAudio();
    stopVoiceRecognition();
    resetPageTimer(0, 'arena');
    sess.cursor = 0;
    sess.completedLines = 0;
    sess.lastAwardedStarMilestone = 0;
    sess.isRepeatingVerse = false;
    sess.repeatRemaining = 0;
    sess.selectedVerseKey = sess.tokens[0] ? sess.tokens[0].verseKey : null;
    sess.bonusPhase = 'arab';
    sess.artiCursor = 0;
    if (sess.isBonusDoa && (sess.bonusLevel === 2 || sess.bonusLevel === 4)) {
      sess.bonusTiles = buildBonusTiles(sess);
    }
    render();
  }

  async function openPage(seqNum, sysPage, isDoa = false) {
    stopQariAudio();
    stopVoiceRecognition();
    requestWakeLock();

    const profile = getActiveProfile();
    const juzObj = state.juzList[state.juzIndex];
    if (!juzObj || !profile) return;

    const isBonusDoa = Boolean(isDoa && state.activeBonusMeta);
    const activeLvl = isBonusDoa ? (state.bonusLevel || 1) : 1;
    const saved = storage.getSavedPageState(profile, 'baca', activeLvl, sysPage);
    resetPageTimer(saved ? (saved.elapsedSeconds || 0) : 0, 'arena');

    const labelPage = isDoa ? 'Doa' : getPageLabelFromSys(juzObj, sysPage, seqNum);
    showView('arena');
    syncProfileUI();

    document.getElementById('arenaHeaderTitle').textContent = isDoa
      ? (state.activeBonusMeta
          ? `${state.activeBonusMeta.title} • BONUS`
          : `Doa Khotmil Qur'an • Juz ${juzObj.juz}`)
      : `${juzObj.surahName} • hal ${labelPage}`;
    document.getElementById('arenaHeaderAr').textContent = isDoa
      ? (state.activeBonusMeta && state.activeBonusMeta.titleAr) || 'دُعَاءُ خَتْمِ الْقُرْآنِ'
      : juzObj.surahAr;
    document.getElementById('mushafCard').innerHTML = `<div style="text-align:center;padding:40px 10px;color:var(--slate-blue);font-weight:600;">Memuat halaman mushaf...</div>`;

    try {
      if (isDoa) {
        const doaData = await getDoaData();
        const sess = buildReadSession(juzObj, seqNum, sysPage, labelPage, true, null, {}, doaData, saved);
        state.arena = sess;
        render();
        return;
      }

      const juzMap = await getJuzMap(juzObj.juz);
      const pageEntry = (juzMap.pages || []).find(p => p.page === sysPage);
      if (!pageEntry) {
        throw new Error(`Halaman sistem ${sysPage} (label hal ${labelPage}) belum dipetakan pada Juz ${juzObj.juz}.`);
      }

      const surahNums = [];
      (pageEntry.lines || []).forEach(ln => {
        if (ln.s && !surahNums.includes(ln.s)) surahNums.push(ln.s);
      });

      const surahDataMap = {};
      for (const sNum of surahNums) {
        try {
          surahDataMap[String(sNum)] = await getSurahData(sNum);
        } catch (e) {
          // Terjemah opsional jika file surah belum tersedia
        }
      }

      const sess = buildReadSession(juzObj, seqNum, sysPage, labelPage, false, pageEntry, surahDataMap, null, saved);
      state.arena = sess;
      render();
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

  return {
    openPage,
    render,
    selectVerse,
    setInfoTab,
    toggleInfoPanel,
    toggleRangePanel,
    setRangeBoundary,
    setRepeatCount,
    triggerVerseRepeat,
    triggerPageRepeat,
    triggerRangeRepeat,
    togglePlayPausePage,
    stopRepeatLoop,
    advanceCursor,
    jumpToToken,
    stepCursor,
    handleVoiceTranscript,
    startNewTikrarRound,
    tapBonusTile,
    useBonusHint
  };
}