import { handle, jsonBody } from "@/lib/api";
import { access, actions, create, type Action } from "@/lib/rooms";

// POST only, as for passes: ids and proofs stay out of URLs and access logs.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  // Refused before the limiter, or made-up names could fill and reset it.
  if (action !== "create" && !actions.includes(action as Action))
    return Response.json({ error: "Not found." }, { status: 404 });
  return handle(request, "room/" + action, async () => {
    const body = await jsonBody(request);
    return action === "create" ? create(body) : access(action as Action, body);
  });
}
