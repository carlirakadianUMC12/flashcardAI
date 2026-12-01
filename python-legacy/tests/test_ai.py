import pytest

from app import ai
from app.schemas import CardIn

BAGUS = '[{"question": "Apa itu PRIMARY KEY?", "answer": "Kolom unik penanda baris.", "tag": "SQL"}]'
CATATAN = (
    "Primary key adalah kolom yang nilainya unik untuk setiap baris dalam tabel. "
    "Foreign key menghubungkan satu tabel ke primary key tabel lain. "
    "Normalisasi bertujuan mengurangi duplikasi data di dalam basis data."
)


# ---------- parse_cards ----------

def test_parse_json_valid():
    cards = ai.parse_cards(BAGUS)
    assert cards == [CardIn(question="Apa itu PRIMARY KEY?", answer="Kolom unik penanda baris.", tag="SQL")]


def test_parse_membuang_pagar_kode_markdown():
    cards = ai.parse_cards("```json\n" + BAGUS + "\n```")
    assert len(cards) == 1


def test_parse_json_rusak_ditolak():
    with pytest.raises(ValueError, match="bukan JSON"):
        ai.parse_cards('[{"question": "terpotong')


def test_parse_bukan_daftar_ditolak():
    with pytest.raises(ValueError, match="bukan daftar"):
        ai.parse_cards('{"question": "x", "answer": "y"}')


def test_parse_item_rusak_dilewati_yang_valid_tetap_diambil():
    raw = '[{"question": "", "answer": "tanpa pertanyaan"}, "bukan objek", ' + BAGUS[1:]
    cards = ai.parse_cards(raw)
    assert len(cards) == 1 and cards[0].question == "Apa itu PRIMARY KEY?"


def test_parse_tanpa_satu_kartu_pun_valid_ditolak():
    with pytest.raises(ValueError, match="tidak ada kartu valid"):
        ai.parse_cards('[{"question": "x"}]')


def test_parse_tag_panjang_dipotong_bukan_menggagalkan():
    raw = '[{"question": "Q?", "answer": "A.", "tag": "' + "x" * 80 + '"}]'
    assert len(ai.parse_cards(raw)[0].tag) == 50


# ---------- mock mode ----------

def test_mock_deterministik_dan_ditandai_demo():
    cards = ai.mock_cards(CATATAN, count=5)
    assert len(cards) == 3  # hanya tiga kalimat yang cukup panjang
    assert all(c.tag == "demo" for c in cards)
    assert ai.mock_cards(CATATAN, count=5) == cards


def test_mock_pola_definisi_menjadi_apa_yang_dimaksud():
    cards = ai.mock_cards(CATATAN, count=1)
    assert cards[0].question == "Apa yang dimaksud dengan Primary key?"


def test_mock_menghormati_jumlah_kartu():
    assert len(ai.mock_cards(CATATAN, count=2)) == 2


def test_mock_catatan_terlalu_pendek_ditolak():
    with pytest.raises(ValueError, match="terlalu pendek"):
        ai.mock_cards("Halo dunia.", count=5)


# ---------- pemilihan provider ----------

def test_tanpa_key_jadi_mock(monkeypatch):
    assert ai.provider_name() == "mock"


def test_openai_key_jadi_openai(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    assert ai.provider_name() == "openai"


def test_anthropic_didahulukan_jika_keduanya_ada(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k1")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k2")
    assert ai.provider_name() == "claude"


def test_key_berisi_spasi_saja_dianggap_kosong(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "   ")
    assert ai.provider_name() == "mock"


# ---------- generate_cards dengan pemanggil palsu ----------

def test_generate_mock_tanpa_memanggil_jaringan(monkeypatch):
    def jangan_dipanggil(*_a, **_k):
        raise AssertionError("mock mode tidak boleh memanggil API")
    monkeypatch.setattr(ai, "_post", jangan_dipanggil)
    provider, cards = ai.generate_cards(CATATAN, 3, "sedang")
    assert provider == "mock" and len(cards) == 3


def test_generate_ulang_sekali_jika_format_rusak(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    monkeypatch.setenv("AI_MODEL", "model-x")
    balasan = iter(["bukan json sama sekali", BAGUS])
    monkeypatch.setattr(ai, "_call_openai_compatible", lambda prompt: next(balasan))
    provider, cards = ai.generate_cards(CATATAN, 1, "mudah")
    assert provider == "openai" and len(cards) == 1


def test_generate_gagal_dua_kali_memunculkan_error_jelas(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    monkeypatch.setenv("AI_MODEL", "model-x")
    monkeypatch.setattr(ai, "_call_openai_compatible", lambda prompt: "rusak")
    with pytest.raises(ai.AIError, match="2 percobaan"):
        ai.generate_cards(CATATAN, 3, "sedang")


def test_generate_jumlah_dipotong_sesuai_permintaan(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    monkeypatch.setenv("AI_MODEL", "model-x")
    banyak = "[" + ",".join(
        '{"question": "Q%d?", "answer": "A."}' % i for i in range(8)
    ) + "]"
    monkeypatch.setattr(ai, "_call_openai_compatible", lambda prompt: banyak)
    _, cards = ai.generate_cards(CATATAN, 5, "sedang")
    assert len(cards) == 5


def test_model_kosong_di_mode_openai_diberi_pesan_jelas(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    with pytest.raises(ai.AIError, match="AI_MODEL belum diisi"):
        ai._call_openai_compatible("p")


# ---------- endpoint /api/generate ----------

def test_endpoint_generate_mock(client):
    r = client.post("/api/generate", json={"text": CATATAN, "count": 5, "difficulty": "sulit"})
    assert r.status_code == 200
    body = r.json()
    assert body["provider"] == "mock" and len(body["cards"]) == 3
    assert set(body["cards"][0]) == {"question", "answer", "tag"}


def test_endpoint_generate_tidak_menyimpan_draf(client):
    client.post("/api/generate", json={"text": CATATAN})
    assert client.get("/api/decks").json() == []


def test_endpoint_generate_input_tidak_valid(client):
    assert client.post("/api/generate", json={"text": "   "}).status_code == 422
    assert client.post("/api/generate", json={"text": CATATAN, "count": 99}).status_code == 422
    assert client.post("/api/generate", json={"text": CATATAN, "difficulty": "dewa"}).status_code == 422
    assert client.post("/api/generate", json={"text": "x" * 8001}).status_code == 422


def test_endpoint_generate_catatan_pendek_422(client):
    r = client.post("/api/generate", json={"text": "Halo dunia."})
    assert r.status_code == 422 and "terlalu pendek" in r.json()["detail"]


def test_endpoint_error_ai_menjadi_502(client, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "k")
    monkeypatch.setenv("AI_MODEL", "model-x")

    def gagal(*_a, **_k):
        raise ai.AIError("API key ditolak. Periksa isi API key di file .env.")
    monkeypatch.setattr(ai, "_call_openai_compatible", gagal)
    r = client.post("/api/generate", json={"text": CATATAN})
    assert r.status_code == 502
    assert "API key ditolak" in r.json()["detail"]


def test_mock_membuang_markdown_dan_kalimat_pengantar():
    catatan = (
        "Berikut catatan materi **Pemrograman Berbasis Platform** yang disusun rapi.\n"
        "* **Sistem Operasi** adalah perangkat lunak utama yang mengatur perangkat keras.\n"
        "## Platform yang dimaksud\n"
        "Platform yang dimaksud dapat berupa kumpulan teknologi yang saling terhubung."
    )
    cards = ai.mock_cards(catatan, count=5)
    semua = " ".join(c.question + " " + c.answer for c in cards)
    assert "*" not in semua and "#" not in semua
    assert not any(c.answer.lower().startswith("berikut") for c in cards)
    assert any("Sistem Operasi" in c.question for c in cards)


def test_load_env_menerima_bom_dari_notepad(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_bytes("\ufeffOPENAI_API_KEY=abc\n".encode("utf-8"))
    monkeypatch.setattr(ai, "ENV_FILE", env)
    monkeypatch.delenv("DOTENV_DISABLE", raising=False)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    ai.load_env()
    import os
    assert os.environ.get("OPENAI_API_KEY") == "abc"
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
