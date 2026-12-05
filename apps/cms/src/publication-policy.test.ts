import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePublication,
  mediaReferences,
  assertMediaPreserved,
} from "./editorial/publication-policy";
const options = {
  uri: new URL("postgresql://test:test@localhost:55439/sam_cms"),
  production: false,
  apply: true,
  saveDrafts: true,
  publishApproved: false,
  actualHash: "a".repeat(64),
  reviewStatus: "authored_draft",
};
test("authored translations require explicit exact-hash publication approval", () => {
  validatePublication(options);
  assert.throws(() => validatePublication({ ...options, saveDrafts: false }), /Unreviewed/);
  assert.throws(
    () =>
      validatePublication({
        ...options,
        saveDrafts: false,
        publishApproved: true,
        operator: "test",
        approvedHash: "b".repeat(64),
      }),
    /exact/,
  );
  validatePublication({
    ...options,
    saveDrafts: false,
    publishApproved: true,
    operator: "test",
    approvedHash: options.actualHash,
  });
});
test("production publication stays on the private CMS database and requires its own explicit flags", () => {
  const uri = new URL("postgresql://test:test@postgres/sam_cms");
  assert.throws(() => validatePublication({ ...options, uri }), /non-local/);
  validatePublication({
    ...options,
    uri,
    production: true,
    nodeEnv: "production",
    saveDrafts: false,
    publishApproved: true,
    operator: "test",
    approvedHash: options.actualHash,
  });
  assert.throws(
    () =>
      validatePublication({
        ...options,
        uri: new URL("postgresql://test:test@localhost/sam_platform"),
      }),
    /only sam_cms/,
  );
});
test("localized images, repeater photos and SEO images are preserved while text and row order change", () => {
  const schema = [
    { name: "hero", type: "group", fields: [{ name: "count", type: "text" }] },
    {
      name: "images",
      type: "group",
      fields: [{ name: "hero", type: "upload", relationTo: "media" }],
    },
    {
      name: "cards",
      type: "array",
      fields: [
        { name: "photo", type: "upload", relationTo: "media" },
        { name: "title", type: "text" },
      ],
    },
    { name: "social", type: "upload", localized: true, relationTo: "media" },
  ];
  const before = {
    hero: { count: "6" },
    images: { hero: 11 },
    cards: [
      { photo: 12, title: "Old" },
      { photo: 13, title: "Other" },
    ],
    social: { en: 14, fa: 15 },
  };
  const after = {
    ...before,
    hero: { count: "100" },
    cards: [
      { photo: 13, title: "New" },
      { photo: 12, title: "Translated" },
    ],
  };
  const old = mediaReferences(before, schema);
  assert.equal(old.size, 5);
  assertMediaPreserved(old, mediaReferences(after, schema), "home");
  assert.throws(
    () => assertMediaPreserved(old, mediaReferences({ ...after, images: {} }, schema), "home"),
    /remove an existing media reference/,
  );
});
