import { handle, jsonBody } from "@/lib/api";
import { create } from "@/lib/passes";

export function POST(request: Request) {
  return handle(request, async () => create(await jsonBody(request)));
}
