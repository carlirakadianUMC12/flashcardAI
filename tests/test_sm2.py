from datetime import date

import pytest

from app.sm2 import CardState, schedule

TODAY = date(2026, 11, 19)
NEW = CardState()


def test_kartu_baru_good_jatuh_tempo_besok():
    s, due = schedule(NEW, 3, TODAY)
    assert (s.repetitions, s.interval_days, s.ease) == (1, 1, 2.5)
    assert due == date(2026, 11, 20)


def test_urutan_good_1_6_15_hari():
    s1, _ = schedule(NEW, 3, TODAY)
    s2, due2 = schedule(s1, 3, TODAY)
    s3, due3 = schedule(s2, 3, TODAY)
    assert s2.interval_days == 6 and due2 == date(2026, 11, 25)
    assert s3.interval_days == 15 and due3 == date(2026, 12, 4)  # lintas bulan


def test_again_mengulang_dari_awal_ease_tetap():
    s = CardState(ease=2.3, interval_days=15, repetitions=3)
    new, due = schedule(s, 1, TODAY)
    assert (new.repetitions, new.interval_days, new.ease) == (0, 1, 2.3)
    assert due == date(2026, 11, 20)


def test_hard_menurunkan_ease():
    new, _ = schedule(NEW, 2, TODAY)
    assert new.ease == 2.36 and new.interval_days == 1


def test_easy_menaikkan_ease():
    new, _ = schedule(NEW, 4, TODAY)
    assert new.ease == 2.6


def test_ease_tidak_pernah_di_bawah_1_3():
    s = CardState(ease=1.35, interval_days=6, repetitions=2)
    new, _ = schedule(s, 2, TODAY)
    assert new.ease == 1.3


def test_interval_dibulatkan_biasa_bukan_ke_genap():
    # 5 * 2.5 = 12.5 harus jadi 13 (round() Python akan memberi 12)
    s = CardState(ease=2.5, interval_days=5, repetitions=2)
    new, _ = schedule(s, 3, TODAY)
    assert new.interval_days == 13


def test_lintas_tahun():
    _, due = schedule(CardState(2.5, 6, 2), 3, date(2026, 12, 25))
    assert due == date(2027, 1, 9)


@pytest.mark.parametrize("bad", [0, 5, -1, "3", None])
def test_rating_tidak_valid_ditolak(bad):
    with pytest.raises(ValueError):
        schedule(NEW, bad, TODAY)
