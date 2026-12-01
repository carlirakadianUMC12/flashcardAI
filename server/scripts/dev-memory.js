/**
 * Mode demo tanpa instal MongoDB: jalankan MongoDB in-memory, lalu server Express.
 * Data hilang saat proses dihentikan (Ctrl+C). Cocok untuk mencoba aplikasi cepat.
 *
 *   npm run demo:memory
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

const here = path.dirname(fileURLToPath(import.meta.url));

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri("flashcard_demo");
console.log(`[demo] MongoDB in-memory aktif.`);
console.log(`[demo] UI dibuka di http://localhost:${process.env.PORT || 4000} setelah build (npm run build).`);
console.log(`[demo] Untuk pengembangan React, jalankan juga: npm run dev:client\n`);

const child = spawn(process.execPath, ["src/index.js"], {
  cwd: path.resolve(here, ".."),
  env: { ...process.env, MONGODB_URI: uri },
  stdio: "inherit",
});

async function stop() {
  child.kill();
  await mongo.stop();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", async (code) => {
  await mongo.stop();
  process.exit(code ?? 0);
});
