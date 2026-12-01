/** Halaman pendaftaran akun. */
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import AuthShell from "../components/AuthShell.jsx";
import Notice from "../components/Notice.jsx";

export default function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(form.name, form.email, form.password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Buat akun"
      subtitle="Gratis, dan setiap akun hanya melihat deck miliknya sendiri."
      footer={
        <>
          Sudah punya akun? <Link to="/login">Masuk</Link>
        </>
      }
    >
      <form className="stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="name">Nama</label>
          <input
            id="name"
            autoComplete="name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Nama panggilan"
            maxLength={80}
          />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="nama@kampus.ac.id"
          />
        </div>
        <div className="field">
          <label htmlFor="password">Kata sandi</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder="Minimal 8 karakter"
          />
        </div>
        <Notice tone="error">{error}</Notice>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Membuat akun…" : "Daftar"}
        </button>
      </form>
    </AuthShell>
  );
}
