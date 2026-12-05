import { localizeContent } from "@/i18n/localize-content";
import {
  publishedPageTranslations,
  translatedGlobalAlternates,
} from "@/features/seo/page-translations";
import type { Metadata } from "next";
import type { StructuralScope } from "@sam-group/types";
import { publishedStructural } from "./published-structural";
import { isIndexingEnabled } from "@/features/seo/indexing";
export async function structuralMetadata(
  scope: StructuralScope,
  locale: string,
  fallback: Metadata,
): Promise<Metadata> {
  const content = await publishedStructural(scope, locale),
    seo = content?.seo ? localizeContent(locale, content.seo) : undefined;
  const title = seo?.metaTitle || fallback.title || undefined;
  const description = seo?.metaDescription || fallback.description || undefined;
  const canonical = seo?.canonicalUrl || fallback.alternates?.canonical;
  const evidence = await publishedPageTranslations(scope);
  const alternates =
    typeof canonical === "string"
      ? await translatedGlobalAlternates(scope, locale, canonical)
      : fallback.alternates;
  return {
    ...fallback,
    title,
    description,
    keywords: seo?.keywords,
    alternates: { ...alternates, canonical },
    robots: {
      index:
        isIndexingEnabled() &&
        evidence.codes.includes(locale) &&
        content !== null &&
        (seo?.robotsIndex ?? true),
      follow: isIndexingEnabled() && (seo?.robotsFollow ?? true),
    },
    openGraph: {
      ...fallback.openGraph,
      title: seo?.ogTitle || title,
      description: seo?.ogDescription || description,
      url: typeof canonical === "string" ? canonical : undefined,
    },
    twitter: {
      images:
        fallback.twitter && "images" in fallback.twitter ? fallback.twitter.images : undefined,
      card: seo?.twitterCardType ?? "summary_large_image",
      title: seo?.twitterTitle || title,
      description: seo?.twitterDescription || description,
    },
  };
}
export async function structuralInSitemap(scope: string, locale: string): Promise<boolean> {
  const evidence = await publishedPageTranslations(scope);
  return evidence.codes.includes(locale);
}
