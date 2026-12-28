import { afterEach, describe, expect, it, vi } from "vitest";
import type { BlogPostDetailResponse, SeoFields } from "@sam-group/types";
import { postMetadata } from "./post-metadata";

const post: BlogPostDetailResponse = {
  id: "post",
  slug: "article",
  title: "Titre",
  content: "Texte",
  publishedAt: "2026-01-01",
  updatedAt: "2026-02-01",
  category: { name: "News", slug: "news" },
  tags: [],
  featuredImage: null,
};
const seo: SeoFields = {
  locale: "fr",
  metaTitle: "Titre SEO",
  metaDescription: "Description",
  canonicalUrl: null,
  ogTitle: null,
  ogDescription: null,
  socialImage: null,
  twitterCardType: "summary",
  twitterTitle: null,
  twitterDescription: null,
  twitterImage: null,
  robotsIndex: true,
  robotsFollow: true,
  keywords: ["pétrole"],
  structuredDataOverride: null,
  alternates: [
    { locale: "en", slug: "article" },
    { locale: "fr", slug: "article" },
  ],
};
afterEach(() => vi.unstubAllEnvs());
describe("article metadata from publication evidence", () => {
  it("uses published SEO and only supplied alternate languages", () => {
    vi.stubEnv("SITE_SEO_INDEXING", "true");
    const metadata = postMetadata({ ...post, contentLocale: "fr", seo }, "fr", "en");
    expect(metadata.title).toBe("Titre SEO");
    expect(metadata.description).toBe("Description");
    expect(metadata.alternates?.languages).toEqual({
      en: "https://samgp.com/en/insights/article",
      fr: "https://samgp.com/fr/insights/article",
      "x-default": "https://samgp.com/en/insights/article",
    });
    expect(metadata.robots).toEqual({ index: true, follow: true });
    expect(metadata.openGraph).toMatchObject({ type: "article", locale: "fr" });
  });
  it("preserves the global indexing gate and locale noindex", () => {
    vi.stubEnv("SITE_SEO_INDEXING", "false");
    expect(postMetadata({ ...post, seo }, "fr").robots).toEqual({ index: false, follow: false });
    vi.stubEnv("SITE_SEO_INDEXING", "true");
    expect(postMetadata({ ...post, seo: { ...seo, robotsIndex: false } }, "fr").robots).toEqual({
      index: false,
      follow: true,
    });
  });
  it("accepts legacy detail without SEO and cannot invent translated aliases", () => {
    const metadata = postMetadata(post, "fa", "en");
    expect(metadata.title).toBe(post.title);
    expect(metadata.alternates?.languages).toBeUndefined();
  });
  it("keeps English fallback out of translated results, including legacy responses", () => {
    vi.stubEnv("SITE_SEO_INDEXING", "true");
    for (const meta of [
      postMetadata(post, "fa", "en", true),
      postMetadata({ ...post, seo, contentLocale: "en" }, "fr", "en"),
      postMetadata({ ...post, seo, titleLocale: "en" }, "fr", "en"),
    ]) {
      expect(meta.robots).toEqual({ index: false, follow: true });
      expect(meta.alternates?.languages).toBeUndefined();
    }
  });
  it("uses explicit canonical and social overrides", () => {
    const metadata = postMetadata(
      {
        ...post,
        seo: {
          ...seo,
          canonicalUrl: "https://samgp.com/fr/insights/canonical",
          twitterTitle: "Social",
          twitterImage: {
            url: "https://samgp.com/media/social.png",
            alt: null,
            width: null,
            height: null,
          },
        },
      },
      "fr",
    );
    expect(metadata.alternates?.canonical).toBe("https://samgp.com/fr/insights/canonical");
    expect(metadata.twitter).toMatchObject({
      title: "Social",
      images: ["https://samgp.com/media/social.png"],
    });
  });
});
