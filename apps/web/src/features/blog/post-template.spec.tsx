import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/features/site/site-nav", () => ({ SiteNav: () => null }));
vi.mock("@/features/site/site-footer", () => ({ SiteFooter: () => null }));
import { PostTemplate } from "./post-template";

describe("article publication language markup", () => {
  it.each(["en", "fa", "ar", "hi", "fr"])(
    "renders actual %s publication language on title, body and TOC",
    (code) => {
      const html = renderToStaticMarkup(
        <PostTemplate
          locale={code}
          locales={[]}
          localeFallback={false}
          recentPosts={[]}
          post={{
            id: "article",
            slug: "article",
            title: "Published title",
            titleLocale: code,
            contentLocale: code,
            content: "## Published heading\n\nPublished body",
            publishedAt: "2026-01-01",
            updatedAt: "2026-02-01",
            category: { name: "News", slug: "news" },
            tags: [],
            featuredImage: null,
          }}
        />,
      );
      expect(html).toMatch(new RegExp(`<h1[^>]*lang="${code}"[^>]*dir="auto"`));
      expect(html).toMatch(new RegExp(`<div[^>]*lang="${code}"[^>]*dir="auto"`));
      expect(html).toMatch(new RegExp(`<a[^>]*href="#[^"]+"[^>]*lang="${code}"`));
    },
  );
  it("keeps title and body language distinct on partial translations", () => {
    const html = renderToStaticMarkup(
      <PostTemplate
        locale="fa"
        locales={[]}
        localeFallback
        recentPosts={[]}
        post={{
          id: "article",
          slug: "article",
          title: "عنوان",
          titleLocale: "fa",
          contentLocale: "en",
          content: "## English heading\n\nEnglish body",
          publishedAt: "2026-01-01",
          updatedAt: "2026-02-01",
          category: { name: "News", slug: "news" },
          tags: [],
          featuredImage: null,
        }}
      />,
    );
    expect(html).toMatch(/<h1[^>]*lang="fa"/);
    expect(html).toMatch(/<div[^>]*lang="en"[^>]*dir="auto"/);
    expect(html).toMatch(/<a[^>]*href="#[^"]+"[^>]*lang="en"/);
  });
});
