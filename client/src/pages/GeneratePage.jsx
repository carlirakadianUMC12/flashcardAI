/** Buat draf kartu dari catatan (teks atau file PDF/DOCX/PPTX), periksa/edit, lalu simpan ke deck. */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
import JSZip from "jszip";
import { api } from "../api.js";
import Notice from "../components/Notice.jsx";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const COUNTS = [4, 6, 8, 10, 12, 15, 20];

/** Ekstrak teks dari PDF */
async function extractPdfText(arrayBuffer) {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str).join(" ");
    if (pageText.trim()) pages.push(pageText.trim());
  }
  return pages.join("\n\n");
}

/** Ekstrak teks dari Word (.docx) */
async function extractDocxText(arrayBuffer) {
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

/** Ekstrak teks dari PowerPoint (.pptx) per slide */
async function extractPptxText(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/)[1]);
      const numB = Number(b.match(/slide(\d+)\.xml/)[1]);
      return numA - numB;
    });

  const slidesText = [];
  const parser = new DOMParser();

  for (let i = 0; i < slideFiles.length; i++) {
    const xmlStr = await zip.files[slideFiles[i]].async("string");
    const doc = parser.parseFromString(xmlStr, "application/xml");
    const textNodes = Array.from(doc.getElementsByTagName("a:t"));
    const content = textNodes.map((node) => node.textContent).join(" ").trim();
    if (content) {
      slidesText.push(`[Slide ${i + 1}]\n${content}`);
    }
  }
  return slidesText.join("\n\n");
}

export default function GeneratePage() {
  const navigate = useNavigate();
  const fileInput = useRef(null);
  const docInput = useRef(null);
  const [decks, setDecks] = useState([]);
  const [ai, setAi] = useState(null);
  const [notes, setNotes] = useState("");
  const [count, setCount] = useState(8);
  const [difficulty, setDifficulty] = useState("sedang");
  const [drafts, setDrafts] = useState([]);
  const [provider, setProvider] = useState("");
  const [mode, setMode] = useState("existing");
  const [deckId, setDeckId] = useState("");
  const [newDeckName, setNewDeckName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);

  useEffect(() => {
    Promise.all([api("/decks"), api("/ai-status")])
      .then(([nextDecks, status]) => {
        setDecks(nextDecks);
        setAi(status);
        setDeckId(nextDecks[0]?.id ?? "");
        setMode(nextDecks.length ? "existing" : "new");
      })
      .catch((err) => setError(err.message));
  }, []);

  /** Baca file PDF, DOCX, PPTX, atau TXT lalu masukkan ke kotak catatan */
  async function handleDocUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setMessage("");
    setExtracting(true);

    try {
      const ext = file.name.split(".").pop()?.toLowerCase();
      const buffer = await file.arrayBuffer();
      let extracted = "";

      if (ext === "pdf") {
        extracted = await extractPdfText(buffer);
      } else if (ext === "docx") {
        extracted = await extractDocxText(buffer);
      } else if (ext === "pptx") {
        extracted = await extractPptxText(buffer);
      } else if (ext === "txt" || ext === "md") {
        extracted = await file.text();
      } else {
        throw new Error("Format tidak didukung. Gunakan file .pdf, .docx, .pptx, atau .txt.");
      }

      const cleaned = extracted.replace(/\n{3,}/g, "\n\n").trim();
      if (cleaned.length < 20) {
        throw new Error("Teks di dalam file terlalu sedikit atau file berupa gambar/scan.");
      }

      setNotes(cleaned);

      // Otomatis sarankan nama file sebagai nama deck baru jika user memilih buat deck baru
      const baseName = file.name.replace(/\.[^/.]+$/, "").slice(0, 80);
      if (!newDeckName.trim()) {
        setNewDeckName(baseName);
      }

      setMessage(`Berhasil mengambil ${cleaned.length.toLocaleString("id-ID")} karakter dari "${file.name}".`);
    } catch (err) {
      setError(err.message || "Gagal membaca file dokumen.");
    } finally {
      setExtracting(false);
    }
  }

  async function generate(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const data = await api("/generate", {
        method: "POST",
        body: { notes, count, difficulty },
      });
      setDrafts(data.cards);
      setProvider(data.provider);
      setMessage(`${data.cards.length} draf kartu dibuat. Periksa dulu sebelum disimpan.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  /** Muat kartu dari file JSON ke daftar draf (bisa diperiksa dan diedit dulu). */
  async function importJson(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setMessage("");
    try {
      const raw = (await file.text()).replace(/^\uFEFF/, "");
      const parsed = JSON.parse(raw);

      const list = Array.isArray(parsed) ? parsed : parsed?.cards;
      if (!Array.isArray(list)) {
        throw new Error("File harus berisi { name, cards: [...] } atau array kartu.");
      }

      const cards = list
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          question: String(item.question ?? "").trim().slice(0, 500),
          answer: String(item.answer ?? "").trim().slice(0, 2000),
          tag: String(item.tag ?? "").trim().slice(0, 50),
        }))
        .filter((item) => item.question && item.answer);

      if (cards.length === 0) {
        throw new Error("Tidak ada kartu valid: setiap kartu butuh question dan answer.");
      }

      setDrafts(cards);
      setProvider("file JSON");
      if (!Array.isArray(parsed) && typeof parsed?.name === "string" && parsed.name.trim()) {
        setNewDeckName(parsed.name.trim().slice(0, 80));
        setMode("new");
      }
      setMessage(`${cards.length} kartu dimuat dari file. Periksa dulu sebelum disimpan.`);
    } catch (err) {
      setError(
        err instanceof SyntaxError ? "File bukan JSON yang valid." : err.message
      );
    }
  }

  function updateDraft(index, field, value) {
    setDrafts((prev) =>
      prev.map((draft, i) => (i === index ? { ...draft, [field]: value } : draft))
    );
  }

  function removeDraft(index) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function save() {
    setError("");
    setMessage("");
    const cards = drafts
      .map((draft) => ({
        question: draft.question.trim(),
        answer: draft.answer.trim(),
        tag: draft.tag.trim(),
      }))
      .filter((draft) => draft.question && draft.answer);

    if (cards.length === 0) {
      setError("Tidak ada kartu lengkap untuk disimpan.");
      return;
    }
    if (mode === "new" && !newDeckName.trim()) {
      setError("Isi nama deck baru.");
      return;
    }

    setBusy(true);
    try {
      let targetId = deckId;
      if (mode === "new") {
        const deck = await api("/decks", {
          method: "POST",
          body: { name: newDeckName.trim() },
        });
        targetId = deck.id;
      }
      if (!targetId) throw new Error("Pilih deck tujuan.");
      for (let i = 0; i < cards.length; i += 50) {
        await api(`/decks/${targetId}/cards`, {
          method: "POST",
          body: { cards: cards.slice(i, i + 50) },
        });
      }
      navigate(`/decks/${targetId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <section>
        <p className="eyebrow">Dari catatan</p>
        <h1>Buat kartu dengan AI</h1>
        <p className="muted">
          Unggah file PDF, Word, PowerPoint, atau tempel catatan kuliah secara langsung. Draf
          belum tersimpan sampai kamu menekan Simpan.
        </p>
        {ai && (
          <p className="small">
            <span className={`pill${ai.provider === "mock" ? " pill-warn" : ""}`}>
              {ai.provider === "mock" ? "Mode demo (tanpa AI)" : `AI aktif: ${ai.provider}`}
            </span>
            {ai.model && <span className="muted"> · model {ai.model}</span>}
          </p>
        )}
        <div className="row-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fileInput.current?.click()}
          >
            Impor JSON
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            onChange={importJson}
            hidden
          />
          <span className="muted small">
            Format: {"{ name, cards: [{ question, answer, tag }] }"} atau array kartu.
          </span>
        </div>
      </section>

      <Notice tone="error">{error}</Notice>
      <Notice tone="success">{message}</Notice>

      <form className="panel stack" onSubmit={generate}>
        <div className="field">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.5rem",
              marginBottom: "0.25rem",
            }}
          >
            <label htmlFor="notes" style={{ margin: 0 }}>
              Catatan
            </label>
            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => docInput.current?.click()}
                disabled={extracting || busy}
              >
                {extracting ? "⏳ Membaca file…" : "📄 Ambil dari PDF / Word / PPTX"}
              </button>
              <input
                ref={docInput}
                type="file"
                accept=".pdf,.docx,.pptx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                onChange={handleDocUpload}
                hidden
              />
            </div>
          </div>

          <textarea
            id="notes"
            rows={8}
            required
            minLength={20}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Tempel catatan kuliah di sini, atau klik tombol 'Ambil dari PDF / Word / PPTX' di atas…"
          />
        </div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="count">Jumlah kartu</label>
            <select
              id="count"
              value={count}
              onChange={(event) => setCount(Number(event.target.value))}
            >
              {COUNTS.map((value) => (
                <option key={value} value={value}>
                  {value} kartu
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="difficulty">Tingkat kesulitan</label>
            <select
              id="difficulty"
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value)}
            >
              <option value="mudah">Mudah</option>
              <option value="sedang">Sedang</option>
              <option value="sulit">Sulit</option>
            </select>
          </div>
        </div>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy || extracting || notes.trim().length < 20}
        >
          {busy ? "Membuat draf…" : "Buat draf kartu"}
        </button>
      </form>

      {drafts.length > 0 && (
        <section className="panel stack" aria-labelledby="judul-draf">
          <div className="panel-head">
            <h2 id="judul-draf">Draf kartu ({drafts.length})</h2>
            {provider && <span className="muted small">dibuat oleh {provider}</span>}
          </div>

          <div className="draft-list">
            {drafts.map((draft, index) => (
              <article className="draft" key={index}>
                <div className="draft-head">
                  <strong>Kartu {index + 1}</strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => removeDraft(index)}
                  >
                    Buang
                  </button>
                </div>
                <div className="field">
                  <label htmlFor={`dq-${index}`}>Pertanyaan</label>
                  <textarea
                    id={`dq-${index}`}
                    rows={2}
                    value={draft.question}
                    maxLength={500}
                    onChange={(event) => updateDraft(index, "question", event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`da-${index}`}>Jawaban</label>
                  <textarea
                    id={`da-${index}`}
                    rows={2}
                    value={draft.answer}
                    maxLength={2000}
                    onChange={(event) => updateDraft(index, "answer", event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`dt-${index}`}>Tag</label>
                  <input
                    id={`dt-${index}`}
                    value={draft.tag}
                    maxLength={50}
                    onChange={(event) => updateDraft(index, "tag", event.target.value)}
                  />
                </div>
              </article>
            ))}
          </div>

          <div className="field">
            <span className="label">Simpan ke</span>
            <div className="radio-row">
              <label className="radio">
                <input
                  type="radio"
                  name="target"
                  value="existing"
                  checked={mode === "existing"}
                  onChange={() => setMode("existing")}
                  disabled={decks.length === 0}
                />
                Deck yang sudah ada
              </label>
              <label className="radio">
                <input
                  type="radio"
                  name="target"
                  value="new"
                  checked={mode === "new"}
                  onChange={() => setMode("new")}
                />
                Deck baru
              </label>
            </div>
          </div>

          {mode === "existing" ? (
            <div className="field">
              <label htmlFor="target-deck">Deck tujuan</label>
              <select
                id="target-deck"
                value={deckId}
                onChange={(event) => setDeckId(event.target.value)}
                required
              >
                {decks.map((deck) => (
                  <option key={deck.id} value={deck.id}>
                    {deck.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="new-deck">Nama deck baru</label>
              <input
                id="new-deck"
                value={newDeckName}
                onChange={(event) => setNewDeckName(event.target.value)}
                maxLength={80}
                placeholder="mis. Biologi Sel"
                required
              />
            </div>
          )}

          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? "Menyimpan…" : `Simpan ${drafts.length} kartu`}
          </button>
        </section>
      )}
    </div>
  );
}