const { exactFaq } = vi.hoisted(() => ({ exactFaq: vi.fn() }));
vi.mock("@/features/faq/published-faq", () => ({ publishedFaqTranslation: exactFaq }));
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ api: vi.fn(), locales: vi.fn(), ui: vi.fn(), content: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ apiGet: mocks.api }));
vi.mock("@/lib/locales", () => ({ getActiveLocales: mocks.locales }));
vi.mock("@/i18n/catalogs", () => ({ uiCatalog: mocks.ui }));
vi.mock("@/i18n/content-catalogs", () => ({ contentCatalog: mocks.content }));
import { publishedPageTranslations, translatedGlobalAlternates } from "./page-translations";

describe("published structural translation evidence", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    exactFaq.mockResolvedValue([]);
    mocks.locales.mockResolvedValue([
      { code: "en", isDefault: true },
      { code: "fa" },
      { code: "fr" },
    ]);
    mocks.ui.mockImplementation((code) => (code === "fa" ? { Label: "برچسب" } : {}));
    mocks.content.mockImplementation((code) => (code === "fa" ? { Heading: "عنوان" } : {}));
    mocks.api.mockResolvedValue({ ok: true, data: { available: true, content: {} }, meta: {} });
  });
  it("does not treat active locales or an empty catalog as translation readiness", async () => {
    expect((await publishedPageTranslations("home")).codes).toEqual(["en", "fa"]);
    expect(mocks.api).not.toHaveBeenCalledWith(expect.anything(), { locale: "fr" });
  });
  it("excludes fallback, noindex and other-canonical content", async () => {
    for (const response of [
      { data: { available: false, content: null }, meta: {} },
      { data: { available: true, content: {} }, meta: { localeFallback: true } },
      { data: { available: true, content: { seo: { robotsIndex: false } } }, meta: {} },
      {
        data: { available: true, content: { seo: { canonicalUrl: "https://samgp.com/en/other" } } },
        meta: {},
      },
    ]) {
      mocks.api.mockResolvedValue({ ok: true, ...response });
      expect((await publishedPageTranslations("home")).codes).toEqual([]);
    }
  });
  it("emits only real equivalents and retains x-default for the actual default", async () => {
    expect(await translatedGlobalAlternates("home", "fa", "/fa")).toMatchObject({
      canonical: "https://samgp.com/fa",
      languages: {
        en: "https://samgp.com/en",
        fa: "https://samgp.com/fa",
        "x-default": "https://samgp.com/en",
      },
    });
    expect(await translatedGlobalAlternates("home", "fr", "/fr")).not.toHaveProperty("languages");
  });
  it("fails closed when the publication source cannot be read", async () => {
    mocks.api.mockRejectedValue(new Error("unavailable"));
    expect((await publishedPageTranslations("home")).codes).toEqual([]);
  });

  it("uses exact published FAQ answers to produce a reciprocal alternate set", async () => {
    exactFaq.mockImplementation(async (code: string) => (code === "fa" ? [{ id: "one" }] : []));
    expect((await publishedPageTranslations("faq-page")).codes).toEqual(["fa"]);
    expect(await translatedGlobalAlternates("faq-page", "fa", "/fa/faq")).not.toHaveProperty(
      "languages",
    );
  });
  it("reads the full contact page when an old consumer requests contact channels", async () => {
    await publishedPageTranslations("contact-us");
    expect(mocks.api).toHaveBeenCalledWith("/content/globals/contact-page", { locale: "fa" });
    expect(mocks.api).not.toHaveBeenCalledWith("/content/globals/contact-us", expect.anything());
  });
});
