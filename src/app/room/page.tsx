import { Brand } from "@/components/Brand";
import Room from "./Room";
import "../pay/pay.css";
import "./room.css";

export const metadata = {
  title: "Split room",
  description: "Open this link to pay your share of a bill.",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main className="payment room">
      <Brand />
      <Room />
    </main>
  );
}
