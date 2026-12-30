function createAudioVoiceController(deps) {
  const {
    state,
    refreshOnlineFlag,
    syncConnectivityUI,
    startPageTimerIfNeeded,
    onBacaTranscript,
    onGameTranscript
  } = deps;

  function stopQariAudio() {
    if (state.arena && state.arena.isBacaTikrar) {
      state.arena.isRepeatingVerse = false;
      state.arena.repeatRemaining = 0;
    }
    if (state.qariAudio) {
      state.qariAudio.pause();
      state.qariAudio = null;
    }
    state.isPlayingQari = false;
    syncConnectivityUI();
  }

  function playCurrentAyahAudio() {
    if (state.arena && state.arena.isDoa) return;
    if (!refreshOnlineFlag()) {
      syncConnectivityUI();
      return;
    }

    const ar = state.arena;
    if (!ar || !Array.isArray(ar.tokens) || ar.tokens.length === 0) return;

    if (state.isPlayingQari) {
      stopQariAudio();
      return;
    }

    const activeTok = ar.tokens[Math.min(ar.cursor, ar.tokens.length - 1)];
    const sNum = activeTok.surah || (ar.juzObj && ar.juzObj.surahNum) || 1;
    const aNum = activeTok.ayah || 1;
    const verseKey = `${sNum}:${aNum}`;

    const qariId = state.activeQariId || null;
    let audioUrl = (ar.audioMap && ar.audioMap[verseKey])
      ? ar.audioMap[verseKey]
      : `https://verses.quran.com/Alafasy/mp3/${pad3(sNum)}${pad3(aNum)}.mp3`;

    if (state.qarisConfig && Array.isArray(state.qarisConfig.qaris) && qariId) {
      const found = state.qarisConfig.qaris.find(q => q.id === qariId);
      if (found && found.baseUrl) {
        const base = found.baseUrl.endsWith('/') ? found.baseUrl : `${found.baseUrl}/`;
        audioUrl = `${base}${pad3(sNum)}${pad3(aNum)}.mp3`;
      }
    }

    const audio = new Audio(audioUrl);
    state.qariAudio = audio;
    state.isPlayingQari = true;
    syncConnectivityUI();

    const btn = document.getElementById('qariPlayBtn');
    if (btn) {
      btn.classList.add('playing');
      btn.textContent = '⏸️ Hentikan';
    }

    audio.play().catch(() => {
      stopQariAudio();
    });
    audio.onended = () => {
      stopQariAudio();
    };
  }

  function stopVoiceRecognition() {
    if (state.recognition) {
      try {
        state.recognition.stop();
      } catch (e) {
        // Abaikan jika sudah berhenti
      }
      state.recognition = null;
    }
    state.isListening = false;
    syncConnectivityUI();
  }

  function toggleVoiceRecognition() {
    if (!refreshOnlineFlag()) {
      syncConnectivityUI();
      return;
    }

    if (state.isListening) {
      stopVoiceRecognition();
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Browser Anda belum mendukung pengenal suara. Silakan gunakan Google Chrome di HP Android atau laptop.');
      return;
    }

    startPageTimerIfNeeded('arena');
    stopQariAudio();

    const rec = new SpeechRec();
    const isArtiPhase = state.arena && state.arena.isBonusDoa && state.arena.bonusPhase === 'arti';
    rec.lang = isArtiPhase ? 'id-ID' : 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;

    state.recognition = rec;
    state.isListening = true;
    syncConnectivityUI();

    const micBtn = document.getElementById('micToggleBtn');
    if (micBtn) {
      micBtn.classList.add('listening');
      micBtn.innerHTML = (state.arena && state.arena.isBonusDoa)
        ? '⏹️ Stop'
        : '⏹️ Berhenti';
    }

    rec.onresult = (event) => {
      const ar = state.arena;
      if (!ar) return;
      const nowArtiPhase = Boolean(ar.isBonusDoa && ar.bonusPhase === 'arti');
      if (!nowArtiPhase && ar.cursor >= ar.tokens.length) return;
      if (nowArtiPhase && ar.artiCursor >= ar.artiWords.length) return;

      let latestTranscript = '';
      let hasFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        latestTranscript += ' ' + event.results[i][0].transcript;
        if (event.results[i].isFinal) hasFinal = true;
      }

      if (ar.isBacaTikrar) {
        if (typeof onBacaTranscript === 'function') {
          onBacaTranscript(latestTranscript, hasFinal);
        }
      } else if (typeof onGameTranscript === 'function') {
        onGameTranscript(latestTranscript, hasFinal);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed') {
        alert('Izin mikrofon ditolak. Mohon izinkan akses mikrofon pada pengaturan browser Anda.');
      }
      stopVoiceRecognition();
    };

    rec.onend = () => {
      const ar = state.arena;
      const nowArtiPhase = Boolean(ar && ar.isBonusDoa && ar.bonusPhase === 'arti');
      rec.lang = nowArtiPhase ? 'id-ID' : 'ar-SA';
      const stillHasMore = ar && (
        nowArtiPhase
          ? ar.artiCursor < ar.artiWords.length
          : ar.cursor < ar.tokens.length
      );
      if (state.isListening && stillHasMore) {
        try {
          rec.start();
        } catch (e) {
          // Abaikan jika sedang restart
        }
      }
    };

    rec.start();
    if (typeof app !== 'undefined' && app.playSfx) app.playSfx('mic');
  }

  return {
    stopQariAudio,
    playCurrentAyahAudio,
    stopVoiceRecognition,
    toggleVoiceRecognition
  };
}