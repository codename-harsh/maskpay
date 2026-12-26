import { handle, jsonBody } from "@/lib/api";
import { access, actions, create, type Action } from "@/lib/passes";

// POST only. Ids and proofs stay in the body, out of URLs and access logs.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  // Refused before the limiter, or made-up names could fill and reset it.
  if (action !== "create" && !actions.includes(action as Action))
    return Response.json({ error: "Not found." }, { status: 404 });
  return handle(request, action, async () => {
    if (action === "create") return create(await jsonBody(request));
    return access(action as Action, await jsonBody(request));
  });
}
