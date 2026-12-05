import { test } from "node:test";
import assert from "node:assert/strict";
import type { PayloadRequest } from "payload";
import { faqList } from "./editor/faq-list";

test("FAQ management reads each language without substituting English", async () => {
  const previous = process.env.PAYLOAD_EDITOR_SECRET;
  const secret = "faq-list-locales-test-secret-00000000";
  process.env.PAYLOAD_EDITOR_SECRET = secret;
  try {
    for (const locale of ["en", "fa", "ar", "hi", "fr"]) {
      const calls: Record<string, unknown>[] = [];
      const response = await faqList.handler({
        headers: new Headers({ "x-editor-secret": secret }),
        user: { roles: ["service"] },
        query: { locale, page: "2" },
        payload: {
          find: async (args: Record<string, unknown>) => {
            calls.push(args);
            return {
              docs: [
                {
                  entryKey: "one",
                  question: locale === "fa" ? "پرسش فارسی" : null,
                  _status: "draft",
                },
              ],
              totalDocs: 21,
            };
          },
        },
      } as unknown as PayloadRequest);
      assert.equal(response.status, 200);
      assert.equal(calls[0]?.locale, locale);
      assert.equal(calls[0]?.fallbackLocale, false);
      assert.equal(calls[0]?.page, 2);
      const data = await response.json();
      assert.equal(data.items[0].question, locale === "fa" ? "پرسش فارسی" : "");
    }
    const rejected = await faqList.handler({
      headers: new Headers({ "x-editor-secret": secret }),
      user: { roles: ["service"] },
      query: { locale: "invalid" },
      payload: {
        find: () => {
          throw Error("must not read");
        },
      },
    } as unknown as PayloadRequest);
    assert.equal(rejected.status, 400);
  } finally {
    if (previous === undefined) delete process.env.PAYLOAD_EDITOR_SECRET;
    else process.env.PAYLOAD_EDITOR_SECRET = previous;
  }
});
