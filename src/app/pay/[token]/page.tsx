import { Brand } from "@/components/Brand";
import "../pay.css";

export const metadata = {
  title: "Payment request",
  robots: { index: false, follow: false },
};
// Links made before the key moved behind "#". They lasted a day at most.
export default function OldPass() {
  return (
    <main className="payment">
      <Brand />
      <section>
        <h1>This link is out of date</h1>
        <p>Ask the sender for a new QR.</p>
      </section>
    </main>
  );
}
