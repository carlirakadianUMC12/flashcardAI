/** Status mode AI dan pembuatan draf kartu dari catatan. */
import { Router } from "express";
import { AIError, NotesTooShortError, aiStatus, generateCards } from "../lib/ai.js";
import { HttpError, text } from "../lib/http.js";
import { rateLimit } from "../lib/ratelimit.js";
import { requireUser } from "../middleware/auth.js";

const router = Router();

const DIFFICULTIES = new Set(["mudah", "sedang", "sulit"]);

const aiLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 15,
  message: "Batas pembuatan kartu AI tercapai. Tunggu beberapa menit lalu coba lagi.",
});

router.get("/ai-status", (_req, res) => {
  res.json(aiStatus());
});

router.post("/generate", requireUser, aiLimiter, async (req, res) => {
  const notes = text(req.body?.notes, "Catatan", { min: 20, max: 20_000 });
  const count = Number(req.body?.count ?? 8);
  const difficulty = String(req.body?.difficulty ?? "sedang");

  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new HttpError(422, "Jumlah kartu harus antara 1 dan 20.");
  }
  if (!DIFFICULTIES.has(difficulty)) {
    throw new HttpError(422, "Kesulitan harus mudah, sedang, atau sulit.");
  }

  try {
    const result = await generateCards(notes, count, difficulty);
    res.json(result);
  } catch (err) {
    if (err instanceof NotesTooShortError) throw new HttpError(422, err.message);
    if (err instanceof AIError) throw new HttpError(502, err.message);
    throw err;
  }
});

export default router;