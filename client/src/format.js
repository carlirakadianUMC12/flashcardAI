/** Format tanggal "YYYY-MM-DD" (tanggal lokal) menjadi teks singkat. */
export function formatDate(dayString) {
  if (!dayString) return "—";
  const [y, m, d] = dayString.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Apakah tanggal sudah lewat atau hari ini? */
export function isDue(dayString) {
  if (!dayString) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  return dayString <= today;
}
