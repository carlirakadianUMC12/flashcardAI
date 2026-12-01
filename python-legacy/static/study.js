// Sesi belajar: antre kartu jatuh tempo, balik kartu, nilai, lanjut.
const $ = (id) => document.getElementById(id);

const RATINGS = [
  { key: "again", label: "Again", value: 1, icon: "undo" },
  { key: "hard", label: "Hard", value: 2, icon: "clock" },
  { key: "good", label: "Good", value: 3, icon: "check" },
  { key: "easy", label: "Easy", value: 4, icon: "sparkles" },
];

let queue = [];            // kartu yang akan dipelajari sesi ini
let index = 0;             // posisi kartu sekarang
let revealed = false;      // jawaban sudah terlihat?
let requeued = new Set();  // kartu yang sudah diantrekan ulang (Again), maksimal sekali
let reviewedCount = 0;
let againCount = 0;
let busy = false;
let flipEl = null;         // elemen kartu yang sedang ditampilkan (untuk animasi balik)
let ratingEl = null;
let revealBtn = null;
const cramMode = new URLSearchParams(location.search).get("cram") === "1";

function renderFormattedText(text) {
  const frag = document.createDocumentFragment();
  const blocks = String(text || "").split(/(```[\s\S]*?```)/g);
  for (const block of blocks) {
    if (block.startsWith("```") && block.endsWith("```") && block.length >= 6) {
      const code = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, "");
      frag.append(el("pre", { class: "code-block" }, el("code", {}, code)));
    } else if (block) {
      const parts = block.split(/(`[^`\n]+`)/g);
      for (const part of parts) {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          frag.append(el("code", { class: "inline-code" }, part.slice(1, -1)));
        } else if (part) {
          frag.append(document.createTextNode(part));
        }
      }
    }
  }
  return frag;
}

function formatDays(days) {
  return `${days} hari`;
}

// Kartu belajar bisa ditarik sedikit ke segala arah (efek 3D), lalu diklik
// untuk membalik. Tarikan kecil tidak dianggap klik agar tidak salah balik.
function attachCardDrag(card) {
  let dragging = false;
  let moved = 0;
  let startX = 0;
  let startY = 0;

  card.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest("button") || prefersReducedMotion()) return;
    dragging = true;
    moved = 0;
    startX = ev.clientX;
    startY = ev.clientY;
    card.classList.add("dragging");
    // Cegah teks pertanyaan ikut tersorot saat kartu ditarik.
    const selection = window.getSelection();
    if (selection) selection.removeAllRanges();
    if (card.setPointerCapture) card.setPointerCapture(ev.pointerId);
  });

  card.addEventListener("pointermove", (ev) => {
    const rect = card.getBoundingClientRect();
    if (rect.width && rect.height) {
      const px = (ev.clientX - rect.left) / rect.width;
      const py = (ev.clientY - rect.top) / rect.height;
      card.style.setProperty("--mx", (px * 2 - 1).toFixed(3));
      card.style.setProperty("--my", (py * 2 - 1).toFixed(3));
    }
    if (!dragging) return;

    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    moved = Math.max(moved, Math.hypot(dx, dy));
    const limit = 10;
    const ry = Math.max(-limit, Math.min(limit, dx / 9));
    const rx = Math.max(-limit, Math.min(limit, -dy / 9));
    card.style.setProperty("--drag-y", ry.toFixed(2) + "deg");
    card.style.setProperty("--drag-x", rx.toFixed(2) + "deg");
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove("dragging");
    card.style.setProperty("--drag-y", "0deg");
    card.style.setProperty("--drag-x", "0deg");
  };

  card.addEventListener("pointerup", endDrag);
  card.addEventListener("pointercancel", endDrag);
  card.addEventListener("pointerleave", endDrag);

  card.addEventListener("click", (ev) => {
    if (ev.target.closest("button")) return;
    if (moved > 8) {
      moved = 0;
      return;
    }
    reveal();
  });
}

async function loadDecks() {
  const decks = await api("/api/decks");
  const select = $("pilih-deck");
  const previous = select.value;
  select.replaceChildren(el("option", { value: "" }, "Semua deck"));
  for (const d of decks) {
    select.append(el("option", { value: String(d.id) }, `${d.name} (${d.due_count} jatuh tempo)`));
  }
  // Pilihan dari tautan "Belajar" di beranda, atau pilihan sebelumnya.
  const fromUrl = new URLSearchParams(location.search).get("deck");
  if (previous) select.value = previous;
  else if (fromUrl && [...select.options].some((o) => o.value === fromUrl)) select.value = fromUrl;
}

async function loadQueue() {
  if (cramMode) {
    $("mode-label").textContent = "Latihan bebas (jadwal tidak berubah)";
    $("judul-sesi").textContent = "Latihan semua kartu";
  }
  const deck = $("pilih-deck").value;
  const params = new URLSearchParams();
  if (deck) params.set("deck_id", deck);
  if (cramMode) params.set("cram", "true");
  const qs = params.toString();

  queue = await api("/api/study" + (qs ? `?${qs}` : ""));
  index = 0;
  revealed = false;
  requeued = new Set();
  reviewedCount = 0;
  againCount = 0;
  showMessage("");
  render();
}

function reveal() {
  if (busy || revealed || index >= queue.length) return;
  revealed = true;
  // Animasi balik: cukup ubah kelas, tanpa menggambar ulang kartu.
  flipEl.classList.add("is-flipped");
  revealBtn.hidden = true;
  ratingEl.hidden = false;
  ratingEl.querySelector("button")?.focus({ preventScroll: true });
}

async function rate(value) {
  if (busy || !revealed || index >= queue.length) return;
  const card = queue[index];
  busy = true;
  try {
    let updated = card;
    if (!cramMode) {
      const res = await api(`/api/cards/${card.id}/review`, {
        method: "POST",
        body: JSON.stringify({ rating: value }),
      });
      updated = {
        ...card,
        ease: res.ease,
        interval_days: res.interval_days,
        repetitions: res.repetitions,
        preview_days: res.preview_days,
      };
    }
    reviewedCount += 1;
    if (value === 1) {
      againCount += 1;
      if (!requeued.has(card.id)) {
        requeued.add(card.id);
        queue.push(updated);
      }
    }
    // Kartu terbang keluar sebelum kartu berikutnya muncul.
    if (flipEl && !prefersReducedMotion()) {
      flipEl.classList.add("leaving");
      await new Promise((done) => setTimeout(done, 180));
    }
    index += 1;
    revealed = false;
    render();
  } catch (e) {
    showMessage(e.message, true);
  } finally {
    busy = false;
  }
}

function renderSelesai(box) {
  if (reviewedCount > 0) confetti(box);
  const benar = reviewedCount - againCount;
  const akurasi = reviewedCount ? Math.round((benar / reviewedCount) * 100) : 0;
  box.append(el("div", { class: "panel done" },
    el("span", { class: "done-ic" }, icon("trophy")),
    el("p", { class: "eyebrow" }, "Sesi selesai"),
    el("h2", {}, "Kerja bagus hari ini"),
    el("div", { class: "done-stats" },
      el("div", { class: "stat" }, el("span", { class: "stat-angka" }, String(reviewedCount)), el("span", { class: "meta" }, "kartu dinilai")),
      el("div", { class: "stat" }, el("span", { class: "stat-angka" }, `${akurasi}%`), el("span", { class: "meta" }, "diingat")),
      el("div", { class: "stat" }, el("span", { class: "stat-angka" }, String(againCount)), el("span", { class: "meta" }, "akan diulang"))),
    el("div", { class: "hero-actions" },
      el("a", { class: "btn btn-primary", href: "/" }, icon("home"), "Ke beranda"),
      el("button", {
        type: "button",
        class: "btn",
        onclick: () => loadQueue().catch((e) => showMessage(e.message, true)),
      }, "Cek kartu lagi"))));
}

// Perbarui bilah progres sesi.
function updateMeter() {
  const total = queue.length;
  const pct = total ? Math.min(100, Math.round((index / total) * 100)) : 0;
  $("meter-fill").style.setProperty("--p", String(pct / 100));
  $("meter").setAttribute("aria-valuenow", String(pct));
}

function render() {
  const box = $("kartu");
  box.replaceChildren();
  flipEl = ratingEl = revealBtn = null;

  updateMeter();

  if (queue.length === 0) {
    $("progres").textContent = "";
    box.append(el("div", { class: "panel done" },
      el("h2", {}, "Tidak ada kartu hari ini"),
      el("p", { class: "lead" },
        "Kamu sudah menyelesaikan semua kartu yang jatuh tempo. Tambah kartu di beranda atau pilih deck lain."),
      el("div", { class: "hero-actions" },
        el("a", { class: "btn btn-primary", href: "/generate.html" }, "Buat kartu dari catatan"))));
    return;
  }

  $("progres").textContent = index < queue.length
    ? `Kartu ${index + 1} dari ${queue.length}. Sudah dinilai ${reviewedCount}.`
    : "";

  if (index >= queue.length) {
    renderSelesai(box);
    return;
  }

  const card = queue[index];
  revealBtn = el("button", { type: "button", class: "btn btn-primary lihat", onclick: reveal },
    "Lihat jawaban");

  flipEl = el("div", { class: "flip", "aria-live": "off" },
    el("div", { class: "face front" },
      card.tag ? el("p", { class: "tag" }, card.tag) : null,
      el("h2", {}, card.question),
      revealBtn),
    el("div", { class: "face back" },
      card.tag ? el("p", { class: "tag" }, card.tag) : null,
      el("p", { class: "jawaban" }, card.answer))
  );
  box.append(flipEl);
  attachCardDrag(flipEl);

  ratingEl = el("div", { class: "rating", hidden: true });
  for (const r of RATINGS) {
    ratingEl.append(el("button", {
      type: "button",
      class: `rate ${r.key}`,
      onclick: () => rate(r.value),
    }, icon(r.icon), r.label, el("small", {}, formatDays(card.preview_days[r.key]))));
  }
  box.append(ratingEl);
}

// Shortcut keyboard: Spasi untuk membalik, 1-4 untuk menilai.
document.addEventListener("keydown", (ev) => {
  if (ev.target.tagName === "SELECT" || ev.target.tagName === "TEXTAREA") return;
  if (!revealed && ev.key === " " && index < queue.length) {
    ev.preventDefault();
    reveal();
  } else if (revealed && ["1", "2", "3", "4"].includes(ev.key)) {
    rate(Number(ev.key));
  }
});

$("pilih-deck").addEventListener("change", () => loadQueue().catch((e) => showMessage(e.message, true)));

mountNav()
  .then(loadDecks)
  .then(loadQueue)
  .catch((e) => showMessage(e.message, true));
