import { expect, it } from "vitest";
import { UI_CATALOGS } from "./catalogs";
import { CONTENT_CATALOGS } from "./content-catalogs";
import { translator } from "./translate";
import { contentText, localizeContent } from "./localize-content";

it("accepts revised English without changing source identifiers or machine keys", () => {
  const ui = UI_CATALOGS.en as Record<string, string>;
  const content = CONTENT_CATALOGS.en as Record<string, string>;
  const uiKey = "English override test {count}";
  const contentKey = "English content override test";
  try {
    ui[uiKey] = "Revised English {count}";
    content[contentKey] = "Revised English content";
    expect(translator("en")(uiKey, { count: 2 })).toBe("Revised English 2");
    expect(contentText("en", contentKey)).toBe("Revised English content");
    expect(localizeContent("en", { title: contentKey, slug: contentKey })).toEqual({
      title: "Revised English content",
      slug: contentKey,
    });
    expect(translator("en")("Unchanged source")).toBe("Unchanged source");
  } finally {
    delete ui[uiKey];
    delete content[contentKey];
  }
});
