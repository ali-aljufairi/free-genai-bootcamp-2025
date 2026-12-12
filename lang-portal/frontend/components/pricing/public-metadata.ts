import type { Metadata } from "next"

export function publicMetadata(
  path: "/pricing" | "/terms" | "/privacy" | "/business-info",
  title: string,
  description: string,
): Metadata {
  const socialTitle = `${title} | Sorami`
  const image = {
    url: "/sorami-social.png",
    width: 1200,
    height: 630,
    alt: "Sorami · Japanese language learning",
  }

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "Sorami",
      locale: "en_US",
      url: path,
      title: socialTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [image],
    },
  }
}
