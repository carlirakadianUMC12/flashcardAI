// Beranda: banner sapaan, ringkasan, deck, dan kartu manual.
const $ = (id) => document.getElementById(id);
let selectedDeckId = null;
let selectedDeckName = "";
let currentUser = null;
const SECONDS_PER_CARD = 20; // perkiraan kasar untuk estimasi waktu belajar

function drawChart(days) {
  const box = $("grafik");
  box.replaceChildren();
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  box.setAttribute("aria-label", `Grafik ulasan 7 hari, total ${total} ulasan`);

  for (const d of days) {
    const [y, m, day] = d.date.split("-").map(Number);
    // Tanggal lokal agar nama hari tidak bergeser karena zona waktu.
    const label = new Date(y, m - 1, day).toLocaleDateString("id-ID", { weekday: "short" });
    const tinggi = Math.round((d.count / max) * 100);
    box.append(el("div", { class: "kolom", style: `--i:${box.children.length}` },
      el("span", { class: "meta" }, String(d.count)),
      el("div", { class: "bar-vert", title: `${d.date}: ${d.count} ulasan` },
        el("div", { class: "bar-vert-isi", style: `height:${tinggi}%` })),
      el("span", { class: "meta" }, label)
    ));
  }
}

function heroSentence(s) {
  if (s.total_cards === 0) return "Buat deck pertamamu, lalu tempel catatan kuliah untuk membuat kartu.";
  if (s.due_today === 0) return "Semua kartu hari ini sudah selesai. Kartu berikutnya muncul sesuai jadwal.";
  const minutes = Math.max(1, Math.round((s.due_today * SECONDS_PER_CARD) / 60));
  return `${s.due_today} kartu menunggu. Sekitar ${minutes} menit cukup untuk menyelesaikannya.`;
}

function streakSentence(s) {
  if (s.streak_days === 0) return "Belajar hari ini untuk memulai rangkaian";
  return s.reviewed_today
    ? `${s.streak_days} hari beruntun`
    : `${s.streak_days} hari beruntun. Belajar hari ini agar tidak putus`;
}

function renderStats(s) {
  animateNumber($("st-due"), s.due_today);
  animateNumber($("st-total"), s.total_cards);
  animateNumber($("st-mastered"), s.mastered);
  animateNumber($("st-pct"), s.mastered_pct);
  // Lonceng hanya bergetar jika memang ada kartu yang menunggu.
  $("st-bell").classList.toggle("ringing", s.due_today > 0);
  $("hero-bell").classList.toggle("ringing", s.due_today > 0);
  $("st-ring").style.setProperty("--p", s.mastered_pct);
  $("st-rate").textContent = s.correct_rate_7d === null
    ? "-"
    : `${Math.round(s.correct_rate_7d * 100)}%`;
  animateNumber($("hero-due"), s.due_today);
  $("hero-sub").textContent = heroSentence(s);
  $("streak-text").textContent = streakSentence(s);
  $("streak").classList.toggle("hot", s.streak_days > 0);
  drawChart(s.reviews_7d);
}

async function loadStats() {
  renderStats(await api("/api/stats"));
}
// Mengubah teks berisi `inline code` atau ```blok kode``` menjadi elemen HTML yang rapi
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

async function exportDeck(deck) {
  try {
    const data = await api(`/api/decks/${deck.id}/export`);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${deck.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "deck"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showMessage(`Deck "${deck.name}" berhasil diekspor.`);
  } catch (e) {
    showMessage(e.message, true);
  }
}

function deckPill(d) {
  if (d.card_count === 0) return el("span", { class: "pill" }, "Belum ada kartu");
  if (d.due_count === 0) return el("span", { class: "pill" }, "Selesai hari ini");
  return el("span", { class: "pill on" }, `${d.due_count} jatuh tempo`);
}

async function loadDecks() {
  const decks = await api("/api/decks");
  const list = $("daftar-deck");
  list.replaceChildren();

  if (decks.length === 0) {
    list.append(el("li", { class: "kosong deck-kosong" },
      "Belum ada deck. Buat satu untuk setiap mata kuliah, misalnya Basis Data."));
  }
  for (const [i, d] of decks.entries()) {
    const selected = d.id === selectedDeckId;
    list.append(el("li", { class: `tile deck-c${i % 6}${selected ? " selected" : ""}`, "data-tilt": "7" },
      el("button", {
          type: "button",
          class: "tile-main",
          "aria-pressed": String(selected),
          onclick: () => selectDeck(d.id, d.name),
        },
        el("span", { class: "tile-ico" }, cubeMarkup()),
        el("strong", {}, d.name),
        el("span", { class: "meta" }, `${d.card_count} kartu`)),
     el("div", { class: "tile-foot" },
        deckPill(d),
        el("a", { class: "btn btn-sm", href: `/study.html?deck=${d.id}`, "aria-label": `Belajar deck ${d.name}` }, icon("play"), "Belajar"),
        d.card_count > 0
          ? el("a", { class: "btn btn-sm", href: `/study.html?deck=${d.id}&cram=1`, title: "Ulangi semua kartu tanpa mengubah jadwal SM-2" }, "Latihan Bebas")
          : null,
        el("button", { type: "button", class: "btn btn-sm", onclick: () => exportDeck(d) }, "Ekspor"),
        el("button", { type: "button", class: "hapus", onclick: () => removeDeck(d) }, "Hapus"))
    ));
  }
  await loadStats();
}

async function selectDeck(id, name) {
  selectedDeckId = id;
  selectedDeckName = name;
  showMessage("");
  try {
    await Promise.all([loadDecks(), loadCards()]);
    $("panel-kartu").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    showMessage(e.message, true);
  }
}

async function loadCards() {
  $("panel-kartu").hidden = selectedDeckId === null;
  if (selectedDeckId === null) return;
  $("nama-deck-terpilih").textContent = selectedDeckName;

  const cards = await api(`/api/decks/${selectedDeckId}/cards`);
  const list = $("daftar-kartu");
  list.replaceChildren();

  if (cards.length === 0) {
    list.append(el("li", { class: "kosong" }, "Deck ini belum punya kartu. Tambahkan kartu pertama di atas."));
    return;
  }
  const today = todayLocal();
  for (const c of cards) {
    const due = c.due_date <= today ? "belajar hari ini" : "belajar lagi " + c.due_date;
    const qEl = el("strong", {});
    qEl.append(renderFormattedText(c.question));
    const aEl = el("p", {});
    aEl.append(renderFormattedText(c.answer));

    const info = el("div", { class: "isi-kartu" },
      qEl,
      aEl,
      el("span", { class: "meta" }, (c.tag ? c.tag + " · " : "") + due));
    const del = el("button", { type: "button", class: "hapus", onclick: () => removeCard(c.id) }, "Hapus");
    list.append(el("li", { class: "item" }, info, del));
  }
}

async function removeDeck(deck) {
  if (!confirm(`Hapus deck "${deck.name}" beserta ${deck.card_count} kartunya?`)) return;
  try {
    await api(`/api/decks/${deck.id}`, { method: "DELETE" });
    if (selectedDeckId === deck.id) selectedDeckId = null;
    showMessage("Deck dihapus.");
    await Promise.all([loadDecks(), loadCards()]);
  } catch (e) {
    showMessage(e.message, true);
  }
}

async function removeCard(id) {
  try {
    await api(`/api/cards/${id}`, { method: "DELETE" });
    await Promise.all([loadDecks(), loadCards()]);
  } catch (e) {
    showMessage(e.message, true);
  }
}

$("form-deck").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try {
    const deck = await api("/api/decks", {
      method: "POST",
      body: JSON.stringify({ name: $("nama-deck").value }),
    });
    $("nama-deck").value = "";
    showMessage(`Deck "${deck.name}" dibuat.`);
    await selectDeck(deck.id, deck.name);
  } catch (e) {
    showMessage(e.message, true);
  }
});

$("form-kartu").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try {
    await api(`/api/decks/${selectedDeckId}/cards`, {
      method: "POST",
      body: JSON.stringify({
        cards: [{ question: $("pertanyaan").value, answer: $("jawaban").value, tag: $("tag").value }],
      }),
    });
    ev.target.reset();
    $("pertanyaan").focus();
    showMessage("Kartu ditambahkan.");
    await Promise.all([loadDecks(), loadCards()]);
  } catch (e) {
    showMessage(e.message, true);
  }
});
$("btn-impor").addEventListener("click", () => $("file-impor").click());

$("file-impor").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const raw = await file.text();
    const parsed = JSON.parse(raw);
    const res = await api("/api/decks/import", {
      method: "POST",
      body: JSON.stringify(parsed),
    });
    showMessage(`Deck "${res.name}" (${res.created} kartu) berhasil diimpor.`);
    await selectDeck(res.id, res.name);
  } catch (e) {
    showMessage(e instanceof SyntaxError ? "Format file JSON tidak valid." : e.message, true);
  } finally {
    ev.target.value = "";
  }
});
mountNav()
  .then((user) => {
    currentUser = user;
    if (user) $("sapaan").textContent = `Halo, ${user.name}`;
    return loadDecks();
  })
  .catch((e) => showMessage(e.message, true));
