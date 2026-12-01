/**
 * Isi database dengan data demo: satu akun, tiga deck, dan riwayat belajar 3 minggu.
 *
 *   npm run seed          (menambahkan/mengganti data akun demo)
 *   npm run seed -- --reset
 *
 * Login: demo@flashcard.local / demo12345
 */
import { disconnectDb, connectDb } from "../src/db.js";
import { shiftDay, todayString } from "../src/lib/http.js";
import { hashPassword } from "../src/lib/password.js";
import { schedule } from "../src/lib/sm2.js";
import { Card, Deck, PasswordReset, Review, Session, User } from "../src/models/index.js";

const EMAIL = "demo@flashcard.local";
const PASSWORD = "demo12345";
const DAYS_OF_HISTORY = 21;

const DECKS = [
  {
    name: "Biologi Sel",
    cards: [
      ["Apa fungsi mitokondria?", "Menghasilkan energi (ATP) melalui respirasi sel.", "organel"],
      ["Apa itu osmosis?", "Perpindahan air dari larutan berkonsentrasi rendah ke tinggi melalui membran semipermeabel.", "transport"],
      ["Di mana sintesis protein terjadi?", "Di ribosom, baik yang bebas maupun yang menempel pada retikulum endoplasma.", "organel"],
      ["Apa perbedaan sel prokariotik dan eukariotik?", "Prokariotik tidak memiliki membran inti, eukariotik memilikinya.", "sel"],
      ["Apa fungsi membran plasma?", "Mengatur keluar-masuknya zat dan melindungi isi sel.", "membran"],
      ["Apa yang dimaksud difusi?", "Perpindahan zat dari konsentrasi tinggi ke rendah tanpa energi.", "transport"],
      ["Enzim apa yang menyalin DNA menjadi RNA?", "RNA polimerase.", "genetika"],
      ["Apa itu fotosintesis?", "Proses tumbuhan mengubah cahaya, air, dan CO2 menjadi glukosa dan oksigen.", "metabolisme"],
    ],
  },
  {
    name: "Sejarah Indonesia",
    cards: [
      ["Kapan Proklamasi Kemerdekaan dibacakan?", "17 Agustus 1945 di Jakarta.", "kemerdekaan"],
      ["Siapa yang mengetik naskah Proklamasi?", "Sayuti Melik.", "kemerdekaan"],
      ["Apa isi Sumpah Pemuda?", "Satu tanah air, satu bangsa, dan satu bahasa: Indonesia.", "pergerakan"],
      ["Kapan Sumpah Pemuda diikrarkan?", "28 Oktober 1928.", "pergerakan"],
      ["Apa tujuan Politik Etis?", "Meningkatkan kesejahteraan rakyat, tetapi dalam praktiknya menguntungkan Belanda.", "kolonial"],
      ["Apa itu VOC?", "Perusahaan dagang Belanda yang memonopoli perdagangan di Nusantara.", "kolonial"],
      ["Siapa pemimpin Perang Diponegoro?", "Pangeran Diponegoro, pada 1825-1830.", "perlawanan"],
      ["Apa hasil Konferensi Meja Bundar?", "Belanda mengakui kedaulatan Indonesia pada 27 Desember 1949.", "diplomasi"],
    ],
  },
  {
    name: "Matematika Dasar",
    cards: [
      ["Apa rumus luas lingkaran?", "L = π × r².", "geometri"],
      ["Apa itu bilangan prima?", "Bilangan yang hanya habis dibagi 1 dan dirinya sendiri.", "bilangan"],
      ["Berapa hasil 7 × 8?", "56.", "aritmetika"],
      ["Apa rumus Pythagoras?", "c² = a² + b² pada segitiga siku-siku.", "geometri"],
      ["Apa itu fungsi linear?", "Fungsi berbentuk f(x) = ax + b dengan grafik berupa garis lurus.", "aljabar"],
      ["Apa arti gradien 2?", "Setiap kenaikan 1 satuan x, nilai y naik 2 satuan.", "aljabar"],
      ["Apa rumus rata-rata?", "Jumlah semua data dibagi banyaknya data.", "statistika"],
      ["Apa itu faktorial 5?", "5! = 5 × 4 × 3 × 2 × 1 = 120.", "kombinatorika"],
    ],
  },
];

/** Rating acak dengan bobot: kebanyakan Good, sedikit Again. */
function randomRating() {
  const roll = Math.random();
  if (roll < 0.1) return 1;
  if (roll < 0.28) return 2;
  if (roll < 0.85) return 3;
  return 4;
}

async function main() {
  await connectDb();

  const existing = await User.findOne({ email: EMAIL });
  if (existing) {
    const decks = await Deck.find({ user: existing._id }, "_id");
    const deckIds = decks.map((deck) => deck._id);
    const cards = await Card.find({ deck: { $in: deckIds } }, "_id");
    await Review.deleteMany({ card: { $in: cards.map((card) => card._id) } });
    await Card.deleteMany({ deck: { $in: deckIds } });
    await Deck.deleteMany({ user: existing._id });
    await Session.deleteMany({ user: existing._id });
    await PasswordReset.deleteMany({ user: existing._id });
    await User.deleteOne({ _id: existing._id });
    console.log("[seed] data demo lama dihapus.");
  }

  const user = await User.create({
    email: EMAIL,
    name: "Pengguna Demo",
    passwordHash: hashPassword(PASSWORD),
  });

  const today = todayString();
  const startedOn = shiftDay(today, -DAYS_OF_HISTORY);
  const states = []; // {doc, ease, intervalDays, repetitions, dueDate}

  for (const spec of DECKS) {
    const deck = await Deck.create({
      user: user._id,
      name: spec.name,
      nameKey: spec.name.toLowerCase(),
    });

    const docs = await Card.insertMany(
      spec.cards.map(([question, answer, tag]) => ({
        user: user._id,
        deck: deck._id,
        question,
        answer,
        tag,
        dueDate: today,
      }))
    );

    for (const doc of docs) {
      states.push({ doc, ease: 2.5, intervalDays: 0, repetitions: 0, dueDate: today });
    }
  }

  // Riwayat 21 hari terakhir: setiap hari beberapa kartu diulas.
  const reviews = [];
  for (let offset = 0; offset <= DAYS_OF_HISTORY; offset += 1) {
    const day = shiftDay(startedOn, offset);
    const perDay = 3 + Math.floor(Math.random() * 5);

    for (let i = 0; i < perDay; i += 1) {
      const state = states[Math.floor(Math.random() * states.length)];
      const rating = randomRating();
      const next = schedule(
        { ease: state.ease, intervalDays: state.intervalDays, repetitions: state.repetitions },
        rating
      );

      state.ease = next.ease;
      state.intervalDays = next.intervalDays;
      state.repetitions = next.repetitions;
      state.dueDate = shiftDay(day, next.intervalDays);
      state.doc.dueDate = state.dueDate;

      reviews.push({
        user: user._id,
        card: state.doc._id,
        rating,
        reviewedAt: new Date(`${day}T19:30:00`),
        reviewedOn: day,
        intervalAfter: next.intervalDays,
        easeAfter: next.ease,
      });
    }
  }

  await Review.insertMany(reviews);
  await Card.bulkWrite(
    states.map((state) => ({
      updateOne: {
        filter: { _id: state.doc._id },
        update: {
          $set: {
            ease: state.ease,
            intervalDays: state.intervalDays,
            repetitions: state.repetitions,
            dueDate: state.dueDate,
            lastReviewed: new Date(`${today}T19:30:00`),
          },
        },
      },
    }))
  );

  console.log(`[seed] ${DECKS.length} deck, ${states.length} kartu, ${reviews.length} ulasan dibuat.`);
  console.log(`[seed] masuk dengan ${EMAIL} / ${PASSWORD}`);
  await disconnectDb();
}

main().catch(async (err) => {
  console.error("[seed] gagal:", err.message);
  await disconnectDb();
  process.exit(1);
});
