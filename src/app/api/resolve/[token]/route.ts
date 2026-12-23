import { handle } from "@/lib/api";
import { access } from "@/lib/passes";

type Context = { params: Promise<{ token: string }> };
export function GET(request: Request, { params }: Context) {
  return handle(request, async () => access((await params).token, "preview"));
}
export function POST(request: Request, { params }: Context) {
  return handle(request, async () => access((await params).token, "use"));
}
