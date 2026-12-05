import type { Metadata } from "next";
import type { BlogPostDetailResponse } from "@sam-group/types";
import { pageAlternates } from "@/features/seo/alternates";
import { absoluteUrl } from "@/features/seo/site";
import { isIndexingEnabled } from "@/features/seo/indexing";

export function postMetadata(
  post: BlogPostDetailResponse,
  locale: string,
  defaultCode?: string,
): Metadata {
  const seo = post.seo;
  const canonical = seo?.canonicalUrl || `/${locale}/insights/${encodeURIComponent(post.slug)}`;
  const title = seo?.metaTitle || post.title;
  const description = seo?.metaDescription || undefined;
  const image =
    seo?.socialImage ??
    (post.featuredImage
      ? { url: post.featuredImage.url, alt: post.featuredImage.altText }
      : undefined);
  return {
    title,
    ...(description ? { description } : {}),
    alternates: pageAlternates({
      canonicalPath: canonical,
      translations: seo?.alternates,
      defaultLocaleCode: defaultCode,
      pathForLocale: (code, slug) => `/${code}/insights/${encodeURIComponent(slug)}`,
    }),
    ...(seo
      ? {
          keywords: seo.keywords,
          robots: {
            index: isIndexingEnabled() && seo.robotsIndex,
            follow: isIndexingEnabled() && seo.robotsFollow,
          },
        }
      : {}),
    openGraph: {
      type: "article",
      title: seo?.ogTitle || title,
      description: seo?.ogDescription || description,
      url: absoluteUrl(canonical),
      locale: post.contentLocale ?? locale,
      ...(image ? { images: [{ url: image.url, ...(image.alt ? { alt: image.alt } : {}) }] } : {}),
    },
    twitter: {
      card: seo?.twitterCardType ?? "summary_large_image",
      title: seo?.twitterTitle || seo?.ogTitle || title,
      description: seo?.twitterDescription || seo?.ogDescription || description,
      ...((seo?.twitterImage ?? image) ? { images: [(seo?.twitterImage ?? image)!.url] } : {}),
    },
  };
}
