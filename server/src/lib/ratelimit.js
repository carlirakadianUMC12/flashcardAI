/** Pembatas frekuensi permintaan (in-memory) berdasarkan IP. */
import { HttpError } from "./http.js";

export function rateLimit({ windowMs = 15 * 60_000, max = 20, message = "Terlalu banyak permintaan. Coba lagi nanti." } = {}) {
  const hits = new Map();

  // Bersihkan entri kedaluwarsa tiap 5 menit agar memori tidak menumpuk.
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, 5 * 60_000);
  timer.unref?.();

  return (req, _res, next) => {
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      return next(new HttpError(429, message));
    }
    next();
  };
}