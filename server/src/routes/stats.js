/** Statistik dashboard: kartu jatuh tempo, penguasaan, ulasan 7 hari, hari beruntun. */
import { Router } from "express";
import mongoose from "mongoose";
import { shiftDay, todayString } from "../lib/http.js";
import { requireUser } from "../middleware/auth.js";
import { Card, Review } from "../models/index.js";

const router = Router();

const MASTERED_INTERVAL_DAYS = 21; // kartu dianggap dikuasai jika jadwalnya minimal 21 hari
const STATS_WINDOW_DAYS = 7;

/** Jumlah hari berturut-turut yang punya minimal satu ulasan. */
async function streak(userId, today) {
  const days = new Set(await Review.distinct("reviewedOn", { user: userId }));
  const reviewedToday = days.has(today);

  // Rangkaian tetap hidup jika hari ini belum belajar tetapi kemarin sudah.
  let cursor = reviewedToday ? today : shiftDay(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = shiftDay(cursor, -1);
  }
  return { streakDays: count, reviewedToday };
}

router.get("/stats", requireUser, async (req, res) => {
  const userId = req.user.id;
  const today = todayString();
  const start = shiftDay(today, -(STATS_WINDOW_DAYS - 1));

  const [totalCards, dueToday, mastered] = await Promise.all([
    Card.countDocuments({ user: userId }),
    Card.countDocuments({ user: userId, dueDate: { $lte: today } }),
    Card.countDocuments({ user: userId, intervalDays: { $gte: MASTERED_INTERVAL_DAYS } }),
  ]);

  const rows = await Review.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(userId),
        reviewedOn: { $gte: start },
      },
    },
    {
      $group: {
        _id: "$reviewedOn",
        count: { $sum: 1 },
        // Tombol Again (rating 1) dihitung salah.
        correct: { $sum: { $cond: [{ $gt: ["$rating", 1] }, 1, 0] } },
      },
    },
  ]);
  const byDay = new Map(rows.map((row) => [row._id, row]));

  let correctTotal = 0;
  let reviewTotal = 0;
  const reviews7d = [];
  for (let i = 0; i < STATS_WINDOW_DAYS; i += 1) {
    const day = shiftDay(start, i);
    const row = byDay.get(day);
    reviews7d.push({ date: day, count: row?.count ?? 0 });
    correctTotal += row?.correct ?? 0;
    reviewTotal += row?.count ?? 0;
  }

  res.json({
    dueToday,
    totalCards,
    mastered,
    masteredPct: totalCards ? Math.round((mastered / totalCards) * 100) : 0,
    reviews7d,
    // null jika belum ada ulasan sama sekali.
    correctRate7d: reviewTotal ? Math.round((correctTotal / reviewTotal) * 100) / 100 : null,
    ...(await streak(userId, today)),
  });
});

export default router;
