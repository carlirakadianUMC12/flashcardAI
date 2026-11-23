# Flashcard AI

Aplikasi flashcard dengan spaced repetition (algoritma SM-2) untuk membantu mahasiswa belajar
sedikit demi sedikit, bukan kebut semalam. Kartu dibuat dari catatan kuliah dengan AI
(Gemini gratis lewat Google AI Studio), atau otomatis masuk mode demo jika key belum diisi.

Backend: Python (FastAPI + SQLite). Frontend: HTML, CSS, dan JavaScript biasa, tanpa build step.

## Fitur

- **Deck** per mata kuliah, dengan kartu manual atau hasil AI.
- **Buat kartu dari catatan:** tempel teks, pilih jumlah dan tingkat kesulitan, periksa draf, edit, lalu simpan.
- **Mulai belajar:** kartu jatuh tempo ditampilkan terlama dulu. Nilai dengan Again, Hard, Good, atau Easy.
  Shortcut: Spasi untuk membalik, angka 1 sampai 4 untuk menilai.
- **Dashboard:** banner sapaan dengan jumlah kartu yang menunggu dan hari beruntun belajar, progres penguasaan
  (interval minimal 21 hari), akurasi 7 hari, grafik ulasan 7 hari, dan deck berupa kubus berwarna.

## Tampilan dan gerakan

Ikon SVG bergerak (lonceng bergetar saat ada kartu menunggu, api hari beruntun, piala, bintang berkilau),
angka dashboard yang naik pelan, grafik 3D yang tumbuh dari bawah, kubus deck dengan enam warna,
dan konfeti di akhir sesi belajar.

Lapisan 3D interaktif ditambahkan tanpa pustaka luar:

- **Latar berkedalaman:** kartu-kartu melayang di kanvas yang bergeser mengikuti kursor dan scroll.
- **Kemiringan mengikuti kursor:** banner, kartu statistik, deck, dan kartu masuk sedikit berputar ke arah kursor.
- **Kubus deck asli:** setiap deck punya kubus enam sisi yang berputar; kubus hiasan juga muncul di banner dan halaman masuk.
- **Kartu belajar yang bisa ditarik:** tarik kartu ke segala arah, lalu klik untuk membalik. Tombol penilaian tampil seperti tombol fisik.
- **Grafik bertingkat:** batang ulasan punya sisi dan atap sehingga terlihat seperti balok.

Semua dibuat dengan CSS dan JavaScript biasa tanpa file dari internet.
Jika sistem operasi mengaktifkan "reduce motion", semua gerakan 3D dan animasi dimatikan otomatis.

## Menjalankan (lokal)

Butuh Python 3.10 atau lebih baru.

Windows (PowerShell), di dalam folder proyek:
```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```
Jika PowerShell menolak mengaktifkan venv (pesan "running scripts is disabled"), lewati baris `Activate.ps1`
dan jalankan `pip` serta `python` langsung.

macOS / Linux:
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Buka http://127.0.0.1:8000 di browser. Data tersimpan di `flashcards.db`
(hapus file itu untuk mulai dari kosong).

## Mengaktifkan AI (Gemini, gratis)

1. Salin `.env.example` menjadi `.env`. Di PowerShell: `copy .env.example .env`.
2. Isi `OPENAI_API_KEY` dengan key dari Google AI Studio. Jangan beri spasi di sekitar tanda `=`.
3. Restart server. Di halaman "Buat kartu dari catatan", lencana akan berbunyi "Dibuat oleh AI (openai)".

Cek status kapan saja di `http://127.0.0.1:8000/api/ai-status`. Key tidak pernah ditampilkan di sana.

Jika muncul error "Model atau alamat API tidak ditemukan", nama model di `AI_MODEL` mungkin sudah berganti.
Lihat daftar model yang tersedia (ganti `KEY_KAMU`):
```powershell
Invoke-RestMethod "https://generativelanguage.googleapis.com/v1beta/openai/models" -Headers @{Authorization="Bearer KEY_KAMU"}
```

Jangan aktifkan billing di project Google Cloud, karena itu dapat menghilangkan tier gratis.

Tanpa key, aplikasi tetap berjalan dalam **mode demo**. Kartu demo ditandai tag "demo", dan kalimatnya
diubah menjadi pertanyaan sederhana. Mode ini hanya cadangan, bukan hasil AI.

## Data contoh untuk demo

Dashboard akan kosong jika kamu baru mulai. Untuk mengisi riwayat belajar 3 minggu secara instan:

```powershell
python -m scripts.seed_demo --reset
$env:DB_PATH="flashcards_demo.db"
python -m uvicorn app.main:app --reload
```

Skrip ini membuat `flashcards_demo.db` yang terpisah dari data asli kamu (`flashcards.db`).
Riwayat ulasan dihitung dengan algoritma SM-2 yang sama dengan aplikasi, sehingga angkanya konsisten.
Untuk kembali ke data asli, buka terminal baru dan jalankan server tanpa `DB_PATH`.

## Akun, masuk, dan lupa kata sandi

- **Daftar:** isi nama, email, dan kata sandi (minimal 8 karakter). Setiap akun hanya melihat deck dan kartunya sendiri.
- **Masuk:** sesi disimpan 14 hari di browser. Klik **Keluar** di kanan atas untuk menutup sesi.
- **Lupa kata sandi:** belum ada layanan email, jadi tautan reset **dicetak di jendela terminal tempat server berjalan**.
  Salin tautannya ke browser. Tautan berlaku 30 menit dan hanya bisa dipakai sekali.
- **Data lama:** deck yang dibuat sebelum fitur akun ada otomatis menjadi milik akun pertama yang mendaftar.
- **Akun demo** dari skrip data contoh: `demo@flashcard.local` / `demo12345`.

Kata sandi disimpan sebagai hash PBKDF2 dengan salt acak. Token sesi dan token reset hanya disimpan dalam bentuk SHA-256.
Jika aplikasi dijalankan di internet publik, tambahkan pengiriman email dan batas percobaan masuk sebelum digunakan.

## Menjalankan tes

```
pip install -r requirements-dev.txt
python -m pytest
```
Tes memakai database sementara dan tidak memanggil API, jadi data asli dan kuota AI aman.

## Struktur

```
app/main.py      rute API dan penyajian halaman
app/db.py        koneksi dan skema SQLite
app/sm2.py       algoritma SM-2 (fungsi murni)
app/auth.py      hash kata sandi, sesi, dan token reset
app/ai.py        generasi kartu: Gemini/OpenAI-compatible, Claude, atau mode demo
app/schemas.py   validasi input
static/          halaman (HTML, CSS, JS), termasuk fx3d.js untuk efek 3D
scripts/         skrip data contoh untuk demo
tests/           tes otomatis (112 tes)
```

## Keamanan dan batasan

- Jangan commit `.env` atau membagikan API key. Key tersimpan lokal di komputer kamu.
- Aplikasi ini untuk satu pengguna lokal dan belum memakai login.
- Tier gratis Gemini punya batas pemakaian per menit dan per hari. Catatan yang dikirim
  dapat dipakai Google untuk meningkatkan layanan, jadi jangan tempel data pribadi.
- Algoritma SM-2 standar: Hard, Good, dan Easy memberi jadwal yang sama pada ulasan pertama dan kedua.

## Checklist demo

1. Server berjalan dan `/api/ai-status` menampilkan `"provider":"openai"`.
2. Buat deck, lalu buat kartu dari catatan dan simpan.
3. Buka "Mulai belajar", nilai beberapa kartu, dan cek bahwa tanggal ulasan berubah.
4. Tunjukkan dashboard: jumlah jatuh tempo, grafik ulasan, dan akurasi.
5. Sebagai cadangan jika internet mati: matikan `.env` (ubah namanya), lalu tunjukkan mode demo.
6. Dashboard terisi dengan data contoh jika memakai `flashcards_demo.db` (lihat bagian data contoh).
