/** Error HTTP, helper tanggal, dan validasi input sederhana. */

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Tanggal lokal hari ini dalam format "YYYY-MM-DD" (bukan UTC). */
export function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Geser tanggal "YYYY-MM-DD" sebanyak `days` hari, tetap di waktu lokal. */
export function shiftDay(dayString, days) {
  const [y, m, d] = dayString.split("-").map(Number);
  return todayString(new Date(y, m - 1, d + days));
}

export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function isValidEmail(email) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

/** Ambil teks wajib dari body. Melempar 422 bila kosong/terlalu panjang. */
export function text(value, field, { min = 1, max = 500 } = {}) {
  if (typeof value !== "string") {
    throw new HttpError(422, `${field} harus berupa teks.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new HttpError(422, `${field} minimal ${min} karakter.`);
  }
  if (trimmed.length > max) {
    throw new HttpError(422, `${field} maksimal ${max} karakter.`);
  }
  return trimmed;
}

/** Validasi daftar kartu pada body {cards:[...]}. */
export function parseCards(cards, { max = 50 } = {}) {
  if (!Array.isArray(cards) || cards.length === 0) {
    throw new HttpError(422, "Kirim minimal satu kartu.");
  }
  if (cards.length > max) {
    throw new HttpError(422, `Maksimal ${max} kartu per permintaan.`);
  }
  return cards.map((card, i) => {
    const label = `Kartu ke-${i + 1}`;
    if (!card || typeof card !== "object") {
      throw new HttpError(422, `${label} tidak valid.`);
    }
    return {
      question: text(card.question, `${label}: pertanyaan`, { max: 500 }),
      answer: text(card.answer, `${label}: jawaban`, { max: 2000 }),
      tag: typeof card.tag === "string" ? card.tag.trim().slice(0, 50) : "",
    };
  });
}
