# Fun Tahfidh — rinduQuran (BUQ Betengan)

Aplikasi belajar & muraja'ah Al-Qur'an 15 baris berbasis PWA (siap dipasang di HP Android, iOS, maupun Desktop) dengan penomoran ganda Qur'an Kudus (`0–603` dan urutan per juz).

## Pembaruan Utama (v1.3.0)
- **Banner Instal PWA Dinamis (`js/pwa-install.js`)**: otomatis muncul di Android/Desktop saat `beforeinstallprompt` aktif, lengkap dengan panduan Safari iOS dan penyimpanan status tutup selama 7 hari.
- **Ikon Status Service Worker Dinamis (`.pwa-sw-btn`)**: ikon di bilah atas berubah otomatis mengikuti kondisi **Siap Offline**, **Bisa Diinstal**, **Terpasang**, **Offline**, atau **Pembaruan Tersedia** (ketuk untuk `SKIP_WAITING` & muat ulang).
- **Perlindungan Cache Offline (`sw.js` v12)**: pembaruan aplikasi tidak lagi menghapus cache `fun-tahfidh-offline-v1`.
- **Perbaikan Kontras Mode Gelap**: 10+ selektor berlatar `--navy-deep` dengan teks `#fff` kini konsisten terbaca.
- **Ikon Adaptif Android (`icon-512-maskable.png`)**: padding aman agar bulan sabit & ujung daun tidak terpotong di launcher Android.
- **Penyelarasan Data Juz & Qari**: Juz 6 (`19`), Juz 7 (`21`), Juz 10 (`19`), dan Juz 11 (`21`) selaras di `master-index.json`, `page-labels.json`, `generate-juz-data.js`, dan `generator-json.html`; `data/qaris.json` dibersihkan ke 4 qari dengan URL CDN terverifikasi.
- **Perbaikan Bug JS**: reset target 6 jam harian mengikuti tanggal lokal (WIB, bukan UTC), sanitasi HTML di pencarian bonus, throttle tulis `localStorage` tiap 10 detik, pemisahan level Doa Bonus & Sambung Halaman, perbaikan `linePoints`, dan penyempurnaan pencocokan suara Arab.

## Struktur Folder
```text
rinduQuran/
├── index.html
├── manifest.json
├── sw.js
├── generate-juz-data.js
├── generator-json.html
├── icon-192.png
├── icon-512.png
├── icon-512-maskable.png
├── assets/css/
│   ├── theme.css
│   ├── layout.css
│   ├── modes.css
│   └── ornamental_mosque_frame.svg
├── js/
│   ├── utils.js
│   ├── storage.js
│   ├── data-loader.js
│   ├── offline-manager.js
│   ├── audio-voice.js
│   ├── mode-baca.js
│   ├── mode-games.js
│   ├── pwa-install.js
│   └── app.js
└── data/
    ├── master-index.json
    ├── page-labels.json
    ├── qaris.json
    ├── info-updates.json
    ├── bonus-menu.json
    ├── doa-khotmil-quran.json
    ├── juz/              # Suntik manual: juz-01.json s.d. juz-30.json
    └── bonus/            # Suntik manual: doa-khotmil.json, doa-harian.json, fasholatan.json, tahlil.json
```

## Cara Menyiapkan Data Juz & Bonus
1. Salin file `juz-01.json` s.d. `juz-30.json` ke folder `data/juz/`.
2. Salin file koleksi bonus (`doa-khotmil.json`, `doa-harian.json`, `fasholatan.json`, `tahlil.json`) ke folder `data/bonus/`.
3. Untuk membangkitkan ulang data juz:
   - Via Browser: buka `generator-json.html`.
   - Via CLI Node.js: `node generate-juz-data.js 1 30` (atau `node generate-juz-data.js 30 30` untuk uji coba Juz 30).
