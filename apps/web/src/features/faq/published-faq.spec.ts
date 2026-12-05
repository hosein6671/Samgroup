import { beforeEach, describe, expect, it, vi } from "vitest";
const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ apiGet: api }));
import { publishedFaqTranslation } from "./published-faq";

describe("FAQ translation publication evidence", () => {
  beforeEach(() => vi.resetAllMocks());
  it("rejects fallback answers even when the API returned a full list", async () => {
    api.mockResolvedValue({
      ok: true,
      data: [{ entryKey: "one", question: "Question", answer: "Answer" }],
      meta: { total: 1, localeFallback: true },
    });
    expect(await publishedFaqTranslation("fa")).toBeNull();
  });
  it("does not replace a missing translation with default-language answers", async () => {
    api.mockResolvedValue({ ok: true, data: [], meta: { total: 0 } });
    expect(await publishedFaqTranslation("fr")).toEqual([]);
    expect(api).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0]?.[1]).toMatchObject({ locale: "fr" });
  });
  it("does not advertise a truncated or malformed published answer set", async () => {
    api.mockResolvedValue({ ok: true, data: [], meta: { total: 101 } });
    expect(await publishedFaqTranslation("fa")).toBeNull();
  });
  it("retains complete published answers in their own language", async () => {
    api.mockResolvedValue({
      ok: true,
      data: [{ entryKey: "one", question: "پرسش", answer: "پاسخ" }],
      meta: { total: 1 },
    });
    expect(await publishedFaqTranslation("fa")).toEqual([
      { id: "one", question: "پرسش", answer: "پاسخ" },
    ]);
  });
});
