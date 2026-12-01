/**
 * Skema Mongoose untuk seluruh entitas.
 * Aturan penting:
 *  - Deck dan Card menyimpan `user`, sehingga query selalu bisa dibatasi per pemilik.
 *  - `dueDate` dan `reviewedOn` disimpan sebagai string "YYYY-MM-DD" (tanggal lokal)
 *    agar perbandingan tanggal tidak terpengaruh zona waktu.
 */
import mongoose from "mongoose";

const { Schema, model, models } = mongoose;

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, default: "", trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

const sessionSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  expiresAt: { type: Date, required: true },
});
// TTL index: MongoDB menghapus sesi kedaluwarsa otomatis.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const passwordResetSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
});

const deckSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // Salinan nama dalam huruf kecil: dipakai untuk UNIQUE agar "Biologi" dan "biologi"
    // dianggap sama tanpa perlu collation khusus.
    nameKey: { type: String, required: true },
  },
  { timestamps: true }
);
deckSchema.index({ user: 1, nameKey: 1 }, { unique: true });

const cardSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    deck: { type: Schema.Types.ObjectId, ref: "Deck", required: true },
    question: { type: String, required: true, trim: true, maxlength: 500 },
    answer: { type: String, required: true, trim: true, maxlength: 2000 },
    tag: { type: String, default: "", trim: true, maxlength: 50 },
    ease: { type: Number, default: 2.5, min: 1.3 },
    intervalDays: { type: Number, default: 0, min: 0 },
    repetitions: { type: Number, default: 0, min: 0 },
    dueDate: { type: String, required: true },
    lastReviewed: { type: Date, default: null },
  },
  { timestamps: true }
);
cardSchema.index({ deck: 1, dueDate: 1 });
cardSchema.index({ user: 1, dueDate: 1 });

const reviewSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  card: { type: Schema.Types.ObjectId, ref: "Card", required: true },
  rating: { type: Number, required: true, min: 1, max: 4 },
  reviewedAt: { type: Date, required: true },
  reviewedOn: { type: String, required: true }, // "YYYY-MM-DD" untuk agregasi harian
  intervalAfter: { type: Number, required: true },
  easeAfter: { type: Number, required: true },
});
reviewSchema.index({ user: 1, reviewedOn: -1 });

export const User = models.User || model("User", userSchema);
export const Session = models.Session || model("Session", sessionSchema);
export const PasswordReset = models.PasswordReset || model("PasswordReset", passwordResetSchema);
export const Deck = models.Deck || model("Deck", deckSchema);
export const Card = models.Card || model("Card", cardSchema);
export const Review = models.Review || model("Review", reviewSchema);
