from datetime import date, timedelta

from app import db


def make_card(client):
    did = client.post("/api/decks", json={"name": "Basis Data"}).json()["id"]
    r = client.post(f"/api/decks/{did}/cards", json={"cards": [{"question": "Q", "answer": "A"}]})
    return r.json()["cards"][0]["id"]


def review_on(card_id, days_ago):
    """Sisipkan ulasan pada hari tertentu (days_ago hari lalu)."""
    stamp = (date.today() - timedelta(days=days_ago)).isoformat() + "T10:00:00"
    conn = db.get_conn()
    with conn:
        conn.execute(
            "INSERT INTO reviews (card_id, rating, reviewed_at, interval_after, ease_after) VALUES (?, 3, ?, 1, 2.5)",
            (card_id, stamp),
        )
    conn.close()


def streak(client):
    s = client.get("/api/stats").json()
    return s["streak_days"], s["reviewed_today"]


def test_tanpa_ulasan_streak_nol(client):
    make_card(client)
    assert streak(client) == (0, False)


def test_ulasan_hari_ini_streak_satu(client):
    cid = make_card(client)
    client.post(f"/api/cards/{cid}/review", json={"rating": 3})
    assert streak(client) == (1, True)


def test_tiga_hari_berturut_turut(client):
    cid = make_card(client)
    for ago in (0, 1, 2):
        review_on(cid, ago)
    assert streak(client) == (3, True)


def test_celah_satu_hari_memutus_rangkaian(client):
    cid = make_card(client)
    for ago in (0, 1, 3, 4):
        review_on(cid, ago)
    assert streak(client)[0] == 2


def test_rangkaian_hidup_jika_kemarin_belajar_tetapi_hari_ini_belum(client):
    cid = make_card(client)
    for ago in (1, 2):
        review_on(cid, ago)
    assert streak(client) == (2, False)


def test_rangkaian_putus_jika_terakhir_belajar_dua_hari_lalu(client):
    cid = make_card(client)
    review_on(cid, 2)
    assert streak(client) == (0, False)


def test_banyak_ulasan_dalam_sehari_dihitung_satu_hari(client):
    cid = make_card(client)
    for _ in range(5):
        review_on(cid, 0)
    assert streak(client)[0] == 1
