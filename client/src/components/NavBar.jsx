/** Navigasi utama gaya Duolingo. */
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

const links = [
  { to: "/", label: "🏠 Beranda", end: true },
  { to: "/study", label: "⚡ Belajar" },
  { to: "/generate", label: "✨ Buat Kartu" },
];

export default function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function handleLogout() {
    setOpen(false);
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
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

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="menu-utama"
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true">{open ? "✕" : "☰"}</span>
          <span className="sr-only">Menu</span>
        </button>

        <nav id="menu-utama" className={`nav-links${open ? " is-open" : ""}`}>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "active" : undefined)}
            >
              {link.label}
            </NavLink>
          ))}
          <span className="nav-user" title={user?.email}>
            {user?.name || user?.email}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
            Keluar
          </button>
        </nav>
      </div>
    </header>
  );
}