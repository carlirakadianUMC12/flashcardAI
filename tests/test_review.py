from datetime import date, timedelta

from app import db


def make_deck(client, name="Basis Data"):
    return client.post("/api/decks", json={"name": name}).json()["id"]


def make_card(client, deck_id, question="Q?"):
    r = client.post(f"/api/decks/{deck_id}/cards",
                    json={"cards": [{"question": question, "answer": "A"}]})
    return r.json()["cards"][0]["id"]


def set_due(card_id, iso):
    conn = db.get_conn()
    with conn:
        conn.execute("UPDATE cards SET due_date = ? WHERE id = ?", (iso, card_id))
    conn.close()


def review(client, card_id, rating):
    return client.post(f"/api/cards/{card_id}/review", json={"rating": rating})


# ---------- penilaian ----------

def test_good_memperbarui_kartu_dan_mencatat_riwayat(client):
    cid = make_card(client, make_deck(client))
    r = review(client, cid, 3)
    assert r.status_code == 200
    body = r.json()
    assert body["interval_days"] == 1 and body["repetitions"] == 1
    assert body["due_date"] == (date.today() + timedelta(days=1)).isoformat()

    conn = db.get_conn()
    riwayat = conn.execute("SELECT rating, interval_after FROM reviews WHERE card_id = ?", (cid,)).fetchall()
    conn.close()
    assert [tuple(x) for x in riwayat] == [(3, 1)]


def test_good_lalu_good_interval_1_lalu_6_hari(client):
    cid = make_card(client, make_deck(client))
    review(client, cid, 3)
    body = review(client, cid, 3).json()
    assert body["interval_days"] == 6
    assert body["due_date"] == (date.today() + timedelta(days=6)).isoformat()


def test_again_mengulang_dari_awal(client):
    cid = make_card(client, make_deck(client))
    review(client, cid, 3)
    review(client, cid, 3)
    body = review(client, cid, 1).json()
    assert body["repetitions"] == 0 and body["interval_days"] == 1


def test_easy_menaikkan_ease(client):
    cid = make_card(client, make_deck(client))
    body = review(client, cid, 4).json()
    assert body["ease"] == 2.6


def test_rating_di_luar_1_sampai_4_ditolak(client):
    cid = make_card(client, make_deck(client))
    assert review(client, cid, 0).status_code == 422
    assert review(client, cid, 5).status_code == 422


def test_review_kartu_tidak_ada_404(client):
    assert review(client, 999, 3).status_code == 404


def test_review_menghilangkan_kartu_dari_antrean_hari_ini(client):
    did = make_deck(client)
    cid = make_card(client, did)
    assert len(client.get("/api/study").json()) == 1
    review(client, cid, 3)
    assert client.get("/api/study").json() == []


def test_review_mengembalikan_preview_untuk_tombol_berikutnya(client):
    cid = make_card(client, make_deck(client))
    review(client, cid, 3)
    preview = review(client, cid, 3).json()["preview_days"]
    assert preview["again"] == 1
    # SM-2 standar: Hard, Good, Easy (kualitas 3-5) berbagi interval yang sama;
    # bedanya hanya pada faktor ease untuk ulasan berikutnya.
    assert preview["hard"] == preview["good"] == preview["easy"]


def test_hard_menurunkan_ease_lebih_banyak_dari_easy(client):
    did = make_deck(client)
    hard_card = make_card(client, did, "h")
    easy_card = make_card(client, did, "e")
    ease_hard = review(client, hard_card, 2).json()["ease"]
    ease_easy = review(client, easy_card, 4).json()["ease"]
    assert ease_hard < 2.5 < ease_easy


# ---------- antrean belajar ----------

def test_study_hanya_kartu_jatuh_tempo(client):
    did = make_deck(client)
    hari_ini = make_card(client, did, "sekarang")
    nanti = make_card(client, did, "nanti")
    set_due(nanti, (date.today() + timedelta(days=3)).isoformat())
    ids = [c["id"] for c in client.get("/api/study").json()]
    assert ids == [hari_ini]


def test_study_urut_terlama_dulu(client):
    did = make_deck(client)
    a = make_card(client, did, "a")
    b = make_card(client, did, "b")
    set_due(a, (date.today() - timedelta(days=2)).isoformat())
    set_due(b, (date.today() - timedelta(days=5)).isoformat())
    assert [c["id"] for c in client.get("/api/study").json()] == [b, a]


def test_study_filter_deck_dan_404_jika_deck_tidak_ada(client):
    d1 = make_deck(client, "Satu")
    d2 = make_deck(client, "Dua")
    make_card(client, d1)
    c2 = make_card(client, d2)
    assert [c["id"] for c in client.get(f"/api/study?deck_id={d2}").json()] == [c2]
    assert client.get("/api/study?deck_id=999").status_code == 404


def test_study_menyertakan_preview_per_tombol(client):
    cid = make_card(client, make_deck(client))
    card = client.get("/api/study").json()[0]
    assert card["id"] == cid
    assert set(card["preview_days"]) == {"again", "hard", "good", "easy"}
    assert card["preview_days"]["again"] == 1


def test_study_maksimal_50_kartu(client):
    did = make_deck(client)
    client.post(f"/api/decks/{did}/cards",
                json={"cards": [{"question": f"Q{i}", "answer": "A"} for i in range(50)]})
    for _ in range(2):
        client.post(f"/api/decks/{did}/cards",
                    json={"cards": [{"question": "tambahan", "answer": "A"}]})
    assert len(client.get("/api/study").json()) == 50
