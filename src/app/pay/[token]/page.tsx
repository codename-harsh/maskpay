import { Brand } from "@/components/Brand";
import { access, RequestError } from "@/lib/passes";
import Handoff from "./Handoff";
import "./pay.css";
export const metadata = {
  title: "Payment pass",
  robots: { index: false, follow: false },
};
export default async function Pay({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const pass = await access(token, "preview").catch((err) => ({
    error:
      err instanceof RequestError
        ? err.message
        : "Pass service unavailable. Please reload to try again.",
  }));
  return (
    <main className="payment">
      <Brand />
      {"alias" in pass ? (
        <Handoff key={token} token={token} pass={pass} />
      ) : (
        <section>
          <h1>Pass unavailable</h1>
          <p>{"error" in pass ? pass.error : "Ask for a new pass."}</p>
        </section>
      )}
    </main>
  );
}
