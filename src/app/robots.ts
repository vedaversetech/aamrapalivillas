import type { MetadataRoute } from "next";
import { SOCIETY } from "@/lib/config";

// The portal holds private society and payment data, so keep it out of search engines.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
    sitemap: `${SOCIETY.url}/sitemap.xml`,
  };
}
