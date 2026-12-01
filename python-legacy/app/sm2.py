"""Algoritma SM-2 sebagai fungsi murni (tanpa database) agar mudah diuji.

Rating tombol (1-4) dipetakan ke kualitas jawaban SM-2 (0-5):
    1 Again -> 1    2 Hard -> 3    3 Good -> 4    4 Easy -> 5
"""
import math
from dataclasses import dataclass
from datetime import date, timedelta

RATING_TO_QUALITY = {1: 1, 2: 3, 3: 4, 4: 5}
MIN_EASE = 1.3


@dataclass(frozen=True)
class CardState:
    ease: float = 2.5
    interval_days: int = 0
    repetitions: int = 0


def schedule(state: CardState, rating: int, today: date) -> tuple[CardState, date]:
    """Hitung status kartu berikutnya dan tanggal ulasan berikutnya."""
    if rating not in RATING_TO_QUALITY:
        raise ValueError(f"Rating harus 1-4, bukan {rating!r}")
    q = RATING_TO_QUALITY[rating]

    if q < 3:
        # Gagal mengingat: mulai dari awal. Sesuai SM-2 asli, ease tidak diubah.
        repetitions, interval, ease = 0, 1, state.ease
    else:
        repetitions = state.repetitions + 1
        if repetitions == 1:
            interval = 1
        elif repetitions == 2:
            interval = 6
        else:
            # Pakai ease sebelum diperbarui (urutan langkah SM-2 asli).
            # floor(x + 0.5) = pembulatan biasa; round() Python membulatkan 2.5 ke 2.
            interval = max(1, math.floor(state.interval_days * state.ease + 0.5))
        ease = state.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)
        ease = round(max(MIN_EASE, ease), 2)

    new_state = CardState(ease=ease, interval_days=interval, repetitions=repetitions)
    return new_state, today + timedelta(days=interval)
