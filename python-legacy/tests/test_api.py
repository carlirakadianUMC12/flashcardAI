from datetime import date, timedelta

from app import db

KARTU = {"question": "Apa itu PRIMARY KEY?", "answer": "Kolom unik penanda baris.", "tag": "SQL"}


def buat_deck(client, name="Basis Data"):
    r = client.post("/api/decks", json={"name": name})
    assert r.status_code == 201
    return r.json()["id"]


def test_deck_baru_kosong(client):
    buat_deck(client)
    decks = client.get("/api/decks").json()
    assert decks == [{"id": 1, "name": "Basis Data", "card_count": 0, "due_count": 0}]


def test_nama_deck_duplikat_ditolak_tanpa_peduli_huruf_besar(client):
    buat_deck(client, "Basis Data")
    r = client.post("/api/decks", json={"name": "basis data"})
    assert r.status_code == 409
    assert "sudah ada" in r.json()["detail"]


def test_nama_deck_kosong_atau_spasi_ditolak(client):
    assert client.post("/api/decks", json={"name": ""}).status_code == 422
    assert client.post("/api/decks", json={"name": "   "}).status_code == 422


def test_kartu_baru_langsung_jatuh_tempo_hari_ini(client):
    d = buat_deck(client)
    r = client.post(f"/api/decks/{d}/cards", json={"cards": [KARTU, KARTU]})
    assert r.status_code == 201 and r.json()["created"] == 2
    deck = client.get("/api/decks").json()[0]
    assert (deck["card_count"], deck["due_count"]) == (2, 2)
    cards = client.get(f"/api/decks/{d}/cards").json()
    assert cards[0]["due_date"] == date.today().isoformat()
    assert cards[0]["ease"] == 2.5


def test_kartu_masa_depan_tidak_dihitung_jatuh_tempo(client):
    d = buat_deck(client)
    client.post(f"/api/decks/{d}/cards", json={"cards": [KARTU, KARTU]})
    besok = (date.today() + timedelta(days=1)).isoformat()
    conn = db.get_conn()
    with conn:
        conn.execute("UPDATE cards SET due_date = ? WHERE id = 1", (besok,))
    conn.close()
    deck = client.get("/api/decks").json()[0]
    assert (deck["card_count"], deck["due_count"]) == (2, 1)


def test_kartu_tidak_valid_menggagalkan_seluruh_simpan(client):
    d = buat_deck(client)
    r = client.post(f"/api/decks/{d}/cards", json={"cards": [KARTU, {"question": " ", "answer": "x"}]})
    assert r.status_code == 422
    assert client.get(f"/api/decks/{d}/cards").json() == []  # tidak ada kartu parsial


def test_tambah_kartu_ke_deck_yang_tidak_ada(client):
    r = client.post("/api/decks/99/cards", json={"cards": [KARTU]})
    assert r.status_code == 404


def test_daftar_kartu_deck_yang_tidak_ada(client):
    assert client.get("/api/decks/99/cards").status_code == 404


def test_hapus_deck_ikut_menghapus_kartu(client):
    d = buat_deck(client)
    client.post(f"/api/decks/{d}/cards", json={"cards": [KARTU]})
    assert client.delete(f"/api/decks/{d}").status_code == 204
    conn = db.get_conn()
    assert conn.execute("SELECT COUNT(*) FROM cards").fetchone()[0] == 0
    conn.close()
    assert client.delete(f"/api/decks/{d}").status_code == 404


def test_hapus_kartu(client):
    d = buat_deck(client)
    cid = client.post(f"/api/decks/{d}/cards", json={"cards": [KARTU]}).json()["cards"][0]["id"]
    assert client.delete(f"/api/cards/{cid}").status_code == 204
    assert client.delete(f"/api/cards/{cid}").status_code == 404


def test_teks_html_disimpan_apa_adanya(client):
    d = buat_deck(client)
    aneh = {"question": "<script>alert(1)</script>", "answer": "a & b < c", "tag": "x"}
    client.post(f"/api/decks/{d}/cards", json={"cards": [aneh]})
    got = client.get(f"/api/decks/{d}/cards").json()[0]
    assert got["question"] == aneh["question"] and got["answer"] == aneh["answer"]


def test_halaman_utama_disajikan(client):
    r = client.get("/")
    assert r.status_code == 200 and "Flashcard AI" in r.text


def test_ai_status_mock_tanpa_key(client):
    assert client.get("/api/ai-status").json() == {"provider": "mock", "model": None}


def test_ai_status_openai_tanpa_menampilkan_key(client, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "rahasia-123")
    monkeypatch.setenv("AI_MODEL", "gemini-3-flash-preview")
    body = client.get("/api/ai-status").json()
    assert body == {"provider": "openai", "model": "gemini-3-flash-preview"}
    assert "rahasia" not in str(body)
