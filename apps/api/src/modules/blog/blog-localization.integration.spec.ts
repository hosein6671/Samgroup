import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../prisma/generated/client";
import type { PrismaService } from "../../prisma/prisma.service";
import type { ResolvedLocale } from "../../common/locale/resolved-locale";
import { ContentTranslationService } from "../../common/content/content-translation.service";
import { AuditService } from "../audit/audit.service";
import { SeoService } from "../seo/seo.service";
import { BlogAdminService } from "./blog-admin.service";
import { BlogPostsService } from "./blog-posts.service";
import { BlogTranslationsService } from "./blog-translations.service";
import type { BlogLocalizedEdit, BlogLocalizedContent } from "./blog-admin.dto";

const url = process.env["BLOG_LOCALIZATION_TEST_DATABASE_URL"];
if (url && !/^\/sam_platform_disposable_[a-z0-9_]+$/.test(new URL(url).pathname))
  throw new Error("Blog localization tests require a disposable database.");

(url ? describe : describe.skip)("Blog localization with PostgreSQL", () => {
  let db: PrismaClient;
  let editor: BlogAdminService;
  let posts: BlogPostsService;
  let seo: SeoService;
  let actorId: string;
  let categoryId: string;
  let id: string;
  let slug: string;
  const locale = (code: string): ResolvedLocale => ({
    code,
    defaultCode: "en",
    isDefault: code === "en",
  });
  const content = {
    title: "Titre français",
    content: "Contenu publié",
    translationStatus: "human_reviewed" as const,
    seo: {
      metaTitle: "Métadonnées françaises",
      robotsIndex: true,
      robotsFollow: true,
      keywords: [],
    },
  };
  const save = (
    revision: number,
    action: BlogLocalizedEdit["action"],
    fields: BlogLocalizedContent = content,
    code = "fr",
    postId = id,
  ): Promise<{ revision: string; slug: string }> =>
    editor.save(
      postId,
      actorId,
      { locale: code, revision, action, content: fields },
      locale(code),
      "editor@example.test",
    );
  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
    const prisma = db as unknown as PrismaService;
    const translations = new ContentTranslationService(prisma);
    seo = new SeoService(prisma, translations);
    const localized = new BlogTranslationsService(prisma);
    editor = new BlogAdminService(
      prisma,
      seo,
      new AuditService(prisma, { observe: () => undefined } as never),
      {} as never,
      localized,
    );
    posts = new BlogPostsService(prisma, translations, seo, localized);
    await db.locale.updateMany({
      where: { code: { in: ["fr", "hi", "ar", "fa"] } },
      data: { isActive: true },
    });
    actorId = (
      await db.user.create({
        data: {
          email: `${randomUUID()}@example.test`,
          passwordHash: "not-an-authentication-fixture",
          role: "ADMIN",
        },
      })
    ).id;
    categoryId = (
      await db.blogCategory.create({ data: { name: "Test category", slug: randomUUID() } })
    ).id;
  });
  beforeEach(async () => {
    slug = `article-${randomUUID()}`;
    id = (
      await db.blogPost.create({
        data: {
          title: "Original English",
          content: "Original body",
          slug,
          categoryId,
          publishedAt: new Date("2026-01-01"),
        },
      })
    ).id;
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  it.each(["fa", "ar", "hi", "fr"])(
    "publishes and reads %s without changing the reference locale",
    async (code) => {
      await save(0, "publish", content, code);
      expect((await posts.findBySlug(slug, locale(code))).post).toMatchObject({
        title: content.title,
        titleLocale: code,
        contentLocale: code,
      });
      expect((await posts.findBySlug(slug, locale("en"))).post).toMatchObject({
        title: "Original English",
        titleLocale: "en",
        contentLocale: "en",
      });
    },
  );

  it("keeps drafts private, then publishes text, SEO, status history and audit atomically", async () => {
    const original = await db.blogPost.findUniqueOrThrow({ where: { id } });
    await save(0, "save-draft");
    expect((await editor.get(id, locale("fr"))).fields).toMatchObject(content);
    expect((await posts.findBySlug(slug, locale("fr"))).post).toMatchObject({
      title: original.title,
      titleLocale: "en",
      contentLocale: "en",
    });
    expect(await db.contentTranslation.count({ where: { entityId: id } })).toBe(0);
    await save(1, "publish");
    const served = await posts.findBySlug(slug, locale("fr"));
    expect(served).toMatchObject({
      localeFallback: false,
      post: {
        title: content.title,
        content: content.content,
        titleLocale: "fr",
        contentLocale: "fr",
        publishedAt: original.publishedAt!.toISOString(),
        seo: {
          metaTitle: content.seo.metaTitle,
          alternates: expect.arrayContaining([{ locale: "fr", slug }]),
        },
      },
    });
    expect(await db.blogPost.findUniqueOrThrow({ where: { id } })).toEqual(original);
    expect(await db.blogEditorialDraft.findUnique({ where: { blogPostId: id } })).toBeNull();
    expect(
      await db.adminAuditEvent.findFirst({ where: { subjectId: id, event: "blog.published" } }),
    ).toMatchObject({ metadata: { locale: "fr" } });
    expect(
      await db.statusHistory.count({
        where: {
          changedById: actorId,
          entityId: {
            in: (await db.contentTranslation.findMany({ where: { entityId: id } })).map(
              (row) => row.id,
            ),
          },
        },
      }),
    ).toBe(2);
    const snapshot = await db.blogEditorialLocalization.findUniqueOrThrow({
      where: { blogPostId_locale: { blogPostId: id, locale: "fr" } },
    });
    expect(served.post.updatedAt).toBe(snapshot.publishedUpdatedAt!.toISOString());
    expect(await posts.findSitemapCandidates("en")).toEqual(
      expect.arrayContaining([{ id, locale: "fr", slug, lastModified: served.post.updatedAt }]),
    );
  });

  it("a later draft cannot alter published text, SEO, review status or publication time", async () => {
    await save(0, "publish");
    const before = await posts.findBySlug(slug, locale("fr"));
    const publication = await db.blogEditorialLocalization.findUniqueOrThrow({
      where: { blogPostId_locale: { blogPostId: id, locale: "fr" } },
    });
    await save(1, "save-draft", {
      ...content,
      title: "Private title",
      translationStatus: "machine_draft",
      seo: { ...content.seo, robotsIndex: false },
    });
    expect(await posts.findBySlug(slug, locale("fr"))).toEqual(before);
    expect(
      await db.blogEditorialLocalization.findUniqueOrThrow({
        where: { blogPostId_locale: { blogPostId: id, locale: "fr" } },
      }),
    ).toMatchObject({
      revision: 2,
      translationStatus: publication.translationStatus,
      publishedAt: publication.publishedAt,
      publishedUpdatedAt: publication.publishedUpdatedAt,
    });
    await expect(save(1, "publish")).rejects.toMatchObject({ status: 409 });
  });

  it("allows only one competing revision and keeps languages independent", async () => {
    const results = await Promise.allSettled([save(0, "publish"), save(0, "publish")]);
    expect(results.filter((row) => row.status === "fulfilled")).toHaveLength(1);
    expect(results.find((row) => row.status === "rejected")).toMatchObject({
      reason: { status: 409 },
    });
    await save(0, "publish", { ...content, title: "हिन्दी" }, "hi");
    expect((await editor.get(id, locale("fr"))).revision).toBe("1");
    expect((await posts.findBySlug(slug, locale("hi"))).post.title).toBe("हिन्दी");
  });

  it("rolls back translation, revision, status and audit when SEO publication fails", async () => {
    const spy = jest
      .spyOn(seo, "publishBlogEditorial")
      .mockRejectedValueOnce(new Error("Injected SEO failure"));
    await expect(save(0, "publish")).rejects.toThrow("Injected SEO failure");
    spy.mockRestore();
    expect(await db.contentTranslation.count({ where: { entityId: id } })).toBe(0);
    expect(await db.blogEditorialLocalization.count({ where: { blogPostId: id } })).toBe(0);
    expect(await db.adminAuditEvent.count({ where: { subjectId: id } })).toBe(0);
  });

  it.each([null, new Date("2099-01-01")])(
    "cannot publish or serve translations of a draft/scheduled base: %s",
    async (publishedAt) => {
      await db.blogPost.update({ where: { id }, data: { publishedAt } });
      await save(0, "save-draft");
      await expect(save(1, "publish")).rejects.toMatchObject({ status: 400 });
      await expect(posts.findBySlug(slug, locale("fr"))).rejects.toMatchObject({ status: 404 });
      expect((await posts.findSitemapCandidates("en")).some((row) => row.id === id)).toBe(false);
    },
  );

  it("permits blank drafts but rejects blank publication and shared field mutation", async () => {
    await save(0, "save-draft", { ...content, title: "", content: " " });
    await expect(save(1, "publish", { ...content, content: " " })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      save(1, "publish", { ...content, slug: "rename" } as typeof content),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("annotates partial legacy fallback and accepts full reviewed legacy evidence without a draft", async () => {
    await db.contentTranslation.create({
      data: {
        entityType: "BlogPost",
        entityId: id,
        locale: "fa",
        field: "title",
        value: "عنوان",
        translationStatus: "HUMAN_REVIEWED",
      },
    });
    const partial = await posts.findBySlug(slug, locale("fa"));
    expect(partial).toMatchObject({
      localeFallback: true,
      post: { titleLocale: "fa", contentLocale: "en" },
    });
    expect(partial.post.seo!.alternates).not.toContainEqual({ locale: "fa", slug });
    await db.contentTranslation.create({
      data: {
        entityType: "BlogPost",
        entityId: id,
        locale: "fa",
        field: "content",
        value: "متن",
        translationStatus: "HUMAN_REVIEWED",
      },
    });
    expect((await posts.findBySlug(slug, locale("fa"))).post.seo!.alternates).toContainEqual({
      locale: "fa",
      slug,
    });
  });

  it("omits shadowed destinations from alternates and sitemap and warns staff", async () => {
    await save(0, "publish");
    const other = await db.blogPost.create({
      data: {
        title: "Other",
        content: "Other",
        slug: randomUUID(),
        categoryId,
        publishedAt: new Date("2026-01-01"),
      },
    });
    await db.contentTranslation.create({
      data: {
        entityType: "BlogPost",
        entityId: other.id,
        locale: "fr",
        field: "slug",
        value: slug,
        translationStatus: "HUMAN_REVIEWED",
      },
    });
    expect((await posts.findBySlug(slug, locale("en"))).post.seo!.alternates).not.toContainEqual({
      locale: "fr",
      slug,
    });
    expect(
      (await posts.findSitemapCandidates("en")).some((row) => row.id === id && row.locale === "fr"),
    ).toBe(false);
    expect((await editor.get(id, locale("fr"))).translationWarnings).toHaveLength(1);
    expect((await posts.findBySlug(slug, locale("fr"))).post.id).toBe(other.id);
    // The existing partial unique index also rejects duplicate translated slug claims.
    await expect(
      db.contentTranslation.create({
        data: {
          entityType: "BlogPost",
          entityId: id,
          locale: "fr",
          field: "slug",
          value: slug,
          translationStatus: "HUMAN_REVIEWED",
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    expect((await posts.findBySlug(slug, locale("en"))).post.seo!.alternates).not.toContainEqual({
      locale: "fr",
      slug,
    });
  });

  it("excludes noindex and custom-canonical locales from hreflang", async () => {
    await save(0, "publish", { ...content, seo: { ...content.seo, robotsIndex: false } });
    expect((await posts.findBySlug(slug, locale("en"))).post.seo!.alternates).not.toContainEqual({
      locale: "fr",
      slug,
    });
    await save(1, "publish", {
      ...content,
      seo: { ...content.seo, canonicalUrl: "https://samgp.com/en/insights/elsewhere" },
    });
    expect((await posts.findBySlug(slug, locale("en"))).post.seo!.alternates).not.toContainEqual({
      locale: "fr",
      slug,
    });
  });

  it("database rejects default-locale drafts and inconsistent publication timestamps", async () => {
    await expect(
      db.blogEditorialLocalization.create({ data: { blogPostId: id, locale: "en", content: {} } }),
    ).rejects.toThrow();
    await expect(
      db.blogEditorialLocalization.create({
        data: { blogPostId: id, locale: "fr", content: {}, publishedAt: new Date() },
      }),
    ).rejects.toThrow();
  });
});
