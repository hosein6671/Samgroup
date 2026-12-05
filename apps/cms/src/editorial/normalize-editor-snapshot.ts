import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  convertMarkdownToLexical,
  defaultEditorConfig,
  sanitizeServerEditorConfig,
} from "@payloadcms/richtext-lexical";
import config from "../payload.config";
import { editorFields } from "../editor/company-editor";
import { faqFields } from "../collections/faq-entries";
import { ProductCategoryContent, CATEGORY_KEYS } from "../collections/product-category-content";
import {
  readVisibleFields,
  mergeSnapshot,
  fillSnapshotFallback,
  type VisibleField,
} from "./editor-snapshot";
import { StructuralPages, validStructuralContent } from "../globals/structural-pages";
import { fileURLToPath } from "node:url";
import { STRUCTURAL_DEFAULTS } from "@sam-group/types/structural-content";
import { structuralLists } from "@sam-group/types/structural-lists";
import { CMS_LOCALE_CODES } from "../localization";

const [input, output, supplementPath, overlayPath] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: normalize-editor-snapshot.ts INPUT OUTPUT");
const source = JSON.parse(readFileSync(resolve(input), "utf8"));
if (
  source.version !== 1 ||
  source.format !== "visible-editor-fields" ||
  !Array.isArray(source.resources)
)
  throw new Error("Unsupported editor snapshot.");
const resolvedConfig = await config;
const editorConfig = await sanitizeServerEditorConfig(defaultEditorConfig, resolvedConfig);
const seen = new Set<string>();
const supplement = supplementPath ? JSON.parse(readFileSync(resolve(supplementPath), "utf8")) : {};
const supplements = supplement.fields ?? {};
const resources = source.resources.map(
  (item: { key: string; locale: string; tree: VisibleField[] }) => {
    if (!(CMS_LOCALE_CODES as readonly string[]).includes(item.locale) || !Array.isArray(item.tree))
      throw new Error("Invalid snapshot locale.");
    const identity = `${item.key}:${item.locale}`;
    if (seen.has(identity)) throw new Error(`Duplicate resource: ${identity}`);
    seen.add(identity);
    const isFaq = /^faq-[0-9a-f-]{36}$/.test(item.key);
    const category = item.key.startsWith("category-") && CATEGORY_KEYS.includes(item.key.slice(9));
    const global = resolvedConfig.globals.find((entry) => entry.slug === item.key);
    const fields = isFaq ? faqFields : category ? ProductCategoryContent.fields : global?.fields;
    if (!fields) throw new Error(`Unknown resource: ${item.key}`);
    try {
      const values = {
        ...readVisibleFields(editorFields(fields), item.tree, (markdown) =>
          convertMarkdownToLexical({ editorConfig, markdown }),
        ),
        ...supplements[item.key],
        ...supplement.localizedFields?.[item.locale]?.[item.key],
      };
      if (JSON.stringify(values).includes("<redacted>"))
        throw new Error("Redacted fields need a separately verified public source.");
      return { key: item.key, locale: item.locale, fields: values };
    } catch (error) {
      throw new Error(
        `${identity}: ${error instanceof Error ? error.message : "Conversion failed"}`,
      );
    }
  },
);
// Empty repeater text in the editor is a placeholder for the layout's existing copy.
// Recover that copy from the captured English reference and the existing locale catalogs.
const catalogRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../apps/web/src/i18n/messages",
);
for (const item of resources) {
  if (!StructuralPages.some((entry) => entry.slug === item.key)) continue;
  const reference = resources.find(
    (entry: { key: string; locale: string }) => entry.key === item.key && entry.locale === "en",
  );
  if (!reference) continue;
  const catalog = Object.assign(
    {},
    JSON.parse(readFileSync(resolve(catalogRoot, `${item.locale}.json`), "utf8")),
    JSON.parse(readFileSync(resolve(catalogRoot, `${item.locale}.content.json`), "utf8")),
  ) as Record<string, string>;
  const translate = (text: string): string =>
    catalog[text]?.trim()
      ? catalog[text]!
      : text
          .split("\n")
          .map((line) => (catalog[line]?.trim() ? catalog[line] : line))
          .join("\n");
  const defaults = {
    ...((STRUCTURAL_DEFAULTS as Record<string, unknown>)[item.key] as object),
    lists: structuralLists(item.key),
  };
  const completeReference = fillSnapshotFallback(reference.fields, defaults, (text) => text);
  item.fields = fillSnapshotFallback(item.fields, completeReference, translate) as Record<
    string,
    unknown
  >;
  if (!validStructuralContent(item.key, item.fields))
    throw new Error(`Incomplete structural copy: ${item.key}:${item.locale}`);
}
if (overlayPath) {
  const overlay = JSON.parse(readFileSync(resolve(overlayPath), "utf8"));
  if (overlay.locale !== "fa" || overlay.formCopyExcluded !== true || !overlay.fieldUpdates)
    throw new Error("Expected reviewed Persian copy with form changes excluded.");
  for (const [key, fields] of Object.entries(overlay.fieldUpdates)) {
    if (
      !resolvedConfig.globals.some((item) => item.slug === key) &&
      !CATEGORY_KEYS.includes(key.replace(/^category-/, ""))
    )
      throw new Error(`Unknown reviewed resource: ${key}`);
    const existing = resources.find(
      (item: { key: string; locale: string }) => item.key === key && item.locale === "fa",
    );
    if (existing)
      existing.fields = mergeSnapshot(existing.fields, fields) as Record<string, unknown>;
    else resources.push({ key, locale: "fa", fields: fields as Record<string, unknown> });
  }
}
mkdirSync(dirname(resolve(output)), { recursive: true });
writeFileSync(
  resolve(output),
  JSON.stringify(
    { version: 1, source: source.source, capturedAt: source.capturedAt, resources },
    null,
    2,
  ) + "\n",
);
console.log(JSON.stringify({ resources: resources.length, output: resolve(output) }));
