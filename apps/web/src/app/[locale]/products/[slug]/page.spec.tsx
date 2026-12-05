import type { Metadata } from "next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { resolveProduct, category, editorial, locales } = vi.hoisted(() => ({
  resolveProduct: vi.fn(),
  category: vi.fn(),
  editorial: vi.fn(),
  locales: vi.fn(),
}));
vi.mock("@/features/products/detail/resolve-product-page", () => ({ resolveProduct }));
vi.mock("@/features/products/localized-data", async (original) => ({
  ...(await original<typeof import("@/features/products/localized-data")>()),
  categoryContentFor: category,
}));
vi.mock("@/features/products/detail/product-detail-content", () => ({
  getProductDetailEditorial: editorial,
}));
vi.mock("@/lib/locales", () => ({ getActiveLocales: locales }));
import { generateMetadata } from "./page";

describe("Product Detail search metadata", () => {
  const original = process.env.SITE_SEO_INDEXING;
  const baseProduct = {
    slug: "example-product",
    name: "Example product",
    description: "Product description",
    category: { slug: "base-oils", name: "Base oils" },
    seo: {
      canonicalUrl: null,
      metaTitle: null,
      metaDescription: null,
      socialImage: null,
      twitterImage: null,
      robotsIndex: true,
      robotsFollow: true,
      alternates: [
        { locale: "en", slug: "example-product" },
        { locale: "fa", slug: "example-product" },
      ],
    },
  };
  const product = (): typeof baseProduct => structuredClone(baseProduct);
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.SITE_SEO_INDEXING;
    category.mockReturnValue(undefined);
    resolveProduct.mockResolvedValue({ ok: true, record: product() });
    editorial.mockReturnValue({ image: { src: "/existing-photo.webp", alt: "Existing photo" } });
    locales.mockResolvedValue([{ code: "en", isDefault: true }, { code: "fa" }, { code: "fr" }]);
  });
  afterEach(() => {
    if (original === undefined) delete process.env.SITE_SEO_INDEXING;
    else process.env.SITE_SEO_INDEXING = original;
  });
  const metadata = (locale = "en"): Promise<Metadata> =>
    generateMetadata({ params: Promise.resolve({ locale, slug: "example-product" }) });
  it("keeps the global indexing gate above the Product preference and retains the photo", async () => {
    const result = await metadata();
    expect(result.robots).toEqual({ index: false, follow: false });
    expect(result.openGraph).toMatchObject({ images: [{ url: "/existing-photo.webp" }] });
  });
  it("honours Product noindex after indexing is enabled", async () => {
    process.env.SITE_SEO_INDEXING = "true";
    const record = product();
    record.seo.robotsIndex = false;
    resolveProduct.mockResolvedValue({ ok: true, record });
    expect((await metadata()).robots).toEqual({ index: false, follow: true });
  });
  it("uses absolute self, reciprocal and default-language alternate URLs", async () => {
    expect((await metadata("fa")).alternates).toEqual({
      canonical: "https://samgp.com/fa/products/example-product",
      languages: {
        en: "https://samgp.com/en/products/example-product",
        fa: "https://samgp.com/fa/products/example-product",
        "x-default": "https://samgp.com/en/products/example-product",
      },
    });
    expect((await metadata("fr")).alternates).not.toHaveProperty("languages");
  });
});
