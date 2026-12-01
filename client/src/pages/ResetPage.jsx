/** Halaman reset kata sandi; token diambil dari query ?token=... */
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import AuthShell from "../components/AuthShell.jsx";
import Notice from "../components/Notice.jsx";

export default function ResetPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (form.password !== form.confirm) {
      setError("Kedua kata sandi harus sama.");
      return;
    }
    setBusy(true);
    try {
      await api("/auth/reset", { method: "POST", body: { token, password: form.password } });
      setMessage("Kata sandi berhasil diganti. Mengarahkan ke halaman masuk…");
      setTimeout(() => navigate("/login", { replace: true }), 1200);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Kata sandi baru"
      subtitle="Tautan reset berlaku 30 menit dan hanya bisa dipakai sekali."
      footer={
        <>
          Kembali ke <Link to="/login">halaman masuk</Link>
        </>
      }
    >
      {!token ? (
        <Notice tone="error">
          Tautan tidak memuat token. Minta tautan baru dari halaman lupa kata sandi.
        </Notice>
      ) : (
        <form className="stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="password">Kata sandi baru</label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="confirm">Ulangi kata sandi</label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={form.confirm}
              onChange={(event) => setForm({ ...form, confirm: event.target.value })}
            />
          </div>
          <Notice tone="error">{error}</Notice>
          <Notice tone="success">{message}</Notice>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan kata sandi"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
