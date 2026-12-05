import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../prisma/generated/client";
import type { PrismaService } from "../../prisma/prisma.service";
import { ContentTranslationService } from "../../common/content/content-translation.service";
import { AuditService } from "../audit/audit.service";
import { SeoService } from "../seo/seo.service";
import type { MediaService } from "../media/media.service";
import { ProductEditorLocalizationService } from "./product-editor-localization.service";
import type { ProductEditorialEdit } from "./product-editor.dto";
import { ProductsService } from "./products.service";

const url = process.env["PRODUCT_EDITOR_TEST_DATABASE_URL"];
if (url && !/^\/sam_platform_disposable_[a-z0-9_]+$/.test(new URL(url).pathname))
  throw new Error("Product localization tests require a disposable database.");

(url ? describe : describe.skip)("localized product publication with PostgreSQL", () => {
  let client: PrismaClient;
  let editor: {
    get(id: string, locale: { code: string }): Promise<Record<string, unknown>>;
    save(
      id: string,
      actorId: string,
      input: ProductEditorialEdit,
      locale: { code: string },
      email?: string,
    ): Promise<{ revision: string; slug: string }>;
  };
  let products: ProductsService;
  let productId: string;
  let actorId: string;
  const slug = `localization-${randomUUID()}`;
  const actorEmail = `${randomUUID()}@example.test`;
  const hi = { code: "hi", defaultCode: "en", isDefault: false };
  const content = {
    name: "Preserved product name",
    description: "हिन्दी विवरण",
    translationStatus: "human_reviewed" as const,
    applications: [{ title: "उपयोग", description: "प्रकाशित जानकारी" }],
    features: [],
    faq: [],
    seo: { robotsIndex: true, robotsFollow: true, keywords: [], metaTitle: "हिन्दी शीर्षक" },
  };
  beforeAll(async () => {
    client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
    const prisma = client as unknown as PrismaService;
    const translations = new ContentTranslationService(prisma);
    const seo = new SeoService(prisma, translations);
    const localized = new ProductEditorLocalizationService(
      prisma,
      seo,
      new AuditService(prisma, { observe: () => undefined } as never),
      translations,
    );
    editor = {
      get: (id, locale): Promise<Record<string, unknown>> => localized.get(id, locale.code),
      save: (id, actorId, input, locale, email): Promise<{ revision: string; slug: string }> =>
        localized.save(
          id,
          locale.code,
          actorId,
          {
            ...input,
            translationStatus: input.content.translationStatus,
          },
          email,
        ),
    };
    products = new ProductsService(prisma, translations, seo, {
      findImagesForOwner: async () => [],
    } as unknown as MediaService);
    await client.locale.update({ where: { code: "hi" }, data: { isActive: true } });
    actorId = (
      await client.user.create({
        data: {
          email: actorEmail,
          passwordHash: "not-an-authentication-fixture",
          role: "ADMIN",
        },
      })
    ).id;
    const category = await client.category.create({
      data: { name: "Test category", slug: `family-${randomUUID()}` },
    });
    productId = (
      await client.product.create({
        data: {
          name: content.name,
          description: "Existing English description",
          slug,
          categoryId: category.id,
        },
      })
    ).id;
  });
  afterAll(async () => {
    await client.$disconnect();
  });

  it("keeps translated drafts private and publishes content, SEO and audit atomically", async () => {
    await editor.save(productId, actorId, { revision: 0, action: "save-draft", content }, hi);
    expect((await editor.get(productId, hi)).fields).toMatchObject({
      description: content.description,
    });
    expect((await products.findBySlug(slug, hi)).product).not.toHaveProperty("editorial");
    expect(await client.contentTranslation.count({ where: { entityId: productId } })).toBe(0);
    await editor.save(productId, actorId, { revision: 1, action: "publish", content }, hi);
    const published = (await products.findBySlug(slug, hi)).product;
    expect(published).toMatchObject({
      name: content.name,
      slug,
      description: content.description,
      editorialLocale: "hi",
      editorialDirection: "ltr",
      editorial: { applications: content.applications },
    });
    expect(await products.findEditorialSitemapCandidates("en")).toEqual(
      expect.arrayContaining([{ id: productId, slug, locales: ["en", "hi"] }]),
    );
    expect(published.seo).toMatchObject({
      metaTitle: content.seo.metaTitle,
      alternates: expect.arrayContaining([{ locale: "hi", slug }]),
    });
    expect((await client.product.findUniqueOrThrow({ where: { id: productId } })).description).toBe(
      "Existing English description",
    );
    expect(
      await client.adminAuditEvent.findFirst({
        where: { subjectId: productId, event: "product.localization_published" },
      }),
    ).toMatchObject({ metadata: { locale: "hi" } });
  });

  it("preserves publication during edits, rejects stale revisions and prevents renaming", async () => {
    const draft = {
      ...content,
      description: "Private replacement",
      translationStatus: "machine_draft" as const,
    };
    await editor.save(
      productId,
      actorId,
      { revision: 2, action: "save-draft", content: draft },
      hi,
    );
    const result = (await products.findBySlug(slug, hi)).product;
    expect(result.description).toBe(content.description);
    expect(result.seo.alternates).toContainEqual({ locale: "hi", slug });
    await expect(
      editor.save(productId, actorId, { revision: 2, action: "publish", content: draft }, hi),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      editor.save(
        productId,
        actorId,
        { revision: 3, action: "publish", content: { ...draft, name: "Changed" } },
        hi,
      ),
    ).resolves.toMatchObject({ revision: "4" });
    expect((await client.product.findUniqueOrThrow({ where: { id: productId } })).name).toBe(
      content.name,
    );
    expect(
      (
        await client.productEditorialLocalization.findUniqueOrThrow({
          where: { productId_locale: { productId, locale: "hi" } },
        })
      ).revision,
    ).toBe(4);
  });

  it("does not advertise machine drafts, and enforces the default-locale storage boundary", async () => {
    await editor.save(
      productId,
      actorId,
      {
        revision: 4,
        action: "publish",
        content: { ...content, translationStatus: "machine_draft" },
      },
      hi,
    );
    expect((await products.findBySlug(slug, hi)).product.seo.alternates).not.toContainEqual({
      locale: "hi",
      slug,
    });
    const candidates = await products.findEditorialSitemapCandidates("en");
    expect(candidates.find((row) => row.id === productId)?.locales).toEqual(["en"]);
    await expect(
      client.productEditorialLocalization.create({
        data: { productId, locale: "en", content: {} },
      }),
    ).rejects.toThrow();
    expect(await client.productEditorialDraft.count({ where: { productId } })).toBe(0);
  });
  it("allows only one concurrent publication for a revision and preserves the reviewer identity", async () => {
    const edits = await Promise.allSettled([
      editor.save(productId, actorId, { revision: 5, action: "publish", content }, hi, actorEmail),
      editor.save(productId, actorId, { revision: 5, action: "publish", content }, hi, actorEmail),
    ]);
    expect(edits.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(edits.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(
      await client.statusHistory.count({
        where: {
          changedById: actorId,
          changedByEmailSnapshot: actorEmail,
          toStatus: "human_reviewed",
        },
      }),
    ).toBe(1);
  });
});
