// Halaman buat kartu dari catatan (Tahap 2): tempel teks -> draf AI -> edit -> simpan.
const $ = (id) => document.getElementById(id);

let draft = [];      // draf kartu yang belum disimpan
let provider = null; // "claude" | "openai" | "mock"

// Aktifkan tombol simpan hanya jika ada deck dan ada draf.
function updateSaveState() {
  const hasDeck = $("pilih-deck").value !== "" && !$("pilih-deck").disabled;
  $("simpan").disabled = !hasDeck || draft.length === 0;
  $("simpan").textContent = `Simpan ${draft.length} kartu`;
}

async function loadDecks() {
  const decks = await api("/api/decks");
  const select = $("pilih-deck");
  const previous = select.value;
  select.replaceChildren();

  if (decks.length === 0) {
    select.append(el("option", { value: "" }, "Belum ada deck"));
    select.disabled = true;
    $("info-deck").textContent = "Buat deck dulu di halaman utama, lalu kembali ke sini.";
    $("info-deck").hidden = false;
  } else {
    select.append(el("option", { value: "" }, "-- Pilih deck tujuan --"));
    for (const d of decks) select.append(el("option", { value: String(d.id) }, d.name));
    if (previous) select.value = previous;
    select.disabled = false;
    $("info-deck").hidden = true;
  }
  updateSaveState();
}

function showMode() {
  const box = $("mode");
  if (provider === "mock") {
    box.textContent = "Mode demo (bukan AI): kartu dibuat dari kalimat catatan. Isi API key di file .env untuk hasil dari AI.";
    box.className = "badge demo";
  } else {
    box.textContent = `Dibuat oleh AI (${provider}).`;
    box.className = "badge";
  }
  box.hidden = false;
}

// Setiap kartu draf bisa diedit langsung; perubahan disimpan ke array draft.
function renderDraft() {
  const list = $("draf");
  list.replaceChildren();
  $("bagian-draf").hidden = draft.length === 0;

  draft.forEach((card, i) => {
    const q = el("textarea", { rows: "2", "aria-label": `Pertanyaan ${i + 1}` });
    q.value = card.question;
    q.addEventListener("input", () => { draft[i].question = q.value; });

    const a = el("textarea", { rows: "3", "aria-label": `Jawaban ${i + 1}` });
    a.value = card.answer;
    a.addEventListener("input", () => { draft[i].answer = a.value; });

    const t = el("input", { "aria-label": `Topik ${i + 1}`, maxlength: "50", placeholder: "Topik" });
    t.value = card.tag || "";
    t.addEventListener("input", () => { draft[i].tag = t.value; });

    const hapus = el("button", {
      type: "button",
      class: "hapus",
      onclick: () => { draft.splice(i, 1); renderDraft(); },
    }, "Hapus");

    list.append(el("li", { class: "item-draf" }, el("div", { class: "isi-draf" }, q, a, t), hapus));
  });
  updateSaveState();
}

$("form-buat").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const text = $("catatan").value.trim();
  if (!text) {
    showMessage("Tempel catatan kuliah dulu.", true);
    return;
  }

  $("buat").disabled = true;
  $("buat").textContent = "Membuat kartu...";
  try {
    const data = await api("/api/generate", {
      method: "POST",
      body: JSON.stringify({
        text,
        count: Number($("jumlah").value),
        difficulty: $("tingkat").value,
      }),
    });
    draft = data.cards;
    provider = data.provider;
    showMode();
    renderDraft();
    showMessage(`${draft.length} draf kartu dibuat. Periksa dan edit sebelum disimpan.`);
  } catch (e) {
    showMessage(e.message, true);
  } finally {
    $("buat").disabled = false;
    $("buat").textContent = "Buat draf kartu";
  }
});

$("simpan").addEventListener("click", async () => {
  const cards = draft.map((c) => ({
    question: (c.question || "").trim(),
    answer: (c.answer || "").trim(),
    tag: (c.tag || "").trim(),
  }));
  if (cards.some((c) => !c.question || !c.answer)) {
    showMessage("Pertanyaan dan jawaban tidak boleh kosong. Isi atau hapus kartu tersebut.", true);
    return;
  }

  try {
    const res = await api(`/api/decks/${$("pilih-deck").value}/cards`, {
      method: "POST",
      body: JSON.stringify({ cards }),
    });
    draft = [];
    provider = null;
    $("mode").hidden = true;
    renderDraft();
    showMessage(`${res.created} kartu tersimpan. Kartu baru langsung jatuh tempo hari ini.`);
  } catch (e) {
    showMessage(e.message, true);
  }
  $("file-materi").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;

  const status = $("status-upload");
  status.textContent = `Membaca "${file.name}"...`;
  status.hidden = false;

  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await fetch("/api/extract-text", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();

    if (!res.ok) {
      status.hidden = true;
      showMessage(data.detail || "Gagal membaca file materi.", true);
      return;
    }

    const lama = $("catatan").value.trim();
    const gabungan = lama ? `${lama}\n\n${data.text}` : data.text;
    $("catatan").value = gabungan.slice(0, 15000);

    status.textContent = `Teks dari "${data.filename}" berhasil dimuat (${$("catatan").value.length} karakter).`;
    showMessage(`Materi dari "${data.filename}" dimasukkan ke kolom catatan.`);
  } catch (e) {
    status.hidden = true;
    showMessage("Terjadi kesalahan jaringan saat mengunggah file.", true);
  } finally {
    ev.target.value = "";
  }
});
});

mountNav().then(() => loadDecks()).catch((e) => showMessage(e.message, true));
$("pilih-deck").addEventListener("change", updateSaveState);