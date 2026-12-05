import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const metadata = JSON.parse(
  readFileSync(
    new URL("../../../../cms/src/editorial/data/seo-metadata-2026-12-05.json", import.meta.url),
    "utf8",
  ),
) as { pages: Record<string, Record<string, [string, string]>> };
import { contentText } from "@/i18n/localize-content";
import { faqPageMetadata } from "@/features/faq/page-content";
import type { SeoFields } from "@sam-group/types";

describe("authored multilingual search metadata", () => {
  it("resolves every authored title and description in its own language", () => {
    for (const translations of Object.values(metadata.pages)) {
      for (const [locale, pair] of Object.entries(translations)) {
        expect(contentText(locale, translations.en![0] ?? "")).toBe(pair[0]);
        expect(contentText(locale, translations.en![1] ?? "")).toBe(pair[1]);
      }
    }
  });
  it("gives each main page a distinct search title in all five languages", () => {
    for (const locale of ["en", "fa", "ar", "hi", "fr"] as const) {
      const titles = Object.values(metadata.pages).map((page) => page[locale]![0]);
      expect(new Set(titles).size).toBe(titles.length);
    }
  });
  it("replaces the known English FAQ defaults without replacing new editor-authored copy", () => {
    const defaults = {
      fields: {},
      seo: {
        metaTitle: "Frequently Asked Questions | SAM Group",
        metaDescription:
          "Find answers about product selection, samples, ordering and export enquiries.",
      } as SeoFields,
    };
    expect(faqPageMetadata("fa", defaults, true, false).title).toBe(
      metadata.pages["faq-page"]!.fa![0],
    );
    expect(
      faqPageMetadata(
        "fr",
        {
          fields: {},
          seo: {
            metaTitle: "Titre éditorial spécifique",
            metaDescription: "Description éditoriale spécifique",
          } as SeoFields,
        },
        true,
        false,
      ),
    ).toMatchObject({
      title: "Titre éditorial spécifique",
      description: "Description éditoriale spécifique",
    });
  });
});
