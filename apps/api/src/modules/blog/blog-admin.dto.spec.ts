import { parseBlogEdit } from "./blog-admin.dto";

const request = {
  locale: "fr",
  revision: 0,
  action: "save-draft" as const,
  content: { title: "", content: "", seo: { robotsIndex: true, robotsFollow: true, keywords: [] } },
};
describe("localized Blog edit validation", () => {
  it("accepts an empty working translation", async () => {
    await expect(parseBlogEdit(request, false)).resolves.toMatchObject(request);
  });
  it.each(["slug", "categoryId", "tagIds", "media", "publishedAt"])(
    "rejects shared field %s",
    async (field) => {
      await expect(
        parseBlogEdit({ ...request, content: { ...request.content, [field]: "shared" } }, false),
      ).rejects.toMatchObject({ status: 400 });
    },
  );
  it("rejects invalid nested SEO and review state", async () => {
    await expect(
      parseBlogEdit(
        {
          ...request,
          content: {
            ...request.content,
            seo: { robotsIndex: "true" },
            translationStatus: "approved",
          },
        },
        false,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("requires the existing full default-locale contract", async () => {
    await expect(parseBlogEdit(request, true)).rejects.toMatchObject({ status: 400 });
  });
});
