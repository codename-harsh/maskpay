import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { CLAIM_GRACE, type Claim } from "./claims";
import { open, seal, secret } from "./crypto";

// card and vpa are encrypted in the creator's browser. The server holds no key.
export type RecordData = {
  card: string;
  vpa: string;
  pinHash: string;
  minutes: number;
  limit: number;
  expires: number;
  uses: number;
  misses: number;
  receipts: string[];
  claims: (Claim & { receipt: string })[];
  ownerHash: string;
  proofHash: string;
  revoked: boolean;
};
type Entry = { etag: string; value: string; expires: number };
const shared = globalThis as typeof globalThis & {
  maskpayPasses?: Map<string, Entry>;
};
const memory = (shared.maskpayPasses ??= new Map<string, Entry>());
const remote = !!(
  process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID
);
function path(id: string) {
  if (!remote && process.env.VERCEL) throw Error("Private store required");
  return "passes/" + id + ".bin";
}
export async function read(id: string) {
  const name = path(id);
  if (!remote) {
    const entry = memory.get(name);
    return entry
      ? { data: open(id, entry.value) as RecordData, etag: entry.etag }
      : null;
  }
  const result = await get(name, {
    access: "private",
    useCache: false,
    // A compressed reply has a weak ETag, which no conditional write matches.
    headers: { "accept-encoding": "identity" },
  });
  if (!result || result.statusCode !== 200) return null;
  return {
    data: open(id, await new Response(result.stream).text()) as RecordData,
    etag: result.blob.etag,
  };
}
// The read version is required on updates, including revoke and rotate.
export async function write(id: string, data: RecordData, etag?: string) {
  const name = path(id);
  const value = seal(id, data);
  if (!remote) {
    if (memory.get(name)?.etag !== etag) return false;
    for (const [key, entry] of memory)
      if (entry.expires < Date.now()) memory.delete(key);
    memory.set(name, {
      value,
      etag: secret(),
      expires: data.expires + CLAIM_GRACE,
    });
    return true;
  }
  try {
    await put(name, value, {
      access: "private",
      addRandomSuffix: false,
      // Cleanup runs at midnight UTC. One day could cut off the claims of a
      // 24-hour pass, which stay open for 30 minutes after it expires.
      ttlDays: 2,
      ifMatch: etag,
      contentType: "application/octet-stream",
    });
    return true;
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return false;
    throw error;
  }
}
