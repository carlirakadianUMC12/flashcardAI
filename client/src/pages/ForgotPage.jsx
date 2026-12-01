/** Halaman lupa kata sandi: tautan reset dicetak di terminal server. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import AuthShell from "../components/AuthShell.jsx";
import Notice from "../components/Notice.jsx";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const data = await api("/auth/forgot", { method: "POST", body: { email } });
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Lupa kata sandi"
      subtitle="Masukkan email akunmu untuk membuat tautan reset."
      footer={
        <>
          Ingat kata sandinya? <Link to="/login">Masuk</Link>
        </>
      }
    >
      <form className="stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@kampus.ac.id"
          />
        </div>
        <Notice tone="error">{error}</Notice>
        <Notice tone="success">{message}</Notice>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Memproses…" : "Buat tautan reset"}
        </button>
      </form>
    </AuthShell>
  );
}
