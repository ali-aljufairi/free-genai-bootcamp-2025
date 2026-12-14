import type { MetadataRoute } from "next"
import { lessons } from "@/lib/intro-lessons"
import { siteOrigin } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/learn",
    ...lessons.map((c) => "/learn/" + c.slug),
    "/study",
    "/pricing",
    "/terms",
    "/privacy",
    "/business-info",
  ]
  return paths.map((path) => ({ url: siteOrigin + path }))
}
