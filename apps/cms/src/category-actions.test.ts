import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryActionFields, validCategoryActions } from "./collections/product-category-content";
import { editorFields } from "./editor/company-editor";

test("optional category action copy preserves old drafts and rejects malformed/oversized values", () => {
  assert.equal(validCategoryActions({}), true);
  assert.equal(validCategoryActions({ closingHeading: "", closingActionLabel: null }), true);
  assert.equal(validCategoryActions({ closingHeading: ["wrong"] }), false);
  assert.equal(validCategoryActions({ closingActionLabel: "x".repeat(301) }), false);
  assert.ok(
    editorFields(categoryActionFields).some((field) => field.name === "closingDescription"),
  );
  assert.ok(categoryActionFields.every((field) => "localized" in field && field.localized));
});
