import { handle, jsonBody } from "@/lib/api";
import { access } from "@/lib/passes";

// A pass owner can read aggregate handoff activity. No device or payer history.
export function POST(request: Request) {
  return handle(request, async () => {
    const { token, ownerKey } = await jsonBody(request);
    const snapshot = await access(token, "events", ownerKey);
    return { ...snapshot, serverTime: Date.now() };
  });
}

export function GET(request: Request) {
  return handle(request, async () => {
    const token = new URL(request.url).searchParams.get("token");
    return access(
      token,
      "events",
      request.headers.get("authorization")?.replace(/^Bearer /, ""),
    );
  });
}
