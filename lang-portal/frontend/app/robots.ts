import type { MetadataRoute } from "next"
import { siteOrigin } from "@/lib/site"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/dashboard",
        "/store",
        "/settings",
        "/groups",
        "/vocabulary",
        "/grammar",
        "/study/",
        "/srs-review",
        "/onboarding",
        "/sso-callback",
      ],
    },
    sitemap: siteOrigin + "/sitemap.xml",
  }
}
