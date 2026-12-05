import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FORM_HEADINGS, type FormHeading } from "@/features/contact/contact-data";
import { localizeContent } from "@/i18n/localize-content";
import { getRequestAQuoteContent } from "@/lib/content";

import RequestAQuotePage from "./page";

vi.mock("@/lib/content", () => ({ getRequestAQuoteContent: vi.fn() }));
vi.mock("@/lib/locales", () => ({ getActiveLocales: vi.fn().mockResolvedValue([]) }));
vi.mock("@/features/legal/privacy-policy", () => ({
  getPrivacyPolicyHref: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/features/contact/resolve-product-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/contact/resolve-product-context")>()),
  resolveProductContext: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/features/contact/contact-template", () => ({
  ContactTemplate: ({ copy }: { copy: FormHeading }) => (
    <section>
      <p>{copy.eyebrow}</p>
      <h1>{copy.heading}</h1>
      <p>{copy.lead}</p>
    </section>
  ),
}));

const readQuote = vi.mocked(getRequestAQuoteContent);
type QuoteResult = Awaited<ReturnType<typeof getRequestAQuoteContent>>;

const publishedCopy = {
  eyebrow: "Published quote eyebrow",
  heading: "Published quote heading",
  lead: "Published quote lead",
};

async function renderPersianQuote(): Promise<string> {
  return renderToStaticMarkup(
    await RequestAQuotePage({
      params: Promise.resolve({ locale: "fa" }),
      searchParams: Promise.resolve({}),
    }),
  );
}

describe("Request a Quote page copy", () => {
  beforeEach(() => readQuote.mockReset());

  it("renders the published copy when available in the requested language", async () => {
    readQuote.mockResolvedValue({ ok: true, content: publishedCopy, localeFallback: false });

    const html = await renderPersianQuote();

    expect(readQuote).toHaveBeenCalledWith("fa");
    expect(html).toContain(`<h1>${publishedCopy.heading}</h1>`);
    expect(html).toContain(publishedCopy.eyebrow);
    expect(html).toContain(publishedCopy.lead);
  });

  it.each<[string, QuoteResult]>([
    ["unpublished content", { ok: false, reason: "not-configured" }],
    ["an API error", { ok: false, reason: "api-error", status: 503 }],
    ["a default-language response", { ok: true, content: publishedCopy, localeFallback: true }],
  ])("renders the Persian default copy for %s", async (_case, result) => {
    readQuote.mockResolvedValue(result);
    const expected = localizeContent("fa", FORM_HEADINGS.quote);

    const html = await renderPersianQuote();

    expect(expected.heading).not.toBe(FORM_HEADINGS.quote.heading);
    expect(html).toContain(`<h1>${expected.heading}</h1>`);
    expect(html).toContain(expected.eyebrow);
    expect(html).toContain(expected.lead);
    expect(html).not.toContain(publishedCopy.heading);
  });
});
