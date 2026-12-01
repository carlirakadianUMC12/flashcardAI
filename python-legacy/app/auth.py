"""Autentikasi: hash kata sandi, sesi, dan token reset.

Semua memakai pustaka standar Python, jadi tidak ada dependensi tambahan.
Token (sesi maupun reset) hanya disimpan dalam bentuk SHA-256 di database.
"""
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta

ITERATIONS = 200_000        # PBKDF2-SHA256; tes memakai angka kecil agar cepat
SESSION_DAYS = 14
RESET_MINUTES = 30
COOKIE_NAME = "fc_session"
MIN_PASSWORD = 8
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(email: str) -> str:
    return email.strip().lower()


def is_valid_email(email: str) -> bool:
    return bool(EMAIL_RE.match(email))


def _sha(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def hash_password(password: str) -> str:
    """Format: pbkdf2_sha256$iterasi$salt$hash. Salt acak untuk setiap kata sandi."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iterations, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    if algo != "pbkdf2_sha256":
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations))
    return hmac.compare_digest(digest.hex(), digest_hex)


def _now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


# ---------- Sesi ----------

def create_session(conn, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = (datetime.now() + timedelta(days=SESSION_DAYS)).isoformat(timespec="seconds")
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (_sha(token), user_id, expires),
    )
    return token


def user_for_session(conn, token: str | None) -> dict | None:
    if not token:
        return None
    row = conn.execute(
        """SELECT u.id, u.email, u.name FROM sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = ? AND s.expires_at > ?""",
        (_sha(token), _now_iso()),
    ).fetchone()
    return dict(row) if row else None


def delete_session(conn, token: str) -> None:
    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_sha(token),))


# ---------- Lupa kata sandi ----------

def create_reset_token(conn, user_id: int) -> str:
    """Buat token reset baru. Token lama milik pengguna ini otomatis dibatalkan."""
    conn.execute(
        "UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
        (_now_iso(), user_id),
    )
    token = secrets.token_urlsafe(32)
    expires = (datetime.now() + timedelta(minutes=RESET_MINUTES)).isoformat(timespec="seconds")
    conn.execute(
        "INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (_sha(token), user_id, expires),
    )
    return token


def consume_reset_token(conn, token: str) -> int | None:
    """Tandai token sebagai terpakai dan kembalikan user_id. None jika tidak valid."""
    row = conn.execute(
        """SELECT id, user_id FROM password_resets
           WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?""",
        (_sha(token), _now_iso()),
    ).fetchone()
    if row is None:
        return None
    conn.execute("UPDATE password_resets SET used_at = ? WHERE id = ?", (_now_iso(), row["id"]))
    return row["user_id"]


def deliver_reset_link(email: str, link: str) -> None:
    """Belum ada layanan email. Tautan dicetak ke terminal tempat server berjalan."""
    print("\n" + "=" * 60, flush=True)
    print(f"RESET KATA SANDI untuk {email}", flush=True)
    print(link, flush=True)
    print(f"Berlaku {RESET_MINUTES} menit dan hanya bisa dipakai sekali.", flush=True)
    print("=" * 60 + "\n", flush=True)
