/** Beranda: ringkasan statistik, grafik 7 hari, dan daftar deck. */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import DeckForm from "../components/DeckForm.jsx";
import DeckOrbit3D from "../components/DeckOrbit3D.jsx";
import Notice from "../components/Notice.jsx";
import StatCard from "../components/StatCard.jsx";
import StreakFire from "../components/StreakFire.jsx";

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [decks, setDecks] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [nextStats, nextDecks] = await Promise.all([api("/stats"), api("/decks")]);
      setStats(nextStats);
      setDecks(nextDecks);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createDeck(name) {
    setBusy(true);
    setError("");
    try {
      await api("/decks", { method: "POST", body: { name } });
      await load();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteDeck(deck) {
    const ok = window.confirm(
      `Hapus deck "${deck.name}" beserta ${deck.cardCount} kartu dan riwayat ulasannya?`
    );
    if (!ok) return;
    try {
      await api(`/decks/${deck.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const maxReviews = stats ? Math.max(1, ...stats.reviews7d.map((day) => day.count)) : 1;
  const name = user?.name || user?.email?.split("@")[0] || "kamu";

  return (
    <div className="stack-lg">
      <section className="hero reveal">
        <div className="hero-text">
          <p className="eyebrow">Hari ini</p>
          <h1>
            Halo, {name}
          </h1>
          <p className="lead">
            {stats?.dueToday
              ? `${stats.dueToday} kartu menunggu untuk diulas. Mulai dari yang paling lama.`
              : "Tidak ada kartu yang jatuh tempo. Tambah kartu baru atau latih yang lama."}
          </p>
          <div className="row-actions">
            <Link className="btn btn-light" to="/study">
              Mulai belajar
            </Link>
            <Link className="btn btn-outline-light" to="/generate">
              Buat kartu dari catatan
            </Link>
          </div>
        </div>
        <div className="hero-figure" aria-hidden="true">
          <div className="hero-ring animate-breathe">
            <span>{stats?.dueToday ?? "—"}</span>
            <small>jatuh tempo</small>
          </div>
          <div className="hero-streak">
            <StreakFire days={stats?.streakDays ?? 0} />
            <div>
              <strong>{stats?.streakDays ?? 0} hari</strong>
              <small>beruntun</small>
            </div>
          </div>
        </div>
      </section>

      <Notice tone="error">{error}</Notice>

      {stats && (
        <section aria-label="Ringkasan statistik" className="stat-grid">
          <div className="reveal" style={{ "--i": 1 }}>
            <StatCard
              label="Kartu jatuh tempo"
              value={stats.dueToday}
              hint="siap diulas hari ini"
              tone="amber"
            />
          </div>
          <div className="reveal" style={{ "--i": 2 }}>
            <StatCard
              label="Total kartu"
              value={stats.totalCards}
              hint={`${stats.mastered} sudah dikuasai`}
              tone="indigo"
            />
          </div>
          <div className="reveal" style={{ "--i": 3 }}>
            <StatCard
              label="Akurasi 7 hari"
              value={stats.correctRate7d === null ? "—" : `${Math.round(stats.correctRate7d * 100)}%`}
              hint="tombol ulangi dihitung salah"
              tone="lavender"
            />
          </div>
          <div className="reveal" style={{ "--i": 4 }}>
            <StatCard
              label="Penguasaan"
              value={`${stats.masteredPct}%`}
              hint="interval minimal 21 hari"
              tone="violet"
            />
          </div>
        </section>
      )}

      {stats && (
        <section className="panel" aria-labelledby="judul-grafik">
          <div className="panel-head">
            <h2 id="judul-grafik">Ulangan 7 hari terakhir</h2>
            <span className="muted small">total {stats.reviews7d.reduce((n, d) => n + d.count, 0)} ulasan</span>
          </div>
          <div className="chart" role="img" aria-label="Grafik jumlah ulasan per hari selama 7 hari">
            {stats.reviews7d.map((day) => (
              <div className="chart-col" key={day.date}>
                <span className="chart-bar-wrap">
                  <span
                    className="chart-bar"
                    style={{ height: `${Math.max(4, (day.count / maxReviews) * 100)}%` }}
                    title={`${day.count} ulasan`}
                  />
                </span>
                <span className="chart-value">{day.count}</span>
                <span className="chart-label">
                  {new Date(`${day.date}T00:00:00`).toLocaleDateString("id-ID", {
                    weekday: "short",
                  })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="judul-deck">
        <div className="panel-head">
          <h2 id="judul-deck">Deck kamu</h2>
          <span className="muted small">{decks.length} deck</span>
        </div>
        <DeckForm onCreate={createDeck} busy={busy} />
        {decks.length === 0 ? (
          <p className="empty">
            Belum ada deck. Mulai dengan membuat deck di atas, lalu tambahkan kartu manual atau
            dari catatan.
          </p>
        ) : (
          <DeckOrbit3D decks={decks} />
        )}
      </section>
    </div>
  );
}
