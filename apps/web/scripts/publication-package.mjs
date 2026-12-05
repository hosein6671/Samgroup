import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const base = read("apps/cms/src/editorial/data/translation-source-fa-2026-12-05.json");
const translated = read("output/translations/authored/cms-drafts.json");
const metadata = read("output/seo/cms-seo-drafts.json");
const faq = read("apps/cms/src/editorial/data/faq-page-translations-2026-12-05.json");
const languages = Object.keys(faq.locales);
const resources = new Map();
const merge = (existing, incoming) =>
  Object.fromEntries([
    ...Object.entries(existing ?? {}),
    ...Object.entries(incoming).map(([key, value]) => [
      key,
      value && typeof value === "object" && !Array.isArray(value)
        ? merge(existing?.[key], value)
        : value,
    ]),
  ]);
function add(item) {
  const identity = `${item.key}:${item.locale}`;
  const prior = resources.get(identity);
  resources.set(identity, { ...item, fields: merge(prior?.fields, item.fields) });
}
for (const item of base.templates) add({ ...item, locale: "fa" });
for (const item of translated.resources) add(item);
for (const [locale, fields] of Object.entries(faq.locales))
  add({ key: "faq-page", locale, fields });

// Reuse the current, already translated quote introduction. The form fields are not imported.
const code = readFileSync(resolve(root, "apps/web/src/features/contact/contact-data.ts"), "utf8");
const quote = code
  .slice(code.indexOf("export const FORM_HEADINGS"))
  .match(/quote:\s*\{([\s\S]*?)\n\s*\}/)?.[1];
if (!quote) throw Error("Quote introduction source changed.");
const heading = Object.fromEntries(
  [...quote.matchAll(/(eyebrow|heading|lead):\s*("(?:[^"\\]|\\.)*")/g)].map((match) => [
    match[1],
    JSON.parse(match[2]),
  ]),
);
if (Object.keys(heading).length !== 3) throw Error("Incomplete quote introduction.");
for (const locale of languages) {
  const catalog = read(`apps/web/src/i18n/messages/${locale}.content.json`);
  const ui = read(`apps/web/src/i18n/messages/${locale}.json`);
  const fields = Object.fromEntries(
    Object.entries(heading).map(([key, value]) => {
      const text = catalog[value] ?? ui[value];
      if (typeof text !== "string" || !text.trim())
        throw Error(`Missing quote introduction: ${locale}:${key}`);
      return [key, text];
    }),
  );
  add({ key: "request-a-quote", locale, fields });
}
for (const item of metadata.resources) add(item);
const source = {
  version: 1,
  reviewStatus: "authored_draft",
  publicationMode: "published",
  sourceLocale: "fa",
  imagesIncluded: false,
  resources: [...resources.values()],
};
for (const locale of languages) {
  const count = source.resources.filter((item) => item.locale === locale).length;
  if (
    count !==
    new Set([...base.templates.map((item) => item.key), "faq-page", "request-a-quote"]).size
  )
    throw Error(`Publication language is incomplete: ${locale}:${count}`);
}
const out = resolve(root, "output/release");
mkdirSync(out, { recursive: true });
const file = resolve(out, "cms-publication.json");
writeFileSync(file, JSON.stringify(source, null, 2) + "\n");
const report = {
  resources: source.resources.length,
  locales: languages,
  sourceLocale: "fa",
  intent:
    "Publish every finalized language resource; explicit operator approval is required to apply.",
  sha256: createHash("sha256").update(readFileSync(file)).digest("hex"),
  imagesIncluded: false,
  formFieldsChanged: false,
  privacyPolicyIncluded: false,
  publicationApplied: false,
};
writeFileSync(
  resolve(out, "cms-publication-manifest.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report));
