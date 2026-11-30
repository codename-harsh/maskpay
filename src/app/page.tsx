import type { Metadata } from "next";
import BurnLanding from "@/components/landing/BurnLanding";

export const metadata: Metadata = {
  title: "MaskPay: a payment QR that burns after use",
  description:
    "Seal your UPI ID inside an AES-256-GCM token and share QR passes that expire on a timer or after a set number of scans.",
};

export default function HomePage() {
  // AppShell suppresses the global header on "/".
  // BurnLanding renders its own nav (showNav=true) and handles sticky scroll.
  return <BurnLanding showNav={true} dashboardHref="/dashboard" />;
}
