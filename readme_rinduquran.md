# rinduQuran (Fun Tahfidh)

> Teman belajar dan muraja'ah Al-Qur'an 15 baris yang praktis—bisa baca & tikrar, susun ayat, sambung halaman, dengarkan murottal, dan tetap jalan tanpa internet.

**rinduQuran** adalah aplikasi web ramah HP (bisa dipasang di layar utama seperti aplikasi biasa) yang dirancang untuk menemani santri, pengajar, dan siapa saja dalam membaca serta menjaga hafalan Al-Qur'an menggunakan acuan **Mushaf 15 Baris (Qur'an Kudus)**.

---

## ✨ Fitur Utama

* **Baca & Tikrar** — Membaca mushaf 15 baris dengan sorotan berjalan, ketuk ayat untuk melihat terjemahan & mengulang bacaan (`1x`, `2x`, atau terus-menerus `∞`), serta pencatat jumlah tikrar dan bintang progres.
* **Susun Ayat** — Latihan interaktif menyusun potongan ayat agar ingatan urutan bacaan semakin kuat.
* **Tasmi' Suara** — Latihan menyetor bacaan dengan mikrofon langsung di browser *(membutuhkan koneksi internet)*.
* **Sambung Halaman** — Melatih ingatan transisi dari akhir satu halaman ke awal halaman berikutnya dalam satu juz.
* **Penomoran Ganda Qur'an Kudus** — Menampilkan nomor halaman global di bagian atas (`0–603`) dan urutan halaman per juz di bagian bawah (`ke-1/20`, `2/20`, dst.).
* **Audio Murottal Multi-Qari** — Pilihan qari murottal dikelola terpisah lewat `data/qaris.json` sehingga mudah diganti kapan saja.
* **Bisa Dipakai Offline** — Juz yang sudah disimpan ke perangkat tetap bisa dibuka dan dipelajari saat tidak ada sinyal internet.
* **Multi-Profil Lokal** — Satu HP bisa dipakai bergantian dengan progres belajar yang tersimpan terpisah di perangkat.

---

## 📁 Struktur Folder Data

Agar rapi dan mudah dirawat, seluruh data disimpan dalam satu folder utama `data/`:

```text
data/
├── juz/                    # Paket data terpadu per juz (pages, sambungRows, translations)
│   ├── juz-01.json
│   ├── ...
│   └── juz-30.json
├── doa-khotmil-quran.json  # Teks & arti Doa Khotmil Qur'an
├── info-updates.json       # Catatan pembaruan fitur & pengumuman developer
├── master-index.json       # Daftar juz & informasi halaman awal
├── page-labels.json        # Pemetaan label atas (0–603) & urutan per juz
└── qaris.json              # Daftar pilihan qari murottal
```

---

## 🛠️ Cara Menyiapkan / Memperbarui Data

1. Buka file **`generator-json.html`** langsung di browser (tidak perlu install aplikasi tambahan).
2. Klik **🔍 Periksa Qari API** jika ingin melihat daftar qari resmi yang tersedia dari Quran.com API, lalu centang qari yang ingin digunakan.
3. Pilih rentang juz (misalnya `30` sampai `30` untuk uji coba, atau `1` sampai `30` untuk lengkap).
4. Klik **▶ Proses & Unduh JSON**.
5. Pindahkan file hasil unduhan ke folder yang sesuai:
   * `juz-01.json` s.d. `juz-30.json` → `data/juz/`
   * `master-index.json` dan `qaris.json` → `data/`

---

## 📱 Cara Memasang di HP (Seperti Aplikasi)

* **Android (Chrome):** Buka tautan aplikasi → ketuk menu titik tiga (⋮) → pilih **Tambahkan ke layar utama / Install app**.
* **iPhone / iPad (Safari):** Buka tautan aplikasi → ketuk tombol **Bagikan (Share)** → pilih **Tambahkan ke Layar Utama (Add to Home Screen)**.

---

## 🙏 Sumber Data & Penghargaan

* Teks mushaf 15 baris, terjemahan Kementerian Agama RI, dan audio murottal per ayat bersumber dari **Quran.com API v4**.
* Doa Khotmil Qur'an mengacu pada tradisi bacaan di lingkungan **BUQ Betengan**.

---

*Semoga bermanfaat untuk menemani perjalanan membaca dan menjaga hafalan Al-Qur'an.*