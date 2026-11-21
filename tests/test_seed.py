from datetime import datetime

from app import db
from scripts import seed_demo


def fill_test_db(client):
    """Isi database uji untuk pengguna yang sedang masuk."""
    uid = client.get("/api/auth/me").json()["id"]
    conn = db.get_conn()
    summary = seed_demo.build_demo(conn, uid)
    conn.close()
    return summary


def test_seed_membuat_data_sesuai_jumlah(client):
    s = fill_test_db(client)
    assert s["decks"] == 3
    assert s["cards"] == 24
    assert s["reviews"] > 24  # setiap kartu punya lebih dari satu ulasan


def test_seed_menghasilkan_kartu_jatuh_tempo_dan_dikuasai(client):
    s = fill_test_db(client)
    assert s["due_today"] >= seed_demo.DUE_TODAY_COUNT
    assert s["mastered"] >= 1


def test_seed_tidak_ada_ulasan_di_masa_depan(client):
    fill_test_db(client)
    conn = db.get_conn()
    newest = conn.execute("SELECT MAX(reviewed_at) FROM reviews").fetchone()[0]
    conn.close()
    assert newest <= datetime.now().isoformat(timespec="seconds")


def test_dashboard_terisi_setelah_seed(client):
    fill_test_db(client)
    s = client.get("/api/stats").json()
    assert s["total_cards"] == 24
    assert s["due_today"] >= 1
    assert sum(d["count"] for d in s["reviews_7d"]) > 0
    assert s["correct_rate_7d"] is not None


def test_seed_deterministik(client):
    first = fill_test_db(client)
    conn = db.get_conn()
    with conn:
        conn.execute("DELETE FROM reviews")
        conn.execute("DELETE FROM cards")
        conn.execute("DELETE FROM decks")
    conn.close()
    assert fill_test_db(client) == first


def test_seed_menolak_menulis_ke_database_asli_tanpa_force(tmp_path, monkeypatch):
    monkeypatch.setattr(seed_demo, "REAL_DB", tmp_path / "flashcards.db")
    code = seed_demo.main(["--db", str(tmp_path / "flashcards.db")])
    assert code == 1
    assert not (tmp_path / "flashcards.db").exists()


def test_seed_tidak_menimpa_tanpa_reset(tmp_path):
    target = tmp_path / "demo.db"
    assert seed_demo.main(["--db", str(target)]) == 0
    assert seed_demo.main(["--db", str(target)]) == 1
    assert seed_demo.main(["--db", str(target), "--reset"]) == 0
