/** Rute deck: daftar, buat, detail, ubah nama, hapus, ekspor, impor. */
import { Router } from "express";
import mongoose from "mongoose";
import { MAX_IMPORT_CARDS } from "../config.js";
import { HttpError, parseCards, text, todayString } from "../lib/http.js";
import { deckJson } from "../lib/serializers.js";
import { findDeck, requireUser } from "../middleware/auth.js";
import { Card, Deck, Review } from "../models/index.js";

const router = Router();
router.use(requireUser);

/** Hitung jumlah kartu dan kartu jatuh tempo untuk sekumpulan deck. */
async function countsFor(userId, decks) {
  if (decks.length === 0) return new Map();
  const rows = await Card.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(userId),
        deck: { $in: decks.map((deck) => deck._id) },
      },
    },
    {
      $group: {
        _id: "$deck",
        cardCount: { $sum: 1 },
        dueCount: { $sum: { $cond: [{ $lte: ["$dueDate", todayString()] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((row) => [String(row._id), row]));
}

router.get("/", async (req, res) => {
  const decks = await Deck.find({ user: req.user.id }).sort({ nameKey: 1 });
  const counts = await countsFor(req.user.id, decks);
  res.json(
    decks.map((deck) => {
      const c = counts.get(String(deck._id));
      return deckJson(deck, { cardCount: c?.cardCount ?? 0, dueCount: c?.dueCount ?? 0 });
    })
  );
});

router.post("/", async (req, res) => {
  const name = text(req.body?.name, "Nama deck", { max: 80 });
  const deck = await createDeck(req.user.id, name);
  res.status(201).json(deckJson(deck));
});

router.get("/:deckId", async (req, res) => {
  const deck = await findDeck(req.user.id, req.params.deckId);
  const counts = await countsFor(req.user.id, [deck]);
  const c = counts.get(String(deck._id));
  res.json(deckJson(deck, { cardCount: c?.cardCount ?? 0, dueCount: c?.dueCount ?? 0 }));
});

router.patch("/:deckId", async (req, res) => {
  const deck = await findDeck(req.user.id, req.params.deckId);
  const name = text(req.body?.name, "Nama deck", { max: 80 });
  if (deck.name === name) return res.json(deckJson(deck));
  deck.name = name;
  deck.nameKey = name.toLowerCase();
  try {
    await deck.save();
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, `Deck "${name}" sudah ada.`);
    throw err;
  }
  res.json(deckJson(deck));
});
router.delete("/:deckId", async (req, res) => {
  const deck = await findDeck(req.user.id, req.params.deckId);
  const cards = await Card.find({ deck: deck._id }, "_id").lean();
  const cardIds = cards.map((card) => card._id);

  await Promise.all([
    Review.deleteMany({ card: { $in: cardIds } }),
    Card.deleteMany({ deck: deck._id }),
    Deck.deleteOne({ _id: deck._id, user: req.user.id }),
  ]);
  res.status(204).end();
});

/** Unduh isi deck (nama dan daftar kartu) sebagai JSON. */
router.get("/:deckId/export", async (req, res) => {
  const deck = await findDeck(req.user.id, req.params.deckId);
  const cards = await Card.find({ deck: deck._id }, "question answer tag").sort({ _id: 1 }).lean();
  res.json({ name: deck.name, cards });
});

/** Buat deck baru dari file JSON hasil ekspor. */
router.post("/import", async (req, res) => {
  const name = text(req.body?.name, "Nama deck", { max: 80 });
  const cards = parseCards(req.body?.cards, { max: MAX_IMPORT_CARDS });
  const deck = await createDeck(req.user.id, name);

  try {
    await Card.insertMany(
      cards.map((card) => ({ ...card, user: req.user.id, deck: deck._id, dueDate: todayString() }))
    );
  } catch (err) {
    // Jangan tinggalkan deck kosong bila penyimpanan kartu gagal.
    await Deck.deleteOne({ _id: deck._id });
    throw err;
  }
  res.status(201).json({ id: String(deck._id), name: deck.name, created: cards.length });
});

async function createDeck(userId, name) {
  try {
    return await Deck.create({ user: userId, name, nameKey: name.toLowerCase() });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, `Deck "${name}" sudah ada.`);
    throw err;
  }
}

export default router;
