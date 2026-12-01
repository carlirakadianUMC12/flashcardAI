import re
from datetime import datetime, timedelta

from app import auth, db

EMAIL = "ana@example.com"
PASSWORD = "rahasia123"


def daftar(c, email=EMAIL, password=PASSWORD, name="Ana"):
    return c.post("/api/auth/register", json={"email": email, "password": password, "name": name})


def masuk(c, email=EMAIL, password=PASSWORD):
    return c.post("/api/auth/login", json={"email": email, "password": password})


# ---------- daftar dan masuk ----------

def test_daftar_membuat_sesi(anon_client):
    r = daftar(anon_client)
    assert r.status_code == 201 and r.json()["name"] == "Ana"
    assert anon_client.get("/api/auth/me").json()["email"] == EMAIL


def test_email_duplikat_ditolak_tanpa_peduli_huruf_besar(anon_client):
    daftar(anon_client)
    r = daftar(anon_client, email="ANA@example.com")
    assert r.status_code == 409


def test_kata_sandi_pendek_ditolak(anon_client):
    r = daftar(anon_client, password="pendek")
    assert r.status_code == 422 and "minimal 8" in r.json()["detail"]


def test_email_tidak_valid_ditolak(anon_client):
    assert daftar(anon_client, email="bukan-email").status_code == 422


def test_masuk_dengan_kata_sandi_salah_pesan_generik(anon_client):
    daftar(anon_client)
    anon_client.post("/api/auth/logout")
    r = masuk(anon_client, password="salah-banget")
    assert r.status_code == 401
    assert r.json()["detail"] == "Email atau kata sandi salah."
    assert masuk(anon_client, email="tidak@ada.com").json()["detail"] == "Email atau kata sandi salah."


def test_masuk_benar_dan_email_tidak_peka_huruf_besar(anon_client):
    daftar(anon_client)
    anon_client.post("/api/auth/logout")
    assert masuk(anon_client, email="ANA@EXAMPLE.COM").status_code == 200


def test_rute_terlindungi_menolak_tanpa_login(anon_client):
    assert anon_client.get("/api/decks").status_code == 401
    assert anon_client.get("/api/stats").status_code == 401
    assert anon_client.get("/api/study").status_code == 401
    assert anon_client.get("/api/auth/me").status_code == 401


def test_logout_membatalkan_sesi(anon_client):
    daftar(anon_client)
    anon_client.post("/api/auth/logout")
    assert anon_client.get("/api/auth/me").status_code == 401


def test_kata_sandi_disimpan_sebagai_hash(anon_client):
    daftar(anon_client)
    conn = db.get_conn()
    stored = conn.execute("SELECT password_hash FROM users").fetchone()[0]
    conn.close()
    assert stored.startswith("pbkdf2_sha256$")
    assert PASSWORD not in stored


# ---------- lupa kata sandi ----------

def test_lupa_kata_sandi_jawaban_sama_dan_tidak_membocorkan_tautan(anon_client, capsys):
    daftar(anon_client)
    ada = anon_client.post("/api/auth/forgot", json={"email": EMAIL})
    tidak_ada = anon_client.post("/api/auth/forgot", json={"email": "tidak@ada.com"})
    assert ada.status_code == tidak_ada.status_code == 200
    assert ada.json() == tidak_ada.json()
    assert "token=" not in str(ada.json())


def test_tautan_reset_dicetak_ke_terminal_lalu_bisa_dipakai(anon_client, capsys):
    daftar(anon_client)
    anon_client.post("/api/auth/logout")
    anon_client.post("/api/auth/forgot", json={"email": EMAIL})
    token = re.search(r"token=([\w-]+)", capsys.readouterr().out).group(1)

    r = anon_client.post("/api/auth/reset", json={"token": token, "password": "kataSandiBaru1"})
    assert r.status_code == 200
    assert masuk(anon_client, password=PASSWORD).status_code == 401
    assert masuk(anon_client, password="kataSandiBaru1").status_code == 200


def test_token_reset_hanya_sekali_pakai(anon_client, capsys):
    daftar(anon_client)
    anon_client.post("/api/auth/forgot", json={"email": EMAIL})
    token = re.search(r"token=([\w-]+)", capsys.readouterr().out).group(1)
    assert anon_client.post("/api/auth/reset", json={"token": token, "password": "kataSandiBaru1"}).status_code == 200
    r = anon_client.post("/api/auth/reset", json={"token": token, "password": "kataSandiLain2"})
    assert r.status_code == 400


def test_token_reset_kedaluwarsa_ditolak(anon_client):
    daftar(anon_client)
    conn = db.get_conn()
    uid = conn.execute("SELECT id FROM users").fetchone()[0]
    with conn:
        token = auth.create_reset_token(conn, uid)
        basi = (datetime.now() - timedelta(minutes=1)).isoformat(timespec="seconds")
        conn.execute("UPDATE password_resets SET expires_at = ?", (basi,))
    conn.close()
    r = anon_client.post("/api/auth/reset", json={"token": token, "password": "kataSandiBaru1"})
    assert r.status_code == 400


def test_token_reset_lama_dibatalkan_saat_minta_yang_baru(anon_client):
    daftar(anon_client)
    conn = db.get_conn()
    uid = conn.execute("SELECT id FROM users").fetchone()[0]
    with conn:
        lama = auth.create_reset_token(conn, uid)
    with conn:
        baru = auth.create_reset_token(conn, uid)
    conn.close()
    assert anon_client.post("/api/auth/reset", json={"token": lama, "password": "kataSandiBaru1"}).status_code == 400
    assert anon_client.post("/api/auth/reset", json={"token": baru, "password": "kataSandiBaru1"}).status_code == 200


def test_reset_mematikan_sesi_lama(anon_client, capsys):
    daftar(anon_client)
    anon_client.post("/api/auth/forgot", json={"email": EMAIL})
    token = re.search(r"token=([\w-]+)", capsys.readouterr().out).group(1)
    anon_client.post("/api/auth/reset", json={"token": token, "password": "kataSandiBaru1"})
    assert anon_client.get("/api/auth/me").status_code == 401


# ---------- isolasi data antar pengguna ----------

def test_data_pengguna_lain_tidak_terlihat_dan_tidak_bisa_diubah(anon_client):
    daftar(anon_client, email="a@example.com", name="A")
    did = anon_client.post("/api/decks", json={"name": "Rahasia A"}).json()["id"]
    cid = anon_client.post(f"/api/decks/{did}/cards",
                           json={"cards": [{"question": "Q", "answer": "A"}]}).json()["cards"][0]["id"]
    anon_client.post("/api/auth/logout")

    daftar(anon_client, email="b@example.com", name="B")
    assert anon_client.get("/api/decks").json() == []
    assert anon_client.get(f"/api/decks/{did}/cards").status_code == 404
    assert anon_client.post(f"/api/decks/{did}/cards",
                            json={"cards": [{"question": "x", "answer": "y"}]}).status_code == 404
    assert anon_client.delete(f"/api/decks/{did}").status_code == 404
    assert anon_client.delete(f"/api/cards/{cid}").status_code == 404
    assert anon_client.post(f"/api/cards/{cid}/review", json={"rating": 3}).status_code == 404
    assert anon_client.get("/api/study").json() == []
    assert anon_client.get("/api/stats").json()["total_cards"] == 0


def test_nama_deck_boleh_sama_di_akun_berbeda(anon_client):
    daftar(anon_client, email="a@example.com")
    assert anon_client.post("/api/decks", json={"name": "Basis Data"}).status_code == 201
    anon_client.post("/api/auth/logout")
    daftar(anon_client, email="b@example.com")
    assert anon_client.post("/api/decks", json={"name": "Basis Data"}).status_code == 201
