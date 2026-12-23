import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

export const secret = () => randomBytes(24).toString("base64url");
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

const local = globalThis as typeof globalThis & { maskpayLocalKey?: Buffer };
function key() {
  const master = process.env.ENCRYPTION_MASTER_KEY?.trim();
  if (master && master.length >= 32)
    return createHash("sha256").update(master).digest();
  if (
    process.env.VERCEL ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    process.env.BLOB_STORE_ID
  )
    throw Error("Missing master key");
  return (local.maskpayLocalKey ??= randomBytes(32));
}
export function seal(id: string, data: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(id));
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(data), "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
    "base64url",
  );
}
export function open(id: string, encoded: string): unknown {
  const bytes = Buffer.from(encoded, "base64url");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    bytes.subarray(0, 12),
  );
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]).toString(),
  );
}
