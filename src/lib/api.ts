import { RequestError } from "./passes";

const traffic = new Map<string, { until: number; count: number }>();
// A small per-instance burst guard. Durable quotas belong at the edge.
function throttle(request: Request) {
  const source = request.headers.get("x-vercel-forwarded-for") || "local";
  const current = traffic.get(source);
  const now = Date.now();
  if (!current || current.until <= now) {
    if (traffic.size >= 5000) traffic.clear();
    traffic.set(source, { until: now + 60000, count: 1 });
  } else if (++current.count > 60)
    throw new RequestError("Too many requests. Try again in a minute.", 429);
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
export async function handle(request: Request, run: () => Promise<unknown>) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    if (request.method === "POST") {
      if (request.headers.get("sec-fetch-site") === "cross-site")
        throw new RequestError("Open the pass on MaskPay.", 403);
      throttle(request);
    }
    return Response.json(await run(), { headers });
  } catch (error) {
    if (error instanceof RequestError)
      return Response.json(
        { error: error.message },
        { status: error.status, headers },
      );
    console.error(
      "Pass service unavailable",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json(
      { error: "Couldn’t reach the pass service. Please try again." },
      { status: 503, headers },
    );
  }
}
