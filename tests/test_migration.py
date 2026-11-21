import sqlite3

from fastapi.testclient import TestClient

from app import db

LEGACY_SCHEMA = """
CREATE TABLE decks (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL);
CREATE TABLE cards (id INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    question TEXT NOT NULL, answer TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '',
    ease REAL NOT NULL DEFAULT 2.5, interval_days INTEGER NOT NULL DEFAULT 0,
    repetitions INTEGER NOT NULL DEFAULT 0, due_date TEXT NOT NULL,
    last_reviewed TEXT, created_at TEXT NOT NULL);
CREATE TABLE reviews (id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL, reviewed_at TEXT NOT NULL,
    interval_after INTEGER NOT NULL, ease_after REAL NOT NULL);
"""


def buat_database_lama(path):
    conn = sqlite3.connect(path)
    conn.executescript(LEGACY_SCHEMA)
    conn.execute("INSERT INTO decks (name, created_at) VALUES ('Basis Data', '2026-01-01T00:00:00')")
    conn.execute("""INSERT INTO cards (deck_id, question, answer, tag, due_date, created_at)
                    VALUES (1, 'Q lama', 'A lama', 'SQL', '2026-01-01', '2026-01-01T00:00:00')""")
    conn.execute("""INSERT INTO reviews (card_id, rating, reviewed_at, interval_after, ease_after)
                    VALUES (1, 3, '2026-01-02T10:00:00', 1, 2.5)""")
    conn.commit()
    conn.close()


def test_database_lama_dimigrasi_dan_data_aman(tmp_path, monkeypatch):
    path = tmp_path / "lama.db"
    monkeypatch.setenv("DB_PATH", str(path))
    buat_database_lama(path)

    from app.main import app
    with TestClient(app) as c:
        r = c.post("/api/auth/register", json={"email": "pemilik@example.com", "password": "rahasia123"})
        assert r.status_code == 201
        decks = c.get("/api/decks").json()
        assert [d["name"] for d in decks] == ["Basis Data"]
        assert decks[0]["card_count"] == 1
        kartu = c.get(f"/api/decks/{decks[0]['id']}/cards").json()
        assert kartu[0]["question"] == "Q lama"
        assert c.get("/api/stats").json()["correct_rate_7d"] is None  # ulasan lama di luar 7 hari

    conn = sqlite3.connect(path)
    cols = [row[1] for row in conn.execute("PRAGMA table_info(decks)")]
    assert "user_id" in cols
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    assert conn.execute("SELECT COUNT(*) FROM reviews").fetchone()[0] == 1
    conn.close()


def test_init_db_aman_dipanggil_berulang(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "x.db"))
    db.init_db()
    db.init_db()


def test_pengguna_kedua_tidak_mewarisi_deck_lama(tmp_path, monkeypatch):
    path = tmp_path / "lama.db"
    monkeypatch.setenv("DB_PATH", str(path))
    buat_database_lama(path)

    from app.main import app
    with TestClient(app) as c:
        c.post("/api/auth/register", json={"email": "pertama@example.com", "password": "rahasia123"})
        c.post("/api/auth/logout")
        c.post("/api/auth/register", json={"email": "kedua@example.com", "password": "rahasia123"})
        assert c.get("/api/decks").json() == []
