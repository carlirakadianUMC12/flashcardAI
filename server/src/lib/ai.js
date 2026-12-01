/**
 * Generasi flashcard dari catatan.
 *
 * Mode dipilih otomatis dari variabel lingkungan:
 *   1. ANTHROPIC_API_KEY terisi -> Claude
 *   2. OPENAI_API_KEY terisi    -> endpoint kompatibel OpenAI (Gemini, Groq, OpenAI)
 *   3. keduanya kosong          -> mode demo (kartu dibuat dari kalimat catatan)
 *
 * Tidak ada fallback diam-diam: jika key ada tetapi API gagal, AIError dilempar
 * dan pesannya ditampilkan ke pengguna.
 */
import { text } from "./http.js";

const TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 2;

const DIFFICULTY_TEXT = {
  mudah: "mudah, untuk pemahaman dasar",
  sedang: "sedang, membutuhkan pemahaman konsep",
  sulit: "sulit, membutuhkan penerapan dan perbandingan konsep",
};

function buildPrompt(count, difficulty, notes) {
  return `Buat tepat ${count} flashcard belajar dalam bahasa yang sama dengan catatan berikut.
Tingkat kesulitan: ${DIFFICULTY_TEXT[difficulty]}.
Aturan:
- Satu konsep per kartu. Pertanyaan jelas dan bisa dijawab dari catatan.
- Jawaban singkat (maksimal 2 kalimat) dan akurat sesuai catatan.
- "tag" berisi topik singkat (1-3 kata).
- Balas HANYA dengan JSON array, tanpa penjelasan dan tanpa markdown.
Format: [{"question": "...", "answer": "...", "tag": "..."}]

Catatan:
"""
${notes}
"""`;
}

export class AIError extends Error {}

export function providerName() {
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "claude";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  return "mock";
}

export function aiStatus() {
  const provider = providerName();
  return {
    provider,
    model: provider === "mock" ? null : process.env.AI_MODEL?.trim() || null,
  };
}

function clean(value) {
  return value == null ? "" : String(value).trim();
}

/** Ubah balasan LLM menjadi daftar kartu valid. Item rusak dilewati. */
export function parseCards(raw) {
  let body = String(raw).trim();
  body = body.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");

  let data;
  try {
    data = JSON.parse(body);
  } catch {
    throw new ValueError("balasan AI bukan JSON yang valid");
  }
  if (!Array.isArray(data)) throw new ValueError("balasan AI bukan daftar kartu");

  const cards = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    try {
      cards.push({
        question: text(item.question, "pertanyaan", { max: 500 }),
        answer: text(item.answer, "jawaban", { max: 2000 }),
        tag: clean(item.tag).slice(0, 50),
      });
    } catch {
      // lewati kartu yang kosong atau terlalu panjang
    }
  }
  if (cards.length === 0) throw new ValueError("tidak ada kartu valid dalam balasan AI");
  return cards;
}

class ValueError extends Error {}

/** Catatan terlalu pendek untuk mode demo (bukan kegagalan layanan AI). */
export class NotesTooShortError extends Error {}

/**
 * Mode demo: kartu dibuat langsung dari kalimat catatan, tanpa AI.
 * Hasilnya sengaja terlihat sederhana agar tidak disangka hasil AI.
 */
export function mockCards(notes, count) {
  let plain = notes.replace(/[*_`#>]+/g, "");
  plain = plain.replace(/^\s*(?:[-+]|\d+[.)])\s+/gm, "");

  const sentences = [];
  for (const raw of plain.split(/[.\n!?]+/)) {
    const sentence = raw.trim().replace(/^[:\s]+|[:\s]+$/g, "");
    if (sentence.length < 25) continue;
    if (sentence.toLowerCase().startsWith("berikut")) continue;
    sentences.push(sentence);
  }
  if (sentences.length === 0) {
    throw new NotesTooShortError(
      "Catatan terlalu pendek untuk mode demo. Tambahkan kalimat yang lebih panjang."
    );
  }

  return sentences.slice(0, count).map((sentence) => {
    let question;
    if (sentence.includes(" adalah ")) {
      const term = sentence.split(" adalah ", 1)[0].slice(0, 80);
      question = `Apa yang dimaksud dengan ${term}?`;
    } else {
      const topic = sentence.split(/\s+/).slice(0, 3).join(" ");
      question = `Jelaskan poin catatan tentang "${topic}".`;
    }
    return { question, answer: sentence.slice(0, 500), tag: "demo" };
  });
}

/** POST JSON dan terjemahkan kegagalan umum menjadi pesan yang jelas. */
async function postJson(url, headers, body) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AIError("Tidak bisa terhubung ke layanan AI. Periksa koneksi internet.");
  }

  const status = response.status;
  if (status === 401 || status === 403) {
    throw new AIError("API key ditolak. Periksa isi API key di file .env.");
  }
  if (status === 404) {
    throw new AIError(
      "Model atau alamat API tidak ditemukan. Periksa AI_MODEL dan OPENAI_BASE_URL di .env."
    );
  }
  if (status === 429) {
    throw new AIError("Batas pemakaian API tercapai. Tunggu beberapa menit, lalu coba lagi.");
  }
  if (status >= 400) {
    throw new AIError(`Layanan AI mengembalikan error (kode ${status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new AIError("Respons layanan AI bukan JSON.");
  }
}

async function callOpenAICompatible(prompt) {
  const key = process.env.OPENAI_API_KEY.trim();
  const base = process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const model = process.env.AI_MODEL?.trim();
  if (!model) throw new AIError("AI_MODEL belum diisi di file .env.");

  const data = await postJson(
    `${base.replace(/\/+$/, "")}/chat/completions`,
    { Authorization: `Bearer ${key}` },
    { model, messages: [{ role: "user", content: prompt }], temperature: 0.4 }
  );
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new AIError("Format respons layanan AI tidak dikenali.");
  }
  return content;
}

async function callClaude(prompt) {
  const key = process.env.ANTHROPIC_API_KEY.trim();
  const model = process.env.AI_MODEL?.trim() || "claude-sonnet-4-5";
  const data = await postJson(
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": key, "anthropic-version": "2023-06-01" },
    { model, max_tokens: 2000, messages: [{ role: "user", content: prompt }] }
  );
  if (!Array.isArray(data?.content)) {
    throw new AIError("Format respons layanan AI tidak dikenali.");
  }
  return data.content
    .filter((block) => block?.type === "text")
    .map((block) => block.text ?? "")
    .join("");
}

/** Kembalikan {provider, cards}. Draf belum disimpan ke database. */
export async function generateCards(notes, count, difficulty) {
  const provider = providerName();
  if (provider === "mock") {
    return { provider, cards: mockCards(notes, count) };
  }

  const prompt = buildPrompt(count, difficulty, notes);
  const call = provider === "claude" ? callClaude : callOpenAICompatible;

  let lastError = "tidak diketahui";
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const raw = await call(prompt);
    try {
      return { provider, cards: parseCards(raw).slice(0, count) };
    } catch (err) {
      if (!(err instanceof ValueError)) throw err;
      lastError = err.message;
    }
  }
  throw new AIError(
    `AI tidak mengembalikan kartu yang valid setelah ${MAX_ATTEMPTS} percobaan ` +
      `(${lastError}). Coba lagi atau ubah catatan.`
  );
}
