/** Ringkasan satu deck di dashboard gaya Duolingo. */
import { Link } from "react-router-dom";

export default function DeckCard({ deck, onDelete }) {
  const done = Math.max(deck.cardCount - deck.dueCount, 0);
  const pct = deck.cardCount ? Math.round((done / deck.cardCount) * 100) : 0;

  return (
    <article className="deck tilt-lift reveal" style={{ animationDelay: "0.15s" }}>
      <Link to={`/decks/${deck.id}`} className="deck-link">
        <div
          style={{
            width: "2.6rem",
            height: "2.6rem",
            borderRadius: "14px",
            background: "var(--duo-blue-soft)",
            border: "2px solid #84d8ff",
            borderBottomWidth: "4px",
            display: "grid",
            placeItems: "center",
            fontSize: "1.25rem",
            marginBottom: "0.4rem",
          }}
          aria-hidden="true"
        >
          📚
        </div>
        <h3>{deck.name}</h3>
        <p className="muted small">{deck.cardCount} kartu</p>
        <span className={`pill${deck.dueCount ? " pill-due" : ""}`}>
          {deck.dueCount ? `${deck.dueCount} jatuh tempo` : "Selesai semua"}
        </span>
        <div
          className="bar"
          style={{ marginTop: "0.45rem" }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${deck.name}: ${pct}% kartu tidak jatuh tempo`}
        >
          <span
            style={{
              width: `${pct}%`,
              boxShadow: "inset 0 2px 0 rgba(255,255,255,0.35)",
            }}
          />
        </div>
      </Link>
      <button
        type="button"
        className="icon-btn"
        onClick={() => onDelete(deck)}
        aria-label={`Hapus deck ${deck.name}`}
        title="Hapus deck"
      >
        ✕
      </button>
    </article>
  );
}