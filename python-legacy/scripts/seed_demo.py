"""Isi database dengan data contoh untuk demo: deck, kartu, dan riwayat ulasan 3 minggu.

Riwayat ulasan disimulasikan memakai algoritma SM-2 yang sama dengan aplikasi,
jadi jadwal dan statistik di dashboard konsisten. Data bersifat acak tetapi
berulang (seed tetap), sehingga hasilnya sama setiap kali dijalankan.

Cara pakai, dari folder proyek:
    python -m scripts.seed_demo --reset

Lalu jalankan aplikasi memakai database demo:
    PowerShell:   $env:DB_PATH="flashcards_demo.db"; python -m uvicorn app.main:app --reload
    macOS/Linux:  DB_PATH=flashcards_demo.db python -m uvicorn app.main:app --reload

Database asli (flashcards.db) tidak akan disentuh. Untuk memaksa, tambahkan --force.
"""
import argparse
import os
import random
import sqlite3
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

from app import auth, db, sm2

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DEMO_DB = ROOT / "flashcards_demo.db"
DEMO_EMAIL = "demo@flashcard.local"
DEMO_PASSWORD = "demo12345"
REAL_DB = ROOT / "flashcards.db"
SEED = 42
DAYS_OF_HISTORY = 25
DUE_TODAY_COUNT = 4  # kartu yang sengaja dibuat jatuh tempo hari ini

# (pertanyaan, jawaban, topik) per deck
DECKS = {
    "Pemrograman Berbasis Platform": [
        ("Apa itu pemrograman berbasis platform?",
         "Pendekatan pengembangan perangkat lunak yang memanfaatkan fitur, API, dan ekosistem spesifik dari sebuah platform target.",
         "Definisi PBP"),
        ("Mengapa pengembang memilih pendekatan native?",
         "Native menawarkan performa optimal dan akses penuh ke fitur hardware serta sistem operasi.",
         "Strategi Pengembangan"),
        ("Apa tujuan pemisahan tanggung jawab (Separation of Concerns)?",
         "Memisahkan lapisan UI, logika bisnis, dan akses data agar kode lebih mudah diuji dan dirawat.",
         "Arsitektur Aplikasi"),
        ("Mengapa prinsip least privilege penting?",
         "Aplikasi hanya meminta izin yang benar-benar dibutuhkan untuk mengurangi risiko keamanan.",
         "Keamanan"),
        ("Apa yang perlu diperhatikan pada lifecycle aplikasi?",
         "Aplikasi berpindah antara status aktif, latar belakang, dan dihentikan, sehingga state harus disimpan dengan benar.",
         "Lifecycle Aplikasi"),
        ("Apa fungsi API platform?",
         "Menyediakan fungsi siap pakai, seperti kamera atau penyimpanan, agar pengembang tidak menulis ulang dari nol.",
         "Definisi PBP"),
        ("Apa risiko pendekatan cross-platform?",
         "Performa bisa lebih rendah dan akses ke fitur khusus platform terkadang terbatas.",
         "Strategi Pengembangan"),
        ("Mengapa kebocoran memori perlu dicegah?",
         "Memori yang tidak dilepas menumpuk dan membuat aplikasi melambat atau berhenti.",
         "Performa"),
    ],
    "Basis Data": [
        ("Apa itu PRIMARY KEY?",
         "Kolom yang nilainya unik dan tidak boleh kosong untuk setiap baris.",
         "SQL"),
        ("Apa fungsi FOREIGN KEY?",
         "Menghubungkan satu tabel ke primary key tabel lain untuk menjaga konsistensi data.",
         "Relasi"),
        ("Apa tujuan normalisasi?",
         "Mengurangi duplikasi data dan anomali saat menambah, mengubah, atau menghapus data.",
         "Normalisasi"),
        ("Apa itu indeks?",
         "Struktur tambahan yang mempercepat pencarian data, dengan biaya ruang dan saat penulisan.",
         "Indeks"),
        ("Apa perbedaan INNER JOIN dan LEFT JOIN?",
         "INNER JOIN hanya mengambil baris yang cocok di kedua tabel; LEFT JOIN tetap mengambil semua baris tabel kiri.",
         "SQL"),
        ("Apa itu transaksi?",
         "Sekumpulan operasi yang berhasil seluruhnya atau dibatalkan seluruhnya.",
         "Transaksi"),
        ("Apa fungsi GROUP BY?",
         "Mengelompokkan baris berdasarkan nilai kolom agar bisa dihitung agregatnya, seperti COUNT atau SUM.",
         "SQL"),
        ("Apa itu ACID?",
         "Atomicity, Consistency, Isolation, dan Durability: empat sifat transaksi yang andal.",
         "Transaksi"),
    ],
    "Interaksi Manusia dan Komputer": [
        ("Apa itu usability?",
         "Seberapa mudah suatu produk dipelajari, dipakai, dan memberi kepuasan bagi penggunanya.",
         "Dasar IMK"),
        ("Apa prinsip visibility of system status?",
         "Sistem selalu memberi tahu pengguna apa yang sedang terjadi lewat umpan balik yang tepat waktu.",
         "Heuristik Nielsen"),
        ("Apa itu user persona?",
         "Gambaran fiktif namun berbasis riset tentang pengguna target, termasuk tujuan dan kebiasaannya.",
         "Riset Pengguna"),
        ("Mengapa pengujian dengan pengguna penting?",
         "Pengguna sering menemukan masalah yang tidak terlihat oleh pengembang.",
         "Evaluasi"),
        ("Apa itu affordance?",
         "Petunjuk visual yang menunjukkan bagaimana suatu elemen dapat digunakan.",
         "Dasar IMK"),
        ("Apa fungsi prototipe?",
         "Membantu menguji ide dengan biaya murah sebelum produk dibangun penuh.",
         "Proses Desain"),
        ("Apa itu Fitts's Law?",
         "Waktu mencapai target bergantung pada jarak dan ukurannya; target besar dan dekat lebih cepat dicapai.",
         "Dasar IMK"),
        ("Apa itu error prevention?",
         "Mencegah kesalahan lebih baik daripada hanya menyediakan pesan kesalahan yang jelas.",
         "Heuristik Nielsen"),
    ],
}

# Peluang tiap rating. Sengaja condong ke Good agar riwayatnya realistis.
RATING_WEIGHTS = [(1, 0.12), (2, 0.10), (3, 0.55), (4, 0.23)]


def _pick_rating(rng: random.Random) -> int:
    roll = rng.random()
    acc = 0.0
    for rating, weight in RATING_WEIGHTS:
        acc += weight
        if roll < acc:
            return rating
    return 4


def _review_stamp(rng: random.Random, day: date, now: datetime) -> datetime:
    """Waktu ulasan acak di hari itu, tetapi tidak pernah melewati waktu sekarang."""
    stamp = datetime.combine(day, datetime.min.time()).replace(
        hour=rng.randint(8, 21), minute=rng.randint(0, 59), second=0
    )
    return min(stamp, now)


def _simulate_card(rng: random.Random, start: date, today: date, now: datetime):
    """Jalankan SM-2 dari hari `start` sampai melewati hari ini. Kembalikan riwayat dan status akhir."""
    state = sm2.CardState()
    cursor = start
    reviews = []
    while cursor <= today and len(reviews) < 40:
        rating = _pick_rating(rng)
        stamp = _review_stamp(rng, cursor, now)
        state, due = sm2.schedule(state, rating, cursor)
        reviews.append((rating, stamp, state))
        cursor = due
    return state, cursor, reviews


def build_demo(conn: sqlite3.Connection, user_id: int, today: date | None = None,
               now: datetime | None = None) -> dict:
    """Isi database yang sudah memiliki skema. Mengembalikan ringkasan untuk ditampilkan."""
    today = today or date.today()
    now = now or datetime.now()
    rng = random.Random(SEED)

    all_cards = []  # (deck_id, card_id) untuk pemilihan kartu jatuh tempo
    with conn:
        for deck_name, cards in DECKS.items():
            created = (today - timedelta(days=DAYS_OF_HISTORY + 5)).isoformat() + "T08:00:00"
            cur = conn.execute(
                "INSERT INTO decks (user_id, name, created_at) VALUES (?, ?, ?)", (user_id, deck_name, created)
            )
            deck_id = cur.lastrowid

            for question, answer, tag in cards:
                start = today - timedelta(days=rng.randint(0, DAYS_OF_HISTORY))
                state, due, reviews = _simulate_card(rng, start, today, now)
                last_reviewed = reviews[-1][1].isoformat(timespec="seconds") if reviews else None

                cur = conn.execute(
                    """INSERT INTO cards (deck_id, question, answer, tag, ease, interval_days,
                                          repetitions, due_date, last_reviewed, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (deck_id, question, answer, tag, state.ease, state.interval_days,
                     state.repetitions, due.isoformat(), last_reviewed,
                     datetime.combine(start, datetime.min.time()).isoformat(timespec="seconds")),
                )
                card_id = cur.lastrowid
                all_cards.append(card_id)

                for rating, stamp, after in reviews:
                    conn.execute(
                        """INSERT INTO reviews (card_id, rating, reviewed_at, interval_after, ease_after)
                           VALUES (?, ?, ?, ?, ?)""",
                        (card_id, rating, stamp.isoformat(timespec="seconds"),
                         after.interval_days, after.ease),
                    )

        # Buat beberapa kartu jatuh tempo hari ini agar dashboard tidak kosong.
        for card_id in rng.sample(all_cards, DUE_TODAY_COUNT):
            conn.execute("UPDATE cards SET due_date = ? WHERE id = ?", (today.isoformat(), card_id))

    return summarize(conn, today)


def ensure_demo_user(conn: sqlite3.Connection) -> int:
    """Buat akun demo jika belum ada, lalu kembalikan id-nya."""
    row = conn.execute("SELECT id FROM users WHERE email = ?", (DEMO_EMAIL,)).fetchone()
    if row:
        return row["id"]
    with conn:
        cur = conn.execute(
            "INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (DEMO_EMAIL, "Mahasiswa Demo", auth.hash_password(DEMO_PASSWORD),
             datetime.now().isoformat(timespec="seconds")),
        )
    return cur.lastrowid


def summarize(conn: sqlite3.Connection, today: date) -> dict:
    def one(sql, params=()):
        return conn.execute(sql, params).fetchone()[0]

    return {
        "decks": one("SELECT COUNT(*) FROM decks"),
        "cards": one("SELECT COUNT(*) FROM cards"),
        "reviews": one("SELECT COUNT(*) FROM reviews"),
        "due_today": one("SELECT COUNT(*) FROM cards WHERE due_date <= ?", (today.isoformat(),)),
        "mastered": one("SELECT COUNT(*) FROM cards WHERE interval_days >= 21"),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Isi database demo dengan data contoh.")
    parser.add_argument("--db", default=str(DEFAULT_DEMO_DB), help="lokasi database demo")
    parser.add_argument("--reset", action="store_true", help="hapus database demo lalu isi ulang")
    parser.add_argument("--force", action="store_true", help="izinkan menulis ke flashcards.db (data asli)")
    args = parser.parse_args(argv)

    target = Path(args.db).resolve()
    if target == REAL_DB.resolve() and not args.force:
        print("Dibatalkan: ini database asli (flashcards.db). Pakai database demo, atau tambahkan --force.")
        return 1
    if target.exists():
        if not args.reset:
            print(f"{target.name} sudah ada. Tambahkan --reset untuk mengisi ulang dari awal.")
            return 1
        target.unlink()

    conn = sqlite3.connect(target)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(db.SCHEMA)
    user_id = ensure_demo_user(conn)
    summary = build_demo(conn, user_id)
    conn.close()

    print(f"Database demo siap: {target.name}")
    print(f"  deck: {summary['decks']}, kartu: {summary['cards']}, riwayat ulasan: {summary['reviews']}")
    print(f"  jatuh tempo hari ini: {summary['due_today']}, dikuasai: {summary['mastered']}")
    print("Jalankan aplikasi dengan DB_PATH=" + target.name + " agar memakai data ini.")
    print(f"Masuk dengan: {DEMO_EMAIL} / {DEMO_PASSWORD}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
