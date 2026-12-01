/**
 * Karusel deck 3D statis (tidak berputar otomatis agar tidak bikin pusing).
 * Pengguna menggeser manual dengan tombol panah, klik kartu samping, atau drag.
 */
import { useState, useRef } from "react";
import { Link } from "react-router-dom";

export default function DeckOrbit3D({ decks }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const dragStartX = useRef(null);
  const deckCount = decks.length;

  if (deckCount === 0) return null;

  const step = 360 / deckCount;
  // Membatasi indeks agar tetap aman saat deck ditambah/dihapus
  const current = ((activeIndex % deckCount) + deckCount) % deckCount;

  const prev = () => setActiveIndex((i) => i - 1);
  const next = () => setActiveIndex((i) => i + 1);

  const handlePointerDown = (e) => {
    dragStartX.current = e.clientX;
  };

  const handlePointerUp = (e) => {
    if (dragStartX.current === null) return;
    const diff = e.clientX - dragStartX.current;
    if (diff > 35) prev();
    else if (diff < -35) next();
    dragStartX.current = null;
  };

  return (
    <div className="reveal" style={{ "--i": 5, overflow: "hidden", marginTop: "0.75rem" }}>
      {/* Baris kontrol navigasi (muncul jika deck lebih dari 1) */}
      {deckCount > 1 && (
        <div
          className="row-actions"
          style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}
        >
          <span className="muted small">
            {current + 1} dari {deckCount} deck
          </span>
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={prev}
              aria-label="Deck sebelumnya"
            >
              ◀
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={next}
              aria-label="Deck berikutnya"
            >
              ▶
            </button>
          </div>
        </div>
      )}

      <div
        className="orbit-stage"
        style={{ minHeight: "300px", marginTop: 0 }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartX.current = null;
        }}
      >
        <div
          className="orbit-ring"
          style={{
            transform: `translate(-50%, -50%) rotateY(${-activeIndex * step}deg)`,
            transition: "transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        >
          {decks.map((deck, i) => {
            const done = Math.max(deck.cardCount - deck.dueCount, 0);
            const pct = deck.cardCount ? Math.round((done / deck.cardCount) * 100) : 0;
            const isFront = i === current;

            return (
              <Link
                key={deck.id}
                to={`/decks/${deck.id}`}
                className="orbit-card"
                onClick={(e) => {
                  if (!isFront) {
                    e.preventDefault();
                    const diff = i - current;
                    setActiveIndex((prevIdx) => prevIdx + diff);
                  }
                }}
                style={{
                  transform: `rotateY(${i * step}deg) translateZ(${deckCount === 1 ? 0 : 230}px)`,
                  opacity: isFront ? 1 : 0.6,
                  transition: "opacity 300ms ease",
                }}
              >
                <div
                  className="orbit-card-face"
                  style={{
                    borderColor: isFront ? "var(--duo-blue)" : "var(--line)",
                  }}
                >
                  <span className={`orbit-badge${deck.dueCount ? " orbit-badge-due" : ""}`}>
                    {deck.dueCount ? `${deck.dueCount} menunggu` : "siap"}
                  </span>
                  <h3>{deck.name}</h3>
                  <p className="muted small">{deck.cardCount} kartu</p>
                  <div className="bar orbit-bar">
                    <span style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}