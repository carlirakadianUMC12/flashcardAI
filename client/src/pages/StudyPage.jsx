/** Halaman belajar: pilih deck, lalu jalankan sesi ulasan. */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import ReviewSession from "../components/ReviewSession.jsx";
import Notice from "../components/Notice.jsx";

export default function StudyPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [decks, setDecks] = useState([]);
  const [error, setError] = useState("");
  const [sessionKey, setSessionKey] = useState(0);

  const deckId = params.get("deckId") || "";
  const cram = params.get("cram") === "1";

  useEffect(() => {
    api("/decks")
      .then(setDecks)
      .catch((err) => setError(err.message));
  }, []);

  function updateParams(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }

  return (
    <div className="stack-lg">
      <section className="study-head">
        <div>
          <p className="eyebrow">Sesi belajar</p>
          <h1>Belajar</h1>
          <p className="muted">
            Kartu jatuh tempo ditampilkan paling lama dulu. Nilai dengan Ulangi dan Mudah.
          </p>
        </div>
        <div className="field-inline">
          <label htmlFor="pilih-deck">Deck</label>
          <select
            id="pilih-deck"
            value={deckId}
            onChange={(event) => updateParams({ deckId: event.target.value, cram: null })}
          >
            <option value="">Semua deck</option>
            {decks.map((deck) => (
              <option key={deck.id} value={deck.id}>
                {deck.name} ({deck.dueCount} jatuh tempo)
              </option>
            ))}
          </select>
        </div>
      </section>

      <Notice tone="error">{error}</Notice>

      <ReviewSession
        key={`${deckId}-${cram}-${sessionKey}`}
        deckId={deckId}
        cram={cram}
        onCram={() => updateParams({ cram: "1" })}
        onAgain={() => setSessionKey((value) => value + 1)}
        onDone={() => navigate("/")}
      />
    </div>
  );
}
