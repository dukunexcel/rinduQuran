const DOA_SYS_PAGE = 9901;
const WHEEL_ITEM_HEIGHT = 52;

const MODE_LABELS = {
  baca: 'Baca & Tikrar',
  ayat: 'Susun Ayat',
  suara: "Tasmi' Suara",
  sambung: 'Sambung Hal.'
};

const pad2 = n => String(n).padStart(2, '0');
const pad3 = n => String(n).padStart(3, '0');

function shortenArabicSnippet(text, maxWords = 5, maxChars = 36) {
  const clean = (text || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '...';
  const words = clean.split(' ');
  let out = words.length > maxWords ? words.slice(0, maxWords).join(' ') : clean;
  if (out.length > maxChars) {
    out = out.slice(0, maxChars).trim();
  }
  const wasTrimmed = words.length > maxWords || clean.length > maxChars;
  return wasTrimmed ? `${out} ...` : out;
}

function formatMMSS(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${pad2(m)}:${pad2(s)}`;
}

function formatAccumulatedTime(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(s)}`;
  return `${pad2(m)}:${pad2(s)}`;
}

function isWaqafOrOrnament(word) {
  const clean = (word || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u0660-\u0669\s]/g, '');
  return clean.length === 0 || !/[\u0621-\u064A]/.test(clean);
}

function collapseStretchedVowels(text) {
  return (text || '').replace(/([اوي])\1+/g, '$1');
}

function normalizeArabic(text) {
  const base = (text || '')
    .replace(/\u0670/g, 'ا')
    .replace(/[إأآٱا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/g, '')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  return collapseStretchedVowels(base);
}

function getConsonantSkeleton(normWord) {
  if (!normWord) return '';
  if (normWord.length <= 4) return normWord;
  if (normWord.startsWith('ال') && normWord.length > 4) {
    return 'ال' + normWord.slice(2, 3) + normWord.slice(3).replace(/ا/g, '');
  }
  return normWord[0] + normWord.slice(1).replace(/ا/g, '');
}

const MUQATTAAT_MAP = {
  'الم': ['الف لام ميم', 'الم', 'الفلامميم'],
  'المص': ['الف لام ميم صاد', 'المص'],
  'الر': ['الف لام را', 'الف لام راء', 'الر'],
  'المر': ['الف لام ميم را', 'الف لام ميم راء', 'المر'],
  'كهيعص': ['كاف ها يا عين صاد', 'كاف هاء ياء عين صاد', 'كهيعص'],
  'طه': ['طا ها', 'طاهاء', 'طه'],
  'طسم': ['طا سين ميم', 'طاسين ميم', 'طسم'],
  'طس': ['طا سين', 'طاسين', 'طس'],
  'يس': ['يا سين', 'ياسين', 'يس'],
  'ص': ['صاد', 'ص'],
  'حم': ['حا ميم', 'حاميم', 'حم'],
  'عسق': ['عين سين قاف', 'عسق'],
  'ق': ['قاف', 'ق'],
  'ن': ['نون', 'ن']
};

function matchMuqattaat(targetNorm, fullSpokenNorm) {
  const variants = MUQATTAAT_MAP[targetNorm];
  if (!variants) return false;
  const compactSpoken = fullSpokenNorm.replace(/\s+/g, '');
  return variants.some(v => {
    const compactVar = v.replace(/\s+/g, '');
    return fullSpokenNorm.includes(v) || compactSpoken.includes(compactVar);
  });
}

function isWordMatched(spoken, targetNorm, fullSpokenNorm) {
  if (!targetNorm) return true;
  if (matchMuqattaat(targetNorm, fullSpokenNorm)) return true;
  if (spoken === targetNorm) return true;

  if (targetNorm.length >= 2 && spoken.length >= 2) {
    if (spoken.includes(targetNorm) || targetNorm.includes(spoken)) return true;
  }

  const spokenNoAlif = spoken.replace(/ا/g, '');
  const targetNoAlif = targetNorm.replace(/ا/g, '');
  if (targetNoAlif.length >= 2 && spokenNoAlif.length >= 2) {
    if (
      spokenNoAlif === targetNoAlif ||
      spokenNoAlif.includes(targetNoAlif) ||
      targetNoAlif.includes(spokenNoAlif)
    ) {
      return true;
    }
  }

  const spokenSkel = getConsonantSkeleton(spoken);
  const targetSkel = getConsonantSkeleton(targetNorm);
  if (targetSkel.length >= 2 && spokenSkel.length >= 2) {
    if (
      spokenSkel === targetSkel ||
      spokenSkel.includes(targetSkel) ||
      targetSkel.includes(spokenSkel)
    ) {
      return true;
    }
  }

  return false;
}

function getComboLabel(streak, customTitle = '') {
  if (customTitle) return customTitle;
  if (streak >= 10) return `Combo ${streak}x • MasyaAllah!`;
  if (streak >= 7) return `Combo ${streak}x • Lancar Sekali!`;
  if (streak >= 4) return `Combo ${streak}x • Sangat Bagus!`;
  if (streak >= 2) return `Combo ${streak}x • Bagus!`;
  return '';
}

let _comboToastTimer = null;

function showComboToast(streak, customTitle = '') {
  const text = getComboLabel(streak, customTitle);
  if (!text) return;

  let el = document.getElementById('comboToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'comboToast';
    el.className = 'combo-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }

  el.innerHTML = `<span class="combo-badge">★</span>${text}`;
  el.classList.add('show');

  if (_comboToastTimer) {
    clearTimeout(_comboToastTimer);
  }
  _comboToastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 1250);
}