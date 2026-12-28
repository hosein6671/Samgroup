import { afterEach, describe, expect, it } from "vitest";
import { categoryTranslations } from "@/features/seo/entity-translations";
import { getCategoryContent } from "./data";
import { categoryMetadata } from "./category-metadata";
import type { SeoFields } from "@sam-group/types";

describe("category published SEO", () => {
  const original = process.env.SITE_SEO_INDEXING;
  afterEach(() => {
    if (original === undefined) delete process.env.SITE_SEO_INDEXING;
    else process.env.SITE_SEO_INDEXING = original;
  });
  const content = getCategoryContent("base-oils")!;
  it("links only active canonical translations of the same family in both directions", () => {
    const entries = ["en", "fa", "ar", "hi"].map((locale) => ({
      locale,
      entityId: "1",
      entityType: "Category",
      slug: "base-oils",
      ...(locale === "ar" ? { canonicalUrl: "/en/products/base-oils" } : {}),
    }));
    entries.push({ ...entries[0]!, entityId: "2", slug: "other" });
    const locales = ["en", "fa", "ar"].map((code) => ({ code }));
    for (const code of ["en", "fa"]) {
      const translations = categoryTranslations(entries, locales, "base-oils", code);
      expect(
        categoryMetadata(content, code, undefined, false, translations, "en").alternates?.languages,
      ).toEqual({
        en: "https://samgp.com/en/products/base-oils",
        fa: "https://samgp.com/fa/products/base-oils",
        "x-default": "https://samgp.com/en/products/base-oils",
      });
      expect(
        categoryMetadata(content, code, undefined, true, translations, "en").alternates?.languages,
      ).toBeUndefined();
    }
    expect(categoryTranslations(entries, locales, "base-oils", "ar")).toEqual([]);
  });
  it("keeps the global launch gate above page preferences", () => {
    delete process.env.SITE_SEO_INDEXING;
    expect(
      categoryMetadata(content, "en", { robotsIndex: true, robotsFollow: true } as SeoFields)
        .robots,
    ).toEqual({ index: false, follow: false });
    process.env.SITE_SEO_INDEXING = "true";
    expect(categoryMetadata(content, "en", undefined, true).robots).toEqual({
      index: false,
      follow: false,
    });
    expect(
      categoryMetadata(content, "en", { robotsIndex: false, robotsFollow: true } as SeoFields)
        .robots,
    ).toEqual({ index: false, follow: true });
  });
  it("uses published overrides consistently across search and sharing", () => {
    const meta = categoryMetadata(content, "en", {
      metaTitle: "Edited title",
      metaDescription: "Edited description",
      canonicalUrl: "https://samgp.com/en/products/base-oils",
      keywords: ["base oils"],
      twitterCardType: "summary",
    } as SeoFields);
    expect(meta.title).toBe("Edited title");
    expect(meta.openGraph).toMatchObject({
      title: "Edited title",
      description: "Edited description",
      url: meta.alternates?.canonical,
    });
    expect(meta.twitter).toMatchObject({ card: "summary", title: "Edited title" });
  });
  it("retains existing metadata until SEO is published", () => {
    expect(categoryMetadata(content, "en").title).toBe(content.meta.title);
    expect(categoryMetadata(content, "en").alternates?.canonical).toBe("/en/products/base-oils");
  });
});
