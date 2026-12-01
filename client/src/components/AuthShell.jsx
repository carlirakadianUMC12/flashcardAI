/** Tata letak dua kolom untuk halaman masuk/daftar/lupa kata sandi. */
import { Link } from "react-router-dom";

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <aside className="auth-art">
        <Link to="/" className="brand brand-light">
         <span className="brand-mark" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="13" height="16" rx="3" transform="rotate(-8 9.5 12)" opacity="0.55" />
              <rect x="7" y="4" width="13" height="16" rx="3" fill="currentColor" fillOpacity="0.2" />
              <line x1="10.5" y1="9" x2="16.5" y2="9" />
              <line x1="10.5" y1="13" x2="14.5" y2="13" />
            </svg>
          </span>
          Flashcard<span className="brand-accent">AI</span>
        </Link>
        <h2>Belajar sedikit demi sedikit, bukan kebut semalam.</h2>
        <p>
          Kartu dibuat dari catatan kuliah, lalu dijadwalkan ulang dengan pengulangan berjeda
          (SM-2) agar materi yang hampir lupa muncul tepat waktu.
        </p>
        <ul className="auth-points">
          <li>Deck per mata kuliah</li>
          <li>Kartu otomatis dari catatan</li>
          <li>Statistik dan hari beruntun</li>
        </ul>
      </aside>

      <section className="auth-panel">
        <div className="auth-card">
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
          {children}
          {footer && <div className="auth-footer">{footer}</div>}
        </div>
      </section>
    </div>
  );
}
