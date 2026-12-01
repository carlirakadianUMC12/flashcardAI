// Logika halaman masuk, daftar, lupa kata sandi, dan atur ulang kata sandi.
const page = document.body.dataset.page;
const $ = (id) => document.getElementById(id);

// Kirim form dengan tombol nonaktif selama proses, dan tampilkan error di #pesan.
async function submitForm(form, action) {
  const btn = form.querySelector("button[type=submit]");
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Memproses...";
  try {
    await action();
  } catch (e) {
    showMessage(e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

if (page === "login") {
  $("form-masuk").addEventListener("submit", (ev) => {
    ev.preventDefault();
    submitForm(ev.target, async () => {
      await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: $("email").value, password: $("password").value }),
      });
      window.location.replace(safeNext());
    });
  });
}

if (page === "register") {
  $("form-daftar").addEventListener("submit", (ev) => {
    ev.preventDefault();
    submitForm(ev.target, async () => {
      await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: $("nama").value,
          email: $("email").value,
          password: $("password").value,
        }),
      });
      window.location.replace("/");
    });
  });
}

if (page === "forgot") {
  $("form-lupa").addEventListener("submit", (ev) => {
    ev.preventDefault();
    submitForm(ev.target, async () => {
      const data = await api("/api/auth/forgot", {
        method: "POST",
        body: JSON.stringify({ email: $("email").value }),
      });
      showMessage(data.message);
    });
  });
}

if (page === "reset") {
  const token = new URLSearchParams(location.search).get("token");
  if (!token) {
    showMessage("Tautan reset tidak lengkap. Minta tautan baru dari halaman lupa kata sandi.", true);
    $("form-reset").hidden = true;
  }
  $("form-reset").addEventListener("submit", (ev) => {
    ev.preventDefault();
    if ($("password").value !== $("ulangi").value) {
      showMessage("Kedua kata sandi belum sama.", true);
      return;
    }
    submitForm(ev.target, async () => {
      await api("/api/auth/reset", {
        method: "POST",
        body: JSON.stringify({ token, password: $("password").value }),
      });
      ev.target.hidden = true;
      showMessage("Kata sandi berhasil diganti. Silakan masuk dengan kata sandi baru.");
    });
  });
}
