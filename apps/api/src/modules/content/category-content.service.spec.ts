import { CategoryContentService } from "./category-content.controller";
import type { PayloadClient } from "./payload.client";

describe("published category narrative", () => {
  const find = jest.fn();
  const service = new CategoryContentService({ find } as unknown as PayloadClient);
  beforeEach(() => find.mockReset());
  it("projects published narrative only and never internal fields", async () => {
    find.mockResolvedValue({
      docs: [
        {
          categoryKey: "base-oils",
          _status: "published",
          heroTitle: "Published",
          id: 4,
          secret: "hidden",
        },
      ],
    });
    expect(await service.read("base-oils", "en")).toEqual({
      available: true,
      fields: { heroTitle: "Published" },
    });
    expect(find.mock.calls[0][1]["where[_status][equals]"]).toBe("published");
    expect(find.mock.calls[0][1]).not.toHaveProperty("draft");
  });
  it("does not serve drafts even when upstream returns one", async () => {
    find.mockResolvedValue({
      docs: [{ categoryKey: "base-oils", _status: "draft", heroTitle: "Private" }],
    });
    expect(await service.read("base-oils", "en")).toEqual({ available: false, fields: {} });
  });
  it("rejects unknown keys and reads another locale without fallback", async () => {
    await expect(service.read("unknown", "en")).rejects.toThrow();
    expect(find).not.toHaveBeenCalled();
    find.mockResolvedValue({ docs: [] });
    expect(await service.read("base-oils", "fa")).toEqual({ available: false, fields: {} });
    expect(find).toHaveBeenCalledWith(
      "product-category-content",
      expect.objectContaining({ locale: "fa", "fallback-locale": "none" }),
    );
  });
  it("requires published localized narrative for shared slug discovery", async () => {
    const doc = {
      categoryKey: "base-oils",
      _status: "published",
      heroTitle: "title",
      overviewText: "body",
    };
    find
      .mockResolvedValueOnce({ docs: [doc] })
      .mockResolvedValueOnce({ docs: [{ ...doc, heroSupportingText: "text" }] });
    expect((await service.sitemapPolicies("fa")).get("base-oils")?.translated).toBe(false);
    expect((await service.sitemapPolicies("fa")).get("base-oils")?.translated).toBe(true);
    expect(find).toHaveBeenCalledWith(
      "product-category-content",
      expect.objectContaining({ locale: "fa", "fallback-locale": "none" }),
    );
  });
  it("does not turn upstream failure into empty content", async () => {
    find.mockRejectedValue(new Error("unavailable"));
    await expect(service.read("base-oils", "en")).rejects.toThrow("unavailable");
  });
});

describe("published category actions", () => {
  it("projects action text but never editor-provided destinations", async () => {
    const find = jest.fn().mockResolvedValue({
      docs: [
        {
          categoryKey: "base-oils",
          _status: "published",
          closingHeading: "متن پایانی",
          closingActionLabel: "درخواست اختصاصی",
          closingHref: "https://untrusted.invalid",
        },
      ],
    });
    const service = new CategoryContentService({ find } as unknown as PayloadClient);
    expect(await service.read("base-oils", "fa")).toEqual({
      available: true,
      fields: {
        closingHeading: "متن پایانی",
        closingActionLabel: "درخواست اختصاصی",
      },
    });
  });
});
