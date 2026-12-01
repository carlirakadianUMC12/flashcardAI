/** Pembungkus fetch ke API. Semua error server diubah menjadi ApiError. */

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body, signal } = {}) {
  const options = {
    method,
    credentials: "same-origin",
    signal,
  };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError(0, "Tidak bisa terhubung ke server. Pastikan server Express berjalan.");
  }

  if (response.status === 204) return null;

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, data?.error || `Permintaan gagal (${response.status}).`);
  }
  return data;
}
