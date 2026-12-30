const STORAGE_KEY = 'tahfidz_play_profiles_v4';
const GAME_MODES = ['ayat', 'suara', 'sambung'];

function createEmptyProgressByMode() {
  return {
    baca: {},
    ayat: { 1: {}, 2: {} },
    suara: { 1: {}, 2: {} },
    sambung: { 1: {}, 2: {} }
  };
}

function createEmptySavedArenaByMode() {
  return {
    baca: {},
    ayat: { 1: {}, 2: {} },
    suara: { 1: {}, 2: {} }
  };
}

function createStorageManager(state) {
  function normalizeEntry(rawVal) {
    if (typeof rawVal === 'number') {
      const stars = Math.max(0, Math.min(3, Number(rawVal) || 0));
      return {
        stars,
        linePoints: stars * 5,
        tikrarCount: stars >= 3 ? 1 : 0,
        completed: stars >= 3
      };
    }
    if (rawVal && typeof rawVal === 'object') {
      const stars = Math.max(0, Math.min(3, Number(rawVal.stars) || 0));
      const linePoints = Math.max(0, Math.min(15, Number(rawVal.linePoints) || 0));
      const tikrarCount = Math.max(0, Number(rawVal.tikrarCount) || 0);
      return {
        stars,
        linePoints,
        tikrarCount,
        completed: Boolean(rawVal.completed || tikrarCount > 0 || stars >= 3)
      };
    }
    return { stars: 0, linePoints: 0, tikrarCount: 0, completed: false };
  }

  function loadProfiles() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);
      state.profiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
      state.activeProfileId = parsed.activeProfileId || null;

      state.profiles.forEach(p => {
        if (!p.avatar || typeof p.avatar !== 'string' || !p.avatar.trim()) {
          p.avatar = '🙂';
        }
        p.totalSeconds = Number(p.totalSeconds) || 0;

        if (!p.progressByMode || typeof p.progressByMode !== 'object') {
          p.progressByMode = createEmptyProgressByMode();
        } else {
          if (!p.progressByMode.baca || typeof p.progressByMode.baca !== 'object') {
            p.progressByMode.baca = {};
          }
          Object.keys(p.progressByMode.baca).forEach(pg => {
            p.progressByMode.baca[pg] = normalizeEntry(p.progressByMode.baca[pg]);
          });

          GAME_MODES.forEach(m => {
            const existing = p.progressByMode[m];
            if (!existing || typeof existing !== 'object') {
              p.progressByMode[m] = { 1: {}, 2: {} };
              return;
            }
            const hasLevels = (existing[1] && typeof existing[1] === 'object') || (existing[2] && typeof existing[2] === 'object');
            if (!hasLevels) {
              const legacy = { ...existing };
              delete legacy.arti;
              p.progressByMode[m] = { 1: legacy, 2: {} };
            } else {
              p.progressByMode[m] = {
                1: existing[1] && typeof existing[1] === 'object' ? existing[1] : {},
                2: existing[2] && typeof existing[2] === 'object' ? existing[2] : {}
              };
            }
            [1, 2].forEach(lvl => {
              Object.keys(p.progressByMode[m][lvl]).forEach(pg => {
                p.progressByMode[m][lvl][pg] = normalizeEntry(p.progressByMode[m][lvl][pg]);
              });
            });
          });

          delete p.progressByMode.arti;
        }

        if (!p.savedArenaByMode || typeof p.savedArenaByMode !== 'object') {
          p.savedArenaByMode = createEmptySavedArenaByMode();
        } else {
          if (!p.savedArenaByMode.baca || typeof p.savedArenaByMode.baca !== 'object') {
            p.savedArenaByMode.baca = {};
          }
          GAME_MODES.forEach(m => {
            if (!p.savedArenaByMode[m] || typeof p.savedArenaByMode[m] !== 'object') {
              p.savedArenaByMode[m] = { 1: {}, 2: {} };
            } else {
              p.savedArenaByMode[m] = {
                1: p.savedArenaByMode[m][1] && typeof p.savedArenaByMode[m][1] === 'object' ? p.savedArenaByMode[m][1] : {},
                2: p.savedArenaByMode[m][2] && typeof p.savedArenaByMode[m][2] === 'object' ? p.savedArenaByMode[m][2] : {}
              };
            }
          });
          delete p.savedArenaByMode.arti;
        }

        if (!p.savedSambungByJuz || typeof p.savedSambungByJuz !== 'object') {
          p.savedSambungByJuz = {};
        }
      });
    } catch (e) {
      state.profiles = [];
      state.activeProfileId = null;
    }
  }

  function saveProfiles() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      profiles: state.profiles,
      activeProfileId: state.activeProfileId
    }));
  }

  function getActiveProfile() {
    return state.profiles.find(p => p.id === state.activeProfileId) || null;
  }

  function getProgressBucket(profile, mode, level = 1) {
    if (!profile) return {};
    if (!profile.progressByMode) profile.progressByMode = createEmptyProgressByMode();

    if (mode === 'baca') {
      const lvlNum = Number(level) || 1;
      if (lvlNum <= 1) {
        if (!profile.progressByMode.baca || typeof profile.progressByMode.baca !== 'object') {
          profile.progressByMode.baca = {};
        }
        return profile.progressByMode.baca;
      }
      if (!profile.progressByMode.bacaLevels || typeof profile.progressByMode.bacaLevels !== 'object') {
        profile.progressByMode.bacaLevels = {};
      }
      if (!profile.progressByMode.bacaLevels[lvlNum] || typeof profile.progressByMode.bacaLevels[lvlNum] !== 'object') {
        profile.progressByMode.bacaLevels[lvlNum] = {};
      }
      return profile.progressByMode.bacaLevels[lvlNum];
    }

    const modeKey = GAME_MODES.includes(mode) ? mode : 'ayat';
    if (!profile.progressByMode[modeKey] || typeof profile.progressByMode[modeKey] !== 'object') {
      profile.progressByMode[modeKey] = { 1: {}, 2: {} };
    }
    const lvlKey = level === 2 ? 2 : 1;
    if (!profile.progressByMode[modeKey][lvlKey] || typeof profile.progressByMode[modeKey][lvlKey] !== 'object') {
      profile.progressByMode[modeKey][lvlKey] = {};
    }
    return profile.progressByMode[modeKey][lvlKey];
  }

  function getPageEntry(profile, mode, level, sysPage) {
    const bucket = getProgressBucket(profile, mode, level);
    const key = String(sysPage);
    if (!bucket[key]) {
      bucket[key] = { stars: 0, linePoints: 0, tikrarCount: 0, completed: false };
    }
    return bucket[key];
  }

  function getStarsForPage(profile, mode, level, sysPage) {
    const bucket = getProgressBucket(profile, mode, level);
    const entry = bucket[String(sysPage)];
    return entry ? Math.max(0, Math.min(3, Number(entry.stars) || 0)) : 0;
  }

  function getTikrarForPage(profile, mode, level, sysPage) {
    const bucket = getProgressBucket(profile, mode, level);
    const entry = bucket[String(sysPage)];
    return entry ? Math.max(0, Number(entry.tikrarCount) || 0) : 0;
  }

  function getTotalStars(profile) {
    if (!profile || !profile.progressByMode) return 0;
    let total = 0;

    const bacaMap = profile.progressByMode.baca || {};
    Object.values(bacaMap).forEach(item => {
      total += Math.max(0, Math.min(3, Number(item && item.stars) || 0));
    });
    if (profile.progressByMode.bacaLevels && typeof profile.progressByMode.bacaLevels === 'object') {
      Object.values(profile.progressByMode.bacaLevels).forEach(lvlMap => {
        if (!lvlMap || typeof lvlMap !== 'object') return;
        Object.values(lvlMap).forEach(item => {
          total += Math.max(0, Math.min(3, Number(item && item.stars) || 0));
        });
      });
    }

    GAME_MODES.forEach(m => {
      const modeObj = profile.progressByMode[m] || {};
      [1, 2].forEach(lvl => {
        const lvlMap = modeObj[lvl] || {};
        Object.values(lvlMap).forEach(item => {
          total += Math.max(0, Math.min(3, Number(item && item.stars) || 0));
        });
      });
    });

    return total;
  }

  function getTotalTikrar(profile) {
    if (!profile || !profile.progressByMode) return 0;
    const bacaMap = profile.progressByMode.baca || {};
    let total = Object.values(bacaMap).reduce(
      (sum, item) => sum + Math.max(0, Number(item && item.tikrarCount) || 0),
      0
    );
    if (profile.progressByMode.bacaLevels && typeof profile.progressByMode.bacaLevels === 'object') {
      Object.values(profile.progressByMode.bacaLevels).forEach(lvlMap => {
        if (!lvlMap || typeof lvlMap !== 'object') return;
        total += Object.values(lvlMap).reduce(
          (sum, item) => sum + Math.max(0, Number(item && item.tikrarCount) || 0),
          0
        );
      });
    }
    return total;
  }

  function recordGamePageStars(profile, mode, level, sysPage, earnedStars) {
    if (!profile) return;
    const entry = getPageEntry(profile, mode, level, sysPage);
    const safeStars = Math.max(0, Math.min(3, Number(earnedStars) || 0));
    if (safeStars > entry.stars) {
      entry.stars = safeStars;
    }
    entry.completed = true;
    saveProfiles();
  }

  function updateBacaLineProgress(profile, sysPage, completedLinesCount, completedFullTikrar = false) {
    if (!profile) return { entry: null, starsAwardedInRound: 0, tikrarCompletedNow: false };
    const entry = getPageEntry(profile, 'baca', 1, sysPage);
    const safeLines = Math.max(0, Math.min(15, Number(completedLinesCount) || 0));
    const roundStars = Math.floor(safeLines / 5);

    entry.linePoints = Math.max(entry.linePoints || 0, safeLines);
    if (roundStars > entry.stars) {
      entry.stars = roundStars;
    }

    let tikrarCompletedNow = false;
    if (completedFullTikrar) {
      entry.tikrarCount = (Number(entry.tikrarCount) || 0) + 1;
      entry.stars = 3;
      entry.completed = true;
      tikrarCompletedNow = true;
    }

    saveProfiles();
    return { entry, starsAwardedInRound: roundStars, tikrarCompletedNow };
  }

  function getSavedPageState(profile, mode, level, sysPage) {
    if (!profile || !profile.savedArenaByMode) return null;
    if (mode === 'baca') {
      const lvlNum = Number(level) || 1;
      const key = lvlNum <= 1 ? String(sysPage) : `${sysPage}_L${lvlNum}`;
      return profile.savedArenaByMode.baca ? (profile.savedArenaByMode.baca[key] || null) : null;
    }
    const modeBucket = profile.savedArenaByMode[mode];
    const lvlKey = level === 2 ? 2 : 1;
    if (!modeBucket || !modeBucket[lvlKey]) return null;
    return modeBucket[lvlKey][String(sysPage)] || null;
  }

  function savePageState(profile, mode, level, sysPage, payload) {
    if (!profile) return;
    if (!profile.savedArenaByMode) profile.savedArenaByMode = createEmptySavedArenaByMode();
    if (mode === 'baca') {
      if (!profile.savedArenaByMode.baca) profile.savedArenaByMode.baca = {};
      const lvlNum = Number(level) || 1;
      const key = lvlNum <= 1 ? String(sysPage) : `${sysPage}_L${lvlNum}`;
      profile.savedArenaByMode.baca[key] = payload;
    } else {
      const modeKey = GAME_MODES.includes(mode) ? mode : 'ayat';
      const lvlKey = level === 2 ? 2 : 1;
      if (!profile.savedArenaByMode[modeKey]) profile.savedArenaByMode[modeKey] = { 1: {}, 2: {} };
      if (!profile.savedArenaByMode[modeKey][lvlKey]) profile.savedArenaByMode[modeKey][lvlKey] = {};
      profile.savedArenaByMode[modeKey][lvlKey][String(sysPage)] = payload;
    }
    saveProfiles();
  }

  function clearSavedPageState(profile, mode, level, sysPage) {
    if (!profile || !profile.savedArenaByMode) return;
    if (mode === 'baca') {
      const lvlNum = Number(level) || 1;
      const key = lvlNum <= 1 ? String(sysPage) : `${sysPage}_L${lvlNum}`;
      if (profile.savedArenaByMode.baca) delete profile.savedArenaByMode.baca[key];
    } else {
      const modeBucket = profile.savedArenaByMode[mode];
      const lvlKey = level === 2 ? 2 : 1;
      if (modeBucket && modeBucket[lvlKey]) delete modeBucket[lvlKey][String(sysPage)];
    }
    saveProfiles();
  }

  function getSavedSambungState(profile, juzNum, level = 1) {
    if (!profile || !profile.savedSambungByJuz) return null;
    const lvlKey = Number(level) === 2 ? 2 : 1;
    const key = `${juzNum}_L${lvlKey}`;
    if (profile.savedSambungByJuz[key]) return profile.savedSambungByJuz[key];
    return lvlKey === 1 ? (profile.savedSambungByJuz[String(juzNum)] || null) : null;
  }

  function saveSambungState(profile, juzNum, payload, level = 1) {
    if (!profile) return;
    if (!profile.savedSambungByJuz) profile.savedSambungByJuz = {};
    const lvlKey = Number(level) === 2 ? 2 : 1;
    profile.savedSambungByJuz[`${juzNum}_L${lvlKey}`] = payload;
    saveProfiles();
  }

  function clearSavedSambungState(profile, juzNum, level = 1) {
    if (!profile || !profile.savedSambungByJuz) return;
    const lvlKey = Number(level) === 2 ? 2 : 1;
    delete profile.savedSambungByJuz[`${juzNum}_L${lvlKey}`];
    if (lvlKey === 1) delete profile.savedSambungByJuz[String(juzNum)];
    saveProfiles();
  }

  function resetModeJuzProgress(profile, juzPages, mode, level, juzNum) {
    if (!profile) return;
    const bucket = getProgressBucket(profile, mode, level);
    (juzPages || []).forEach(pgItem => {
      delete bucket[String(pgItem.sysPage)];
      clearSavedPageState(profile, mode, level, pgItem.sysPage);
    });
    if (mode === 'sambung' && juzNum != null) {
      clearSavedSambungState(profile, juzNum, level);
    }
    saveProfiles();
  }

  function updateProfile(profileId, { name, avatar }) {
    const prof = state.profiles.find(p => p.id === profileId);
    if (!prof) return null;
    if (typeof name === 'string' && name.trim()) prof.name = name.trim();
    if (typeof avatar === 'string' && avatar.trim()) prof.avatar = avatar.trim();
    saveProfiles();
    return prof;
  }

  function deleteProfile(profileId) {
    const idx = state.profiles.findIndex(p => p.id === profileId);
    if (idx < 0) return false;

    state.profiles.splice(idx, 1);
    if (state.activeProfileId === profileId) {
      state.activeProfileId = state.profiles[0] ? state.profiles[0].id : null;
    }
    saveProfiles();
    return true;
  }

  return {
    loadProfiles,
    saveProfiles,
    getActiveProfile,
    updateProfile,
    deleteProfile,
    getProgressBucket,
    getPageEntry,
    getStarsForPage,
    getTikrarForPage,
    getTotalStars,
    getTotalTikrar,
    recordGamePageStars,
    updateBacaLineProgress,
    getSavedPageState,
    savePageState,
    clearSavedPageState,
    getSavedSambungState,
    saveSambungState,
    clearSavedSambungState,
    resetModeJuzProgress
  };
}