import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/pay", "/room"] },
    sitemap: "https://maskpay-umber.vercel.app/sitemap.xml",
  };
}
