// Helper bersama untuk semua halaman.

// Halaman yang boleh dibuka tanpa login.
const AUTH_PATHS = ["/login.html", "/register.html", "/forgot.html", "/reset.html"];

// Panggil API; lempar Error berpesan bahasa Indonesia jika gagal.
// Jika belum masuk (401), arahkan ke halaman masuk lalu kembali ke halaman ini.
async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch (_) {
    throw new Error("Tidak bisa menghubungi server. Pastikan aplikasi masih berjalan di terminal.");
  }

  if (res.status === 401 && !AUTH_PATHS.includes(location.pathname)) {
    const next = encodeURIComponent(location.pathname + location.search);
    window.location.replace(`/login.html?next=${next}`);
    throw new Error("Silakan masuk terlebih dahulu.");
  }
  if (res.status === 204) return null;

  let data = null;
  try { data = await res.json(); } catch (_) { /* respons bukan JSON */ }

  if (!res.ok) {
    if (data && typeof data.detail === "string") throw new Error(data.detail);
    if (res.status === 422) throw new Error("Isian belum lengkap atau terlalu panjang.");
    throw new Error("Terjadi kesalahan di server (kode " + res.status + ").");
  }
  return data;
}

// Buat elemen DOM. Anak berupa string dipasang sebagai teks, bukan HTML,
// jadi isi catatan pengguna tidak bisa menyisipkan skrip.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

// Tampilkan pesan status/error di elemen #pesan.
function showMessage(text, isError = false) {
  const box = document.getElementById("pesan");
  if (!box) return;
  box.textContent = text;
  box.className = "pesan" + (isError ? " galat" : "");
  box.hidden = !text;
}

// Tanggal lokal YYYY-MM-DD (cocok dengan due_date dari server).
function todayLocal() {
  return new Date().toLocaleDateString("sv-SE");
}

// Warna tetap untuk tiap deck, dihitung dari namanya.
function deckColor(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `deck-c${h % 6}`;
}

// Kubus 3D enam sisi untuk ikon deck dan hiasan. Murni dekorasi (aria-hidden).
const CUBE_FACES = ["front", "back", "right", "left", "top", "bottom"];
function cubeMarkup(extra = "") {
  return el("span", { class: ("cube " + extra).trim(), "aria-hidden": "true" },
    ...CUBE_FACES.map((face) => el("span", { class: "cube-face f-" + face })));
}

// Tujuan setelah masuk. Hanya path internal yang diizinkan (cegah pengalihan ke situs lain).
function safeNext() {
  const next = new URLSearchParams(location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function navLink(href, label, iconName) {
  const here = location.pathname === href;
  return el("a", { href, class: here ? "active" : null, "aria-current": here ? "page" : null },
    icon(iconName, "nav-ic"), label);
}

async function logout() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch (_) { /* tetap keluar di sisi browser */ }
  window.location.replace("/login.html");
}

// Pasang navigasi di #nav dan kembalikan data pengguna yang sedang masuk.
async function mountNav() {
  const user = await api("/api/auth/me");
  initReveal();
  const nav = document.getElementById("nav");
  if (!nav) return user;
  nav.replaceChildren(
    el("a", { class: "brand", href: "/" },
      el("span", { class: "logo", "aria-hidden": "true" }), "Flashcard AI"),
    el("nav", { class: "nav-links", "aria-label": "Menu utama" },
      navLink("/", "Beranda", "home"), navLink("/study.html", "Belajar", "play"), navLink("/generate.html", "Buat kartu", "sparkles")),
    el("div", { class: "nav-end" },
      el("span", { class: "chip" },
        el("span", { class: "avatar", "aria-hidden": "true" }, (user.name || "?").charAt(0).toUpperCase()),
        user.name),
      el("button", { type: "button", class: "btn btn-ghost", onclick: logout }, icon("logout"), "Keluar"))
  );
  return user;
}


// ---------- Ikon SVG ----------
// Path ditulis sendiri dan konstan (tidak pernah memuat teks pengguna), jadi aman dipasang lewat innerHTML.
const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  layers: '<rect x="3" y="7" width="14" height="14" rx="3"/><path d="M8 3h11a2 2 0 0 1 2 2v11"/>',
  sparkles: '<path d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9z"/><path d="M19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8z"/>',
  bell: '<path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/><path d="M12 14v4M8 21h8"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  flame: '<path d="M12 2c1 4-3 5-3 9a4 4 0 0 0 8 0c0-2-1-3-1-5 3 2 5 5 5 9a9 9 0 0 1-18 0c0-6 5-8 9-13z"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.3l1.1-6.2L3 9.7l6.2-.9z"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
  logout: '<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  undo: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

function icon(name, extra = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", ("ic " + extra).trim());
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = ICONS[name] || "";
  return svg;
}

// Ganti setiap elemen [data-icon="nama"] dengan ikonnya.
function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]:not([data-done])").forEach((node) => {
    node.append(icon(node.dataset.icon));
    node.dataset.done = "1";
  });
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Angka naik pelan dari nilai sebelumnya ke nilai baru.
function animateNumber(node, to, ms = 700) {
  const from = Number(node.dataset.v || 0);
  node.dataset.v = String(to);
  if (prefersReducedMotion() || from === to) {
    node.textContent = String(to);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms);
    const eased = 1 - Math.pow(1 - k, 3);
    node.textContent = String(Math.round(from + (to - from) * eased));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Elemen [data-reveal] muncul bertahap saat masuk layar.
function initReveal() {
  const items = [...document.querySelectorAll("[data-reveal]")];
  if (!items.length || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.08 });
  items.forEach((node, i) => {
    node.classList.add("reveal");
    node.style.setProperty("--d", (i % 4) * 70 + "ms");
    io.observe(node);
  });
}

// Hujan konfeti untuk layar sesi selesai. CSS mematikannya jika "reduce motion" aktif.
function confetti(host, count = 40) {
  const colors = ["#c2410c", "#0f766e", "#6d28d9", "#db2777", "#0284c7", "#d97706", "#15803d"];
  const box = el("div", { class: "confetti", "aria-hidden": "true" });
  for (let i = 0; i < count; i++) {
    const style = [
      `left:${(Math.random() * 100).toFixed(1)}%`,
      `background:${colors[i % colors.length]}`,
      `animation-delay:${(Math.random() * 0.6).toFixed(2)}s`,
      `animation-duration:${(2.2 + Math.random() * 1.6).toFixed(2)}s`,
      `--x:${Math.round(Math.random() * 160 - 80)}px`,
      `--r:${Math.round(Math.random() * 720 - 360)}deg`,
    ].join(";");
    box.append(el("span", { style }));
  }
  host.append(box);
  setTimeout(() => box.remove(), 5000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => hydrateIcons());
} else {
  hydrateIcons();
}
