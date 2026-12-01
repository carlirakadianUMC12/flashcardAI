/**
 * Sesi login: token acak di cookie, yang disimpan di database hanya hash SHA-256.
 * Token reset kata sandi memakai aturan yang sama.
 */
import { createHash, randomBytes } from "node:crypto";
import { PasswordReset, Session } from "../models/index.js";
import { SESSION_DAYS, RESET_MINUTES } from "../config.js";

const sha = (token) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  await Session.create({
    tokenHash: sha(token),
    user: userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
  });
  return token;
}

export async function userFromToken(token) {
  if (!token) return null;
  const session = await Session.findOne({
    tokenHash: sha(token),
    expiresAt: { $gt: new Date() },
  }).populate("user", "email name").lean();
  if (!session?.user) return null;
  return {
    id: String(session.user._id),
    email: session.user.email,
    name: session.user.name,
  };
}

export async function destroySession(token) {
  if (token) await Session.deleteOne({ tokenHash: sha(token) });
}

/** Token reset baru; token lama milik pengguna yang sama otomatis dibatalkan. */
export async function createResetToken(userId) {
  await PasswordReset.updateMany(
    { user: userId, usedAt: null },
    { $set: { usedAt: new Date() } }
  );
  const token = randomBytes(32).toString("base64url");
  await PasswordReset.create({
    tokenHash: sha(token),
    user: userId,
    expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
  });
  return token;
}

/** Kembalikan user id dan tandai token terpakai. null bila token tidak valid. */
export async function consumeResetToken(token) {
  const hashed = sha(token);
  const reset = await PasswordReset.findOneAndUpdate(
    { tokenHash: hashed, usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } }
  );
  return reset ? String(reset.user) : null;
}

/** Belum ada layanan email: tautan dicetak ke terminal server. */
export function deliverResetLink(email, link, minutes = RESET_MINUTES) {
  console.log("\n" + "=".repeat(60));
  console.log(`RESET KATA SANDI untuk ${email}`);
  console.log(link);
  console.log(`Berlaku ${minutes} menit dan hanya bisa dipakai sekali.`);
  console.log("=".repeat(60) + "\n");
}
