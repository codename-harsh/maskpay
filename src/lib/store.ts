import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { open, seal, secret } from "./crypto";

// Encrypted records with versioned writes, in private Blob or, for local work,
// in memory. Callers read, change and write back with the version they read.

type Entry = { etag: string; value: string; expires: number };
const shared = globalThis as typeof globalThis & {
  maskpayPasses?: Map<string, Entry>;
};
const memory = (shared.maskpayPasses ??= new Map<string, Entry>());
const remote = !!(
  process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID
);

/** `scope` is authenticated, so one record cannot stand in for another. */
export type Place = { folder: "passes" | "rooms"; id: string; scope: string };
function path({ folder, id }: Place) {
  if (!remote && process.env.VERCEL) throw Error("Private store required");
  return folder + "/" + id + ".bin";
}
export async function load<T>(place: Place) {
  const name = path(place);
  if (!remote) {
    const entry = memory.get(name);
    return entry
      ? { data: open(place.scope, entry.value) as T, etag: entry.etag }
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
    data: open(place.scope, await new Response(result.stream).text()) as T,
    etag: result.blob.etag,
  };
}
/** False when the record changed since `etag` was read, or already exists. */
export async function save(
  place: Place,
  data: unknown,
  life: { expires: number; ttlDays: number },
  etag?: string,
) {
  const name = path(place);
  const value = seal(place.scope, data);
  if (!remote) {
    if (memory.get(name)?.etag !== etag) return false;
    for (const [key, entry] of memory)
      if (entry.expires < Date.now()) memory.delete(key);
    memory.set(name, { value, etag: secret(), expires: life.expires });
    return true;
  }
  try {
    await put(name, value, {
      access: "private",
      addRandomSuffix: false,
      ttlDays: life.ttlDays,
      ifMatch: etag,
      contentType: "application/octet-stream",
    });
    return true;
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return false;
    throw error;
  }
}
