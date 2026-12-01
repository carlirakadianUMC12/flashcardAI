/**
 * Sesi belajar satu batch: tampilkan pertanyaan, balik kartu, lalu nilai (Ulangi / Mudah).
 * Shortcut: Spasi/Enter membalik, angka 1 (Ulangi) & 2 (Mudah).
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import Notice from "./Notice.jsx";
import FlashCard3D from "./FlashCard3D.jsx";
const ConfettiBurst = lazy(() => import("./ConfettiBurst.jsx"));

const RATINGS = [
  { rating: "again", label: "Ulangi", key: "1" },
  { rating: "easy", label: "Mudah", key: "2" },
];

const EMPTY_COUNTS = { again: 0, easy: 0 };

export default function ReviewSession({ deckId, cram, onCram, onDone, onAgain }) {
  const [queue, setQueue] = useState(null);
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [againCards, setAgainCards] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setQueue(null);
    setIndex(0);
    setFlipped(false);
    setCounts(EMPTY_COUNTS);
    setAgainCards([]);
    setError("");

    const params = new URLSearchParams();
    if (deckId) params.set("deckId", deckId);
    if (cram) params.set("cram", "1");

    api(`/study?${params.toString()}`, { signal: controller.signal })
      .then((cards) => setQueue(cards))
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err.message);
        setQueue([]);
      });

    return () => controller.abort();
  }, [deckId, cram]);

  const card = queue?.[index];

  const rate = useCallback(
    async (rating) => {
      if (!card || busy) return;
      setBusy(true);
      setError("");
      try {
        await api(`/cards/${card.id}/review`, { method: "POST", body: { rating } });
        setCounts((prev) => ({ ...prev, [rating]: prev[rating] + 1 }));

        if (rating === "again") {
          setAgainCards((prev) => [...prev, card]);
        }

        setFlipped(false);
        setIndex((value) => value + 1);
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
    },
    [card, busy]
  );

  useEffect(() => {
    function onKey(event) {
      if (!card) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select")) return;

      if (event.code === "Space" || event.key === "Enter") {
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }
      const hit = RATINGS.find((item) => item.key === event.key);
      if (hit && flipped) {
        event.preventDefault();
        rate(hit.rating);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, rate]);

  if (error && !queue?.length) {
    return <Notice tone="error">{error}</Notice>;
  }
  if (queue === null) {
    return <p className="page-note">Menyiapkan kartu…</p>;
  }

  if (queue.length === 0) {
    return (
      <div className="empty-panel">
        <h2>Semua tuntas hari ini! 🎉</h2>
        <p className="muted">
          Tidak ada kartu yang jatuh tempo. Kamu tetap bisa berlatih ulang semua kartu kapan saja.
        </p>
        <div className="row-actions center">
          {onCram && !cram && (
            <button type="button" className="btn btn-primary" onClick={onCram}>
              Latih semua kartu
            </button>
          )}
          {cram && onDone && (
            <button type="button" className="btn btn-ghost" onClick={onDone}>
              Kembali
            </button>
          )}
        </div>
      </div>
    );
  }

  if (index >= queue.length) {
    const total = counts.again + counts.easy;
    const correct = counts.easy;
    const accuracy = total ? Math.round((correct / total) * 100) : 0;

    return (
      <div className="done-panel">
        <Suspense fallback={null}>
          <ConfettiBurst count={80} />
        </Suspense>
        <p className="eyebrow">Pelajaran selesai!</p>
        <h2>Hebat! {total} kartu selesai 🎉</h2>
        <p className="muted">
          {againCards.length > 0
            ? `Ada ${againCards.length} soal yang perlu kamu ulangi lagi.`
            : "Luar biasa! Semua soal berhasil dikuasai tanpa perlu diulang."}
        </p>

        <div className="done-stats">
          <div>
            <span>{correct}</span>
            <small>Mudah</small>
          </div>
          <div>
            <span>{againCards.length}</span>
            <small>Harus Diulang</small>
          </div>
          <div>
            <span>{accuracy}%</span>
            <small>Akurasi</small>
          </div>
        </div>

        {againCards.length > 0 && (
          <div
            style={{
              width: "100%",
              maxWidth: "34rem",
              textAlign: "left",
              marginTop: "0.6rem",
              marginBottom: "0.6rem",
            }}
          >
            <p className="eyebrow" style={{ color: "var(--duo-red-dark)", marginBottom: "0.5rem" }}>
              Daftar Soal yang Harus Diulang ({againCards.length})
            </p>
            <ul className="card-list">
              {againCards.map((item, idx) => (
                <li
                  key={`${item.id}-${idx}`}
                  className="card-row"
                  style={{
                    borderColor: "#ff9e9e",
                    background: "var(--duo-red-soft)",
                    padding: "0.85rem 1rem",
                  }}
                >
                  <div className="card-body">
                    <p className="card-q" style={{ color: "var(--duo-red-dark)" }}>
                      {idx + 1}. {item.question}
                    </p>
                    <p className="card-a" style={{ color: "var(--ink)", fontWeight: 700 }}>
                      Jawaban: {item.answer}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="row-actions center">
          {onAgain && (
            <button type="button" className="btn btn-primary" onClick={onAgain}>
              Lanjut latihan lagi
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate("/")}
          >
            Kembali ke beranda
          </button>
        </div>
      </div>
    );
  }

  const progressPct = Math.round((index / queue.length) * 100);

  return (
    <div className="session">
      <div className="session-head">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="eyebrow" style={{ margin: 0 }}>
            Progres Sesi
          </span>
          <span className="small" style={{ fontWeight: 800 }}>
            {index + 1} / {queue.length}
          </span>
        </div>
        <div
          className="bar"
          style={{ height: "16px", padding: "3px" }}
          aria-hidden="true"
        >
          <span
            style={{
              width: `${Math.max(6, progressPct)}%`,
              position: "relative",
              boxShadow: "inset 0 3px 0 rgba(255,255,255,0.35)",
            }}
          />
        </div>
      </div>

      <Notice tone="error">{error}</Notice>

      <FlashCard3D
        key={card.id}
        flipped={flipped}
        question={card.question}
        answer={card.answer}
        tag={card.tag}
        onFlip={() => setFlipped((value) => !value)}
        hint="Klik atau tekan Spasi untuk melihat jawaban"
      />

      {flipped ? (
        <div className="ratings">
          {RATINGS.map((item) => (
            <button
              key={item.rating}
              type="button"
              className={`btn rating rating-${item.rating}`}
              onClick={() => rate(item.rating)}
              disabled={busy}
            >
              <span>{item.label}</span>
              <kbd>{item.key}</kbd>
            </button>
          ))}
        </div>
      ) : (
        <p className="page-note center">
          Ingat jawabannya, lalu ketuk kartu untuk mengecek!
        </p>
      )}
    </div>
  );
}