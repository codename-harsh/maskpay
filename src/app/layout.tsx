import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/wght.css";
import "./globals.css";
import "./motion.css";
import Wipe from "@/components/Wipe";

export const viewport: Viewport = { themeColor: "#0c0b0a" };

export const metadata: Metadata = {
  metadataBase: new URL("https://maskpay-umber.vercel.app"),
  applicationName: "MaskPay",
  appleWebApp: { title: "MaskPay", statusBarStyle: "black" },
  title: {
    default: "MaskPay — A UPI QR you can switch off",
    template: "%s | MaskPay",
  },
  description:
    "Share a UPI QR that hides your ID, expires on time and stops when you say so. No sign-up.",
  authors: [
    { name: "Harshvardhan Singh", url: "https://github.com/codename-harsh" },
  ],
  openGraph: {
    title: "MaskPay — A UPI QR you can switch off",
    description:
      "It hides your UPI ID, expires on time and stops when you say so.",
    siteName: "MaskPay",
    type: "website",
    images: [
      {
        url: "/maskpay.jpg",
        width: 1200,
        height: 630,
        alt: "A tiled QR board with its UPI ID covered in blue",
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
        <link rel="mask-icon" href="/mask-icon.svg" color="#2b55f5" />
      </head>
      <body>
        {children}
        <Wipe />
      </body>
    </html>
  );
}
