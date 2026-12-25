import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MaskPay — UPI QR Studio",
    short_name: "MaskPay",
    description: "Create and manage expiring UPI QR passes.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0c0b0a",
    theme_color: "#0c0b0a",
    icons: [
      { src: "/maskpay-192.png", sizes: "192x192", type: "image/png" },
      { src: "/maskpay-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/maskpay-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
