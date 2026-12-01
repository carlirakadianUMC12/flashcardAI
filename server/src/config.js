/**
 * Konfigurasi dari variabel lingkungan.
 * File .env dibaca dari server/.env lalu dari .env di akar proyek.
 * Variabel yang sudah ada tidak ditimpa (server/.env didahulukan).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Akar repo (satu tingkat di atas folder server). */
export const ROOT_DIR = path.resolve(here, "../..");
export const CLIENT_DIST = path.join(ROOT_DIR, "client", "dist");

dotenv.config({ path: path.join(ROOT_DIR, "server", ".env"), quiet: true });
dotenv.config({ path: path.join(ROOT_DIR, ".env"), quiet: true });

export const NODE_ENV = process.env.NODE_ENV || "development";
export const PORT = Number(process.env.PORT || 4000);
export const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
export const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/flashcard_ai";

export const SESSION_COOKIE = "fc_session";
export const SESSION_DAYS = 14;
export const RESET_MINUTES = 30;
export const MIN_PASSWORD = 8;

/** Batas jumlah kartu per permintaan agar payload tetap wajar. */
export const MAX_CARDS_PER_REQUEST = 50;
/** Impor satu file deck boleh lebih banyak karena berasal dari file ekspor. */
export const MAX_IMPORT_CARDS = 500;
export const MAX_STUDY_BATCH = 50;