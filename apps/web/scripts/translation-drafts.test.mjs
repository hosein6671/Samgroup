import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceDigest, validateAuthored } from "./translation-drafts.mjs";

test("authored translations are bound to the exact Persian source and preserve placeholders", () => {
  const source = { entries: [{ source: "محصول {count}" }] };
  const authored = {
    sourceDigest: sourceDigest(["محصول {count}"]),
    rows: [[0, "Product {count}", "منتج {count}", "उत्पाद {count}", "Produit {count}"]],
  };
  assert.equal(validateAuthored(source, authored).translations.size, 1);
  assert.throws(
    () => validateAuthored({ entries: [{ source: "Changed" }] }, authored),
    /source changed/,
  );
  assert.throws(
    () =>
      validateAuthored(source, {
        ...authored,
        rows: [[0, "Product", "منتج", "उत्पाद", "Produit"]],
      }),
    /placeholders/,
  );
  assert.throws(
    () => validateAuthored(source, { ...authored, rows: [...authored.rows, ...authored.rows] }),
    /duplicate/,
  );
});
