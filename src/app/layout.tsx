import type { Metadata } from "next";
import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata: Metadata = {
  metadataBase: new URL("https://maskpay-umber.vercel.app"),
  title: {
    default: "MaskPay — Dynamic UPI Privacy Studio & QR Pass Generator",
    template: "%s | MaskPay",
  },
  description:
    "MaskPay (maskpay-umber) by Harshvardhan Singh (@codenameharsh07) — Mint auto-expiring UPI QR passes, split group bills, and manage UPI personas privately.",
  keywords: [
    "MaskPay",
    "maskpay umber",
    "maskpay vercel",
    "UPI privacy studio",
    "dynamic UPI QR generator",
    "Harshvardhan Singh",
    "codenameharsh07",
    "codename-harsh",
  ],
  authors: [{ name: "Harshvardhan Singh", url: "https://github.com/codename-harsh" }],
  openGraph: {
    title: "MaskPay — Dynamic UPI Privacy Studio",
    description: "Mint auto-expiring, amount-locked UPI QR passes & split bills in seconds.",
    url: "https://maskpay-umber.vercel.app",
    siteName: "MaskPay",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: "2tEmVJeRT8ffTNPx3N0CaLb5FJaZHJkMWTGxQZLywCY",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      {/*
        Body must NOT have overflow:hidden or overflow:auto — the BurnLanding
        scroll story uses position:sticky and relies on the document being the
        scroll container. min-h-screen is fine; no overflow restriction here.
      */}
      {/* bg-[#09090B] matches Hardware Vault carbon. NO overflow:hidden/auto — BurnLanding sticky scroll requires document as scroll root. */}
      <body className="min-h-screen bg-[#09090B] text-[#F4F4F5] antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
