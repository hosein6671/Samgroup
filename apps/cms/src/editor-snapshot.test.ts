import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readVisibleFields,
  mergeSnapshot,
  fillSnapshotFallback,
  usableSnapshotContent,
} from "./editorial/editor-snapshot";

test("visible exports distinguish the Who we are heading group from its repeated rows", () => {
  const result = readVisibleFields(
    [
      {
        name: "who_we_are",
        label: "Who we are",
        type: "group",
        fields: [{ name: "heading", label: "Heading", type: "text" }],
      },
      {
        name: "lists",
        label: "Lists",
        type: "group",
        fields: [
          {
            name: "who_we_are",
            label: "Who we are",
            type: "array",
            fields: [
              { name: "source", label: "Item", type: "select" },
              { name: "detail", label: "Detail", type: "textarea" },
            ],
          },
        ],
      },
      { name: "email", label: "Email", type: "email" },
    ],
    [
      { label: "Who we are", children: [{ label: "Heading", value: "معرفی گروه سام" }] },
      {
        label: "Who we are",
        rows: [
          [
            { label: "Item", value: "1" },
            { label: "Detail", value: "فرمولاسیون" },
          ],
        ],
      },
      { label: "Email", value: "" },
    ],
    (text) => text,
  );
  assert.deepEqual(result, {
    who_we_are: { heading: "معرفی گروه سام" },
    lists: { who_we_are: [{ source: "1", detail: "فرمولاسیون" }] },
    email: null,
  });
  assert.throws(
    () => readVisibleFields([], [{ label: "Unknown", value: "private" }], (text) => text),
    /Unmapped/,
  );
});

test("snapshot merging retains local media and row IDs while matching reordered source identities", () => {
  const current = {
    image: 12,
    rows: [
      { id: "local-a", source: "0", label: "A" },
      { id: "local-b", source: "1", label: "B" },
    ],
  };
  const result = mergeSnapshot(current, { rows: [{ source: "1", label: "برچسب تازه" }] });
  assert.deepEqual(result, {
    image: 12,
    rows: [{ id: "local-b", source: "1", label: "برچسب تازه" }],
  });
  assert.deepEqual(
    current.rows.map((row) => row.label),
    ["A", "B"],
  );
  assert.deepEqual(mergeSnapshot(current, { rows: [] }), { image: 12, rows: [] });
});

test("the FAQ page imports independently of untranslated individual questions", () => {
  assert.equal(
    usableSnapshotContent({ key: "faq-page", fields: { title: "پرسش‌های متداول" } }),
    true,
  );
  assert.equal(
    usableSnapshotContent({
      key: "faq-06d55f4c-23b7-4be6-a799-9bb6539791f4",
      fields: { question: "", answer: "" },
    }),
    false,
  );
});

test("empty placeholders recover existing translated copy without undoing explicit list removal", () => {
  const fallback = {
    hero: { heading: "Products" },
    lists: { rows: [{ source: "0", label: "Products" }] },
  };
  assert.deepEqual(
    fillSnapshotFallback({ lists: { rows: [{ source: "0", label: "" }] } }, fallback, (text) =>
      text === "Products" ? "محصولات" : text,
    ),
    { hero: { heading: "محصولات" }, lists: { rows: [{ source: "0", label: "محصولات" }] } },
  );
  assert.deepEqual(
    fillSnapshotFallback(
      { rows: [] },
      { rows: [{ source: "0", label: "Products" }] },
      (text) => text,
    ),
    { rows: [] },
  );
});

test("fallback arrays without source identifiers match rows by position", () => {
  assert.deepEqual(
    fillSnapshotFallback(
      { rows: [{ label: "" }, { label: "" }] },
      { rows: [{ label: "First" }, { label: "Second" }] },
      (text) => `translated:${text}`,
    ),
    { rows: [{ label: "translated:First" }, { label: "translated:Second" }] },
  );
});
