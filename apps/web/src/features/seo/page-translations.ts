import { isIndexingEnabled } from "./indexing";
import type { SeoFields } from "@sam-group/types";
import { publishedFaqTranslation } from "@/features/faq/published-faq";
import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { apiGet } from "@/lib/api-client";
import { getActiveLocales } from "@/lib/locales";
import { uiCatalog } from "@/i18n/catalogs";
import { contentCatalog } from "@/i18n/content-catalogs";
import { absoluteUrl } from "./site";
import { localePath, pageAlternates } from "./alternates";

/** Source fallback is valid English; other locales need all built-in text destinations filled. */
export function hasCompleteCatalogs(locale: string): boolean {
  if (locale === "en") return true;
  return [uiCatalog, contentCatalog].every((catalog) => {
    const target = catalog(locale);
    return Object.keys(catalog("fa")).every(
      (key) => typeof target[key] === "string" && !!target[key]?.trim(),
    );
  });
}

/** Fixed structural paths, not editorial entities or localized slugs. */
export const GLOBAL_PAGE_PATHS: Readonly<Record<string, string>> = {
  home: "",
  "products-landing": "/products",
  "contact-page": "/contact-us",
  "product-finder": "/products/finder",
  "export-logistics": "/export-logistics",
  "about-us": "/about-us",
  "customized-solutions": "/customized-solutions",
  "quality-certifications": "/quality-certifications",
  "contact-us": "/contact-us",
  "request-a-quote": "/contact-us/request-a-quote",
  "faq-page": "/faq",
};

/** Published translation evidence only. Rendering fallbacks are deliberately not consulted. */
export const publishedPageTranslations = cache(async (scope: string) => {
  // Legacy contact channels do not prove that the full contact page is translated.
  const pageScope = scope === "contact-us" ? "contact-page" : scope;
  const path = GLOBAL_PAGE_PATHS[pageScope];
  if (path === undefined)
    return { codes: [] as string[], defaultCode: undefined as string | undefined };
  try {
    const locales = await getActiveLocales();
    const results = await Promise.all(
      locales.map(async (locale) => {
        if (!hasCompleteCatalogs(locale.code)) return undefined;
        const result = await apiGet<{
          available: boolean;
          content: {
            seo?: { robotsIndex?: boolean; canonicalUrl?: string | null };
          } | null;
        }>(`/content/globals/${pageScope}`, { locale: locale.code });
        if (
          !result.ok ||
          !result.data.available ||
          !result.data.content ||
          result.meta.localeFallback === true
        )
          return undefined;
        if (pageScope === "faq-page" && !(await publishedFaqTranslation(locale.code))?.length)
          return undefined;
        const seo = result.data.content.seo;
        if (seo?.robotsIndex === false) return undefined;
        const canonical = absoluteUrl(localePath(locale.code, path));
        if (seo?.canonicalUrl && absoluteUrl(seo.canonicalUrl) !== canonical) return undefined;
        return locale.code;
      }),
    );
    return {
      codes: results.filter((code): code is string => code !== undefined),
      defaultCode: locales.find((locale) => locale.isDefault)?.code,
    };
  } catch {
    return { codes: [] as string[], defaultCode: undefined as string | undefined };
  }
});

export async function translatedGlobalAlternates(
  scope: string,
  locale: string,
  canonicalPath: string,
): Promise<NonNullable<Metadata["alternates"]>> {
  const { codes, defaultCode } = await publishedPageTranslations(scope);
  const path = GLOBAL_PAGE_PATHS[scope];
  return pageAlternates({
    canonicalPath,
    translations: codes.includes(locale) ? codes.map((code) => ({ locale: code, slug: "" })) : [],
    defaultLocaleCode: defaultCode,
    pathForLocale: (code) => localePath(code, path ?? ""),
  });
}

/** The launch gate and the page's own publication/editor policy must both allow indexing. */
export async function publishedPageRobots(
  scope: string,
  locale: string,
  seo?: Pick<SeoFields, "robotsIndex" | "robotsFollow">,
): Promise<{ index: boolean; follow: boolean }> {
  const enabled = isIndexingEnabled();
  return {
    index:
      enabled &&
      seo?.robotsIndex !== false &&
      (await publishedPageTranslations(scope)).codes.includes(locale),
    follow: enabled && seo?.robotsFollow !== false,
  };
}
