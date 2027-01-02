import { QUOTA, redisLogin, StoreError, usedCommands } from "./redis";
import { load, save, type Place } from "./store";

/** `high` leaves time to act. The store stops answering at the full quota. */
export type Health = {
  store: "ok" | "down";
  quota: "ok" | "high" | "unknown";
};
const WARN_AT = 0.6;
const FRESH = 60000;
const place: Place = { folder: "health", id: "probe", scope: "health/probe" };

async function check(): Promise<Health> {
  const report = (what: string, error: unknown) =>
    console.error(
      what,
      error instanceof StoreError
        ? error.message
        : error instanceof Error
          ? error.name
          : "unknown",
    );
  try {
    // The same path as a real pass: read, encrypt, conditional write, decrypt.
    const before = await load(place);
    const written = { at: Date.now() };
    const expires = written.at + 3600000;
    if (await save(place, written, expires, before?.version)) {
      const after = await load<typeof written>(place);
      // A later probe may have replaced it, but nothing older may come back.
      if (!after || after.data.at < written.at)
        throw new StoreError("The store returned an old record");
    }
  } catch (error) {
    report("Health check: store failed", error);
    return { store: "down", quota: "unknown" };
  }
  const login = redisLogin();
  if (!login) return { store: "ok", quota: "ok" };
  try {
    const used = await usedCommands(login);
    if (used < QUOTA * WARN_AT) return { store: "ok", quota: "ok" };
    console.warn("Store quota is running out. Estimated commands used:", used);
    return { store: "ok", quota: "high" };
  } catch (error) {
    report("Health check: usage failed", error);
    return { store: "ok", quota: "unknown" };
  }
}

let last: { at: number; result: Promise<Health> } | null = null;
/** Anyone can call this, so each instance checks at most once a minute. */
export function health() {
  if (!last || Date.now() - last.at >= FRESH)
    last = { at: Date.now(), result: check() };
  return last.result;
}
