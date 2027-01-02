import { open, seal, secret } from "./crypto";
import { command, redisLogin } from "./redis";

// Encrypted records with versioned writes, in Redis or, for local work, in
// memory. Callers read, change and write back with the version they read.

type Entry = { version: string; value: string; expires: number };
const shared = globalThis as typeof globalThis & {
  maskpayPasses?: Map<string, Entry>;
};
const memory = (shared.maskpayPasses ??= new Map<string, Entry>());
const remote = redisLogin();

/** `scope` is authenticated, so one record cannot stand in for another. */
export type Place = {
  folder: "passes" | "rooms" | "health";
  id: string;
  scope: string;
};
function path({ folder, id }: Place) {
  if (!remote && process.env.VERCEL) throw Error("Store required");
  // Preview and production share one database but not one encryption key.
  return `${process.env.VERCEL_ENV || "local"}/${folder}/${id}`;
}

// Compares and writes in one atomic step, so of two writers that read the same
// version only one succeeds. The version is stored in front of the value.
// An empty expected version means the record must not exist yet.
const SAVE = [
  "local current = redis.call('GET', KEYS[1])",
  "local version = current and string.match(current, '^[^:]*') or ''",
  "if version ~= ARGV[1] then return 0 end",
  "redis.call('SET', KEYS[1], ARGV[2], 'PXAT', ARGV[3])",
  "return 1",
].join("\n");

/** Together shorter than the 5 s a page first waits for an answer. */
const PATIENCE = 2000;

export async function load<T>(place: Place) {
  const name = path(place);
  let version: string, value: string;
  if (remote) {
    const get = () => command(remote, ["GET", name], PATIENCE);
    // Reading twice is harmless, so one dropped connection is not an error.
    const stored = await get().catch(get);
    if (typeof stored !== "string") return null;
    const split = stored.indexOf(":");
    version = stored.slice(0, split);
    value = stored.slice(split + 1);
  } else {
    const entry = memory.get(name);
    if (!entry || entry.expires <= Date.now()) return null;
    ({ version, value } = entry);
  }
  return { data: open(place.scope, value) as T, version };
}
/**
 * False when the record changed since `version` was read, or already exists.
 * The record deletes itself at `expires`.
 */
export async function save(
  place: Place,
  data: unknown,
  expires: number,
  version = "",
) {
  const name = path(place);
  const value = seal(place.scope, data);
  const next = secret();
  if (remote)
    return (
      (await command(
        remote,
        ["EVAL", SAVE, "1", name, version, next + ":" + value, String(expires)],
        PATIENCE,
        // EVAL, GET and SET.
        3,
      )) === 1
    );
  for (const [key, entry] of memory)
    if (entry.expires <= Date.now()) memory.delete(key);
  if ((memory.get(name)?.version ?? "") !== version) return false;
  memory.set(name, { version: next, value, expires });
  return true;
}
