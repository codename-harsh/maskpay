import { Brand } from "@/components/Brand";
import Handoff from "./Handoff";
import "./pay.css";

export const metadata = {
  title: "Payment request",
  description: "Open this link to see a payment request.",
  robots: { index: false, follow: false },
};
export default function Pay() {
  return (
    <main className="payment">
      <Brand />
      <Handoff />
    </main>
  );
}
