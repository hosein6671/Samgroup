import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactPathways } from "./sections/pathways";
import { FinderHero } from "../products/finder/sections/hero";

describe("published page prose", () => {
  it("renders contact copy as escaped text and preserves code-owned request types", () => {
    const html = renderToStaticMarkup(
      <ContactPathways
        locale="fa"
        editorial={{
          pathways: { heading: "مسیر درخواست خود را انتخاب کنید" },
          lists: {
            pathways: [{ source: "0", title: "<script>alert(1)</script>", detail: "اطلاعات فنی" }],
          },
        }}
      />,
    );
    expect(html).toContain("مسیر درخواست خود را انتخاب کنید");
    expect(html).not.toContain("<script>");
    expect(html).toContain("type=product_inquiry");
    expect(html).toContain("#inquiry-form");
  });
  it("renders edited finder copy while retaining search controls and breadcrumb routes", () => {
    const html = renderToStaticMarkup(
      <FinderHero
        locale="fa"
        editorial={{
          hero: { heading: "جست‌وجوی محصول", lead: "نام یا گرید موردنظر را بنویسید" },
        }}
      >
        <input aria-label="Search test" />
      </FinderHero>,
    );
    expect(html).toContain("جست‌وجوی محصول");
    expect(html).toContain("نام یا گرید موردنظر را بنویسید");
    expect(html).toContain('href="/fa/products"');
    expect(html).toContain('aria-label="Search test"');
  });
});
