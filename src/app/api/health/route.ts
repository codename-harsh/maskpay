import { health } from "@/lib/health";

export const dynamic = "force-dynamic";

/** For monitoring. It says what is wrong, never how much was used. */
export async function GET() {
  const result = await health();
  return Response.json(result, {
    status: result.store === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
