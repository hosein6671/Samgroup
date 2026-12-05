import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  buildProductTranslations,
  validateProductTranslations,
  numericValue,
} from "./product-translations.mjs";
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const source = read("../../cms/src/editorial/data/product-translation-source-2026-12-05.json");
const base = read("../../../docs/content/PRODUCT_CONTENT_IMPORT.json");
const authored = source.targets.map((code) =>
  read(`../../cms/src/editorial/data/product-translations-${code}-2026-12-05.json`),
);

test("100 translated products retain final Persian, existing English and every source identity", () => {
  const result = buildProductTranslations(source, base, authored);
  assert.deepEqual(result.counts.locales, ["en", "fa", "ar", "hi", "fr"]);
  assert.equal(result.products.length, 100);
  for (const [index, product] of result.products.entries()) {
    assert.deepEqual(product.locales.fa, base.products[index].locales.fa);
    assert.deepEqual(product.locales.en, base.products[index].locales.en);
    assert.equal(product.name, base.products[index].name);
    assert.equal(product.slug, base.products[index].slug);
    assert.equal(product.sourceRef, base.products[index].sourceRef);
    for (const code of source.targets) {
      assert.ok(product.locales[code].description.trim());
      assert.ok(!JSON.stringify(product.locales[code]).includes("{{p"));
      assert.equal(product.locales[code].translationStatus, "machine_draft");
    }
  }
});
test("explicit owner publication approval marks all five languages reviewed without rewriting their text", () => {
  const result = buildProductTranslations(source, base, authored, true);
  assert.equal(result.translationPreparation.ownerPublicationApproved, true);
  for (const [index, product] of result.products.entries()) {
    for (const block of Object.values(product.locales))
      assert.equal(block.translationStatus, "human_reviewed");
    for (const code of ["fa", "en"])
      assert.deepEqual(product.locales[code], {
        ...base.products[index].locales[code],
        translationStatus: "human_reviewed",
      });
  }
});
test("missing translations, changed technical codes and lost numeric bindings stop publication preparation", () => {
  const original = authored[0];
  const missing = structuredClone(original);
  missing.rows.pop();
  assert.throws(() => validateProductTranslations(source, missing), /Incomplete/);
  const value = structuredClone(original);
  value.rows[0][1] = value.rows[0][1].replace("{{p0}}", "");
  assert.throws(() => validateProductTranslations(source, value), /Protected value/);
  const code = structuredClone(original);
  code.rows[0][1] = code.rows[0][1].replace("ASTM", "OTHER");
  assert.throws(() => validateProductTranslations(source, code), /technical codes/);
});
test("digit presentation changes preserve values and never rewrite product names or grades", () => {
  assert.equal(numericValue("−۲۵.۰۰"), "-25.00");
  assert.equal(numericValue("۱٬۲۳۴٫۵۰"), "1,234.50");
  assert.equal(numericValue("HSB-T-32"), "HSB-T-32");
  assert.equal(numericValue("CK-4 10W-40"), "CK-4 10W-40");
});
