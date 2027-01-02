// Redis over HTTP, in the format Upstash uses.

/** Names differ between the Vercel integration and a manual setup. */
export function redisLogin() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}
type Login = { url: string; token: string };

/** `message` holds the store's own reason, such as a used-up quota. */
export class StoreError extends Error {
  name = "StoreError";
}

async function send(
  { url, token }: Login,
  parts: string[],
  patience: number,
): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: JSON.stringify(parts),
    cache: "no-store",
    signal: AbortSignal.timeout(patience),
  });
  const reply = await response.json().catch(() => null);
  if (!response.ok || !reply || !("result" in reply))
    throw new StoreError(
      response.status + " " + String(reply?.error ?? "no reply").slice(0, 120),
    );
  return reply.result;
}

// The free plan stops answering after this many commands in a month.
export const QUOTA = 500000;
const DAY = 86400000;
const DAYS = 31;
const STEP = 50;
const COUNT = [
  "redis.call('INCRBY', KEYS[1], ARGV[1])",
  "redis.call('PEXPIRE', KEYS[1], ARGV[2])",
  "return 1",
].join("\n");
// Not split by environment, because all of them share one quota.
const usageKey = (at: number) =>
  "usage/" + new Date(at).toISOString().slice(0, 10);

/**
 * Counting every command would double them. So about one in fifty adds fifty,
 * which comes out right on average. The extra three pay for the count itself.
 */
async function meter(login: Login, cost: number) {
  if (!process.env.VERCEL || Math.random() * STEP >= cost) return;
  const added = String(STEP + 3);
  const kept = String((DAYS + 2) * DAY);
  const key = usageKey(Date.now());
  // Never worth failing or holding up a payment.
  await send(login, ["EVAL", COUNT, "1", key, added, kept], 400).catch(
    () => {},
  );
}
/** An estimate of the last 31 days. It covers any monthly billing period. */
export async function usedCommands(login: Login) {
  const keys = Array.from({ length: DAYS }, (_, i) =>
    usageKey(Date.now() - i * DAY),
  );
  const counts = await command(login, ["MGET", ...keys], 2000);
  if (!Array.isArray(counts)) throw new StoreError("Unexpected usage reply");
  return counts.reduce<number>((sum, n) => sum + (Number(n) || 0), 0);
}

/**
 * Runs one command. A timeout leaves it unknown whether a write landed.
 * `cost` is what the store bills. Commands inside a script count as well.
 */
export async function command(
  login: Login,
  parts: string[],
  patience: number,
  cost = 1,
): Promise<unknown> {
  const metered = meter(login, cost);
  try {
    return await send(login, parts, patience);
  } finally {
    // A server instance may freeze once the reply is out.
    await metered;
  }
}
