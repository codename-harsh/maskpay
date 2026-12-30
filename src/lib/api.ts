import { limit, redis } from "./limiter";
import { RequestError } from "./passes";
import { redisLogin, StoreError } from "./redis";

const traffic = new Map<string, { until: number; count: number }>();
// Per minute and per address. Status polling has its own, larger allowance so a
// shared connection with several open studios does not block payments.
const allowance: Record<string, number> = {
  create: 30,
  events: 300,
  status: 200,
  use: 40,
  "room/create": 30,
  "room/manage": 300,
  "room/view": 300,
};
const WINDOW = 60000;
// Open pages poll these. Counting them in the shared store would use up its
// quota, and they never write, so the guard on each instance is enough.
const polled = ["events", "status", "room/manage", "room/view"];

/** Null until a store is connected. The guard on each instance still works. */
function sharedCounter() {
  const login = redisLogin();
  const secret = process.env.ENCRYPTION_MASTER_KEY?.trim();
  return login && secret
    ? { store: redis(login.url, login.token), secret }
    : null;
}
const refuse = (seconds: number) =>
  new RequestError("Too many requests. Try again in a minute.", 429, seconds);

// First a free check in this process, then the count all instances share.
async function throttle(request: Request, action: string) {
  const address = request.headers.get("x-vercel-forwarded-for") || "local";
  const source = action + "/" + address;
  const max = allowance[action] ?? 60;
  const current = traffic.get(source);
  const now = Date.now();
  if (!current || current.until <= now) {
    if (traffic.size >= 5000) traffic.clear();
    traffic.set(source, { until: now + WINDOW, count: 1 });
  } else if (++current.count > max)
    throw refuse(Math.ceil((current.until - now) / 1000));

  const shared = polled.includes(action) ? null : sharedCounter();
  if (!shared) return;
  const { allowed, retryAfter } = await limit(shared.store, shared.secret, {
    action,
    address,
    max,
    windowMs: WINDOW,
  });
  if (!allowed) throw refuse(retryAfter);
}

export async function jsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    throw new RequestError("Expected JSON.", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("Missing body.");
  const decoder = new TextDecoder();
  let text = "",
    size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4096) {
      await reader.cancel();
      throw new RequestError("Request too large.", 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(text + decoder.decode());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new RequestError("Invalid request.");
}
export async function handle(
  request: Request,
  action: string,
  run: () => Promise<unknown>,
) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    if (request.headers.get("sec-fetch-site") === "cross-site")
      throw new RequestError("Open the pass on MaskPay.", 403);
    await throttle(request, action);
    return Response.json(await run(), { headers });
  } catch (error) {
    if (error instanceof RequestError)
      return Response.json(
        { error: error.message },
        {
          status: error.status,
          headers: error.retryAfter
            ? { ...headers, "Retry-After": String(error.retryAfter) }
            : headers,
        },
      );
    console.error(
      "Pass service unavailable",
      // The store's reason holds no user data. Other messages might.
      error instanceof StoreError
        ? error.message
        : error instanceof Error
          ? error.name
          : "unknown",
    );
    return Response.json(
      { error: "Couldn’t reach the pass service. Please try again." },
      { status: 503, headers },
    );
  }
}
