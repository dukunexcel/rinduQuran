// generate-juz-data.js
// Jalankan di terminal VS Code:
//   Uji coba Juz 30 : node generate-juz-data.js 30 30
//   Semua Juz 1-30  : node generate-juz-data.js 1 30

const fs = require('fs');
const path = require('path');

const API_BASE = 'https://api.quran.com/api/v4';
const INDONESIAN_TRANSLATION_ID = 33; // Terjemahan Kemenag RI pada api.quran.com v4

const JUZ_RANGES = [
  { juz: 1, startPage: 1, endPage: 21 },
  { juz: 2, startPage: 22, endPage: 41 },
  { juz: 3, startPage: 42, endPage: 61 },
  { juz: 4, startPage: 62, endPage: 81 },
  { juz: 5, startPage: 82, endPage: 101 },
  { juz: 6, startPage: 102, endPage: 121 },
  { juz: 7, startPage: 122, endPage: 141 },
  { juz: 8, startPage: 142, endPage: 161 },
  { juz: 9, startPage: 162, endPage: 181 },
  { juz: 10, startPage: 182, endPage: 201 },
  { juz: 11, startPage: 202, endPage: 221 },
  { juz: 12, startPage: 222, endPage: 241 },
  { juz: 13, startPage: 242, endPage: 261 },
  { juz: 14, startPage: 262, endPage: 281 },
  { juz: 15, startPage: 282, endPage: 301 },
  { juz: 16, startPage: 302, endPage: 321 },
  { juz: 17, startPage: 322, endPage: 341 },
  { juz: 18, startPage: 342, endPage: 361 },
  { juz: 19, startPage: 362, endPage: 381 },
  { juz: 20, startPage: 382, endPage: 401 },
  { juz: 21, startPage: 402, endPage: 421 },
  { juz: 22, startPage: 422, endPage: 441 },
  { juz: 23, startPage: 442, endPage: 461 },
  { juz: 24, startPage: 462, endPage: 481 },
  { juz: 25, startPage: 482, endPage: 501 },
  { juz: 26, startPage: 502, endPage: 521 },
  { juz: 27, startPage: 522, endPage: 541 },
  { juz: 28, startPage: 542, endPage: 561 },
  { juz: 29, startPage: 562, endPage: 581 },
  { juz: 30, startPage: 582, endPage: 604 }
];

const pad2 = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function stripHtml(html) {
  return String(html || '')
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} saat mengambil ${url}`);
  }
  return res.json();
}

async function fetchChaptersMeta() {
  const data = await fetchJson(`${API_BASE}/chapters?language=id`);
  const map = {};
  (data.chapters || []).forEach(ch => {
    map[ch.id] = {
      num: ch.id,
      nameSimple: ch.name_simple,
      nameArabic: ch.name_arabic
    };
  });
  return map;
}

async function buildPageData(pageNum, seqNum, totalInJuz, chaptersMap, translationsBucket) {
  const url = `${API_BASE}/verses/by_page/${pageNum}?language=id&words=true&translations=${INDONESIAN_TRANSLATION_ID}&fields=text_uthmani,chapter_id,verse_number,verse_key&word_fields=text_uthmani,line_number,char_type_name`;
  const data = await fetchJson(url);
  const verses = data.verses || [];

  const linesMap = new Map();
  let firstSurahNum = null;

  verses.forEach(v => {
    const [sStr, aStr] = String(v.verse_key || '').split(':');
    const sNum = Number(sStr) || v.chapter_id || 1;
    const aNum = Number(aStr) || v.verse_number || 1;
    if (firstSurahNum === null) firstSurahNum = sNum;

    const transObj = Array.isArray(v.translations) && v.translations[0] ? v.translations[0] : null;
    const idText = transObj ? stripHtml(transObj.text) : '';
    if (!translationsBucket[String(sNum)]) translationsBucket[String(sNum)] = {};
    if (!translationsBucket[String(sNum)][String(aNum)]) {
      translationsBucket[String(sNum)][String(aNum)] = {
        id: idText,
        tafsir: idText
      };
    }

    const words = Array.isArray(v.words) ? v.words : [];
    words.forEach(w => {
      const lineNo = Number(w.line_number) || 1;
      const wordText = String(w.text_uthmani || '').trim();
      if (!wordText) return;

      const token = w.char_type_name === 'end' ? `۝${wordText}` : wordText;

      if (!linesMap.has(lineNo)) {
        linesMap.set(lineNo, {
          line: lineNo,
          type: 'text',
          s: sNum,
          a: aNum,
          text: token
        });
      } else {
        linesMap.get(lineNo).text += ` ${token}`;
      }
    });
  });

  const sortedLines = Array.from(linesMap.values()).sort((a, b) => a.line - b.line);
  const textOnlyLines = sortedLines.filter(l => l.type === 'text');
  const firstLineText = textOnlyLines.length > 0 ? textOnlyLines[0].text : '';
  const lastLineText = textOnlyLines.length > 0 ? textOnlyLines[textOnlyLines.length - 1].text : '';

  const surahInfo = chaptersMap[firstSurahNum] || {
    num: 1,
    nameSimple: 'Al-Fatihah',
    nameArabic: 'الفاتحة'
  };

  return {
    surahNum: surahInfo.num,
    surahTitle: surahInfo.nameSimple,
    surahAr: surahInfo.nameArabic,
    pageEntry: {
      page: pageNum,
      globalLabel: pageNum - 1,
      juzPage: `${seqNum}/${totalInJuz}`,
      surahTitle: surahInfo.nameSimple,
      surahAr: surahInfo.nameArabic,
      lines: sortedLines
    },
    sambungRow: {
      p: pageNum,
      globalLabel: pageNum - 1,
      juzPage: `${seqNum}/${totalInJuz}`,
      awal: firstLineText,
      akhir: lastLineText
    }
  };
}

async function run() {
  const startJuz = Math.max(1, Math.min(30, Number(process.argv[2]) || 1));
  const endJuz = Math.max(startJuz, Math.min(30, Number(process.argv[3]) || 30));

  const outDir = path.join(__dirname, 'data', 'juz');
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`Mengambil metadata surah & membangkitkan JSON Juz ${startJuz} s.d. ${endJuz}...`);
  const chaptersMap = await fetchChaptersMeta();
  const masterIndexPath = path.join(__dirname, 'data', 'master-index.json');

  let masterIndex = { juzList: [] };
  if (fs.existsSync(masterIndexPath)) {
    try {
      masterIndex = JSON.parse(fs.readFileSync(masterIndexPath, 'utf8'));
    } catch (e) {
      masterIndex = { juzList: [] };
    }
  }
  const indexByJuz = new Map((masterIndex.juzList || []).map(item => [item.juz, item]));

  for (const range of JUZ_RANGES) {
    if (range.juz < startJuz || range.juz > endJuz) continue;

    const totalInJuz = range.endPage - range.startPage + 1;
    const pages = [];
    const sambungRows = [];
    const translations = {};
    let juzMeta = null;

    for (let i = 0; i < totalInJuz; i++) {
      const pg = range.startPage + i;
      const built = await buildPageData(pg, i + 1, totalInJuz, chaptersMap, translations);
      if (!juzMeta) {
        juzMeta = {
          juz: range.juz,
          startPage: range.startPage,
          totalPages: totalInJuz,
          surahNum: built.surahNum,
          surahName: built.surahTitle,
          surahAr: built.surahAr
        };
      }
      pages.push(built.pageEntry);
      sambungRows.push(built.sambungRow);
      await sleep(80);
    }

    const juzBundle = {
      juz: range.juz,
      startPage: range.startPage,
      endPage: range.endPage,
      totalPages: totalInJuz,
      surahNum: juzMeta.surahNum,
      surahName: juzMeta.surahName,
      surahAr: juzMeta.surahAr,
      pages,
      sambungRows,
      translations
    };

    const filePath = path.join(outDir, `juz-${pad2(range.juz)}.json`);
    fs.writeFileSync(filePath, JSON.stringify(juzBundle, null, 2), 'utf8');

    indexByJuz.set(range.juz, {
      juz: juzMeta.juz,
      startPage: juzMeta.startPage,
      totalPages: totalInJuz,
      surahNum: juzMeta.surahNum,
      surahName: juzMeta.surahName,
      surahAr: juzMeta.surahAr
    });

    console.log(`✓ Selesai data/juz/juz-${pad2(range.juz)}.json (${pages.length} halaman)`);
  }

  const sortedIndex = Array.from(indexByJuz.values()).sort((a, b) => a.juz - b.juz);
  fs.writeFileSync(masterIndexPath, JSON.stringify({ juzList: sortedIndex }, null, 2), 'utf8');
  console.log('✓ Diperbarui data/master-index.json');
}

run().catch(err => {
  console.error('Error generator:', err);
  process.exit(1);
});