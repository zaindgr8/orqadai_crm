import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for companies' AI provider keys. The encryption key comes from AI_KEY_SECRET,
 * or falls back to SESSION_SECRET, hashed with a purpose label so the two never share a key.
 */
function key() {
  const secret = process.env.AI_KEY_SECRET || process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Error("Set AI_KEY_SECRET (or SESSION_SECRET) to store AI keys.");
  return createHash("sha256").update(`propmate:ai-keys:${secret}`).digest();
}

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(sealed: string) {
  const [iv, tag, data] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
