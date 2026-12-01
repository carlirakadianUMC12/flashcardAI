/** Rute kartu: daftar, tambah (batch), ubah, hapus. */
import { Router } from "express";
import { MAX_CARDS_PER_REQUEST } from "../config.js";
import { HttpError, parseCards, text, todayString } from "../lib/http.js";
import { cardJson } from "../lib/serializers.js";
import { findDeck, requireUser } from "../middleware/auth.js";
import { Card, Review } from "../models/index.js";
import mongoose from "mongoose";

const router = Router();

router.get("/decks/:deckId/cards", requireUser, async (req, res) => {
  const deck = await findDeck(req.user.id, req.params.deckId);
  const cards = await Card.find({ deck: deck._id }).sort({ _id: 1 });
  res.json(cards.map(cardJson));
});

/** Simpan 1..50 kartu sekaligus. Kartu baru langsung jatuh tempo hari ini. */
router.post("/decks/:deckId/cards", requireUser, async (req, res) => {
  const deck = await findDeck(req.user.id, req.params.deckId);
  const cards = parseCards(req.body?.cards, { max: MAX_CARDS_PER_REQUEST });
  const dueDate = todayString();

  const created = await Card.insertMany(
    cards.map((card) => ({ ...card, user: req.user.id, deck: deck._id, dueDate }))
  );
  res.status(201).json({ created: created.length, cards: created.map(cardJson) });
});

/** Perbarui isi kartu (pertanyaan, jawaban, dan/atau tag). */
router.patch("/cards/:cardId", requireUser, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.cardId)) {
    throw new HttpError(404, "Kartu tidak ditemukan.");
  }
  const card = await Card.findOne({ _id: req.params.cardId, user: req.user.id });
  if (!card) throw new HttpError(404, "Kartu tidak ditemukan.");

  const body = req.body ?? {};
  let changed = 0;
  if (body.question !== undefined) {
    card.question = text(body.question, "Pertanyaan", { max: 500 });
    changed += 1;
  }
  if (body.answer !== undefined) {
    card.answer = text(body.answer, "Jawaban", { max: 2000 });
    changed += 1;
  }
  if (body.tag !== undefined) {
    if (typeof body.tag !== "string") throw new HttpError(422, "Tag harus berupa teks.");
    card.tag = body.tag.trim().slice(0, 50);
    changed += 1;
  }
  if (changed === 0) {
    throw new HttpError(422, "Tidak ada perubahan yang dikirim.");
  }

  await card.save();
  res.json(cardJson(card));
});

router.delete("/cards/:cardId", requireUser, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.cardId)) {
    throw new HttpError(404, "Kartu tidak ditemukan.");
  }
  const card = await Card.findOneAndDelete({
    _id: req.params.cardId,
    user: req.user.id,
  });
  if (!card) throw new HttpError(404, "Kartu tidak ditemukan.");

  await Review.deleteMany({ card: card._id });
  res.status(204).end();
});

export default router;
