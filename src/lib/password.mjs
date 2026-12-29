// Plain JS so both the app and scripts/migrate.mjs can use it.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = /** @type {(p: string, s: Buffer, n: number) => Promise<Buffer>} */ (
  promisify(scrypt)
);

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

/** @param {string} password @param {string} stored */
export async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(await derive(password, salt, 64), key);
}
