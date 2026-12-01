/** Rute autentikasi: daftar, masuk, keluar, profil, lupa & reset kata sandi. */
import { Router } from "express";
import { APP_URL, NODE_ENV, SESSION_COOKIE, SESSION_DAYS, MIN_PASSWORD } from "../config.js";
import { HttpError, isValidEmail, normalizeEmail } from "../lib/http.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { rateLimit } from "../lib/ratelimit.js";
import {
  consumeResetToken, createResetToken, createSession, deliverResetLink, destroySession,
} from "../lib/sessions.js";
import { requireUser } from "../middleware/auth.js";
import { PasswordReset, Session, User } from "../models/index.js";
import { userJson } from "../lib/serializers.js";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 15,
  message: "Terlalu banyak percobaan masuk/daftar. Coba lagi dalam 15 menit.",
});

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: NODE_ENV === "production",
    maxAge: SESSION_DAYS * 86_400_000,
    path: "/",
  });
}

function assertPassword(password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    throw new HttpError(422, `Kata sandi minimal ${MIN_PASSWORD} karakter.`);
  }
}

router.post("/register", authLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!isValidEmail(email)) throw new HttpError(422, "Format email tidak valid.");
  assertPassword(req.body?.password);
  const name =
    typeof req.body?.name === "string" && req.body.name.trim()
      ? req.body.name.trim().slice(0, 80)
      : email.split("@")[0];

  if (await User.exists({ email })) {
    throw new HttpError(409, "Email ini sudah terdaftar. Silakan masuk.");
  }

  let user;
  try {
    user = await User.create({ email, name, passwordHash: hashPassword(req.body.password) });
  } catch (err) {
    if (err?.code === 11000) {
      throw new HttpError(409, "Email ini sudah terdaftar. Silakan masuk.");
    }
    throw err;
  }

  setSessionCookie(res, await createSession(user._id));
  res.status(201).json(userJson(user));
});

router.post("/login", authLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const user = await User.findOne({ email });

  if (!user || !verifyPassword(String(req.body?.password ?? ""), user.passwordHash)) {
    throw new HttpError(401, "Email atau kata sandi salah.");
  }

  setSessionCookie(res, await createSession(user._id));
  res.json(userJson(user));
});

router.post("/logout", async (req, res) => {
  await destroySession(req.cookies?.[SESSION_COOKIE]);
  res.clearCookie(SESSION_COOKIE, { path: "/" });
  res.json({ ok: true });
});

router.get("/me", requireUser, (req, res) => {
  res.json(req.user);
});

router.post("/forgot", authLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const user = await User.findOne({ email });
  if (user) {
    const token = await createResetToken(user._id);
    deliverResetLink(user.email, `${APP_URL}/reset?token=${token}`);
  }
  res.json({
    message:
      "Jika emailmu terdaftar, tautan reset sudah dibuat. Di mode lokal, tautan muncul di jendela terminal tempat server berjalan.",
  });
});

router.post("/reset", authLimiter, async (req, res) => {
  assertPassword(req.body?.password);
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (!token) throw new HttpError(400, "Tautan reset tidak valid atau sudah kedaluwarsa.");

  const userId = await consumeResetToken(token);
  if (!userId) {
    throw new HttpError(400, "Tautan reset tidak valid atau sudah kedaluwarsa.");
  }

  await User.updateOne({ _id: userId }, { $set: { passwordHash: hashPassword(req.body.password) } });
  await Session.deleteMany({ user: userId });
  await PasswordReset.deleteMany({ user: userId, usedAt: { $ne: null } });
  res.json({ ok: true });
});

export default router;