"""Titik masuk aplikasi: rute API, autentikasi, dan penyajian halaman statis.

Jalankan:  python -m uvicorn app.main:app --reload
"""
import sqlite3
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Iterator

from fastapi import Depends, FastAPI, File, HTTPException, Request, Response, UploadFile
from fastapi.staticfiles import StaticFiles

from . import ai, auth, db, extractor, sm2
from .schemas import (
    CardsIn, DeckImportIn, DeckIn, ForgotIn, GenerateIn, LoginIn, RegisterIn, ResetIn, ReviewIn,
)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
MASTERED_INTERVAL_DAYS = 21  # kartu dianggap dikuasai jika jadwalnya minimal 21 hari
STATS_WINDOW_DAYS = 7
MAX_STUDY_BATCH = 50
RATING_NAMES = {"again": 1, "hard": 2, "good": 3, "easy": 4}


def today() -> date:
    """Tanggal hari ini (dipisah agar mudah diganti saat tes)."""
    return date.today()


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def get_db() -> Iterator[sqlite3.Connection]:
    """Satu koneksi per request, selalu ditutup."""
    conn = db.get_conn()
    try:
        yield conn
    finally:
        conn.close()


def current_user(request: Request, conn: sqlite3.Connection = Depends(get_db)) -> dict:
    """Dependensi untuk rute yang butuh login. Menolak dengan 401 jika belum masuk."""
    user = auth.user_for_session(conn, request.cookies.get(auth.COOKIE_NAME))
    if user is None:
        raise HTTPException(401, "Silakan masuk terlebih dahulu.")
    return user


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ai.load_env()
    db.init_db()
    yield


app = FastAPI(title="Flashcard AI", lifespan=lifespan)


@app.middleware("http")
async def no_cache(request: Request, call_next):
    """Browser wajib memeriksa ulang ke server sebelum memakai CSS/JS tersimpan.
    Tanpa ini, setelah aplikasi diperbarui browser bisa menampilkan HTML baru dengan CSS lama."""
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    return response


def _require_deck(conn: sqlite3.Connection, deck_id: int, user_id: int) -> None:
    """Deck milik pengguna lain dianggap tidak ada (404), agar tidak membocorkan keberadaannya."""
    row = conn.execute(
        "SELECT 1 FROM decks WHERE id = ? AND user_id = ?", (deck_id, user_id)
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Deck tidak ditemukan.")


def _set_session(response: Response, token: str) -> None:
    response.set_cookie(
        auth.COOKIE_NAME,
        token,
        max_age=auth.SESSION_DAYS * 86400,
        httponly=True,       # tidak bisa dibaca JavaScript
        samesite="lax",
        path="/",
    )


# ---------- Autentikasi ----------
@app.post("/api/extract-text")
async def extract_text(
    file: UploadFile = File(...),
    user: dict = Depends(current_user),
):
    """Ekstrak teks dari file PDF, DOCX, atau PPTX untuk diisikan ke kolom catatan."""
    data = await file.read()
    try:
        text = extractor.extract_text_from_file(file.filename or "", data)
    except extractor.ExtractionError as exc:
        raise HTTPException(422, str(exc))
    return {"filename": file.filename, "text": text}

@app.post("/api/auth/register", status_code=201)
def register(body: RegisterIn, response: Response, conn: sqlite3.Connection = Depends(get_db)):
    email = auth.normalize_email(body.email)
    if not auth.is_valid_email(email):
        raise HTTPException(422, "Format email tidak valid.")
    if len(body.password) < auth.MIN_PASSWORD:
        raise HTTPException(422, f"Kata sandi minimal {auth.MIN_PASSWORD} karakter.")
    name = body.name.strip() or email.split("@", 1)[0]

    with conn:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(409, "Email ini sudah terdaftar. Silakan masuk.")
        is_first = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
        cur = conn.execute(
            "INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (email, name, auth.hash_password(body.password), now_iso()),
        )
        user_id = cur.lastrowid
        if is_first:
            # Deck dari versi sebelum login menjadi milik akun pertama.
            conn.execute("UPDATE decks SET user_id = ? WHERE user_id IS NULL", (user_id,))
        token = auth.create_session(conn, user_id)
    _set_session(response, token)
    return {"id": user_id, "email": email, "name": name}


@app.post("/api/auth/login")
def login(body: LoginIn, response: Response, conn: sqlite3.Connection = Depends(get_db)):
    email = auth.normalize_email(body.email)
    row = conn.execute(
        "SELECT id, email, name, password_hash FROM users WHERE email = ?", (email,)
    ).fetchone()
    # Pesan sama untuk email salah maupun kata sandi salah, agar tidak membocorkan akun.
    if row is None or not auth.verify_password(body.password, row["password_hash"]):
        raise HTTPException(401, "Email atau kata sandi salah.")
    with conn:
        token = auth.create_session(conn, row["id"])
    _set_session(response, token)
    return {"id": row["id"], "email": row["email"], "name": row["name"]}


@app.post("/api/auth/logout")
def logout(request: Request, response: Response, conn: sqlite3.Connection = Depends(get_db)):
    token = request.cookies.get(auth.COOKIE_NAME)
    if token:
        with conn:
            auth.delete_session(conn, token)
    response.delete_cookie(auth.COOKIE_NAME, path="/")
    return {"ok": True}


@app.get("/api/auth/me")
def me(user: dict = Depends(current_user)):
    return user


@app.post("/api/auth/forgot")
def forgot(body: ForgotIn, request: Request, conn: sqlite3.Connection = Depends(get_db)):
    email = auth.normalize_email(body.email)
    row = conn.execute("SELECT id, email FROM users WHERE email = ?", (email,)).fetchone()
    if row is not None:
        with conn:
            token = auth.create_reset_token(conn, row["id"])
        base = str(request.base_url).rstrip("/")
        auth.deliver_reset_link(row["email"], f"{base}/reset.html?token={token}")
    # Jawaban sama untuk email terdaftar maupun tidak, dan tidak memuat tautannya.
    return {"message": "Jika emailmu terdaftar, tautan reset sudah dibuat. "
                       "Di mode lokal, tautan muncul di jendela terminal tempat server berjalan."}


@app.post("/api/auth/reset")
def reset_password(body: ResetIn, conn: sqlite3.Connection = Depends(get_db)):
    if len(body.password) < auth.MIN_PASSWORD:
        raise HTTPException(422, f"Kata sandi minimal {auth.MIN_PASSWORD} karakter.")
    with conn:
        user_id = auth.consume_reset_token(conn, body.token)
        if user_id is None:
            raise HTTPException(400, "Tautan reset tidak valid atau sudah kedaluwarsa.")
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (auth.hash_password(body.password), user_id),
        )
        # Sesi di perangkat lain ikut dimatikan demi keamanan.
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
    return {"ok": True}


# ---------- Deck ----------

@app.get("/api/decks")
def list_decks(user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    """Daftar deck milik pengguna beserta jumlah kartu dan kartu yang jatuh tempo hari ini."""
    rows = conn.execute(
        """
        SELECT d.id, d.name,
               COUNT(c.id) AS card_count,
               COALESCE(SUM(c.due_date <= ?), 0) AS due_count
        FROM decks d LEFT JOIN cards c ON c.deck_id = d.id
        WHERE d.user_id = ?
        GROUP BY d.id
        ORDER BY d.name COLLATE NOCASE
        """,
        (today().isoformat(), user["id"]),
    ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/decks", status_code=201)
def create_deck(body: DeckIn, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    try:
        with conn:
            cur = conn.execute(
                "INSERT INTO decks (user_id, name, created_at) VALUES (?, ?, ?)",
                (user["id"], body.name, now_iso()),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(409, f'Deck "{body.name}" sudah ada.')
    return {"id": cur.lastrowid, "name": body.name, "card_count": 0, "due_count": 0}


@app.delete("/api/decks/{deck_id}", status_code=204)
def delete_deck(deck_id: int, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    """Menghapus deck juga menghapus semua kartu dan riwayat review-nya (CASCADE)."""
    with conn:
        cur = conn.execute("DELETE FROM decks WHERE id = ? AND user_id = ?", (deck_id, user["id"]))
    if cur.rowcount == 0:
        raise HTTPException(404, "Deck tidak ditemukan.")
    return Response(status_code=204)


# ---------- Kartu ----------

@app.get("/api/decks/{deck_id}/cards")
def list_cards(deck_id: int, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    _require_deck(conn, deck_id, user["id"])
    rows = conn.execute(
        """SELECT id, deck_id, question, answer, tag, ease, interval_days,
                  repetitions, due_date
           FROM cards WHERE deck_id = ? ORDER BY id""",
        (deck_id,),
    ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/decks/{deck_id}/cards", status_code=201)
def add_cards(deck_id: int, body: CardsIn, user: dict = Depends(current_user),
              conn: sqlite3.Connection = Depends(get_db)):
    """Simpan 1..50 kartu sekaligus dalam satu transaksi (semua tersimpan atau tidak sama sekali).
    Kartu baru langsung jatuh tempo hari ini."""
    _require_deck(conn, deck_id, user["id"])
    due, now = today().isoformat(), now_iso()
    created = []
    with conn:
        for c in body.cards:
            cur = conn.execute(
                """INSERT INTO cards (deck_id, question, answer, tag, due_date, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (deck_id, c.question, c.answer, c.tag, due, now),
            )
            created.append({"id": cur.lastrowid, **c.model_dump()})
    return {"created": len(created), "cards": created}

@app.get("/api/decks/{deck_id}/export")
def export_deck(deck_id: int, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    """Unduh isi deck (nama dan daftar kartu) dalam format JSON untuk dibagikan."""
    deck = conn.execute(
        "SELECT name FROM decks WHERE id = ? AND user_id = ?", (deck_id, user["id"])
    ).fetchone()
    if deck is None:
        raise HTTPException(404, "Deck tidak ditemukan.")

    rows = conn.execute(
        "SELECT question, answer, tag FROM cards WHERE deck_id = ? ORDER BY id",
        (deck_id,),
    ).fetchall()
    return {
        "name": deck["name"],
        "cards": [dict(r) for r in rows],
    }


@app.post("/api/decks/import", status_code=201)
def import_deck(body: DeckImportIn, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    """Buat deck baru dari file JSON dan masukkan seluruh kartunya sekaligus."""
    due, now = today().isoformat(), now_iso()
    try:
        with conn:
            cur = conn.execute(
                "INSERT INTO decks (user_id, name, created_at) VALUES (?, ?, ?)",
                (user["id"], body.name, now),
            )
            deck_id = cur.lastrowid
            for c in body.cards:
                conn.execute(
                    """INSERT INTO cards (deck_id, question, answer, tag, due_date, created_at)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (deck_id, c.question, c.answer, c.tag, due, now),
                )
    except sqlite3.IntegrityError:
        raise HTTPException(409, f'Deck "{body.name}" sudah ada. Ubah nama deck di file JSON atau hapus deck lama.')
    return {"id": deck_id, "name": body.name, "created": len(body.cards)}


@app.delete("/api/cards/{card_id}", status_code=204)
def delete_card(card_id: int, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    with conn:
        cur = conn.execute(
            """DELETE FROM cards WHERE id = ? AND deck_id IN
               (SELECT id FROM decks WHERE user_id = ?)""",
            (card_id, user["id"]),
        )
    if cur.rowcount == 0:
        raise HTTPException(404, "Kartu tidak ditemukan.")
    return Response(status_code=204)


# ---------- Sesi belajar (SM-2) ----------

def _state_of(row) -> sm2.CardState:
    return sm2.CardState(ease=row["ease"], interval_days=row["interval_days"], repetitions=row["repetitions"])


def _previews(state: sm2.CardState, now: date) -> dict:
    """Berapa hari lagi kartu muncul untuk tiap tombol rating (dipakai UI sebagai petunjuk)."""
    return {
        name: (sm2.schedule(state, rating, now)[1] - now).days
        for name, rating in RATING_NAMES.items()
    }


@app.get("/api/study")
def study_queue(deck_id: int | None = None, cram: bool = False,
                user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    """Kartu jatuh tempo hari ini, atau seluruh kartu dalam deck jika cram=true."""
    if deck_id is not None:
        _require_deck(conn, deck_id, user["id"])
    now = today()
    sql = """SELECT c.id, c.deck_id, c.question, c.answer, c.tag, c.ease,
                    c.interval_days, c.repetitions, c.due_date
             FROM cards c JOIN decks d ON d.id = c.deck_id
             WHERE d.user_id = ?"""
    params: list = [user["id"]]

    if not cram:
        sql += " AND c.due_date <= ?"
        params.append(now.isoformat())

    if deck_id is not None:
        sql += " AND c.deck_id = ?"
        params.append(deck_id)

    # Saat cram mode, kartu tersulit (ease terendah) ditampilkan lebih dulu
    sql += " ORDER BY c.ease ASC, c.id ASC LIMIT ?" if cram else " ORDER BY c.due_date, c.id LIMIT ?"
    params.append(100 if cram else MAX_STUDY_BATCH)

    result = []
    for row in conn.execute(sql, params).fetchall():
        card = dict(row)
        card["preview_days"] = _previews(_state_of(row), now)
        result.append(card)
    return result


@app.post("/api/cards/{card_id}/review")
def review_card(card_id: int, body: ReviewIn, user: dict = Depends(current_user),
                conn: sqlite3.Connection = Depends(get_db)):
    """Catat satu penilaian: perbarui jadwal kartu dan tulis riwayat, dalam satu transaksi."""
    row = conn.execute(
        """SELECT c.id, c.ease, c.interval_days, c.repetitions
           FROM cards c JOIN decks d ON d.id = c.deck_id
           WHERE c.id = ? AND d.user_id = ?""",
        (card_id, user["id"]),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Kartu tidak ditemukan.")

    now = today()
    new_state, due = sm2.schedule(_state_of(row), body.rating, now)
    stamp = now_iso()
    with conn:
        conn.execute(
            """UPDATE cards SET ease = ?, interval_days = ?, repetitions = ?,
                                due_date = ?, last_reviewed = ?
               WHERE id = ?""",
            (new_state.ease, new_state.interval_days, new_state.repetitions,
             due.isoformat(), stamp, card_id),
        )
        conn.execute(
            """INSERT INTO reviews (card_id, rating, reviewed_at, interval_after, ease_after)
               VALUES (?, ?, ?, ?, ?)""",
            (card_id, body.rating, stamp, new_state.interval_days, new_state.ease),
        )
    return {
        "id": card_id,
        "ease": new_state.ease,
        "interval_days": new_state.interval_days,
        "repetitions": new_state.repetitions,
        "due_date": due.isoformat(),
        "preview_days": _previews(new_state, now),
    }


def _streak(conn: sqlite3.Connection, user_id: int, now: date) -> dict:
    """Jumlah hari berturut-turut yang punya minimal satu ulasan.
    Rangkaian tetap hidup jika hari ini belum belajar tetapi kemarin sudah."""
    rows = conn.execute(
        """SELECT DISTINCT substr(r.reviewed_at, 1, 10) AS day
           FROM reviews r
           JOIN cards c ON c.id = r.card_id
           JOIN decks d ON d.id = c.deck_id
           WHERE d.user_id = ?
           ORDER BY day DESC LIMIT 400""",
        (user_id,),
    ).fetchall()
    days = {r["day"] for r in rows}
    reviewed_today = now.isoformat() in days
    cursor = now if reviewed_today else now - timedelta(days=1)
    count = 0
    while cursor.isoformat() in days:
        count += 1
        cursor -= timedelta(days=1)
    return {"streak_days": count, "reviewed_today": reviewed_today}


# ---------- Statistik (dashboard) ----------

@app.get("/api/stats")
def stats(user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    """Ringkasan dashboard milik pengguna: kartu jatuh tempo, penguasaan, dan ulasan 7 hari."""
    now = today()
    uid = user["id"]
    total = conn.execute(
        "SELECT COUNT(*) FROM cards c JOIN decks d ON d.id = c.deck_id WHERE d.user_id = ?", (uid,)
    ).fetchone()[0]
    due = conn.execute(
        """SELECT COUNT(*) FROM cards c JOIN decks d ON d.id = c.deck_id
           WHERE d.user_id = ? AND c.due_date <= ?""",
        (uid, now.isoformat()),
    ).fetchone()[0]
    mastered = conn.execute(
        """SELECT COUNT(*) FROM cards c JOIN decks d ON d.id = c.deck_id
           WHERE d.user_id = ? AND c.interval_days >= ?""",
        (uid, MASTERED_INTERVAL_DAYS),
    ).fetchone()[0]

    start = now - timedelta(days=STATS_WINDOW_DAYS - 1)
    rows = conn.execute(
        """SELECT substr(r.reviewed_at, 1, 10) AS day,
                  COUNT(*) AS n,
                  SUM(CASE WHEN r.rating != 1 THEN 1 ELSE 0 END) AS correct
           FROM reviews r
           JOIN cards c ON c.id = r.card_id
           JOIN decks d ON d.id = c.deck_id
           WHERE d.user_id = ? AND r.reviewed_at >= ?
           GROUP BY day""",
        (uid, start.isoformat()),
    ).fetchall()
    by_day = {r["day"]: (r["n"], r["correct"] or 0) for r in rows}

    reviews_7d = []
    correct_total = 0
    for i in range(STATS_WINDOW_DAYS):
        day = (start + timedelta(days=i)).isoformat()
        n, correct = by_day.get(day, (0, 0))
        reviews_7d.append({"date": day, "count": n})
        correct_total += correct
    review_total = sum(d["count"] for d in reviews_7d)

    return {
        "due_today": due,
        "total_cards": total,
        "mastered": mastered,
        "mastered_pct": round(mastered / total * 100) if total else 0,
        "reviews_7d": reviews_7d,
        # Tombol Again dihitung salah; None jika belum ada ulasan sama sekali.
        "correct_rate_7d": round(correct_total / review_total, 2) if review_total else None,
        **_streak(conn, uid, now),
    }


# ---------- Generasi AI ----------

@app.get("/api/ai-status")
def ai_status():
    """Cek mode AI yang aktif. Key tidak pernah ditampilkan, hanya nama provider dan model."""
    import os
    provider = ai.provider_name()
    model = os.environ.get("AI_MODEL", "").strip() or None
    return {"provider": provider, "model": model if provider != "mock" else None}


@app.post("/api/generate")
def generate(body: GenerateIn, user: dict = Depends(current_user)):
    """Buat draf kartu dari catatan. Draf BELUM disimpan: pengguna mengedit dulu,
    lalu menyimpannya lewat POST /api/decks/{id}/cards."""
    try:
        provider, cards = ai.generate_cards(body.text, body.count, body.difficulty)
    except ai.AIError as exc:
        raise HTTPException(502, str(exc))
    except ValueError as exc:  # hanya dari mock mode (catatan terlalu pendek)
        raise HTTPException(422, str(exc))
    return {"provider": provider, "cards": [c.model_dump() for c in cards]}


# Halaman statis dipasang paling akhir agar tidak menimpa rute /api.
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
