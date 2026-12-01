Flashcard AI

Aplikasi web full-stack untuk membuat dan mempelajari kartu hafalan (flashcard) secara otomatis dari catatan maupun dokumen kuliah (PDF, DOCX, PPTX) dengan sistem penjadwalan ulang pintar berbasis algoritma SM-2 Spaced Repetition.

Fitur Utama

Manajemen Deck & Kartu (CRUD Penuh): Buat, lihat, ubah, dan hapus deck mata kuliah serta kartu pertanyaan-jawaban dengan label topik (tag).

Generator Kartu Berbasis AI & Dokumen: Ekstrak materi dari catatan teks atau file .pdf, .docx, dan .pptx, lalu ubah menjadi draf flashcard secara otomatis (mendukung Claude, OpenAI/Gemini/Groq, serta Mode Demo tanpa API key).

Spaced Repetition (SM-2): Penjadwalan ulang kartu otomatis berdasarkan tingkat penguasaan (Again, Hard, Good, Easy) dengan batas interval maksimal 365 hari, dilengkapi mode Cram untuk latihan menjelang ujian.

Statistik Belajar & Streak: Pantau jumlah kartu jatuh tempo, tingkat penguasaan, grafik ulasan 7 hari terakhir, dan rangkaian hari belajar beruntun (streak).

Ekspor & Impor Deck: Cadangkan atau bagikan deck dalam format file JSON.

Autentikasi Aman: Registrasi, login, dan reset kata sandi menggunakan sesi cookie httpOnly dan hashing PBKDF2-SHA256.

Teknologi yang Digunakan

Frontend: React 19, React Router, Vite, CSS Responsif (Mobile & Desktop)

Backend: Node.js (>= 20), Express 5, Cookie Parser

Database: MongoDB & Mongoose 9 (mendukung MongoDB lokal, MongoDB Atlas, maupun mongodb-memory-server)

Prasyarat Sistem

Pastikan perangkat Anda sudah terpasang:

Node.js versi 20 atau lebih baru (node -v)

npm (npm -v)

MongoDB (opsional jika menggunakan perintah npm run demo:memory)

Cara Instalasi

Masuk ke direktori proyek:

cd flashcard-ai


Instal dependensi untuk root, server, dan client:
Jalankan perintah berikut di terminal:

npm install
npm --prefix server install
npm --prefix client install


(Atau masuk ke masing-masing folder server/ dan client/ lalu jalankan npm install).

Konfigurasi Environment (.env):
Buat file .env di dalam folder server/ (atau di akar proyek) dengan isi sebagai berikut:

PORT=4000
NODE_ENV=development
APP_URL=http://localhost:4000
MONGODB_URI=mongodb://127.0.0.1:27017/flashcard_ai

# Opsional: Isi salah satu API Key di bawah untuk mengaktifkan AI sungguhan.
# Jika dikosongkan, aplikasi otomatis berjalan dalam Mode Demo.
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
AI_MODEL=


Cara Menjalankan Aplikasi

Anda dapat memilih salah satu dari tiga mode berikut sesuai kebutuhan:

1. Mode Demo Cepat (Tanpa Instal MongoDB)

Cocok untuk mencoba aplikasi atau presentasi secara langsung tanpa perlu menjalankan layanan MongoDB secara manual (menggunakan database sementara di memori):

Pastikan UI sudah di-build terlebih dahulu:

npm --prefix client run build


Jalankan server demo in-memory:

npm --prefix server run demo:memory


Buka browser dan akses http://localhost:4000.

2. Mode Pengembangan (Development)

Gunakan mode ini saat mengedit kode React agar perubahan tampilan langsung terlihat otomatis (hot-reload):

Terminal 1 — Jalankan Backend (API Express):
(Pastikan MongoDB lokal atau Atlas sudah aktif)

npm --prefix server run dev


Terminal 2 — Jalankan Frontend (Vite Dev Server):

npm --prefix client run dev


Buka browser dan akses http://localhost:5173.

3. Mode Produksi (Single Port)

Menjalankan aplikasi penuh dalam satu alamat (http://localhost:4000) di mana Express menyajikan hasil build React sekaligus API:

Build aplikasi React:

npm --prefix client run build


Jalankan server:

npm --prefix server start


Buka browser dan akses http://localhost:4000.

Skrip Tambahan (Seeding & Pengujian)

Mengisi Data Contoh (Seed Database):
Membuat akun demo beserta 3 deck mata kuliah dan riwayat belajar 21 hari terakhir:

npm --prefix server run seed


Email Demo: demo@flashcard.local

Kata Sandi: demo12345

Menjalankan Pengujian Otomatis (End-to-End Smoke Test):
Menguji seluruh alur API (autentikasi, CRUD deck & kartu, penjadwalan SM-2, statistik, dan ekspor/impor) secara otomatis menggunakan database sementara:

npm --prefix server run smoke