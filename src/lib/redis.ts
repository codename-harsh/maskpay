// Redis over HTTP, in the format Upstash uses.

/** Names differ between the Vercel integration and a manual setup. */
export function redisLogin() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

/** `message` holds the store's own reason, such as a used-up quota. */
export class StoreError extends Error {
  name = "StoreError";
}

/** Runs one command. A timeout leaves it unknown whether a write landed. */
export async function command(
  { url, token }: { url: string; token: string },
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
