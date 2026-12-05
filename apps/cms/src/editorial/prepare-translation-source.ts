import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import config from "../payload.config";
import { ProductCategoryContent } from "../collections/product-category-content";
import { faqFields } from "../collections/faq-entries";
import { mergeSnapshot, fillSnapshotFallback, usableSnapshotContent } from "./editor-snapshot";
import type { Field } from "payload";

const root = resolve(process.cwd(), "../..");
const output = resolve(root, "output/translations/source-fa.json");
const baseline = JSON.parse(
  readFileSync(resolve("src/editorial/data/sam-content-2026-12-04.json"), "utf8"),
);
const overlay = JSON.parse(
  readFileSync(resolve("src/editorial/data/reviewed-fa-2026-12-04.json"), "utf8"),
);
const ui = JSON.parse(readFileSync(resolve(root, "apps/web/src/i18n/messages/fa.json"), "utf8"));
const content = JSON.parse(
  readFileSync(resolve(root, "apps/web/src/i18n/messages/fa.content.json"), "utf8"),
);
const dictionary = { ...ui, ...content };
const translated = (text: string): string =>
  dictionary[text] ??
  text
    .split("\n")
    .map((line) => dictionary[line] ?? line)
    .join("\n");
const base = await config;
type Entry = {
  id: string;
  kind: string;
  source: string;
  sourceLocale: string;
  key?: string;
  resource?: string;
  path?: string[];
};
const entries: Entry[] = [];
const add = (item: Omit<Entry, "id" | "sourceLocale">): void => {
  if (!item.source.trim()) return;
  const sourceLocale = /[\u0600-\u06ff]/u.test(item.source) ? "fa" : "en";
  entries.push({
    ...item,
    sourceLocale,
    id: createHash("sha256")
      .update(JSON.stringify([item.kind, item.key, item.resource, item.path]))
      .digest("hex")
      .slice(0, 20),
  });
};
for (const [key, value] of Object.entries(ui)) add({ kind: "ui", key, source: String(value) });
for (const [key, value] of Object.entries(content))
  add({ kind: "built-in-copy", key, source: String(value) });
const templates = [];
for (const key of new Set<string>([
  ...baseline.resources.map((item: { key: string }) => item.key),
  ...Object.keys(overlay.fieldUpdates),
])) {
  const fa = baseline.resources.find(
    (item: { key: string; locale: string }) => item.key === key && item.locale === "fa",
  );
  const en = baseline.resources.find(
    (item: { key: string; locale: string }) => item.key === key && item.locale === "en",
  );
  let fields = fillSnapshotFallback(fa?.fields ?? {}, en?.fields ?? {}, translated) as Record<
    string,
    unknown
  >;
  if (overlay.fieldUpdates[key])
    fields = mergeSnapshot(fields, overlay.fieldUpdates[key]) as Record<string, unknown>;
  if (!usableSnapshotContent({ key, fields })) continue;
  const schema = /^faq-[0-9a-f-]{36}$/.test(key)
    ? faqFields
    : key.startsWith("category-")
      ? ProductCategoryContent.fields
      : base.globals.find((item) => item.slug === key)?.fields;
  if (!schema) throw new Error(`Unknown source resource: ${key}`);
  const rich = (value: unknown, path: string[]): void => {
    if (!value || typeof value !== "object") return;
    const node = value as { type?: string; text?: string; children?: unknown[]; root?: unknown };
    if (node.type === "text" && node.text)
      add({ kind: "cms", resource: key, path: [...path, "text"], source: node.text });
    if (node.root) rich(node.root, [...path, "root"]);
    node.children?.forEach((child, index) => rich(child, [...path, "children", String(index)]));
  };
  const walk = (
    schema: Field[],
    value: Record<string, unknown>,
    path: string[] = [],
    inherited = false,
  ): void => {
    for (const field of schema) {
      if (field.type === "tabs") {
        for (const tab of field.tabs) {
          if ("name" in tab && tab.name)
            walk(
              tab.fields,
              (value[tab.name] ?? {}) as Record<string, unknown>,
              [...path, tab.name],
              inherited,
            );
          else walk(tab.fields, value, path, inherited);
        }
        continue;
      }
      if (!("name" in field) || !field.name) {
        if ("fields" in field) walk(field.fields, value, path, inherited);
        continue;
      }
      const name = field.name;
      const current = value[name];
      const at = [...path, name];
      if (
        ["id", "createdAt", "updatedAt", "images", "canonicalUrl", "href"].includes(name) ||
        field.type === "upload" ||
        field.type === "relationship" ||
        field.type === "select" ||
        field.type === "ui"
      )
        continue;
      const localized = ("localized" in field && field.localized === true) || inherited;
      if (field.type === "array") {
        if (Array.isArray(current))
          current.forEach((row, index) =>
            walk(field.fields, row, [...at, String(index)], localized),
          );
        continue;
      }
      if ("fields" in field) {
        walk(field.fields, (current ?? {}) as Record<string, unknown>, at, localized);
        continue;
      }
      if (!localized) continue;
      if (field.type === "richText") {
        rich(current, at);
        continue;
      }
      if (typeof current === "string" && !/^(https?:|\/|#|mailto:|tel:)/.test(current))
        add({ kind: "cms", resource: key, path: at, source: current });
      else if (Array.isArray(current))
        current.forEach((text, index) => {
          if (typeof text === "string")
            add({ kind: "cms", resource: key, path: [...at, String(index)], source: text });
        });
    }
  };
  walk(schema, fields);
  templates.push({ key, fields });
}
mkdirSync(dirname(output), { recursive: true });
writeFileSync(
  output,
  JSON.stringify(
    {
      version: 1,
      sourceLocale: "fa",
      targets: ["en", "ar", "hi", "fr"],
      reviewStatus: "source-prepared",
      entries,
      templates,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify({
    output,
    entries: entries.length,
    cmsResources: templates.length,
    uniqueTexts: new Set(entries.map((item) => item.source)).size,
    characters: entries.reduce((n, item) => n + item.source.length, 0),
  }),
);
