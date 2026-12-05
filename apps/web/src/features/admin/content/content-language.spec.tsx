import { describe, expect, it } from "vitest";
import type { LocaleResponse } from "@sam-group/types";
import { renderHtml, hrefsIn } from "@test/rendered-links";
import { ContentLanguages, contentLanguage, contentLanguageHref } from "./content-language";

const locales = [
  { code: "en", name: "English", nativeName: "English", isDefault: true, direction: "ltr" },
  { code: "fa", name: "Persian", nativeName: "فارسی", isDefault: false, direction: "rtl" },
  { code: "fr", name: "French", nativeName: "Français", isDefault: false, direction: "ltr" },
] as LocaleResponse[];

describe("content management language navigation", () => {
  it("keeps the active language through page, question and pagination links", () => {
    expect(contentLanguage(locales, "fa")).toBe("fa");
    expect(contentLanguage(locales, "fr")).toBe("fr");
    expect(contentLanguage(locales, "unknown")).toBe("en");
    expect(contentLanguage(locales, ["fa", "fr"])).toBe("en");
    expect(contentLanguageHref("/admin/faqs?page=2", "fa")).toBe("/admin/faqs?page=2&locale=fa");
    const html = renderHtml(
      <ContentLanguages locales={locales} locale="fa" path="/admin/content" />,
    );
    expect(hrefsIn(html)).toEqual([
      "/admin/content?locale=en",
      "/admin/content?locale=fa",
      "/admin/content?locale=fr",
    ]);
    expect(html).toContain('href="/admin/content?locale=fa" aria-current="page"');
  });
});
