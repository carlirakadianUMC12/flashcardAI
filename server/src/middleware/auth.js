/** Middleware autentikasi dan pencarian entitas milik pengguna. */
import mongoose from "mongoose";
import { SESSION_COOKIE } from "../config.js";
import { HttpError } from "../lib/http.js";
import { userFromToken } from "../lib/sessions.js";
import { Deck } from "../models/index.js";

/** Tempelkan req.user bila cookie sesi valid. Selain itu jawab 401. */
export async function requireUser(req, _res, next) {
  const user = await userFromToken(req.cookies?.[SESSION_COOKIE]);
  if (!user) {
    throw new HttpError(401, "Silakan masuk terlebih dahulu.");
  }
  req.user = user;
  next();
}

/** Deck milik pengguna lain dianggap tidak ada (404) agar tidak bocor keberadaannya. */
export async function findDeck(userId, deckId) {
  if (!mongoose.isValidObjectId(deckId)) {
    throw new HttpError(404, "Deck tidak ditemukan.");
  }
  const deck = await Deck.findOne({ _id: deckId, user: userId });
  if (!deck) throw new HttpError(404, "Deck tidak ditemukan.");
  return deck;
}
