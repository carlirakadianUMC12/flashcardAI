/** Hash kata sandi dengan PBKDF2-SHA256 (modul crypto bawaan Node, tanpa dependensi). */
import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

const ITERATIONS = 200_000;
const KEY_LENGTH = 32;

/** Format tersimpan: pbkdf2_sha256$iterasi$salt(hex)$hash(hex). */
export function hashPassword(password) {
  const salt = randomBytes(16);
  const digest = pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, "sha256");
  return `pbkdf2_sha256$${ITERATIONS}$${salt.toString("hex")}$${digest.toString("hex")}`;
}

export function verifyPassword(password, stored) {
  try {
    const [algo, iterations, saltHex, digestHex] = String(stored).split("$");
    if (algo !== "pbkdf2_sha256") return false;
    const expected = Buffer.from(digestHex, "hex");
    const actual = pbkdf2Sync(
      password,
      Buffer.from(saltHex, "hex"),
      Number(iterations),
      expected.length,
      "sha256"
    );
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
