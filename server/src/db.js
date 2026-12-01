/** Koneksi MongoDB. Gagal konek = server berhenti dengan pesan yang jelas. */
import mongoose from "mongoose";
import { MONGODB_URI, NODE_ENV } from "./config.js";

export async function connectDb(uri = MONGODB_URI) {
  mongoose.set("strictQuery", true);

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    if (NODE_ENV !== "test") {
      console.log(`[db] terhubung ke MongoDB: ${redact(uri)}`);
    }
  } catch (err) {
    console.error("\n[db] Gagal terhubung ke MongoDB.");
    console.error("     URI:", redact(uri));
    console.error("     Pesan:", err.message);
    console.error(
      "\n     Periksa salah satu dari berikut:\n" +
        "     1. MongoDB lokal sudah jalan (mongod / MongoDB Compass) di port 27017.\n" +
        "     2. MONGODB_URI di .env sudah benar (mis. cluster MongoDB Atlas).\n" +
        "     3. IP komputermu sudah diizinkan di Atlas (Network Access).\n"
    );
    throw err;
  }

  return mongoose.connection;
}

/** Sembunyikan kata sandi di URI sebelum dicetak ke log. */
function redact(uri) {
  return uri.replace(/\/\/([^:@/]+):([^@/]+)@/, "//$1:***@");
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
