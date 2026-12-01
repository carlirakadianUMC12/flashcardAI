/** Formulir pembuatan deck baru. */
import { useState } from "react";

export default function DeckForm({ onCreate, busy = false }) {
  const [name, setName] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const ok = await onCreate(trimmed);
    if (ok) setName("");
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="nama-deck">
        Nama deck baru
      </label>
      <input
        id="nama-deck"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Nama deck baru, mis. Biologi Sel"
        maxLength={80}
        required
      />
      <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
        Tambah deck
      </button>
    </form>
  );
}
