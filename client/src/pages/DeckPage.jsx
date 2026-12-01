/** Halaman detail deck: ubah nama, kelola kartu, ekspor/impor. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import CardEditor from "../components/CardEditor.jsx";
import CardTable from "../components/CardTable.jsx";
import Notice from "../components/Notice.jsx";

export default function DeckPage() {
  const { deckId } = useParams();
  const navigate = useNavigate();
  const fileInput = useRef(null);

  const [deck, setDeck] = useState(null);
  const [cards, setCards] = useState([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    try {
      const [nextDeck, nextCards] = await Promise.all([
        api(`/decks/${deckId}`),
        api(`/decks/${deckId}/cards`),
      ]);
      setDeck(nextDeck);
      setCards(nextCards);
      setName(nextDeck.name);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [deckId]);

  useEffect(() => {
    load();
  }, [load]);

  async function renameDeck(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const updated = await api(`/decks/${deckId}`, {
        method: "PATCH",
        body: { name: name.trim() },
      });
      setDeck((prev) => ({ ...prev, name: updated.name }));
      setMessage("Nama deck diperbarui.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteDeck() {
    const ok = window.confirm(
      `Hapus deck "${deck.name}" beserta ${deck.cardCount} kartu dan riwayat ulasannya?`
    );
    if (!ok) return;
    try {
      await api(`/decks/${deckId}`, { method: "DELETE" });
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  async function addCard(data) {
    await api(`/decks/${deckId}/cards`, { method: "POST", body: { cards: [data] } });
    await load();
    setMessage("Kartu ditambahkan.");
  }

  async function updateCard(cardId, data) {
    await api(`/cards/${cardId}`, { method: "PATCH", body: data });
    await load();
    setMessage("Kartu diperbarui.");
  }

  async function deleteCard(card) {
    if (!window.confirm(`Hapus kartu "${card.question}"?`)) return;
    try {
      await api(`/cards/${card.id}`, { method: "DELETE" });
      setCards((prev) => prev.filter((item) => item.id !== card.id));
    } catch (err) {
      setError(err.message);
    }
  }

  async function exportDeck() {
    try {
      const data = await api(`/decks/${deckId}/export`);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${data.name.replace(/[^\w\- ]+/g, "")}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  async function importDeck(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setMessage("");
    try {
      // Buang BOM (mungkin ada di file yang dibuat dari Windows) sebelum JSON.parse.
      const raw = (await file.text()).replace(/^\uFEFF/, "");
      const parsed = JSON.parse(raw);

      // Terima dua bentuk: { name, cards: [...] } hasil ekspor, atau array kartu saja.
      const cards = Array.isArray(parsed) ? parsed : parsed?.cards;
      const name =
        (!Array.isArray(parsed) && typeof parsed?.name === "string" && parsed.name.trim()) ||
        file.name.replace(/\.json$/i, "");

      if (!Array.isArray(cards)) {
        throw new Error("File harus berisi { name, cards: [...] } atau array kartu.");
      }
      if (cards.length === 0) {
        throw new Error("File tidak berisi kartu.");
      }

      const created = await api("/decks/import", {
        method: "POST",
        body: { name: name.slice(0, 80), cards },
      });
      navigate(`/decks/${created.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <p className="page-note">Memuat deck…</p>;
  if (!deck) {
    return (
      <div className="empty-panel">
        <h2>Deck tidak ditemukan</h2>
        <Notice tone="error">{error}</Notice>
        <Link className="btn btn-primary" to="/">
          Kembali ke beranda
        </Link>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <nav className="crumbs" aria-label="Remah roti">
        <Link to="/">Beranda</Link>
        <span aria-hidden="true">/</span>
        <span>{deck.name}</span>
      </nav>

      <section className="deck-head">
        <div>
          <h1>{deck.name}</h1>
          <p className="muted">
            {deck.cardCount} kartu · {deck.dueCount} jatuh tempo
          </p>
        </div>
        <div className="row-actions">
          <Link className="btn btn-primary" to={`/study?deckId=${deck.id}`}>
            Belajar deck ini
          </Link>
        </div>
      </section>

      <Notice tone="error">{error}</Notice>
      <Notice tone="success">{message}</Notice>

      <section className="panel" aria-labelledby="judul-pengaturan">
        <div className="panel-head">
          <h2 id="judul-pengaturan">Pengaturan deck</h2>
        </div>
        <form className="inline-form" onSubmit={renameDeck}>
          <label className="sr-only" htmlFor="nama-deck">
            Nama deck
          </label>
          <input
            id="nama-deck"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
          />
          <button type="submit" className="btn btn-ghost" disabled={name.trim() === deck.name}>
            Simpan nama
          </button>
        </form>
        <div className="row-actions wrap">
          <button type="button" className="btn btn-ghost btn-sm" onClick={exportDeck}>
            Ekspor JSON
          </button>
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
            onChange={importDeck}
            hidden
          />
          <button type="button" className="btn btn-danger btn-sm" onClick={deleteDeck}>
            Hapus deck
          </button>
        </div>
      </section>

      <section className="panel" aria-labelledby="judul-kartu">
        <div className="panel-head">
          <h2 id="judul-kartu">Kartu ({cards.length})</h2>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowAdd((value) => !value)}
          >
            {showAdd ? "Tutup" : "Tambah kartu"}
          </button>
        </div>

        {showAdd && (
          <CardEditor
            submitLabel="Tambah"
            onSubmit={addCard}
            onCancel={() => setShowAdd(false)}
          />
        )}

        <CardTable cards={cards} onUpdate={updateCard} onDelete={deleteCard} />
      </section>
    </div>
  );
}
