import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";

import "./globals.css";
import { PointerEffects } from "@/components/PointerEffects";

export const viewport: Viewport = { themeColor: "#09090b" };

export const metadata: Metadata = {
  metadataBase: new URL("https://maskpay-umber.vercel.app"),
  applicationName: "MaskPay",
  appleWebApp: { title: "MaskPay", statusBarStyle: "black" },
  title: {
    default: "MaskPay — Private UPI QR passes",
    template: "%s | MaskPay",
  },
  description:
    "Create an expiring pass from a UPI QR or ID, split a bill and revoke links on your terms.",
  authors: [
    { name: "Harshvardhan Singh", url: "https://github.com/codename-harsh" },
  ],
  openGraph: {
    title: "MaskPay — Private UPI QR passes",
    description: "Mask your UPI QR and set limits on sharing.",
    siteName: "MaskPay",
    type: "website",
    images: [
      {
        url: "/maskpay.jpg",
        width: 1366,
        height: 768,
        alt: "MaskPay with a masked QR pass over the city skyline",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
  verification: { google: "2tEmVJeRT8ffTNPx3N0CaLb5FJaZHJkMWTGxQZLywCY" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="mask-icon" href="/mask-icon.svg" color="#ff4d00" />
      </head>
      <body>
        {children}
        <PointerEffects />
      </body>
    </html>
  );
}
