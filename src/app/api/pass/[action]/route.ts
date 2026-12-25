import { handle, jsonBody } from "@/lib/api";
import { access, create, RequestError, type Action } from "@/lib/passes";

const actions = ["preview", "use", "rotate", "revoke", "events"];

// POST only. Ids and proofs stay in the body, out of URLs and access logs.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  return handle(request, action, async () => {
    if (action === "create") return create(await jsonBody(request));
    if (!actions.includes(action)) throw new RequestError("Not found.", 404);
    return access(action as Action, await jsonBody(request));
  });
}
