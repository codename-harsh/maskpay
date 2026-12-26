import { createHmac } from "node:crypto";

// Request limits shared by every server instance.
//
// The guard in api.ts counts in one process, so ten instances allow ten times
// the limit. Here the count lives in a store that all of them share.

/** The shared store. Any store works if it keeps these two promises. */
export interface Counter {
  /**
   * Adds one to `key` in a single atomic step and returns the new total.
   * The first hit opens a window. Later hits never extend it.
   */
  hit(
    key: string,
    windowMs: number,
  ): Promise<{ count: number; resetsIn: number }>;
}
export type Rule = {
  action: string;
  address: string;
  max: number;
  windowMs: number;
};
/** `retryAfter` is in whole seconds, ready for the Retry-After header. */
export type Decision = { allowed: boolean; retryAfter: number };

/** A payment must not wait longer than this for the store. */
const PATIENCE = 400;

/**
 * Decides one request. See tests/limiter.test.ts for the full contract.
 * `secret` keys the hash of the address, so the store never learns who called.
 */
export async function limit(
  counter: Counter,
  secret: string,
  { action, address, max, windowMs }: Rule,
): Promise<Decision> {
  // JSON keeps the parts apart, so "a" + "b:c" cannot equal "a:b" + "c".
  const key = createHmac("sha256", secret)
    .update(JSON.stringify(["limiter", action, address]))
    .digest("base64url");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { count, resetsIn } = await Promise.race([
      counter.hit("limit:" + key, windowMs),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error("Timeout")), PATIENCE);
      }),
    ]);
    if (count <= max) return { allowed: true, retryAfter: 0 };
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil(resetsIn / 1000)),
    };
  } catch (error) {
    // Fail open: losing the limit for a while is better than stopping payments.
    console.error(
      "Shared limiter unavailable",
      error instanceof Error ? error.name : "unknown",
    );
    return { allowed: true, retryAfter: 0 };
  } finally {
    clearTimeout(timer);
  }
}

// One script is one atomic step. Separate INCR and PEXPIRE calls could stop
// halfway and leave a count that never resets.
const SCRIPT = [
  "local count = redis.call('INCR', KEYS[1])",
  "local left = redis.call('PTTL', KEYS[1])",
  "if left < 0 then",
  "  redis.call('PEXPIRE', KEYS[1], ARGV[1])",
  "  left = tonumber(ARGV[1])",
  "end",
  "return {count, left}",
].join("\n");

/** A Counter on Redis over HTTP, in the format Upstash uses. */
export const redis = (url: string, token: string): Counter => ({
  async hit(key, windowMs) {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body: JSON.stringify(["EVAL", SCRIPT, "1", key, String(windowMs)]),
      cache: "no-store",
      signal: AbortSignal.timeout(PATIENCE),
    });
    const { result } = await response.json();
    if (
      !response.ok ||
      !Array.isArray(result) ||
      !result.every(Number.isFinite)
    )
      throw Error("Unexpected reply from the counter store");
    return { count: result[0], resetsIn: result[1] };
  },
});
