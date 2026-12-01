/** Titik masuk server: menyiapkan Express, rute API, dan (opsional) file React hasil build. */
import fs from "node:fs";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";

import { CLIENT_DIST, NODE_ENV, PORT } from "./config.js";
import { connectDb, disconnectDb } from "./db.js";
import { HttpError } from "./lib/http.js";
import aiRoutes from "./routes/ai.js";
import authRoutes from "./routes/auth.js";
import cardRoutes from "./routes/cards.js";
import deckRoutes from "./routes/decks.js";
import statsRoutes from "./routes/stats.js";
import studyRoutes from "./routes/study.js";

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, mode: NODE_ENV });
});

app.use("/api/auth", authRoutes);
app.use("/api/decks", deckRoutes);
app.use("/api", cardRoutes); // /decks/:id/cards dan /cards/:id
app.use("/api", studyRoutes); // /study dan /cards/:id/review
app.use("/api", statsRoutes); // /stats
app.use("/api", aiRoutes); // /ai-status dan /generate

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Endpoint tidak ditemukan." });
});

// Sajikan hasil build React bila ada. Saat pengembangan, Vite yang melayani UI
// dan meneruskan /api ke server ini (lihat client/vite.config.js).
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    if (!req.accepts("html")) return next();
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

// Penanganan error terpusat: pesan yang dikirim ke pengguna selalu ringkas.
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Body JSON tidak valid." });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: "Data dengan nama yang sama sudah ada." });
  }
  if (err?.name === "ValidationError") {
    const first = Object.values(err.errors ?? {})[0];
    return res.status(422).json({ error: first?.message ?? "Data tidak valid." });
  }
  if (err?.name === "CastError") {
    return res.status(404).json({ error: "Data tidak ditemukan." });
  }

  console.error("[server] error tak terduga:", err);
  res.status(500).json({ error: "Terjadi kesalahan di server." });
});

async function main() {
  // Buka port HTTP terlebih dahulu agar health check platform cloud langsung lolos
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[server] API berjalan di http://0.0.0.0:${PORT}`);
    if (!fs.existsSync(CLIENT_DIST)) {
      console.log("[server] UI belum di-build. Jalankan 'npm run dev' di folder client.");
    }
  });

  // Hubungkan ke MongoDB setelah port aktif
  try {
    await connectDb();
  } catch (err) {
    console.error("[server] Peringatan: gagal konek MongoDB saat startup:", err.message);
  }

  const shutdown = async (signal) => {
    console.log(`\n[server] ${signal} diterima, menutup...`);
    server.close();
    await disconnectDb();
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[server] Fatal startup error:", err);
  process.exit(1);
});