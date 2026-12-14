import type { Metadata } from "next"

export const siteOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || "https://sorami.aljufairi.org").origin
const shareImage = {
  url: "/sorami-social.png",
  width: 1200,
  height: 630,
  alt: "Sorami Japanese lessons with Mochi, the cloud kitten",
}

export function pageMeta(path: string, title: string, description: string): Metadata {
  const fullTitle = title + " | Sorami"
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "Sorami",
      title: fullTitle,
      description,
      url: path,
      images: [shareImage],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [shareImage.url] },
  }
}
