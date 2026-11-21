"""Generasi flashcard dari teks catatan.

Mode dipilih otomatis dari variabel lingkungan:
  1. ANTHROPIC_API_KEY terisi -> Claude (API Anthropic)
  2. OPENAI_API_KEY terisi    -> endpoint kompatibel OpenAI (Gemini, Groq, OpenAI)
  3. keduanya kosong          -> mock mode (kartu dibuat dari kalimat catatan, tanpa AI)

Tidak ada fallback diam-diam: jika key ada tetapi API gagal, AIError dilempar
dan pesannya ditampilkan ke pengguna.
"""
import json
import os
import re
from pathlib import Path

import httpx
from pydantic import ValidationError

from .schemas import CardIn

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
TIMEOUT_SECONDS = 60.0
MAX_ATTEMPTS = 2  # satu percobaan + satu ulang jika format balasan rusak

DIFFICULTY_TEXT = {
    "mudah": "mudah, untuk pemahaman dasar",
    "sedang": "sedang, membutuhkan pemahaman konsep",
    "sulit": "sulit, membutuhkan penerapan dan perbandingan konsep",
}

PROMPT = """Buat tepat {count} flashcard belajar dalam bahasa yang sama dengan catatan berikut.
Tingkat kesulitan: {difficulty}.
Aturan:
- Satu konsep per kartu. Pertanyaan jelas dan bisa dijawab dari catatan.
- Jawaban singkat (maksimal 2 kalimat) dan akurat sesuai catatan.
- "tag" berisi topik singkat (1-3 kata).
- Balas HANYA dengan JSON array, tanpa penjelasan dan tanpa markdown.
Format: [{{"question": "...", "answer": "...", "tag": "..."}}]

Catatan:
\"\"\"
{text}
\"\"\""""


class AIError(Exception):
    """Gagal memanggil layanan AI. Pesannya ditampilkan apa adanya ke pengguna."""


def load_env() -> None:
    """Baca file .env (jika ada) tanpa menimpa variabel yang sudah diset.
    Dimatikan saat tes lewat DOTENV_DISABLE=1 agar tes tidak memanggil API sungguhan."""
    if os.environ.get("DOTENV_DISABLE") == "1" or not ENV_FILE.exists():
        return
    for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def provider_name() -> str:
    """Tentukan provider aktif dari key yang terisi. Dibaca ulang setiap panggilan."""
    if os.environ.get("ANTHROPIC_API_KEY", "").strip():
        return "claude"
    if os.environ.get("OPENAI_API_KEY", "").strip():
        return "openai"
    return "mock"


def _text(value) -> str:
    return "" if value is None else str(value).strip()


def parse_cards(raw: str) -> list[CardIn]:
    """Ubah teks balasan LLM menjadi daftar kartu valid.
    Membuang pagar kode ```json, lalu memvalidasi tiap item. Item yang rusak
    dilewati; jika tidak ada satu pun yang valid, lempar ValueError."""
    text = raw.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError("balasan AI bukan JSON yang valid") from exc
    if not isinstance(data, list):
        raise ValueError("balasan AI bukan daftar kartu")

    cards: list[CardIn] = []
    for item in data:
        if not isinstance(item, dict):
            continue
        try:
            cards.append(CardIn(
                question=_text(item.get("question")),
                answer=_text(item.get("answer")),
                tag=_text(item.get("tag"))[:50],
            ))
        except ValidationError:
            continue  # pertanyaan/jawaban kosong atau terlalu panjang
    if not cards:
        raise ValueError("tidak ada kartu valid dalam balasan AI")
    return cards


def mock_cards(text: str, count: int) -> list[CardIn]:
    """Mode demo: kartu dibuat langsung dari kalimat catatan, tanpa AI.
    Hasilnya sengaja terlihat sederhana agar tidak disangka hasil AI.
    Tingkat kesulitan tidak dipakai di mode ini."""
    # Buang markdown (**, #, `, >) dan baris bullet, karena catatan sering memakainya.
    plain = re.sub(r"[*_`#>]+", "", text)
    plain = re.sub(r"(?m)^\s*(?:[-+]|\d+[.)])\s+", "", plain)
    sentences = []
    for s in re.split(r"[.\n!?]+", plain):
        s = s.strip(" :\t")
        # Lewati kalimat pengantar ("Berikut ...") dan judul yang berakhir ":".
        if len(s) < 25 or s.lower().startswith("berikut"):
            continue
        sentences.append(s)
    if not sentences:
        raise ValueError(
            "Catatan terlalu pendek untuk mode demo. Tambahkan kalimat yang lebih panjang."
        )
    cards = []
    for sentence in sentences[:count]:
        if " adalah " in sentence:
            # Pola definisi "X adalah Y" -> pertanyaan "Apa yang dimaksud dengan X?"
            term = sentence.split(" adalah ", 1)[0][:80]
            question = f"Apa yang dimaksud dengan {term}?"
        else:
            topic = " ".join(sentence.split()[:3])
            question = f'Jelaskan poin catatan tentang "{topic}".'
        cards.append(CardIn(question=question, answer=sentence[:500], tag="demo"))
    return cards


def _post(url: str, headers: dict, body: dict) -> dict:
    """POST JSON dan terjemahkan kegagalan umum menjadi pesan yang jelas."""
    try:
        resp = httpx.post(
            url,
            headers={**headers, "Content-Type": "application/json"},
            json=body,
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        raise AIError("Tidak bisa terhubung ke layanan AI. Periksa koneksi internet.") from exc

    if resp.status_code in (401, 403):
        raise AIError("API key ditolak. Periksa isi API key di file .env.")
    if resp.status_code == 404:
        raise AIError("Model atau alamat API tidak ditemukan. Periksa AI_MODEL dan OPENAI_BASE_URL di .env.")
    if resp.status_code == 429:
        raise AIError("Batas pemakaian API tercapai. Tunggu beberapa menit, lalu coba lagi.")
    if resp.status_code >= 400:
        raise AIError(f"Layanan AI mengembalikan error (kode {resp.status_code}).")
    try:
        return resp.json()
    except ValueError as exc:
        raise AIError("Respons layanan AI bukan JSON.") from exc


def _call_openai_compatible(prompt: str) -> str:
    key = os.environ["OPENAI_API_KEY"].strip()
    base = os.environ.get("OPENAI_BASE_URL", "").strip() or "https://api.openai.com/v1"
    model = os.environ.get("AI_MODEL", "").strip()
    if not model:
        raise AIError("AI_MODEL belum diisi di file .env.")
    data = _post(
        base.rstrip("/") + "/chat/completions",
        {"Authorization": f"Bearer {key}"},
        {"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.4},
    )
    try:
        return data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise AIError("Format respons layanan AI tidak dikenali.") from exc


def _call_claude(prompt: str) -> str:
    key = os.environ["ANTHROPIC_API_KEY"].strip()
    model = os.environ.get("AI_MODEL", "").strip() or "claude-sonnet-4-5"
    data = _post(
        "https://api.anthropic.com/v1/messages",
        {"x-api-key": key, "anthropic-version": "2023-06-01"},
        {"model": model, "max_tokens": 2000, "messages": [{"role": "user", "content": prompt}]},
    )
    try:
        return "".join(b.get("text", "") for b in data["content"] if b.get("type") == "text")
    except (KeyError, TypeError, AttributeError) as exc:
        raise AIError("Format respons layanan AI tidak dikenali.") from exc


def generate_cards(text: str, count: int, difficulty: str) -> tuple[str, list[CardIn]]:
    """Kembalikan (nama provider, daftar draf kartu). Draf belum disimpan ke database."""
    provider = provider_name()
    if provider == "mock":
        return provider, mock_cards(text, count)

    prompt = PROMPT.format(count=count, difficulty=DIFFICULTY_TEXT[difficulty], text=text)
    call = _call_claude if provider == "claude" else _call_openai_compatible

    last_error = "tidak diketahui"
    for _ in range(MAX_ATTEMPTS):
        raw = call(prompt)
        try:
            return provider, parse_cards(raw)[:count]
        except ValueError as exc:
            last_error = str(exc)
    raise AIError(
        f"AI tidak mengembalikan kartu yang valid setelah {MAX_ATTEMPTS} percobaan "
        f"({last_error}). Coba lagi atau ubah catatan."
    )
