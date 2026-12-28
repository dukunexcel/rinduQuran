# Peta Ayat Mirip — 30 Juz (PWA)

Aplikasi web mobile-first untuk membaca & murajaah **837 kelompok ayat mutasyabihat** (Juz 1–30) berdasarkan PDF *Peta Ayat Mirip* karya Ibnul Fadani.

## Cara Upload ke GitHub Pages (Tanpa Coding)
1. Buat repository baru di GitHub (misalnya `peta-ayat-mirip`).
2. Ekstrak file ZIP ini, lalu upload seluruh isinya (`index.html`, `manifest.json`, `sw.js`, dan folder `data/`) ke repository tersebut.
3. Buka tab **Settings → Pages**.
4. Pada bagian **Build and deployment**, pilih Branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
5. Tunggu ±1 menit, aplikasi langsung aktif di `https://<username>.github.io/peta-ayat-mirip/` dan bisa di-install ke layar utama HP.

## Fitur Utama
- Lengkap **Juz 1–30** (837 kelompok, 1.888 referensi ayat unik).
- Teks Arab Mushaf Utsmani dimuat **per surah** (bukan per ayat) dengan retry otomatis & cache lokal agar bebas error rate-limit.
- Sorotan warna **A–G** menggunakan algoritma urutan kata **LCS (Longest Common Subsequence)**.
- Pencarian, filter (*Semua*, *Ditandai*, *Sudah Hafal*, *Belum Hafal*), **Uji Ingatan** (blur Kunci Ingatan), pengatur ukuran font Arab, dan mode Terang/Gelap.
