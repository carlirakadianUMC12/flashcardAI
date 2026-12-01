"""Koneksi SQLite, skema, dan migrasi untuk database dari versi sebelum login.

Migrasi berjalan otomatis saat server dinyalakan. Data lama tidak hilang: deck lama
dimiliki oleh akun pertama yang mendaftar.
"""
import os
import sqlite3
from pathlib import Path

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "flashcards.db"

# Definisi deck versi sekarang. Dipakai juga saat membangun ulang tabel lama.
DECKS_TABLE = """
CREATE TABLE IF NOT EXISTS {name} (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL COLLATE NOCASE,
    created_at  TEXT NOT NULL,
    UNIQUE(user_id, name)
);
"""

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name           TEXT NOT NULL DEFAULT '',
    password_hash  TEXT NOT NULL,
    created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,               -- SHA-256 dari token; token asli hanya ada di cookie
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash  TEXT NOT NULL UNIQUE,           -- SHA-256 dari token reset
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  TEXT NOT NULL,
    used_at     TEXT
);

""" + DECKS_TABLE.format(name="decks") + """

CREATE TABLE IF NOT EXISTS cards (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id        INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    question       TEXT NOT NULL,
    answer         TEXT NOT NULL,
    tag            TEXT NOT NULL DEFAULT '',
    ease           REAL NOT NULL DEFAULT 2.5,
    interval_days  INTEGER NOT NULL DEFAULT 0,
    repetitions    INTEGER NOT NULL DEFAULT 0,
    due_date       TEXT NOT NULL,           -- format YYYY-MM-DD
    last_reviewed  TEXT,
    created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(due_date);
CREATE INDEX IF NOT EXISTS idx_cards_deck ON cards(deck_id);

CREATE TABLE IF NOT EXISTS reviews (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id         INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    rating          INTEGER NOT NULL,       -- 1=Again 2=Hard 3=Good 4=Easy
    reviewed_at     TEXT NOT NULL,
    interval_after  INTEGER NOT NULL,
    ease_after      REAL NOT NULL
);
"""


def get_conn() -> sqlite3.Connection:
    """Buka koneksi baru. Tutup sendiri setelah selesai dipakai."""
    path = os.environ.get("DB_PATH", str(DEFAULT_DB_PATH))
    # check_same_thread=False: FastAPI menjalankan rute sinkron di thread pool.
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")  # wajib agar ON DELETE CASCADE jalan
    return conn


def _migrate_decks(conn: sqlite3.Connection) -> None:
    """Tambahkan kepemilikan deck (user_id) pada database lama.

    SQLite tidak bisa mengubah UNIQUE pada tabel yang sudah ada, jadi tabel dibangun
    ulang dengan langkah resmi SQLite: buat tabel baru, salin, hapus lama, ganti nama.
    """
    cols = {row["name"] for row in conn.execute("PRAGMA table_info(decks)").fetchall()}
    if "user_id" in cols:
        return

    conn.execute("PRAGMA foreign_keys = OFF")  # harus di luar transaksi
    try:
        conn.executescript(
            "BEGIN;"
            + DECKS_TABLE.format(name="decks_new")
            + "INSERT INTO decks_new (id, name, created_at) SELECT id, name, created_at FROM decks;"
            + "DROP TABLE decks;"
            + "ALTER TABLE decks_new RENAME TO decks;"
            + "COMMIT;"
        )
    except Exception:
        if conn.in_transaction:
            conn.rollback()
        raise
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


def init_db() -> None:
    """Buat tabel jika belum ada, lalu migrasi bila perlu. Aman dipanggil berulang."""
    conn = get_conn()
    try:
        conn.executescript(SCHEMA)
        _migrate_decks(conn)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_decks_user ON decks(user_id)")
        conn.commit()
    finally:
        conn.close()
