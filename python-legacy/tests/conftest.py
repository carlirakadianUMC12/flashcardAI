import pytest
from fastapi.testclient import TestClient

from app import auth

AI_ENV_VARS = ("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "OPENAI_BASE_URL", "AI_MODEL")


@pytest.fixture(autouse=True)
def isolate_env(monkeypatch):
    """Tes selalu berjalan tanpa key dan tanpa membaca .env asli."""
    monkeypatch.setenv("DOTENV_DISABLE", "1")
    for name in AI_ENV_VARS:
        monkeypatch.delenv(name, raising=False)


@pytest.fixture(autouse=True)
def fast_hash(monkeypatch):
    """PBKDF2 sengaja lambat. Tes memakai iterasi kecil agar tetap cepat."""
    monkeypatch.setattr(auth, "ITERATIONS", 1000)


@pytest.fixture
def anon_client(tmp_path, monkeypatch):
    """Klien belum masuk, dengan database sementara (data asli tidak tersentuh)."""
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    from app.main import app

    with TestClient(app) as c:  # 'with' menjalankan lifespan -> tabel dibuat
        yield c


@pytest.fixture
def client(anon_client):
    """Klien yang sudah masuk sebagai pengguna uji."""
    r = anon_client.post("/api/auth/register",
                         json={"email": "tes@example.com", "password": "rahasia123", "name": "Tes"})
    assert r.status_code == 201
    return anon_client
