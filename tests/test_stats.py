from datetime import date, timedelta

from app import db


def make_deck(client):
    return client.post("/api/decks", json={"name": "Basis Data"}).json()["id"]


def make_card(client, deck_id, question="Q?"):
    r = client.post(f"/api/decks/{deck_id}/cards",
                    json={"cards": [{"question": question, "answer": "A"}]})
    return r.json()["cards"][0]["id"]


def run_sql(sql, params=()):
    conn = db.get_conn()
    with conn:
        conn.execute(sql, params)
    conn.close()


def test_statistik_kosong(client):
    s = client.get("/api/stats").json()
    assert s["total_cards"] == 0 and s["due_today"] == 0
    assert s["mastered"] == 0 and s["mastered_pct"] == 0
    assert s["correct_rate_7d"] is None
    assert len(s["reviews_7d"]) == 7
    assert all(d["count"] == 0 for d in s["reviews_7d"])


def test_hitung_total_dan_jatuh_tempo(client):
    did = make_deck(client)
    make_card(client, did, "a")
    make_card(client, did, "b")
    nanti = make_card(client, did, "c")
    run_sql("UPDATE cards SET due_date = ? WHERE id = ?",
            ((date.today() + timedelta(days=3)).isoformat(), nanti))
    s = client.get("/api/stats").json()
    assert s["total_cards"] == 3 and s["due_today"] == 2


def test_dikuasai_jika_interval_minimal_21_hari(client):
    did = make_deck(client)
    belum = make_card(client, did, "belum")
    sudah = make_card(client, did, "sudah")
    run_sql("UPDATE cards SET interval_days = 20 WHERE id = ?", (belum,))
    run_sql("UPDATE cards SET interval_days = 21 WHERE id = ?", (sudah,))
    s = client.get("/api/stats").json()
    assert s["mastered"] == 1 and s["mastered_pct"] == 50


def test_ulasan_hari_ini_masuk_grafik(client):
    cid = make_card(client, make_deck(client))
    client.post(f"/api/cards/{cid}/review", json={"rating": 3})
    client.post(f"/api/cards/{cid}/review", json={"rating": 3})
    s = client.get("/api/stats").json()
    assert s["reviews_7d"][-1] == {"date": date.today().isoformat(), "count": 2}
    assert s["correct_rate_7d"] == 1.0


def test_akurasi_menganggap_again_sebagai_salah(client):
    cid = make_card(client, make_deck(client))
    for rating in (3, 3, 1):
        client.post(f"/api/cards/{cid}/review", json={"rating": rating})
    assert client.get("/api/stats").json()["correct_rate_7d"] == 0.67


def test_ulasan_lebih_dari_7_hari_tidak_dihitung(client):
    cid = make_card(client, make_deck(client))
    lama = (date.today() - timedelta(days=10)).isoformat() + "T09:00:00"
    run_sql(
        "INSERT INTO reviews (card_id, rating, reviewed_at, interval_after, ease_after) VALUES (?, 3, ?, 1, 2.5)",
        (cid, lama),
    )
    s = client.get("/api/stats").json()
    assert all(d["count"] == 0 for d in s["reviews_7d"])
    assert s["correct_rate_7d"] is None


def test_grafik_urut_dari_terlama_sampai_hari_ini(client):
    dates = [d["date"] for d in client.get("/api/stats").json()["reviews_7d"]]
    assert dates == sorted(dates)
    assert dates[-1] == date.today().isoformat()
    assert len(dates) == 7
