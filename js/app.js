const app = {
  state: {
    profiles: [],
    activeProfileId: null,

    juzList: [],
    pageLabelsConfig: {},
    juzBundleCache: {},
    surahCache: {},
    juzMapCache: {},
    sambungCache: {},
    doaCache: null,
    bonusMenuItems: [],
    bonusContentCache: {},
    bonusLevel: 1,
    infoCache: null,

    juzIndex: 29,
    wheelDraftIndex: 29,
    wheelRafId: null,
    wheelScrollTimer: null,

    level: 1,
    gameMode: 'baca',

    forcedOffline: false,
    isOnline: true,

    arena: null,
    sambung: null,

    activeBonusData: null,
    activeBonusMeta: null,
    activeBonusCollection: null,
    activeBonusCollectionIdx: -1,

    qarisConfig: null,
    activeQariId: null,

    qariAudio: null,
    isPlayingQari: false,
    recognition: null,
    isListening: false,

    soundEnabled: true,
    vibrateEnabled: true,
    theme: 'light',
    timerInterval: null,
    elapsedSeconds: 0,
    timerStarted: false,
    timerTarget: 'arena',

    wakeLock: null
  },

  storage: null,
  loader: null,
  offline: null,
  audioVoice: null,
  baca: null,
  games: null,

  getActiveProfile() {
    return this.storage ? this.storage.getActiveProfile() : null;
  },

  showView(viewName, fromPopState = false) {
  ['profile', 'hub', 'games', 'bonus', 'home', 'arena', 'sambung', 'info'].forEach(id => {
    const el = document.getElementById(`view-${id}`);
    if (el) el.classList.add('hidden');
  });

  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.remove('hidden');

  // Pakai replaceState agar tumpukan histori tidak membengkak
  if (!fromPopState && window.history && window.history.replaceState) {
    window.history.replaceState({ view: 'app', screen: viewName }, '', `#${viewName}`);
  }

  if (this.offline) {
    this.offline.syncConnectivityUI();
  }

  this.syncMobileChrome(viewName);
},

  getJuzPageSpec(juzObj) {
    const juzNum = juzObj.juz;
    const cfg = this.state.pageLabelsConfig && this.state.pageLabelsConfig[String(juzNum)];
    let totalPages = juzObj.totalPages || 20;

    if (cfg && typeof cfg.totalPages === 'number') {
      totalPages = cfg.totalPages;
    } else if (juzNum === 1) {
      totalPages = 21;
    } else if (juzNum === 30) {
      totalPages = 23;
    } else if (juzNum >= 2 && juzNum <= 29) {
      totalPages = 20;
    }

    const pages = [];
    for (let i = 0; i < totalPages; i++) {
      const sysPage = juzObj.startPage + i;
      let labelPage;
      if (cfg && Array.isArray(cfg.labels) && i < cfg.labels.length) {
        labelPage = cfg.labels[i];
      } else if (cfg && typeof cfg.offset === 'number') {
        labelPage = sysPage + cfg.offset;
      } else {
        labelPage = sysPage - 1;
      }
      pages.push({
        seqNum: i + 1,
        totalJuzPages: totalPages,
        sysPage,
        labelPage,
        isDoa: false
      });
    }

    if (juzNum === 30) {
      pages.push({
        seqNum: totalPages + 1,
        totalJuzPages: totalPages,
        sysPage: DOA_SYS_PAGE,
        labelPage: 'Doa',
        isDoa: true
      });
    }

    return { juzNum, totalPages, pages };
  },

  getPageLabelFromSys(juzObj, sysPage, seqNum = null) {
    const spec = this.getJuzPageSpec(juzObj);
    const found = spec.pages.find(item => item.sysPage === sysPage || (seqNum && item.seqNum === seqNum));
    return found ? found.labelPage : (sysPage - 1);
  },

  openProfilePage(isFirstTime = false) {
    const closeBtn = document.getElementById('closeProfileBtn');
    if (closeBtn) {
      closeBtn.classList.toggle('hidden', isFirstTime || !this.getActiveProfile());
    }
    this.renderProfilePage();
    this.showView('profile');
  },

  _editingProfileId: null,

  _escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  renderProfilePage() {
    const existingCard = document.getElementById('existingProfilesCard');
    const listEl = document.getElementById('profilesList');
    const emojiInput = document.getElementById('profileEmojiInput');

    if (emojiInput && !emojiInput.value.trim()) {
      emojiInput.value = '🙂';
    }

    this.cancelEditProfile();
    this.initAvatarWheel('profileAvatarStage', 'profileAvatarTema', 'profileEmojiInput', emojiInput ? emojiInput.value : '');

    if (!existingCard || !listEl) return;

    if (this.state.profiles.length === 0) {
      existingCard.classList.add('hidden');
    } else {
      existingCard.classList.remove('hidden');
      const canDelete = this.state.profiles.length > 1;
      listEl.innerHTML = this.state.profiles.map(p => {
        const totalStars = this.storage.getTotalStars(p);
        const totalTikrar = this.storage.getTotalTikrar(p);
        const totalTimeStr = formatAccumulatedTime(p.totalSeconds || 0);
        const safeName = this._escapeHtml(p.name);
        const safeAvatar = this._escapeHtml(p.avatar || '🙂');

        return `
          <div class="prof-item ${p.id === this.state.activeProfileId ? 'active' : ''}" onclick="app.selectProfile('${p.id}')">
            <div class="prof-avatar-big">${safeAvatar}</div>
            <div style="font-size:0.96rem;font-weight:800;color:var(--navy-deep);">${safeName}</div>
            <div style="font-size:0.72rem;font-weight:700;color:var(--navy-deep);margin-top:3px;">
              <span class="star-glyph">★</span> ${totalStars} • 🔁 ${totalTikrar}x • ⏱️ ${totalTimeStr}
            </div>
            <div class="prof-actions" onclick="event.stopPropagation()">
              <button type="button" class="prof-action-btn" onclick="app.openEditProfile('${p.id}')">✎ Edit</button>
              ${canDelete ? `<button type="button" class="prof-action-btn danger" onclick="app.deleteProfile('${p.id}')">🗑 Hapus</button>` : ''}
            </div>
          </div>
        `;
      }).join('');
    }
  },

  openEditProfile(profileId) {
    const prof = this.state.profiles.find(p => p.id === profileId);
    if (!prof) return;

    this._editingProfileId = profileId;
    const editCard = document.getElementById('editProfileCard');
    const createCard = document.getElementById('createProfileCard');
    const emojiEl = document.getElementById('editProfileEmojiInput');
    const nameEl = document.getElementById('editProfileNameInput');

    if (emojiEl) emojiEl.value = prof.avatar || '🙂';
    if (nameEl) nameEl.value = prof.name || '';
    if (createCard) createCard.classList.add('hidden');
    if (editCard) {
      editCard.classList.remove('hidden');
      editCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  },

  cancelEditProfile() {
    this._editingProfileId = null;
    const editCard = document.getElementById('editProfileCard');
    const createCard = document.getElementById('createProfileCard');
    if (editCard) editCard.classList.add('hidden');
    if (createCard) createCard.classList.remove('hidden');
  },

  saveEditedProfile() {
    if (!this._editingProfileId) return;
    const emojiEl = document.getElementById('editProfileEmojiInput');
    const nameEl = document.getElementById('editProfileNameInput');
    const name = nameEl ? nameEl.value.trim() : '';
    const avatar = (emojiEl && emojiEl.value.trim()) || '🙂';

    if (!name) {
      if (nameEl) nameEl.focus();
      alert('Nama profil tidak boleh kosong.');
      return;
    }

    this.storage.updateProfile(this._editingProfileId, { name, avatar });
    this.syncProfileUI();
    this.renderProfilePage();
    showComboToast(2, 'Profil diperbarui');
  },

  deleteProfile(profileId) {
    const prof = this.state.profiles.find(p => p.id === profileId);
    if (!prof) return;

    if (this.state.profiles.length <= 1) {
      alert('Minimal harus ada 1 profil santri tersimpan.');
      return;
    }

    const ok = confirm(`Hapus profil "${prof.name}" beserta seluruh progres tersimpannya?`);
    if (!ok) return;

    const wasActive = this.state.activeProfileId === profileId;
    this.storage.deleteProfile(profileId);

    if (wasActive) {
      this.syncProfileUI();
      this.renderQariSelect();
    }
    this.renderProfilePage();
    showComboToast(2, 'Profil dihapus');
  },

  createProfile() {
    const nameInput = document.getElementById('profileNameInput');
    const emojiInput = document.getElementById('profileEmojiInput');
    const name = nameInput ? nameInput.value.trim() : '';
    const rawEmoji = emojiInput ? emojiInput.value.trim() : '';
    const avatar = rawEmoji || '🙂';

    if (!name) {
      if (nameInput) nameInput.focus();
      alert('Ketik nama kamu terlebih dahulu.');
      return;
    }

    const newProf = {
      id: 'prof_' + Date.now(),
      name,
      avatar,
      totalSeconds: 0,
      progressByMode: createEmptyProgressByMode(),
      savedArenaByMode: createEmptySavedArenaByMode(),
      savedSambungByJuz: {}
    };

    this.state.profiles.push(newProf);
    this.state.activeProfileId = newProf.id;
    if (nameInput) nameInput.value = '';
    if (emojiInput) emojiInput.value = '🙂';

    this.storage.saveProfiles();
    this.syncProfileUI();
    this.openHub();
  },

  selectProfile(id) {
    this.state.activeProfileId = id;
    this.storage.saveProfiles();
    this.syncProfileUI();
    this.renderQariSelect();
    this.openHub();
  },

  syncProfileUI() {
    const p = this.getActiveProfile();
    if (!p) return;

    const totalStars = this.storage.getTotalStars(p);
    const totalTikrar = this.storage.getTotalTikrar(p);
    const timeStr = formatAccumulatedTime(p.totalSeconds || 0);

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText('topAvatar', p.avatar || '🙂');
    setText('topProfileName', p.name);
    setText('totalStudyTimeTop', timeStr);
    setText('totalStarsTop', totalStars);
    setText('arenaStarsTop', totalStars);

    setText('hubAvatar', p.avatar || '🙂');
    setText('hubProfileName', p.name);
    setText('hubTikrarCount', `${totalTikrar}x`);
    setText('hubStarsCount', totalStars);

    this.renderQariSelect();

    setText('gamesTikrarCount', `${totalTikrar}x`);
    setText('gamesStarsCount', totalStars);
    setText('bonusTikrarCount', `${totalTikrar}x`);
    setText('bonusStarsCount', totalStars);
    setText('profileTikrarCount', `${totalTikrar}x`);
    setText('profileStarsCount', totalStars);
    setText('dailyTikrarStat', `${totalTikrar}x`);
    setText('dailyStarsStat', totalStars);
  },

  AVATAR_RODA: {
    Hewan: ['🦁','🐱','🐼','🦊','🐸','🦉','🐝','🐬','🐰','🐯','🐨','🐧'],
    Wajah: ['🙂','😀','😄','😁','😆','😊','😎','🤓','🥳','😇','🤩','😉'],
    Bunga: ['🌸','🌺','🌻','🌹','🌷','🌼','💐','🪷','🏵️','💮','🍀','🌿']
  },

  initAvatarWheel(stageId, labelId, inputId, initialEmoji = '') {
    const panggung = document.getElementById(stageId);
    const label = document.getElementById(labelId);
    const input = document.getElementById(inputId);
    if (!panggung || !input) return;

    const tema = Object.keys(this.AVATAR_RODA);
    const acak = arr => arr[Math.floor(Math.random() * arr.length)];
    const pilihan = tema.map(t => acak(this.AVATAR_RODA[t]));
    let aktif = 1; // default: Wajah
    let mekar = false;
    let x0 = null, geser = false;

    if (initialEmoji) {
      const idx = tema.findIndex(t => this.AVATAR_RODA[t].includes(initialEmoji));
      if (idx >= 0) {
        aktif = idx;
        pilihan[idx] = initialEmoji;
      }
    }

    panggung.innerHTML = '';
    const buat = (cls, text, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      b.onclick = fn;
      panggung.appendChild(b);
      return b;
    };

    const bingkai = tema.map((t, i) =>
      buat('bingkai', '', () => {
        if (i === aktif) { mekar = !mekar; gambar(); }
        else pindah(i);
      })
    );

    const kelopak = Array.from({ length: 12 }, (_, i) => {
      const k = buat('kelopak', '', () => {
        pilihan[aktif] = k.firstChild.textContent;
        mekar = false;
        gambar();
      });
      const luar = i % 2;
      const sudut = i * 30;
      const r = luar ? 128 : 84;
      const rad = sudut * Math.PI / 180;
      k.style.cssText = `--x:${r * Math.sin(rad)}px;--y:${-r * Math.cos(rad)}px;--s:${sudut + 45}deg;transition-delay:${i * 25}ms`;
      k.appendChild(document.createElement('span'));
      return k;
    });

    const pindah = (i) => {
      aktif = (i + 3) % 3;
      mekar = false;
      gambar();
    };

    buat('panah kiri', '‹', () => pindah(aktif - 1)).setAttribute('aria-label', 'Tema sebelumnya');
    buat('panah kanan', '›', () => pindah(aktif + 1)).setAttribute('aria-label', 'Tema berikutnya');

    const gambar = () => {
      const av = pilihan[aktif];
      input.value = av;
      panggung.classList.toggle('mekar', mekar);
      bingkai.forEach((f, i) => {
        f.textContent = pilihan[i];
        f.dataset.pos = ['tengah', 'kanan', 'kiri'][(i - aktif + 3) % 3];
        f.setAttribute('aria-label', `${tema[i]} ${pilihan[i]}`);
        if (i === aktif) f.setAttribute('aria-expanded', mekar);
        else f.removeAttribute('aria-expanded');
      });
      kelopak.forEach((k, i) => {
        const e = this.AVATAR_RODA[tema[aktif]][i];
        k.firstChild.textContent = e;
        k.classList.toggle('pilih', e === av);
      });
      if (label) label.textContent = `Tema ${tema[aktif]}`;
    };

    panggung.onpointerdown = (e) => { x0 = e.clientX; geser = false; };
    panggung.onpointerup = (e) => {
      const d = e.clientX - x0;
      if (x0 !== null && Math.abs(d) > 40) {
        geser = true;
        pindah(aktif + (d < 0 ? 1 : -1));
      }
      x0 = null;
    };
    panggung.onpointercancel = () => { x0 = null; };
    panggung.addEventListener('click', (e) => {
      if (geser) { e.stopPropagation(); geser = false; }
    }, true);

    gambar();
  },

  openHub() {
    this.syncProfileUI();
    this.showView('hub');
    this.state.activeBonusData = null;
    this.state.activeBonusMeta = null;
    this.state.activeBonusCollection = null;
    this.state.activeBonusCollectionIdx = -1;
  },

  selectHubMode(mode) {
    if (mode === 'suara' && !this.offline.refreshOnlineFlag()) {
      this.offline.syncConnectivityUI();
      return;
    }
    this.audioVoice.stopQariAudio();
    this.audioVoice.stopVoiceRecognition();
    this.stopPageTimer();
    this.state.arena = null;
    this.state.sambung = null;
    this.state.gameMode = mode;
    this.showView('home');
    this.renderHome(false);
    this.state.activeBonusData = null;
    this.state.activeBonusMeta = null;
    this.state.activeBonusCollection = null;
    this.state.activeBonusCollectionIdx = -1;
  },

  async openBonusSection(id) {
    const item = (this.state.bonusMenuItems || []).find(it => it.id === id);

    // 1. Jika bertipe collection (banyak doa dalam 1 JSON -> tampilkan Grid di #view-home)
    if (item && item.type === 'collection' && item.dataUrl) {
      try {
        const colData = await this.loader.fetchBonusContent(item.id, item.dataUrl);
        this.audioVoice.stopQariAudio();
        this.audioVoice.stopVoiceRecognition();
        this.stopPageTimer();

        this.state.gameMode = 'baca';
        this.state.activeBonusCollection = {
          meta: item,
          title: colData.title || item.title,
          titleAr: colData.titleAr || '',
          items: Array.isArray(colData.items) ? colData.items : [],
          baseSysPage: 9100 + Math.max(0, this.state.bonusMenuItems.indexOf(item)) * 200
        };
        this.state.activeBonusCollectionIdx = -1;
        this.state.activeBonusData = null;
        this.state.activeBonusMeta = null;

        this.showView('home');
        this.renderBonusCollectionHome();
        return;
      } catch (e) {
        this.openInfoPage({
          badge: 'MENU BONUS',
          title: item.title || 'Koleksi Bonus',
          date: 'Segera Hadir',
          body: `File bacaan (${item.dataUrl}) belum tersedia di server.`
        });
        return;
      }
    }

    // 2. Jika bertipe reader (1 bacaan mandiri -> langsung buka Reader)
    if (item && item.type === 'reader' && item.dataUrl) {
      try {
        const bonusData = await this.loader.fetchBonusContent(item.id, item.dataUrl);
        this.audioVoice.stopQariAudio();
        this.audioVoice.stopVoiceRecognition();
        this.stopPageTimer();

        this.state.gameMode = 'baca';
        this.state.activeBonusCollection = null;
        this.state.activeBonusCollectionIdx = -1;
        this.state.activeBonusData = bonusData;
        this.state.activeBonusMeta = item;

        const bonusSysPage = 9000 + Math.max(0, this.state.bonusMenuItems.indexOf(item));
        this.baca.openPage(1, bonusSysPage, true);
        return;
      } catch (e) {
        this.openInfoPage({
          badge: 'MENU BONUS',
          title: item.title || 'Konten Bonus',
          date: 'Segera Hadir',
          body: `File bacaan (${item.dataUrl}) belum tersedia di server.`
        });
        return;
      }
    }

    // 3. Fallback jika dataUrl masih kosong
    const title = item ? item.title : (id === 'yasin' ? 'Surah Yasin' : (id === 'tahlil' ? 'Bacaan Tahlil' : 'Doa-doa Harian'));
    this.openInfoPage({
      badge: 'MENU BONUS',
      title,
      date: 'Segera Hadir',
      body: `Modul ${title} disiapkan sebagai konten tambahan di bawah menu latihan utama Fun Tahfidh.`
    });
  },

  setBonusLevel(lvl) {
    this.state.bonusLevel = Math.max(1, Math.min(4, Number(lvl) || 1));
    this.renderBonusCollectionHome();
  },

  async reloadBonusCollection() {
    const col = this.state.activeBonusCollection;
    if (!col || !col.meta || !col.meta.dataUrl) return;
    const btn = document.getElementById('downloadJuzBtn');
    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = '↻ Memuat...';
      }
      if (this.state.bonusContentCache) {
        delete this.state.bonusContentCache[col.meta.id];
      }
      const fresh = await this.loader.fetchBonusContent(col.meta.id, col.meta.dataUrl);
      col.title = fresh.title || col.title;
      col.titleAr = fresh.titleAr || col.titleAr;
      col.items = Array.isArray(fresh.items) ? fresh.items : [];
      this.renderBonusCollectionHome();
      showComboToast(2, `${col.title} Tersimpan Offline!`);
    } catch (e) {
      alert(e.message || 'Gagal memuat ulang data.');
    } finally {
      if (btn) {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = '↻ muat ulang';
        }, 1200);
      }
    }
  },

  renderBonusCollectionHome() {
    const col = this.state.activeBonusCollection;
    if (!col) return;

    this.syncProfileUI();
    this.offline.syncConnectivityUI();

    const profile = this.getActiveProfile();
    const pagesGridEl = document.getElementById('pagesGrid');
    const sambungJumpEl = document.getElementById('sambungJumpContainer');
    const levelSeg = document.getElementById('levelSegmentedControl');
    const dlBtn = document.getElementById('downloadJuzBtn');
    const surahBar = document.querySelector('#view-home .surah-bar');

    if (levelSeg) levelSeg.classList.add('hidden');
    if (surahBar) surahBar.classList.add('bonus-hide-strip');

    if (dlBtn) {
      dlBtn.classList.remove('hidden');
      dlBtn.textContent = '↻ muat ulang';
      dlBtn.setAttribute('onclick', 'app.reloadBonusCollection()');
    }

    document.querySelectorAll('#view-home button').forEach(btn => {
      if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes('changeJuz')) {
        btn.style.display = 'none';
      }
    });

    const pop = document.getElementById('juzWheelPopover');
    const triggerEl = document.getElementById('juzTitleTrigger');
    if (pop) pop.classList.add('hidden');
    if (triggerEl) {
      triggerEl.classList.remove('hidden');
      triggerEl.classList.add('bonus-title-wide');
    }

    const activeLvl = this.state.bonusLevel || 1;
    const levelLabels = [
      { n: 1, title: 'Lv. 1 • Baca', desc: 'Teks penuh & sorotan' },
      { n: 2, title: 'Lv. 2 • Susun', desc: 'Ghost text + susun arti' },
      { n: 3, title: 'Lv. 3 • Baca', desc: 'Ghost text (via suara)' },
      { n: 4, title: 'Lv. 4 • Susun', desc: 'Blind text + blind arti' }
    ];

    if (sambungJumpEl) {
      sambungJumpEl.classList.remove('hidden');
      sambungJumpEl.innerHTML = `
        <div class="bonus-level-grid">
          ${levelLabels.map(lv => `
            <button type="button" class="bonus-level-card ${lv.n === activeLvl ? 'active' : ''}" onclick="app.setBonusLevel(${lv.n})">
              <strong>${lv.title}</strong>
              <span>${lv.desc}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    document.getElementById('homeJuzTitle').textContent = col.title;
    document.getElementById('homeSurahSubtitle').textContent = `Koleksi Bonus • ${col.items.length} bacaan • Lv. ${activeLvl}`;

    let totalStarsEarned = 0;
    let totalTikrar = 0;

    pagesGridEl.classList.remove('hidden');
    pagesGridEl.classList.add('bonus-list-mode');
    pagesGridEl.innerHTML = col.items.map((doaItem, idx) => {
      const sysPage = col.baseSysPage + idx;
      const stars = this.storage.getStarsForPage(profile, 'baca', activeLvl, sysPage);
      const tikrarCount = this.storage.getTikrarForPage(profile, 'baca', activeLvl, sysPage);
      totalStarsEarned += stars;
      totalTikrar += tikrarCount;

      return `
        <div class="bonus-list-row" onclick="app.openBonusCollectionItem(${idx})">
          <div class="bonus-list-left">
            <span class="bonus-list-num">${idx + 1}</span>
            <span class="bonus-list-title">${doaItem.title}</span>
          </div>
          <div class="bonus-list-right">
            <span class="bonus-list-stars">${'★'.repeat(stars)}${'★'.repeat(3 - stars).replace(/★/g, '<span style="color:var(--mist-gray)">★</span>')}</span>
            <span>${tikrarCount > 0 ? `🔁 ${tikrarCount}x` : '›'}</span>
          </div>
        </div>
      `;
    }).join('');

    document.getElementById('juzStarsCounter').textContent = `${col.title} (Lv.${activeLvl}): ★ ${totalStarsEarned}/${col.items.length * 3} • 🔁 ${totalTikrar}x`;
  },

  openBonusCollectionItem(idx) {
    const col = this.state.activeBonusCollection;
    if (!col || !col.items[idx]) return;

    const doaItem = col.items[idx];
    const sysPage = col.baseSysPage + idx;

    this.state.activeBonusCollectionIdx = idx;
    this.state.activeBonusData = doaItem;
    this.state.activeBonusMeta = {
      title: doaItem.title,
      titleAr: doaItem.titleAr || col.titleAr || ''
    };

    this.baca.openPage(idx + 1, sysPage, true);
  },

  async openInfoPage(highlightedItem = null) {
    this.showView('info');
    const heroEl = document.getElementById('infoHeroContent');
    const listEl = document.getElementById('infoFeedList');
    const promoEl = document.getElementById('infoPromoArea');

    if (listEl) {
      listEl.innerHTML = `<div class="info-update-card"><div class="info-update-body">Memuat informasi pembaruan...</div></div>`;
    }

    let infoData = null;
    try {
      infoData = await this.loader.getInfoUpdates();
    } catch (e) {
      infoData = {
        appVersion: 'v1.2.0 • BUQ Betengan',
        developerNote: 'Aplikasi latihan membaca, tikrar, menyusun ayat, tasmi\' suara, dan menyambung halaman mushaf 15 baris.',
        announcements: [
          {
            id: 'upd-1',
            badge: 'FITUR BARU',
            title: 'Baca & Tikrar + Counter Pengulangan',
            date: 'Desember 2026',
            body: 'Sorotan berjalan di mushaf 15 baris, pilih ayat untuk melihat arti/tafsir & ulang 1x/2x/∞, poin per baris, bintang tiap 5 baris, serta counter tikrar.'
          },
          {
            id: 'upd-2',
            badge: 'STRUKTUR',
            title: 'Progres Terpisah per Mode, Level & Halaman',
            date: 'Desember 2026',
            body: 'Setiap mode (Baca & Tikrar, Susun Ayat, Tasmi\' Suara, Sambung Hal.), Level 1/2, dan halaman menyimpan progresnya masing-masing.'
          }
        ],
        promos: [
          {
            id: 'promo-1',
            tag: 'INFO DEVELOPER',
            title: 'Fun Tahfidh — BUQ Betengan',
            subtitle: 'Gunakan halaman info ini untuk membagikan catatan rilis fitur, jadwal kegiatan, atau informasi lembaga.',
            ctaText: 'Kembali ke Hub Menu',
            url: ''
          }
        ]
      };
    }

    if (heroEl) {
      heroEl.innerHTML = `
        <div class="info-version-row">
          <strong style="font-size:1rem;color:var(--navy-deep);">Catatan Developer</strong>
          <span class="info-version-pill">${infoData.appVersion || 'v1.2.0'}</span>
        </div>
        <div class="info-dev-note">${infoData.developerNote || ''}</div>
      `;
    }

    const items = Array.isArray(infoData.announcements) ? [...infoData.announcements] : [];
    if (highlightedItem) {
      items.unshift(highlightedItem);
    }

    if (listEl) {
      listEl.innerHTML = items.map(item => `
        <div class="info-update-card">
          <div class="info-card-meta">
            <span class="info-badge">${item.badge || 'INFO'}</span>
            <span class="info-date">${item.date || ''}</span>
          </div>
          <div class="info-update-title">${item.title || ''}</div>
          <div class="info-update-body">${item.body || ''}</div>
        </div>
      `).join('');
    }

    if (promoEl) {
      const promos = Array.isArray(infoData.promos) ? infoData.promos : [];
      promoEl.innerHTML = promos.map(pr => `
        <div class="info-promo-card">
          <span class="info-promo-tag">${pr.tag || 'INFO'}</span>
          <div class="info-promo-title">${pr.title || ''}</div>
          <div class="info-promo-sub">${pr.subtitle || ''}</div>
          ${
            pr.url
              ? `<a class="info-cta-btn" href="${pr.url}" target="_blank" rel="noopener noreferrer">${pr.ctaText || 'Buka Tautan'}</a>`
              : `<button type="button" class="info-cta-btn" onclick="app.openHub()">${pr.ctaText || 'Kembali ke Hub'}</button>`
          }
        </div>
      `).join('');
    }
  },

  toggleJuzWheel(event) {
    if (event) event.stopPropagation();

    const col = this.state.activeBonusCollection;
    const pop = document.getElementById('juzWheelPopover');
    const trigger = document.getElementById('juzTitleTrigger');
    if (!pop || !trigger) return;

    if (!pop.classList.contains('hidden')) {
      this.hideJuzWheel(true);
      return;
    }

    const itemsEl = document.getElementById('juzWheelItems');
    if (col) {
      if (itemsEl) {
        itemsEl.innerHTML = col.items.map((d, idx) => `
          <div class="juz-wheel-item" data-idx="${idx}" onclick="app.hideJuzWheel(false);app.openBonusCollectionItem(${idx})">
            <div style="font-size:0.86rem;">${idx + 1}. ${d.title}</div>
          </div>
        `).join('');
      }
      trigger.classList.add('hidden');
      pop.classList.remove('hidden');
      return;
    }

    if (this.state.juzList.length === 0) return;
    this.state.wheelDraftIndex = this.state.juzIndex;
    if (itemsEl) {
      itemsEl.innerHTML = this.state.juzList.map((jz, idx) => `
        <div class="juz-wheel-item ${idx === this.state.juzIndex ? 'selected' : ''}" data-idx="${idx}" onclick="app.selectWheelItem(${idx})">
          <div>Juz ${jz.juz}</div>
          <div class="juz-wheel-sub">${jz.surahName}</div>
        </div>
      `).join('');
    }

    trigger.classList.add('hidden');
    pop.classList.remove('hidden');

    requestAnimationFrame(() => {
      const stage = document.getElementById('juzWheelStage');
      if (stage) {
        stage.scrollTop = this.state.juzIndex * WHEEL_ITEM_HEIGHT;
      }
    });
  },

  hideJuzWheel(applySelection = true) {
    if (this.state.wheelScrollTimer) {
      clearTimeout(this.state.wheelScrollTimer);
      this.state.wheelScrollTimer = null;
    }
    const pop = document.getElementById('juzWheelPopover');
    const trigger = document.getElementById('juzTitleTrigger');
    if (pop) pop.classList.add('hidden');
    if (trigger) trigger.classList.remove('hidden');

    if (applySelection && this.state.wheelDraftIndex !== this.state.juzIndex) {
      this.state.juzIndex = this.state.wheelDraftIndex;
      this.renderHome(false);
    }
  },

  onJuzWheelScroll() {
    if (!this.state.wheelRafId) {
      this.state.wheelRafId = requestAnimationFrame(() => {
        this.state.wheelRafId = null;
        const stage = document.getElementById('juzWheelStage');
        if (!stage) return;
        const maxIdx = Math.max(0, this.state.juzList.length - 1);
        const idx = Math.max(0, Math.min(maxIdx, Math.round(stage.scrollTop / WHEEL_ITEM_HEIGHT)));
        this.state.wheelDraftIndex = idx;
        const items = stage.querySelectorAll('.juz-wheel-item');
        items.forEach((el, i) => el.classList.toggle('selected', i === idx));
      });
    }

    if (this.state.wheelScrollTimer) clearTimeout(this.state.wheelScrollTimer);
    this.state.wheelScrollTimer = setTimeout(() => {
      if (this.state.wheelDraftIndex !== this.state.juzIndex) {
        this.hideJuzWheel(true);
      }
    }, 650);
  },

  selectWheelItem(idx) {
    this.state.wheelDraftIndex = idx;
    this.state.juzIndex = idx;
    this.hideJuzWheel(false);
    this.renderHome(false);
  },

  changeJuz(delta) {
    const len = this.state.juzList.length;
    if (len === 0) return;
    this.state.juzIndex = (this.state.juzIndex + delta + len) % len;
    this.renderHome(false);
  },

  setLevel(lvl) {
    this.state.level = Number(lvl) === 2 ? 2 : 1;
    const lvl1 = document.getElementById('lvl1Card');
    const lvl2 = document.getElementById('lvl2Card');
    if (lvl1) lvl1.classList.toggle('active', this.state.level === 1);
    if (lvl2) lvl2.classList.toggle('active', this.state.level === 2);

    if (this.state.arena && !this.state.arena.isBacaTikrar) {
      this.state.arena.level = this.state.level;
      this.games.renderArena();
      return;
    }

    const pagesGridEl = document.getElementById('pagesGrid');
    if (pagesGridEl) pagesGridEl.innerHTML = '';

    this.renderHome(false);
  },

  resetCurrentJuzProgress() {
    const juzObj = this.state.juzList[this.state.juzIndex];
    const profile = this.getActiveProfile();
    if (!juzObj || !profile) return;

    const mode = this.state.gameMode;
    const lvl = mode === 'baca' ? 1 : this.state.level;
    const label = mode === 'baca' ? MODE_LABELS.baca : `${MODE_LABELS[mode]} (Level ${lvl})`;
    if (!confirm(`Kosongkan progres ${label} pada Juz ${juzObj.juz}?`)) return;

    const spec = this.getJuzPageSpec(juzObj);
    this.storage.resetModeJuzProgress(profile, spec.pages, mode, lvl, juzObj.juz);
    this.renderHome(false);
  },

  async downloadCurrentJuz() {
    const juzObj = this.state.juzList[this.state.juzIndex];
    if (!juzObj) return;
    const btn = document.getElementById('downloadJuzBtn');
    const spec = this.getJuzPageSpec(juzObj);

    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⬇ Mengunduh...';
      }
      await this.offline.downloadJuzPackage(juzObj, spec.pages, (done, total) => {
        if (btn) btn.textContent = `⬇ ${done}/${total}`;
      });
      if (btn) {
        btn.textContent = '✓ Offline Siap';
      }
      showComboToast(2, `Juz ${juzObj.juz} Tersimpan Offline!`);
    } catch (err) {
      alert(err.message);
    } finally {
      if (btn) {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = '↻ muat ulang';
        }, 1800);
      }
    }
  },

  buildPageCardMeta(pgItem, profile, activeMode, activeLevel, tracker) {
    const { seqNum, totalJuzPages, sysPage, labelPage, isDoa } = pgItem;
    const stars = this.storage.getStarsForPage(profile, activeMode, activeLevel, sysPage);
    const tikrarCount = this.storage.getTikrarForPage(profile, activeMode, activeLevel, sysPage);
    const savedArena = this.storage.getSavedPageState(profile, activeMode, activeLevel, sysPage);

    const isNewCard = (!isDoa && stars === 0 && tikrarCount === 0 && !savedArena && !tracker.firstUncompletedFound);
    if (isNewCard) tracker.firstUncompletedFound = true;

    let cardClass = 'page-card' + (isDoa ? ' doa-card' : '');
    let middleContent = '';

    if (savedArena) {
      cardClass += ' paused-card';
      middleContent = `<div class="paused-tag">⏸ JEDA</div>`;
    } else if (isNewCard) {
      cardClass += ' current-new';
      middleContent = `<div class="new-tag">MULAI</div>`;
    } else if (activeMode === 'baca') {
      middleContent = `
        <div class="stars">${'★'.repeat(stars)}${'★'.repeat(3 - stars).replace(/★/g, '<span style="color:var(--mist-gray)">★</span>')}</div>
        <div class="tikrar-tag">${tikrarCount > 0 ? `🔁 ${tikrarCount}x` : '0x tikrar'}</div>
      `;
    } else if (stars > 0) {
      cardClass += ' completed';
      middleContent = `<div class="stars">${'★'.repeat(stars)}${'★'.repeat(3 - stars).replace(/★/g, '<span style="color:var(--mist-gray)">★</span>')}</div>`;
    } else if (isDoa) {
      middleContent = `<div class="doa-tag">KHOTMIL</div>`;
    } else {
      middleContent = `<div class="stars">${'<span style="color:var(--mist-gray)">★</span>'.repeat(3)}</div>`;
    }

    const subLabel = isDoa ? 'penutup' : `ke-${seqNum}/${totalJuzPages}`;
    const clickAction = activeMode === 'baca'
      ? `app.baca.openPage(${seqNum}, ${sysPage}, ${isDoa ? 'true' : 'false'})`
      : `app.games.openPageArena(${seqNum}, ${sysPage}, ${isDoa ? 'true' : 'false'})`;

    return {
      cardClass,
      clickAction,
      innerHtml: `
        <div class="num">${isDoa ? '🤲 Doa' : labelPage}</div>
        ${middleContent}
        <div class="hal">${subLabel}</div>
      `
    };
  },

  updateTopLeftBtn(btnId, isRunning) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    if (isRunning) {
      btn.textContent = '⏸';
      btn.title = 'Jeda & Simpan Progres';
      btn.classList.add('pause-active');
    } else {
      btn.textContent = '✕';
      btn.title = 'Kembali ke Beranda Mode';
      btn.classList.remove('pause-active');
    }
  },

  syncPauseButtons() {
    const runningArena = this.state.timerStarted && this.state.timerTarget === 'arena';
    const runningSambung = this.state.timerStarted && this.state.timerTarget === 'sambung';
    this.updateTopLeftBtn('arenaExitBtn', runningArena);
    this.updateTopLeftBtn('sambungExitBtn', runningSambung);
  },

  resetPageTimer(initialSeconds = 0, target = 'arena') {
    if (this.state.timerInterval) {
      clearInterval(this.state.timerInterval);
      this.state.timerInterval = null;
    }
    this.state.elapsedSeconds = initialSeconds;
    this.state.timerStarted = false;
    this.state.timerTarget = target;

    const dispId = target === 'sambung' ? 'sambungTimerDisplay' : 'arenaTimerDisplay';
    const pillId = target === 'sambung' ? 'sambungTimerPill' : 'arenaTimerPill';
    const disp = document.getElementById(dispId);
    const pill = document.getElementById(pillId);
    if (disp) disp.textContent = formatMMSS(initialSeconds);
    if (pill) pill.classList.remove('running');
    this.syncPauseButtons();
  },

  startPageTimerIfNeeded(target = 'arena') {
    this.offline.requestWakeLock();
    this.state.timerTarget = target;
    if (this.state.timerStarted) return;
    this.state.timerStarted = true;

    const pillId = target === 'sambung' ? 'sambungTimerPill' : 'arenaTimerPill';
    const pill = document.getElementById(pillId);
    if (pill) pill.classList.add('running');
    this.syncPauseButtons();

    this.state.timerInterval = setInterval(() => {
      this.state.elapsedSeconds++;
      const dispId = this.state.timerTarget === 'sambung' ? 'sambungTimerDisplay' : 'arenaTimerDisplay';
      const disp = document.getElementById(dispId);
      if (disp) disp.textContent = formatMMSS(this.state.elapsedSeconds);

      const p = this.getActiveProfile();
      if (p) {
        p.totalSeconds = (p.totalSeconds || 0) + 1;
        this.storage.saveProfiles();
      }
    }, 1000);
  },

  stopPageTimer() {
    if (this.state.timerInterval) {
      clearInterval(this.state.timerInterval);
      this.state.timerInterval = null;
    }
    this.state.timerStarted = false;
    ['arenaTimerPill', 'sambungTimerPill'].forEach(id => {
      const pill = document.getElementById(id);
      if (pill) pill.classList.remove('running');
    });
    this.syncPauseButtons();
  },

  handleArenaTopLeftBtn() {
    this.audioVoice.stopQariAudio();
    this.audioVoice.stopVoiceRecognition();

    if (this.state.timerStarted && this.state.timerTarget === 'arena') {
      this.stopPageTimer();
      this.games.saveCurrentArenaState();
      return;
    }

    if (this.state.activeBonusCollection) {
      this.showView('home');
      this.renderBonusCollectionHome();
    } else if (this.state.activeBonusMeta) {
      this.openHub(); 
    } else {
      this.showView('home');
      this.renderHome(false);
    }
  },

  handleSambungTopLeftBtn() {
    if (this.state.timerStarted && this.state.timerTarget === 'sambung') {
      this.stopPageTimer();
      this.games.saveCurrentSambungState();
      return;
    }
    this.showView('home');
    this.renderHome(false);
  },

  stepSambungJuz(delta) {
    if (this.state.timerStarted && this.state.timerTarget === 'sambung') {
      this.stopPageTimer();
      this.games.saveCurrentSambungState();
    }
    this.changeJuz(delta);
    this.games.openSambungHalaman(0);
  },

  playCurrentAyahAudio() {
    this.audioVoice.playCurrentAyahAudio();
  },

  toggleVoiceRecognition() {
    this.audioVoice.toggleVoiceRecognition();
  },

  async init() {
    this.storage = createStorageManager(this.state);
    this.loader = createDataLoader(this.state, () => this.offline.refreshOnlineFlag());

    this.offline = createOfflineManager(this.state, {
      onConnectivityChange: (isOnline) => {
        if (!isOnline) {
          this.audioVoice.stopQariAudio();
          this.audioVoice.stopVoiceRecognition();
          if (this.state.gameMode === 'suara') {
            this.state.gameMode = 'baca';
          }
        }
        this.renderHome(true);
      },
      onOutsideTap: (ev) => {
        const pop = document.getElementById('juzWheelPopover');
        const trigger = document.getElementById('juzTitleTrigger');
        if (!pop || pop.classList.contains('hidden')) return;
        const insidePop = ev && ev.target && pop.contains(ev.target);
        const insideTrigger = ev && ev.target && trigger && trigger.contains(ev.target);
        if (!ev || (!insidePop && !insideTrigger)) {
          this.hideJuzWheel(true);
        }
      }
    });

    this.audioVoice = createAudioVoiceController({
      state: this.state,
      refreshOnlineFlag: () => this.offline.refreshOnlineFlag(),
      syncConnectivityUI: () => this.offline.syncConnectivityUI(),
      startPageTimerIfNeeded: (t) => this.startPageTimerIfNeeded(t),
      onBacaTranscript: (txt, isFinal) => this.baca.handleVoiceTranscript(txt, isFinal),
      onGameTranscript: (txt, isFinal) => this.games.handleVoiceTranscript(txt, isFinal)
    });

    const sharedDeps = {
      state: this.state,
      storage: this.storage,
      getActiveProfile: () => this.getActiveProfile(),
      syncProfileUI: () => this.syncProfileUI(),
      renderHome: (u) => this.renderHome(u),
      startPageTimerIfNeeded: (t) => this.startPageTimerIfNeeded(t),
      stopPageTimer: () => this.stopPageTimer(),
      resetPageTimer: (s, t) => this.resetPageTimer(s, t),
      requestWakeLock: () => this.offline.requestWakeLock(),
      refreshOnlineFlag: () => this.offline.refreshOnlineFlag(),
      syncConnectivityUI: () => this.offline.syncConnectivityUI(),
      stopQariAudio: () => this.audioVoice.stopQariAudio(),
      stopVoiceRecognition: () => this.audioVoice.stopVoiceRecognition(),
      getJuzPageSpec: (j) => this.getJuzPageSpec(j),
      getPageLabelFromSys: (j, sp, sq) => this.getPageLabelFromSys(j, sp, sq),
      getJuzMap: (jn) => this.loader.getJuzMap(jn),
      getSambungJuzData: (jn) => this.loader.getSambungJuzData(jn),
      getSurahData: (sn) => this.loader.getSurahData(sn),
      getDoaData: () => {
        if (this.state.activeBonusData) {
          return Promise.resolve(this.state.activeBonusData);
        }
        return this.loader.getDoaData();
      },
      showView: (v) => this.showView(v)
    };

    this.baca = createBacaTikrarController(sharedDeps);
    this.games = createGamesController(sharedDeps);

    this.offline.setupListeners();
    this.storage.loadProfiles();

    const savedSound = localStorage.getItem('fun_tahfidh_sound');
    this.state.soundEnabled = savedSound !== '0';
    this.syncSoundToggleUI();

    const savedVibrate = localStorage.getItem('fun_tahfidh_vibrate');
    this.state.vibrateEnabled = savedVibrate !== '0';
    this.syncVibrateToggleUI();

    const savedTheme = localStorage.getItem('fun_tahfidh_theme');
    this.state.theme = savedTheme === 'dark' ? 'dark' : 'light';
    this.applyTheme();

    this.startDailyOpenTracker();

    await Promise.all([this.loader.fetchMasterIndex(), this.loader.fetchPageLabels()]);
    this.renderBonusMenu();

    try {
      this.state.qarisConfig = await this.loader.fetchQarisConfig();
      const profile = this.getActiveProfile();
      const defaultId = (this.state.qarisConfig && this.state.qarisConfig.defaultQariId)
        || (this.state.qarisConfig && this.state.qarisConfig.qaris && this.state.qarisConfig.qaris[0] && this.state.qarisConfig.qaris[0].id)
        || null;
      this.state.activeQariId = (profile && profile.activeQariId) || defaultId;
      this.renderQariSelect();
    } catch (e) {
      // Opsional: fallback ke Alafasy jika data/qaris.json belum tersedia
    }

    if (this.state.juzList.length > 0) {
      const idx30 = this.state.juzList.findIndex(j => j.juz === 30);
      this.state.juzIndex = idx30 >= 0 ? idx30 : 0;
      this.state.wheelDraftIndex = this.state.juzIndex;
    }

    const restoreAppSlot = (screen) => {
  if (window.history && window.history.pushState) {
    window.history.pushState({ view: 'app', screen }, '', `#${screen}`);
  }
};

    window.addEventListener('popstate', (event) => {
      const isVisible = (id) => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      };

      // 1. Jika sedang di Arena (Baca / Game) -> jeda & kembali ke asal
      if (isVisible('view-arena')) {
        this.audioVoice.stopQariAudio();
        this.audioVoice.stopVoiceRecognition();
        if (this.state.timerStarted && this.state.timerTarget === 'arena') {
          this.stopPageTimer();
          this.games.saveCurrentArenaState();
        }
        if (this.state.activeBonusCollection) {
          this.showView('home', true);
          this.renderBonusCollectionHome();
          restoreAppSlot('home');
        } else if (this.state.activeBonusMeta) {
          this.showView('hub', true);
          restoreAppSlot('hub');
        } else {
          this.showView('home', true);
          this.renderHome(false);
          restoreAppSlot('home');
        }
        return;
      }

      // 2. Jika sedang di Sambung Halaman -> simpan & kembali ke Home
      if (isVisible('view-sambung')) {
        if (this.state.timerStarted && this.state.timerTarget === 'sambung') {
          this.stopPageTimer();
          this.games.saveCurrentSambungState();
        }
        this.showView('home', true);
        this.renderHome(false);
        restoreAppSlot('home');
        return;
      }

      // 3. Jika sedang di Home / Games / Bonus / Info / Profil -> kembali ke Hub
      if (isVisible('view-home') || isVisible('view-games') || isVisible('view-bonus') || isVisible('view-info') || isVisible('view-profile')) {
        if (this.getActiveProfile()) {
          this.showView('hub', true);
          restoreAppSlot('hub');
        }
        return;
      }

      // 4. Sudah di Hub & menyentuh exit_guard -> konfirmasi keluar
      if (event.state && event.state.view === 'exit_guard') {
        const yakinKeluar = confirm('Apakah Anda yakin akan keluar?');
        if (yakinKeluar) {
          window.history.back();
        } else {
          restoreAppSlot('hub');
        }
      }
    });

    // Tanam 2 slot awal: [exit_guard, app]
    if (window.history && window.history.replaceState) {
      window.history.replaceState({ view: 'exit_guard' }, '', '#hub');
      window.history.pushState({ view: 'app', screen: 'hub' }, '', '#hub');
    }

    if (!this.state.activeProfileId || !this.getActiveProfile()) {
      this.openProfilePage(true);
    } else {
      this.syncProfileUI();
      this.openHub();
    }
  },

  toggleSound() {
    this.state.soundEnabled = !this.state.soundEnabled;
    localStorage.setItem('fun_tahfidh_sound', this.state.soundEnabled ? '1' : '0');
    this.syncSoundToggleUI();
    if (this.state.soundEnabled) {
      this.playSfx('tap');
    }
  },

  syncSoundToggleUI() {
    const icoOn = `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
    const icoOff = `<svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
    document.querySelectorAll('.sound-toggle-btn').forEach(btn => {
      btn.innerHTML = this.state.soundEnabled ? icoOn : icoOff;
      btn.title = this.state.soundEnabled ? 'Suara Notifikasi Aktif' : 'Suara Notifikasi Senyap';
    });
  },

  vibrate(pattern = [90, 40, 120]) {
    if (!this.state.vibrateEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (e) {
        // Abaikan jika perangkat tidak mendukung getar
      }
    }
  },

  toggleVibrate() {
    this.state.vibrateEnabled = !this.state.vibrateEnabled;
    localStorage.setItem('fun_tahfidh_vibrate', this.state.vibrateEnabled ? '1' : '0');
    this.syncVibrateToggleUI();
    if (this.state.vibrateEnabled) {
      this.vibrate(60);
    }
  },

  syncVibrateToggleUI() {
    const icoOn = `<svg viewBox="0 0 24 24"><rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3 8v8M21 8v8"/></svg>`;
    const icoOff = `<svg viewBox="0 0 24 24"><rect x="7" y="4" width="10" height="16" rx="2"/><line x1="3" y1="3" x2="21" y2="21"/></svg>`;
    document.querySelectorAll('.vibrate-toggle-btn').forEach(btn => {
      btn.innerHTML = this.state.vibrateEnabled ? icoOn : icoOff;
      btn.title = this.state.vibrateEnabled ? 'Getar Aktif' : 'Getar Mati';
    });
  },

  toggleTheme() {
    this.state.theme = this.state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('fun_tahfidh_theme', this.state.theme);
    this.applyTheme();
  },

  applyTheme() {
    const isDark = this.state.theme === 'dark';
    const icoSun = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
    const icoMoon = `<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>`;
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
      btn.innerHTML = isDark ? icoSun : icoMoon;
      btn.title = isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap';
    });
  },

  playSfx(type = 'tap') {
    if (type === 'wrong') {
      this.vibrate([90, 40, 130]);
    }
    if (!this.state.soundEnabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') this._audioCtx.resume();
      const ctx = this._audioCtx;
      const now = ctx.currentTime;

      const beep = (freq, start, dur, vol = 0.35, wave = 'sine') => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(vol, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur);
      };

      if (type === 'mic') {
        beep(784, now, 0.1, 0.35, 'sine');
      } else if (type === 'ok') {
        beep(587.33, now, 0.1, 0.35, 'sine');
        beep(880, now + 0.08, 0.14, 0.4, 'sine');
      } else if (type === 'done') {
        beep(523.25, now, 0.12, 0.4, 'sine');
        beep(659.25, now + 0.1, 0.12, 0.4, 'sine');
        beep(783.99, now + 0.2, 0.14, 0.45, 'sine');
        beep(1046.5, now + 0.32, 0.25, 0.5, 'sine');
      } else if (type === 'wrong') {
        // 2 nada buzzer tegas di frekuensi menengah agar tembus di speaker HP
        beep(440, now, 0.13, 0.5, 'square');
        beep(311, now + 0.12, 0.2, 0.5, 'square');
      } else {
        beep(660, now, 0.07, 0.3, 'sine');
      }
    } catch (e) {
      // Abaikan jika browser membatasi autoplay audio
    }
  },

  renderQariSelect() {
    const sel = document.getElementById('qariSelect');
    if (!sel) return;
    const cfg = this.state.qarisConfig;
    const list = (cfg && Array.isArray(cfg.qaris)) ? cfg.qaris : [];
    if (list.length === 0) {
      sel.innerHTML = `<option value="">Alafasy (Default)</option>`;
      return;
    }
    const profile = this.getActiveProfile();
    const activeId = (profile && profile.activeQariId) || this.state.activeQariId || list[0].id;
    sel.innerHTML = list.map(q => `
      <option value="${q.id}" ${q.id === activeId ? 'selected' : ''}>${q.name}</option>
    `).join('');
  },

  async renderBonusMenu() {
    const listEl = document.getElementById('bonusMenuList');
    const labelEl = document.getElementById('bonusSectionLabel');
    if (!listEl) return;

    let items = [];
    try {
      const data = await this.loader.fetchBonusMenu();
      if (labelEl && data.title) labelEl.textContent = data.title;
      items = Array.isArray(data.items) ? data.items : [];
    } catch (e) {
      items = [
        {
          id: 'khotmil',
          icon: '🤲',
          title: "Doa Khotmil Qur'an",
          desc: "Bacaan doa penutup khataman Al-Qur'an",
          badge: 'BONUS',
          type: 'reader',
          dataUrl: 'data/bonus/doa-khotmil.json'
        }
      ];
    }

    this.state.bonusMenuItems = items;

    listEl.innerHTML = items.map(item => `
      <button type="button" class="hub-btn" onclick="app.openBonusSection('${item.id}')">
        <div class="hub-btn-left">
          <div class="hub-icon">${item.icon || '📄'}</div>
          <div>
            <div class="hub-title">${item.title}</div>
            <div class="hub-desc">${item.desc || ''}</div>
          </div>
        </div>
        <div class="hub-right-meta">
          ${item.badge ? `<span class="hub-badge">${item.badge}</span>` : ''}
          <span>›</span>
        </div>
      </button>
    `).join('');
    this.preloadBonusCollections();
  },

  setActiveQari(qariId) {
    if (!qariId) return;
    this.state.activeQariId = qariId;
    const profile = this.getActiveProfile();
    if (profile) {
      profile.activeQariId = qariId;
      if (this.storage && typeof this.storage.saveProfiles === 'function') {
        this.storage.saveProfiles();
      }
    }
    if (this.audioVoice) {
      this.audioVoice.stopQariAudio();
    }
    if (this.state.arena && this.state.arena.isBacaTikrar) {
      this.baca.render();
    }
  },
  
  renderHome(updateOnly = false) {
    if (this.state.activeBonusCollection) {
      this.renderBonusCollectionHome();
      return;
    }
    this.syncProfileUI();
    this.offline.syncConnectivityUI();

    document.querySelectorAll('#view-home button').forEach(btn => {
      if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes('changeJuz')) {
        btn.style.display = '';
      }
    });

    const surahBar = document.querySelector('#view-home .surah-bar');
    if (surahBar) surahBar.classList.remove('bonus-hide-strip');

    const gridResetEl = document.getElementById('pagesGrid');
    if (gridResetEl) gridResetEl.classList.remove('bonus-list-mode');

    const pop = document.getElementById('juzWheelPopover');
    const trigger = document.getElementById('juzTitleTrigger');
    if (pop) pop.classList.add('hidden');
    if (trigger) {
      trigger.classList.remove('hidden');
      trigger.classList.remove('bonus-title-wide');
    }

    const container = document.getElementById('homeContentArea');
    if (this.state.juzList.length === 0) {
      if (container) {
        container.innerHTML = `
          <div class="json-notice">
            <h3 style="margin-bottom:6px;">Menunggu Daftar Juz</h3>
            <p style="font-size:0.86rem;color:var(--slate-blue);">Siapkan file daftar juz pada:</p>
            <code>data/master-index.json</code>
          </div>
        `;
      }
      return;
    }

    const juzObj = this.state.juzList[this.state.juzIndex];
    const profile = this.getActiveProfile();
    const activeMode = this.state.gameMode;
    const activeLevel = activeMode === 'baca' ? 1 : (Number(this.state.level) === 2 ? 2 : 1);

    document.getElementById('homeJuzTitle').textContent = `Juz ${juzObj.juz}`;
    document.getElementById('homeSurahSubtitle').textContent = `${MODE_LABELS[activeMode]} • ${juzObj.surahName}`;
    document.getElementById('stripSurahName').textContent = `${juzObj.surahNum}. ${juzObj.surahName}`;
    document.getElementById('stripSurahAr').textContent = juzObj.surahAr;

    const levelSeg = document.getElementById('levelSegmentedControl');
    if (levelSeg) {
      levelSeg.classList.toggle('hidden', activeMode === 'baca');
      document.getElementById('lvl1Card').classList.toggle('active', activeLevel === 1);
      document.getElementById('lvl2Card').classList.toggle('active', activeLevel === 2);
    }

    const spec = this.getJuzPageSpec(juzObj);
    const pagesGridEl = document.getElementById('pagesGrid');
    const sambungJumpEl = document.getElementById('sambungJumpContainer');

    let totalStarsEarned = 0;
    let totalJuzTikrar = 0;
    spec.pages.forEach(pgItem => {
      totalStarsEarned += this.storage.getStarsForPage(profile, activeMode, activeLevel, pgItem.sysPage);
      totalJuzTikrar += this.storage.getTikrarForPage(profile, activeMode, activeLevel, pgItem.sysPage);
    });

    if (activeMode === 'sambung') {
      pagesGridEl.classList.add('hidden');
      pagesGridEl.innerHTML = '';
      if (sambungJumpEl) {
        const savedSambung = this.storage.getSavedSambungState(profile, juzObj.juz);
        const hasPaused = savedSambung && savedSambung.activeRowIdx > 0;
        const lvlLabel = activeLevel === 1 ? 'Level 1 (Dengan Bayangan)' : 'Level 2 (Tanpa Bayangan)';
        sambungJumpEl.classList.remove('hidden');
        sambungJumpEl.innerHTML = `
          <div class="sambung-jump-box">
            <div class="sambung-jump-juz">Juz ${juzObj.juz} • ${juzObj.surahName}</div>
            <div class="sambung-jump-desc">${lvlLabel} — ${
              hasPaused
                ? `Tersimpan jeda pada baris ke-${savedSambung.activeRowIdx + 1}.`
                : `Hubungkan akhir halaman ke awal halaman berikutnya dalam Juz ${juzObj.juz}.`
            }</div>
            <button type="button" class="btn-primary-navy" onclick="app.games.openSambungHalaman()">
              ${hasPaused ? `▶ Lanjutkan Juz ${juzObj.juz}` : `🔗 Mulai Sambung Juz ${juzObj.juz}`}
            </button>
          </div>
        `;
      }
      document.getElementById('juzStarsCounter').textContent = `Sambung Hal. (L${activeLevel}): ${totalStarsEarned}/${spec.pages.length * 3}`;
      return;
    }

    const dlBtn = document.getElementById('downloadJuzBtn');
    if (dlBtn) {
      dlBtn.classList.remove('hidden');
      dlBtn.setAttribute('onclick', 'app.downloadCurrentJuz()');
    }

    pagesGridEl.classList.remove('hidden');
    if (sambungJumpEl) {
      sambungJumpEl.classList.add('hidden');
      sambungJumpEl.innerHTML = '';
    }

    const tracker = { firstUncompletedFound: false };
    pagesGridEl.innerHTML = spec.pages.map(pgItem => {
      const meta = this.buildPageCardMeta(pgItem, profile, activeMode, activeLevel, tracker);
      return `
        <div class="${meta.cardClass}" onclick="${meta.clickAction}">
          ${meta.innerHtml}
        </div>
      `;
    }).join('');

    const counterText = activeMode === 'baca'
      ? `Baca & Tikrar: ★ ${totalStarsEarned}/${spec.pages.length * 3} • 🔁 ${totalJuzTikrar}x`
      : `${MODE_LABELS[activeMode]} (L${activeLevel}): ★ ${totalStarsEarned}/${spec.pages.length * 3}`;
    document.getElementById('juzStarsCounter').textContent = counterText;
  },

  stepArenaPage(delta) {
    if (this.state.activeBonusCollection) {
      const col = this.state.activeBonusCollection;
      const nextIdx = this.state.activeBonusCollectionIdx + delta;
      if (nextIdx >= 0 && nextIdx < col.items.length) {
        this.audioVoice.stopQariAudio();
        this.audioVoice.stopVoiceRecognition();
        this.stopPageTimer();
        this.openBonusCollectionItem(nextIdx);
      }
      return;
    }
    const activeArena = this.state.arena;
    if (!activeArena) return;

    const juzObj = this.state.juzList[this.state.juzIndex];
    if (!juzObj) return;

    const spec = this.getJuzPageSpec(juzObj);
    const currentIdx = spec.pages.findIndex(p => p.sysPage === activeArena.pageNum);
    if (currentIdx < 0) return;

    const nextIdx = currentIdx + delta;
    if (nextIdx < 0 || nextIdx >= spec.pages.length) return;

    const nextPg = spec.pages[nextIdx];
    this.audioVoice.stopQariAudio();
    this.audioVoice.stopVoiceRecognition();
    this.stopPageTimer();

    if (this.state.gameMode === 'baca' || activeArena.isBacaTikrar) {
      this.baca.openPage(nextPg.seqNum, nextPg.sysPage, nextPg.isDoa);
    } else {
      this.games.openPageArena(nextPg.seqNum, nextPg.sysPage, nextPg.isDoa);
    }
  },
  isMobileDevice() {
    return window.matchMedia('(max-width: 768px)').matches ||
           window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  },

  syncMobileChrome(viewName) {
    const isMobile = this.isMobileDevice();
    // Aktifkan padding bawah di semua perangkat agar konten tidak tertutup deck
    document.body.classList.add('has-mobile-deck');

    const deck = document.getElementById('mobileDeckNav');
    if (deck) {
      const inMushafArena = (viewName === 'arena' || viewName === 'sambung');
      const hideDeck = !this.getActiveProfile() || inMushafArena;
      deck.classList.toggle('hidden', hideDeck);

      const activeKey = viewName === 'profile'
        ? 'profile'
        : (viewName === 'bonus' || this.state.activeBonusCollection || this.state.activeBonusMeta)
          ? 'bonus'
          : (viewName === 'games' || (viewName === 'home' && this.state.gameMode !== 'baca'))
            ? 'games'
            : 'hub';

      ['hub', 'games', 'bonus', 'profile'].forEach(k => {
        const btn = document.getElementById(`deck-${k}`);
        if (btn) btn.classList.toggle('active', k === activeKey);
      });
    }

    // Tombol floating Juz tetap hanya muncul di layar sentuh / HP
    const fjBtn = document.getElementById('floatingJuzBtn');
    const fjNum = document.getElementById('floatingJuzNum');
    const activeJuzObj = this.state.juzList[this.state.juzIndex];
    if (fjNum && activeJuzObj) fjNum.textContent = activeJuzObj.juz;

    if (fjBtn) {
      const showDialBtn = isMobile &&
        !this.state.activeBonusCollection &&
        !this.state.activeBonusMeta &&
        viewName === 'home';
      fjBtn.classList.toggle('hidden', !showDialBtn);
      if (showDialBtn) this.initFloatingJuzDrag();
    }
  },

  openDeckMenu(key) {
    if (key === 'hub') return this.openHub();
    if (key === 'games') return this.showView('games');
    if (key === 'bonus') return this.showView('bonus');
    if (key === 'profile') return this.openProfilePage();
  },

  initFloatingJuzDrag() {
    const btn = document.getElementById('floatingJuzBtn');
    if (!btn || btn.dataset.dragBound === '1') return;
    btn.dataset.dragBound = '1';

    let startX = 0, startY = 0, origX = 0, origY = 0;
    let isDragging = false;
    let moved = false;
    let fadeTimer = null;

    const wake = () => {
      btn.classList.add('active-touch');
      if (fadeTimer) clearTimeout(fadeTimer);
    };

    const scheduleFade = () => {
      if (fadeTimer) clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => btn.classList.remove('active-touch'), 2200);
    };

    btn.addEventListener('pointerdown', (e) => {
      wake();
      isDragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = btn.getBoundingClientRect();
      origX = rect.left;
      origY = rect.top;
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
      btn.style.left = `${origX}px`;
      btn.style.top = `${origY}px`;
      btn.classList.add('dragging');
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });

    btn.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.hypot(dx, dy) > 12) {
        moved = true;
        e.preventDefault();
      }
      if (!moved) return;

      const maxX = window.innerWidth - btn.offsetWidth - 6;
      const maxY = window.innerHeight - btn.offsetHeight - 84;
      const nextX = Math.max(6, Math.min(maxX, origX + dx));
      const nextY = Math.max(54, Math.min(maxY, origY + dy));

      btn.style.left = `${nextX}px`;
      btn.style.top = `${nextY}px`;
    });

    const endDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      btn.classList.remove('dragging');
      try { btn.releasePointerCapture(e.pointerId); } catch (_) {}

      const rect = btn.getBoundingClientRect();
      const midX = rect.left + rect.width / 2;
      const isLeft = midX < window.innerWidth / 2;
      this._floatingSide = isLeft ? 'left' : 'right';

      const snapLeft = isLeft ? 8 : (window.innerWidth - btn.offsetWidth - 8);
      btn.style.left = `${snapLeft}px`;
      scheduleFade();

      if (!moved) {
        this.openJuzDial();
      }
    };

    btn.addEventListener('pointerup', endDrag);
    btn.addEventListener('pointercancel', endDrag);
  },

  openJuzDial() {
    const backdrop = document.getElementById('juzDialBackdrop');
    const wheel = document.getElementById('juzEdgeWheel');
    const face = document.getElementById('juzClockFace');
    const fjBtn = document.getElementById('floatingJuzBtn');
    if (!backdrop || !wheel || !face) return;

    // 1. Ambil posisi Y tengah bola floatingJuzBtn sebelum disembunyikan
    let targetY = window.innerHeight / 2;
    if (fjBtn) {
      const rect = fjBtn.getBoundingClientRect();
      if (rect.height > 0) {
        targetY = rect.top + rect.height / 2;
      }
      fjBtn.classList.add('hidden'); // sembunyikan bola saat roda terbuka
    }

    // Batas aman agar roda (diameter 280px, jari-jari 140px) tidak terlalu keluar layar
    const halfWheel = 140;
    const clampedY = Math.max(halfWheel - 40, Math.min(window.innerHeight - halfWheel + 40, targetY));
    wheel.style.top = `${clampedY}px`;

    // 2. Sesuaikan sisi kiri / kanan mengikuti bola
    const side = this._floatingSide || 'right';
    wheel.classList.remove('side-left', 'side-right');
    wheel.classList.add(side === 'left' ? 'side-left' : 'side-right');

    const currentJuz = (this.state.juzList[this.state.juzIndex] && this.state.juzList[this.state.juzIndex].juz) || 30;
    this._dialDraftJuz = currentJuz;

    const centerNum = document.getElementById('juzDialCenterNum');
    if (centerNum) centerNum.textContent = currentJuz;

    face.innerHTML = '';
    const cx = 140, cy = 140, radius = 114;
    const stepDeg = 360 / 30;
    const pointerAngle = side === 'left' ? 0 : 180; // kanan di kiri-tengah (180°), kiri di kanan-tengah (0°)

    for (let j = 1; j <= 30; j++) {
      const angleRad = ((j - 1) * stepDeg) * (Math.PI / 180);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.juz = j;
      btn.className = `juz-dial-node${j === currentJuz ? ' active' : ''}`;
      btn.style.left = `${cx + radius * Math.cos(angleRad)}px`;
      btn.style.top = `${cy + radius * Math.sin(angleRad)}px`;
      btn.textContent = j;
      face.appendChild(btn);
    }

    const applyRotation = (deg) => {
      this._dialAngle = deg;
      face.style.transform = `rotate(${deg}deg)`;
      face.querySelectorAll('.juz-dial-node').forEach(node => {
        node.style.transform = `translate(-50%, -50%) rotate(${-deg}deg)`;
        node.classList.toggle('active', Number(node.dataset.juz) === Number(this._dialDraftJuz));
      });
      const cNum = document.getElementById('juzDialCenterNum');
      if (cNum) cNum.textContent = this._dialDraftJuz;
    };

    applyRotation(pointerAngle - (currentJuz - 1) * stepDeg);

    if (!face.dataset.rotaryBound) {
      face.dataset.rotaryBound = '1';
      let dragging = false, moved = false;
      let startAngle = 0, baseDeg = 0, tappedJuz = null;

      const getAngle = (clientX, clientY) => {
        const rect = face.getBoundingClientRect();
        return Math.atan2(
          clientY - (rect.top + rect.height / 2),
          clientX - (rect.left + rect.width / 2)
        ) * (180 / Math.PI);
      };

      face.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragging = true;
        moved = false;
        const node = e.target.closest('.juz-dial-node');
        tappedJuz = node ? Number(node.dataset.juz) : null;

        face.classList.add('rotating');
        startAngle = getAngle(e.clientX, e.clientY);
        baseDeg = this._dialAngle || 0;
        face.setPointerCapture(e.pointerId);
      });

      face.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        e.preventDefault();
        const delta = getAngle(e.clientX, e.clientY) - startAngle;
        if (Math.abs(delta) > 4) moved = true;

        const nextDeg = baseDeg + delta;
        const pAngle = (this._floatingSide === 'left') ? 0 : 180;
        const rawIdx = Math.round((pAngle - nextDeg) / stepDeg);
        const normIdx = ((rawIdx % 30) + 30) % 30;
        this._dialDraftJuz = normIdx + 1;
        applyRotation(nextDeg);
      });

      const endRotate = (e) => {
        if (!dragging) return;
        dragging = false;
        face.classList.remove('rotating');
        try { face.releasePointerCapture(e.pointerId); } catch (_) {}

        if (!moved && tappedJuz) {
          this._dialDraftJuz = tappedJuz;
          this.selectJuzFromDial(tappedJuz);
          return;
        }

        const pAngle = (this._floatingSide === 'left') ? 0 : 180;
        applyRotation(pAngle - (this._dialDraftJuz - 1) * stepDeg);
      };

      face.addEventListener('pointerup', endRotate);
      face.addEventListener('pointercancel', endRotate);
    }

    backdrop.classList.remove('hidden');
  },

  confirmJuzFromDial() {
    this.selectJuzFromDial(this._dialDraftJuz || 30);
  },

  closeJuzDial() {
    const backdrop = document.getElementById('juzDialBackdrop');
    if (backdrop) backdrop.classList.add('hidden');

    const homeVisible = !document.getElementById('view-home')?.classList.contains('hidden');
    if (this.isMobileDevice() && homeVisible && !this.state.activeBonusCollection && !this.state.activeBonusMeta) {
      document.getElementById('floatingJuzBtn')?.classList.remove('hidden');
    }
  },

  selectJuzFromDial(juzNum) {
    const targetIdx = this.state.juzList.findIndex(j => Number(j.juz) === Number(juzNum));
    if (targetIdx < 0) return this.closeJuzDial();

    this.state.juzIndex = targetIdx;
    this.state.wheelDraftIndex = targetIdx;
    this.closeJuzDial();

    const fjNum = document.getElementById('floatingJuzNum');
    if (fjNum) fjNum.textContent = juzNum;

    const sambungVisible = !document.getElementById('view-sambung').classList.contains('hidden');
    if (sambungVisible) {
      this.games.openSambungHalaman(0);
    } else {
      this.showView('home');
      this.renderHome(false);
    }
  },

  filterBonusMenu(rawQuery = '') {
    const q = String(rawQuery || '').trim().toLowerCase();
    const clearBtn = document.getElementById('bonusSearchClear');
    if (clearBtn) clearBtn.classList.toggle('hidden', !q);

    const listEl = document.getElementById('bonusMenuList');
    if (!listEl) return;

    const items = Array.isArray(this.state.bonusMenuItems) ? this.state.bonusMenuItems : [];

    // Jika kotak pencarian kosong, tampilkan menu utama seperti biasa
    if (!q) {
      listEl.innerHTML = items.map(item => `
        <button type="button" class="hub-btn" onclick="app.openBonusSection('${item.id}')">
          <div class="hub-btn-left">
            <div class="hub-icon">${item.icon || '📄'}</div>
            <div>
              <div class="hub-title">${item.title}</div>
              <div class="hub-desc">${item.desc || ''}</div>
            </div>
          </div>
          <div class="hub-right-meta">
            ${item.badge ? `<span class="hub-badge">${item.badge}</span>` : ''}
            <span>›</span>
          </div>
        </button>
      `).join('');
      return;
    }

    // 1. Cari di menu utama
    const matchedMenus = items.filter(item =>
      String(item.title || '').toLowerCase().includes(q) ||
      String(item.desc || '').toLowerCase().includes(q) ||
      String(item.badge || '').toLowerCase().includes(q)
    );

    // 2. Cari di dalam setiap item koleksi JSON yang sudah ter-cache
    const matchedItems = [];
    const cache = this.state.bonusContentCache || {};

    items.forEach(item => {
      if (item.type !== 'collection') return;
      const colData = cache[item.id];
      if (!colData || !Array.isArray(colData.items)) return;

      colData.items.forEach((doa, idx) => {
        const titleStr = String(doa.title || '').toLowerCase();
        const titleArStr = String(doa.titleAr || '').toLowerCase();
        if (titleStr.includes(q) || titleArStr.includes(q)) {
          matchedItems.push({
            colId: item.id,
            colTitle: colData.title || item.title,
            colIcon: item.icon || '🤲',
            idx,
            title: doa.title
          });
        }
      });
    });

    if (matchedMenus.length === 0 && matchedItems.length === 0) {
      listEl.innerHTML = `<div class="bonus-empty-state">Tidak ditemukan bacaan untuk "<strong>${rawQuery}</strong>".</div>`;
      return;
    }

    let html = '';

    // Render hasil menu utama
    html += matchedMenus.map(item => `
      <button type="button" class="hub-btn" onclick="app.openBonusSection('${item.id}')">
        <div class="hub-btn-left">
          <div class="hub-icon">${item.icon || '📄'}</div>
          <div>
            <div class="hub-title">${item.title}</div>
            <div class="hub-desc">${item.desc || ''}</div>
          </div>
        </div>
        <div class="hub-right-meta">
          ${item.badge ? `<span class="hub-badge">${item.badge}</span>` : ''}
          <span>›</span>
        </div>
      </button>
    `).join('');

    // Render hasil bacaan spesifik di dalam koleksi JSON
    html += matchedItems.map(m => `
      <button type="button" class="hub-btn" onclick="app.openBonusSearchItem('${m.colId}', ${m.idx})">
        <div class="hub-btn-left">
          <div class="hub-icon">${m.colIcon}</div>
          <div>
            <div class="hub-title">${m.title}</div>
            <div class="hub-desc">Dari koleksi: ${m.colTitle}</div>
          </div>
        </div>
        <div class="hub-right-meta">
          <span class="hub-badge">#${m.idx + 1}</span>
          <span>›</span>
        </div>
      </button>
    `).join('');

    listEl.innerHTML = html;
  },

  clearBonusSearch() {
    const input = document.getElementById('bonusSearchInput');
    if (input) input.value = '';
    this.filterBonusMenu('');
  },

  startDailyOpenTracker() {
    const TARGET_SECONDS = 6 * 3600; // 6 jam
    const KEY = 'fun_tahfidh_daily_time';
    const getToday = () => new Date().toISOString().slice(0, 10);

    const load = () => {
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (raw && raw.date === getToday()) return Number(raw.seconds) || 0;
      } catch (e) {}
      return 0;
    };

    const render = (secs) => {
      const pct = Math.min(100, Math.round((secs / TARGET_SECONDS) * 100));
      const h = Math.floor(secs / 3600);
      const m = Math.floor((secs % 3600) / 60);

      const ring = document.getElementById('dailyTargetRing');
      const pctEl = document.getElementById('dailyTargetPct');
      const timeEl = document.getElementById('dailyOpenTime');
      if (ring) ring.style.setProperty('--pct', `${pct}%`);
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (timeEl) timeEl.textContent = `${h}j ${m}m`;
    };

    let secs = load();
    render(secs);

    if (this._dailyTrackerTimer) clearInterval(this._dailyTrackerTimer);
    this._dailyTrackerTimer = setInterval(() => {
      if (document.hidden) return; // hanya hitung saat aplikasi sedang aktif dibuka
      const savedRaw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!savedRaw || savedRaw.date !== getToday()) secs = 0; // otomatis reset saat ganti hari
      secs += 1;
      localStorage.setItem(KEY, JSON.stringify({ date: getToday(), seconds: secs }));
      render(secs);
    }, 1000);
  },

  async preloadBonusCollections() {
    const items = Array.isArray(this.state.bonusMenuItems) ? this.state.bonusMenuItems : [];
    const collections = items.filter(it => it.type === 'collection' && it.dataUrl);

    for (const col of collections) {
      if (this.state.bonusContentCache && this.state.bonusContentCache[col.id]) continue;
      try {
        const data = await this.loader.fetchBonusContent(col.id, col.dataUrl);
        if (!this.state.bonusContentCache) this.state.bonusContentCache = {};
        this.state.bonusContentCache[col.id] = data;
      } catch (e) {
        // Lewati jika sedang offline dan file belum ada di cache
      }
    }
  },

  async openBonusSearchItem(colId, idx) {
    const item = (this.state.bonusMenuItems || []).find(it => it.id === colId);
    if (!item || !item.dataUrl) return;

    try {
      const colData = (this.state.bonusContentCache && this.state.bonusContentCache[colId])
        || await this.loader.fetchBonusContent(colId, item.dataUrl);

      this.audioVoice.stopQariAudio();
      this.audioVoice.stopVoiceRecognition();
      this.stopPageTimer();

      this.state.gameMode = 'baca';
      this.state.activeBonusCollection = {
        meta: item,
        title: colData.title || item.title,
        titleAr: colData.titleAr || '',
        items: Array.isArray(colData.items) ? colData.items : [],
        baseSysPage: 9100 + Math.max(0, this.state.bonusMenuItems.indexOf(item)) * 200
      };

      this.openBonusCollectionItem(idx);
    } catch (e) {
      alert('Gagal membuka bacaan. Pastikan koneksi atau cache offline tersedia.');
    }
  }
};

window.addEventListener('DOMContentLoaded', () => app.init());
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
