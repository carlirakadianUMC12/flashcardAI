/**
 * Uji asap end-to-end: jalankan server sungguhan di atas MongoDB in-memory,
 * lalu jalankan alur utama lewat HTTP (tanpa membuka browser).
 *
 *   npm run smoke
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";

// Pastikan fetch lokal ke 127.0.0.1 tidak dibelokkan oleh proxy sistem Windows
delete process.env.HTTP_PROXY;
delete process.env.HTTPS_PROXY;
delete process.env.http_proxy;
delete process.env.https_proxy;

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4311;
const BASE = `http://127.0.0.1:${PORT}`;

let cookie = "";
let passed = 0;

async function request(pathname, { method = "GET", body } = {}) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  if (cookie) options.headers.Cookie = cookie;

  const response = await fetch(`${BASE}/api${pathname}`, options);
  const raw = await response.text();
  const data = raw ? JSON.parse(raw) : null;

  const setCookie = response.headers.getSetCookie?.()[0];
  if (setCookie) cookie = setCookie.split(";")[0];

  return { status: response.status, data };
}

function check(label, condition) {
  assert.ok(condition, `GAGAL: ${label}`);
  passed += 1;
  console.log(`  ok  ${label}`);
}

async function waitForServer() {
  let lastErr = "";
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
      lastErr = `HTTP ${response.status} ${response.statusText}`;
    } catch (err) {
      lastErr = err?.cause?.message || err.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Server tidak siap setelah 15 detik. Penyebab: ${lastErr}`);
}

async function main() {
  console.log("[smoke] menyiapkan MongoDB in-memory…");
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri("flashcard_smoke");

  const child = spawn(process.execPath, ["src/index.js"], {
    cwd: path.resolve(here, ".."),
    env: { ...process.env, MONGODB_URI: uri, PORT: String(PORT), NODE_ENV: "test" },
    stdio: "inherit",
  });

  child.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`[smoke] Proses server berhenti lebih awal dengan kode ${code}`);
    }
  });

  try {
    await waitForServer();
    console.log("[smoke] server siap, menjalankan skenario:");

    let res = await request("/decks");
    check("tanpa login ditolak 401", res.status === 401);

    res = await request("/auth/register", {
      method: "POST",
      body: { name: "Penguji", email: "uji@contoh.id", password: "rahasia123" },
    });
    check("registrasi akun 201", res.status === 201 && res.data.email === "uji@contoh.id");

    res = await request("/auth/me");
    check("sesi terbaca setelah registrasi", res.status === 200 && res.data.name === "Penguji");

    res = await request("/decks", { method: "POST", body: { name: "Biologi Sel" } });
    check("buat deck 201", res.status === 201);
    const deckId = res.data.id;

    res = await request("/decks", { method: "POST", body: { name: "biologi sel" } });
    check("nama deck duplikat (tanpa beda huruf) ditolak 409", res.status === 409);

    res = await request(`/decks/${deckId}/cards`, {
      method: "POST",
      body: {
        cards: [
          { question: "Apa fungsi mitokondria?", answer: "Menghasilkan ATP.", tag: "organel" },
          { question: "Apa itu osmosis?", answer: "Perpindahan air lewat membran.", tag: "transport" },
        ],
      },
    });
    check("tambah 2 kartu 201", res.status === 201 && res.data.created === 2);
    const [cardA, cardB] = res.data.cards;

    res = await request(`/decks/${deckId}/cards`);
    check("daftar kartu berisi 2", res.status === 200 && res.data.length === 2);

    res = await request(`/cards/${cardA.id}`, {
      method: "PATCH",
      body: { question: "Apa fungsi utama mitokondria?", tag: "organel sel" },
    });
    check(
      "ubah kartu (UPDATE) 200",
      res.status === 200 && res.data.question.includes("utama") && res.data.tag === "organel sel"
    );

    res = await request(`/cards/${cardA.id}/review`, {
      method: "POST",
      body: { rating: "good" },
    });
    check(
      "nilai kartu: interval 1 hari",
      res.status === 200 && res.data.intervalDays === 1 && res.data.previewDays.good === 6
    );

    res = await request(`/cards/${cardA.id}/review`, {
      method: "POST",
      body: { rating: "salah" },
    });
    check("rating tidak dikenal ditolak 422", res.status === 422);

    res = await request(`/study?deckId=${deckId}`);
    check("antrean belajar hanya kartu yang jatuh tempo", res.status === 200 && res.data.length === 1);

    res = await request("/stats");
    check(
      "statistik menghitung 1 ulasan hari ini",
      res.status === 200 &&
        res.data.totalCards === 2 &&
        res.data.reviews7d.at(-1).count === 1 &&
        res.data.streakDays >= 1
    );

    res = await request(`/decks/${deckId}/export`);
    check("ekspor deck berisi 2 kartu", res.status === 200 && res.data.cards.length === 2);

    res = await request("/decks/import", {
      method: "POST",
      body: { name: "Salinan Biologi", cards: res.data.cards },
    });
    check("impor deck 201", res.status === 201 && res.data.created === 2);
    const copyId = res.data.id;

    res = await request(`/decks/${deckId}`, { method: "PATCH", body: { name: "Biologi Sel A" } });
    check("ubah nama deck 200", res.status === 200 && res.data.name === "Biologi Sel A");

    res = await request(`/cards/${cardB.id}`, { method: "DELETE" });
    check("hapus kartu 204", res.status === 204);

    res = await request(`/decks/${copyId}`, { method: "DELETE" });
    check("hapus deck 204", res.status === 204);

    // Deck hasil ekspor bisa berisi lebih dari 50 kartu; impor harus tetap menerimanya.
    res = await request("/decks/import", {
      method: "POST",
      body: {
        name: "Deck Besar",
        cards: Array.from({ length: 60 }, (_, i) => ({
          question: `Pertanyaan ${i + 1}?`,
          answer: `Jawaban ${i + 1}.`,
          tag: "uji",
        })),
      },
    });
    check("impor 60 kartu 201", res.status === 201 && res.data.created === 60);
    const bigDeckId = res.data.id;

    res = await request(`/decks/${bigDeckId}`, { method: "DELETE" });
    check("hapus deck besar 204", res.status === 204);

    res = await request("/decks");
    check("satu deck tersisa", res.status === 200 && res.data.length === 1 && res.data[0].cardCount === 1);

    res = await request("/auth/logout", { method: "POST" });
    check("keluar 200", res.status === 200);

    res = await request("/decks");
    check("setelah keluar ditolak 401", res.status === 401);

    res = await request("/auth/login", {
      method: "POST",
      body: { email: "uji@contoh.id", password: "salah-sekali" },
    });
    check("kata sandi salah ditolak 401", res.status === 401);

    res = await request("/auth/login", {
      method: "POST",
      body: { email: "uji@contoh.id", password: "rahasia123" },
    });
    check("masuk kembali 200", res.status === 200);

    console.log(`\n[smoke] LULUS: ${passed} pemeriksaan.`);
  } finally {
    child.kill();
    await mongo.stop();
  }
}

main().catch((err) => {
  console.error("\n[smoke] GAGAL:", err.message);
  process.exitCode = 1;
});