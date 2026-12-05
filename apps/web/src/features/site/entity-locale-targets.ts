import type { SeoAlternate } from "@sam-group/types";

/** A translated entity slug is resolved on the server, never guessed by replacing a prefix. */
export function entityLocaleTargets(
  locales: readonly { code: string }[],
  currentLocale: string,
  currentSlug: string,
  section: "products" | "insights",
  alternates: readonly SeoAlternate[],
): Readonly<Record<string, string>> {
  return Object.fromEntries(
    locales.map(({ code }) => {
      const slug =
        code === currentLocale ? currentSlug : alternates.find((row) => row.locale === code)?.slug;
      return [code, slug ? `/${code}/${section}/${encodeURIComponent(slug)}` : `/${code}`];
    }),
  );
}
