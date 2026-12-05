import { describe, expect, it } from "vitest";
import { entityLocaleTargets } from "./entity-locale-targets";

describe("entity language destinations", () => {
  it("uses actual translated slugs and returns home when no target translation exists", () => {
    expect(
      entityLocaleTargets(
        [{ code: "fa" }, { code: "en" }, { code: "fr" }],
        "fa",
        "مقاله",
        "insights",
        [{ locale: "en", slug: "article" }],
      ),
    ).toEqual({
      fa: "/fa/insights/%D9%85%D9%82%D8%A7%D9%84%D9%87",
      en: "/en/insights/article",
      fr: "/fr",
    });
  });
  it("accepts a reviewed same-slug translation without inventing another locale", () => {
    expect(
      entityLocaleTargets([{ code: "en" }, { code: "hi" }], "en", "engine-oil", "products", [
        { locale: "hi", slug: "engine-oil" },
        { locale: "xx", slug: "ignored" },
      ]),
    ).toEqual({ en: "/en/products/engine-oil", hi: "/hi/products/engine-oil" });
  });
});
