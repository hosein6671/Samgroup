import { toCustomizedSolutionsContent } from "./customized-solutions.projection";

describe("custom request surrounding prose", () => {
  it("projects bounded page headings without exposing form semantics or raw CMS data", () => {
    const page = toCustomizedSolutionsContent(
      {
        hero: { title: "Custom supply" },
        scope: { heading: "دامنه سفارش", lead: "شرح نیاز", arbitrary: "hidden" },
        request: {
          heading: "مشخصات سفارش خود را بنویسید",
          action: "/untrusted",
          consent: "hidden",
        },
      },
      "fa",
    );
    expect(page?.scope).toEqual({ eyebrow: null, heading: "دامنه سفارش", lead: "شرح نیاز" });
    expect(page).not.toHaveProperty("request");
    const fallback = toCustomizedSolutionsContent({ hero: { title: "Custom supply" } }, "fa");
    expect(fallback).not.toHaveProperty("scope");
    expect(fallback).not.toHaveProperty("request");
  });
});
