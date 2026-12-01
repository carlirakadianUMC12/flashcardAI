/**
 * Algoritma SM-2 sebagai fungsi murni (tanpa database) agar mudah diuji.
 *
 * Rating tombol (1-4) dipetakan ke kualitas jawaban SM-2 (0-5):
 *   1 Again -> 1, 2 Hard -> 3, 3 Good -> 4, 4 Easy -> 5
 */
export const RATING_TO_QUALITY = { 1: 1, 2: 3, 3: 4, 4: 5 };
export const RATING_NAMES = { again: 1, hard: 2, good: 3, easy: 4 };
export const MIN_EASE = 1.3;
export const MAX_INTERVAL_DAYS = 365;

/**
 * Hitung status kartu berikutnya.
 * @param {{ease:number, intervalDays:number, repetitions:number}} state
 * @param {number} rating 1..4
 * @returns {{ease:number, intervalDays:number, repetitions:number}}
 */
export function schedule(state, rating) {
  if (!RATING_TO_QUALITY[rating]) {
    throw new Error(`Rating harus 1-4, bukan ${rating}`);
  }
  const q = RATING_TO_QUALITY[rating];
  let repetitions;
  let intervalDays;
  let ease;

  if (q < 3) {
    // Gagal mengingat: mulai dari awal. Sesuai SM-2 asli, ease tidak diubah.
    repetitions = 0;
    intervalDays = 1;
    ease = state.ease;
  } else {
    repetitions = state.repetitions + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      // Ease sebelum diperbarui (urutan langkah SM-2 asli), dibulatkan biasa.
      intervalDays = Math.max(1, Math.floor(state.intervalDays * state.ease + 0.5));
    }
    ease = state.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
    ease = Math.round(Math.max(MIN_EASE, ease) * 100) / 100;
  }

  intervalDays = Math.min(MAX_INTERVAL_DAYS, intervalDays);
  return { ease, intervalDays, repetitions };
}