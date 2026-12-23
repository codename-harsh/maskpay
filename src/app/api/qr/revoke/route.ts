import { handle, jsonBody } from "@/lib/api";
import { access } from "@/lib/passes";

export function POST(request: Request) {
  return handle(request, async () => {
    const { token, ownerKey } = await jsonBody(request);
    return access(token, "revoke", ownerKey);
  });
}
