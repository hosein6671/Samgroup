import { BlogAdminController } from "./blog-admin.controller";
import { BlogAdminService } from "./blog-admin.service";
import { LocaleResolutionService } from "../../common/locale/locale-resolution.service";
import { LocalesService } from "../localization/locales.service";

describe("Blog Admin locale boundary", () => {
  it.each(["hi", "unknown"])("rejects unavailable %s before reading or editing", async (code) => {
    const get = jest.fn();
    const save = jest.fn();
    const resolver = new LocaleResolutionService({
      findActive: async () => [{ code: "en", isDefault: true }],
    } as unknown as LocalesService);
    const controller = new BlogAdminController(
      { get, save } as unknown as BlogAdminService,
      resolver,
    );
    await expect(controller.get("article", { locale: code })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      controller.save("article", { id: "actor" } as never, {
        locale: code,
        revision: 0,
        action: "publish",
        content: {},
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(get).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
});
