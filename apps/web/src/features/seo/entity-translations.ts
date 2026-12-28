import type { SitemapEntry } from "@/lib/seo";
import { hasCompleteCatalogs } from "./page-translations";
import { absoluteUrl } from "./site";
import { ROUTES } from "@/features/site/site-routes";

type Active = readonly { code: string }[];

export function canonicalEntry(entry: SitemapEntry, section: string): boolean {
  if (!entry.canonicalUrl) return true;
  try {
    return (
      absoluteUrl(entry.canonicalUrl) ===
      absoluteUrl(`/${entry.locale}${section}/${encodeURIComponent(entry.slug)}`)
    );
  } catch {
    return false;
  }
}

export function categoryTranslations(
  entries: readonly SitemapEntry[] | null,
  locales: Active,
  slug: string,
  locale: string,
): SitemapEntry[] {
  const categories =
    entries?.filter(
      (row) =>
        row.entityType.toLowerCase() === "category" &&
        locales.some((item) => item.code === row.locale) &&
        canonicalEntry(row, ROUTES.products),
    ) ?? [];
  const current = categories.find((row) => row.slug === slug && row.locale === locale);
  return current ? categories.filter((row) => row.entityId === current.entityId) : [];
}

export function insightTranslations(
  entries: readonly SitemapEntry[] | null,
  locales: Active,
  primary: string,
): string[] {
  const published = new Set(
    entries
      ?.filter(
        (row) =>
          row.entityType.toLowerCase() === "blogpost" && canonicalEntry(row, ROUTES.insights),
      )
      .map((row) => row.locale),
  );
  return locales
    .map((item) => item.code)
    .filter((code) => code === primary || (published.has(code) && hasCompleteCatalogs(code)));
}
