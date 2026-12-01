/** Sesi belajar: antrean kartu jatuh tempo dan pencatatan penilaian (SM-2). */
import { Router } from "express";
import mongoose from "mongoose";
import { MAX_STUDY_BATCH } from "../config.js";
import { HttpError, shiftDay, todayString } from "../lib/http.js";
import { cardJson } from "../lib/serializers.js";
import { RATING_NAMES, schedule } from "../lib/sm2.js";
import { findDeck, requireUser } from "../middleware/auth.js";
import { Card, Review } from "../models/index.js";

const router = Router();

/** Berapa hari lagi kartu muncul untuk tiap tombol rating (petunjuk di UI). */
function previewDays(card) {
  const state = {
    ease: card.ease,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
  };
  const result = {};
  for (const [name, rating] of Object.entries(RATING_NAMES)) {
    result[name] = schedule(state, rating).intervalDays;
  }
  return result;
}

router.get("/study", requireUser, async (req, res) => {
  const filter = { user: req.user.id };
  const cram = req.query.cram === "1" || req.query.cram === "true";

  if (req.query.deckId) {
    const deck = await findDeck(req.user.id, req.query.deckId);
    filter.deck = deck._id;
  }
  if (!cram) filter.dueDate = { $lte: todayString() };

  const cards = await Card.find(filter)
    .sort(cram ? { ease: 1, _id: 1 } : { dueDate: 1, _id: 1 })
    .limit(MAX_STUDY_BATCH);

  res.json(cards.map((card) => ({ ...cardJson(card), previewDays: previewDays(card) })));
});

/**
 * Catat satu penilaian: perbarui jadwal kartu dan tulis riwayat.
 * Body: { rating: "again" | "hard" | "good" | "easy" } atau angka 1..4.
 */
router.post("/cards/:cardId/review", requireUser, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.cardId)) {
    throw new HttpError(404, "Kartu tidak ditemukan.");
  }
  const card = await Card.findOne({ _id: req.params.cardId, user: req.user.id });
  if (!card) throw new HttpError(404, "Kartu tidak ditemukan.");

  const raw = req.body?.rating;
  const rating = typeof raw === "string" ? RATING_NAMES[raw.toLowerCase()] : Number(raw);
  if (![1, 2, 3, 4].includes(rating)) {
    throw new HttpError(422, "Rating harus again, hard, good, easy (atau 1-4).");
  }

  const next = schedule(
    { ease: card.ease, intervalDays: card.intervalDays, repetitions: card.repetitions },
    rating
  );
  const today = todayString();
  const dueDate = shiftDay(today, next.intervalDays);

  card.ease = next.ease;
  card.intervalDays = next.intervalDays;
  card.repetitions = next.repetitions;
  card.dueDate = dueDate;
  card.lastReviewed = new Date();
  await card.save();

  await Review.create({
    user: req.user.id,
    card: card._id,
    rating,
    reviewedAt: new Date(),
    reviewedOn: today,
    intervalAfter: next.intervalDays,
    easeAfter: next.ease,
  });

  res.json({ ...cardJson(card), previewDays: previewDays(card) });
});

export default router;
