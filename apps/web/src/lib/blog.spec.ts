import { beforeEach, describe, expect, it, vi } from "vitest";
const { apiGet, localizeContent } = vi.hoisted(() => ({
  apiGet: vi.fn(),
  localizeContent: vi.fn(),
}));
vi.mock("./api-client", () => ({ apiGet }));
vi.mock("@/i18n/content-catalogs", () => ({ hasContentCatalog: () => true }));
vi.mock("@/i18n/localize-content", () => ({
  contentText: (_locale: string, text: string) => text,
  localizeContent,
}));
import { getBlogPostBySlug } from "./blog";
const post = {
  id: "article",
  title: "Published title",
  content: "Published text",
  slug: "article",
  publishedAt: "2026-01-01",
  updatedAt: "2026-02-01",
  category: { name: "News", slug: "news" },
  tags: [],
  featuredImage: null,
};
beforeEach(() => {
  apiGet.mockReset();
  localizeContent.mockReset().mockImplementation((_locale, record) => record);
});
describe("article publication wire compatibility", () => {
  it("preserves actual partial publication language without catalog substitution", async () => {
    const data = { ...post, titleLocale: "fa", contentLocale: "en" };
    apiGet.mockResolvedValue({ ok: true, data, meta: { localeFallback: true } });
    expect(await getBlogPostBySlug("article", "fa")).toEqual({
      ok: true,
      record: data,
      localeFallback: true,
    });
    expect(localizeContent).not.toHaveBeenCalled();
  });
  it("accepts older API detail without additive metadata", async () => {
    apiGet.mockResolvedValue({ ok: true, data: post, meta: { localeFallback: false } });
    expect(await getBlogPostBySlug("article", "en")).toMatchObject({ ok: true, record: post });
  });
  it.each([{ seo: { alternates: null } }, { titleLocale: " " }, { contentLocale: 3 }])(
    "reports malformed additive metadata as an API error: %j",
    async (extra) => {
      apiGet.mockResolvedValue({ ok: true, data: { ...post, ...extra }, meta: {} });
      expect(await getBlogPostBySlug("article", "fr")).toEqual({
        ok: false,
        reason: "api-error",
        status: 200,
      });
    },
  );
  it("keeps transport failures separate from a published article 404", async () => {
    apiGet
      .mockResolvedValueOnce({ ok: false, reason: "unreachable" })
      .mockResolvedValueOnce({ ok: false, reason: "http", status: 404 });
    expect(await getBlogPostBySlug("article", "fr")).toEqual({ ok: false, reason: "unreachable" });
    expect(await getBlogPostBySlug("article", "fr")).toEqual({ ok: false, reason: "not-found" });
  });
});
