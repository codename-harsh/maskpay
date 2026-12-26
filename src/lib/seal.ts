// Browser-side encryption for masked passes.
//
// The link is /pay#<id>.<key>. Browsers never send the part after "#", so the
// server only ever sees the id. It stores two boxes it cannot open:
//   card = display name, amount, note and bank handle (released on preview)
//   vpa  = the full UPI ID                            (released on use)
// A payer may add a third kind, utr, which only the creator is given.
// Split rooms (/room#<id>.<key>) use the same boxes, with one utr per seat.
// "proof" is derived from the key. It lets the server refuse strangers who
// know an id, without teaching the server the key itself.

export type Card = {
  alias: string;
  amount: string;
  note: string;
  masked: string;
};
type Label = "card" | "vpa" | "utr" | `utr/${number}`;
export type Link = { id: string; key: string };

const bytes = new TextEncoder();
const ID = /^[\w-]{22}$/;

function encode(data: Uint8Array) {
  let text = "";
  for (const value of data) text += String.fromCharCode(value);
  return btoa(text)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
function decode(text: string) {
  const raw = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** 128 random bits. Used for ids, link keys and handoff receipts. */
export const token = () => encode(crypto.getRandomValues(new Uint8Array(16)));

/** Four digits without modulo bias. */
export function pinCode() {
  const box = new Uint16Array(1);
  do crypto.getRandomValues(box);
  while (box[0] >= 60000);
  return String(box[0] % 10000).padStart(4, "0");
}

export const toHash = ({ id, key }: Link) => "#" + id + "." + key;
export function fromHash(hash: string): Link | null {
  const [id, key, extra] = hash.replace(/^#/, "").split(".");
  return extra === undefined && ID.test(id) && ID.test(key ?? "")
    ? { id, key }
    : null;
}

async function derive({ id, key }: Link, purpose: string) {
  const base = await crypto.subtle.importKey(
    "raw",
    decode(key),
    "HKDF",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: bytes.encode(id),
      info: bytes.encode("maskpay/v1/" + purpose),
    },
    base,
    256,
  );
  return new Uint8Array(bits);
}
export const proof = async (link: Link) => encode(await derive(link, "proof"));
export const pinProof = async (link: Link, pin: string) =>
  encode(await derive(link, "pin/" + pin));

async function cipherKey(link: Link) {
  return crypto.subtle.importKey(
    "raw",
    await derive(link, "seal"),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
// The label is authenticated, so the server cannot swap one box for the other.
const options = (link: Link, label: string, iv: Uint8Array<ArrayBuffer>) => ({
  name: "AES-GCM",
  iv,
  additionalData: bytes.encode(link.id + "/" + label),
});
export async function lock(link: Link, label: Label, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    options(link, label, iv),
    await cipherKey(link),
    bytes.encode(JSON.stringify(value)),
  );
  const box = new Uint8Array(12 + data.byteLength);
  box.set(iv);
  box.set(new Uint8Array(data), 12);
  return encode(box);
}
export async function unlock<T>(
  link: Link,
  label: Label,
  box: string,
): Promise<T> {
  const data = decode(box);
  const plain = await crypto.subtle.decrypt(
    options(link, label, data.slice(0, 12)),
    await cipherKey(link),
    data.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
