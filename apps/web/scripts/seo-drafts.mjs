import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const metadata = read("apps/cms/src/editorial/data/seo-metadata-2026-12-05.json");
const translated = read("output/translations/authored/cms-drafts.json");
const source = read("apps/cms/src/editorial/data/translation-source-fa-2026-12-05.json");
const codes = Object.keys(metadata.pages.home);
const allowed = new Set([
  "home",
  "products-landing",
  "about-us",
  "customized-solutions",
  "export-logistics",
  "quality-certifications",
  "contact-page",
  "request-a-quote",
  "faq-page",
  "category-base-oils",
  "category-lubricant-additives",
  "category-engine-oils-automotive-lubricants",
  "category-industrial-oils-lubricants",
  "category-marine-oils-lubricants",
  "category-antifreeze-coolants",
]);
const resources = [];
const aliases = new Map();
const addAlias = (text, key, index) => {
  if (!text?.trim()) return;
  const identity = `${key}:${index}`;
  const existing = aliases.get(text);
  if (existing && existing.identity !== identity) {
    aliases.set(text, { ambiguous: true });
    return;
  }
  if (!existing?.ambiguous) aliases.set(text, { identity, key, index });
};
for (const [key, translations] of Object.entries(metadata.pages)) {
  if (!allowed.has(key) || codes.some((code) => !translations[code]))
    throw new Error(`Unknown page or missing language: ${key}`);
  for (const [locale, pair] of Object.entries(translations)) {
    if (pair.length !== 2 || pair.some((value) => typeof value !== "string" || !value.trim()))
      throw new Error(`Incomplete metadata: ${key}:${locale}`);
    const [metaTitle, metaDescription] = pair;
    const fields = {
      seo: {
        metaTitle,
        metaDescription,
        ogTitle: metaTitle,
        ogDescription: metaDescription,
        twitterTitle: metaTitle,
        twitterDescription: metaDescription,
      },
    };
    // These existing editor schemas require a hero title, including for a metadata-only draft.
    if (["about-us", "customized-solutions", "quality-certifications"].includes(key)) {
      const original =
        locale === "fa"
          ? source.templates.find((item) => item.key === key)
          : translated.resources.find((item) => item.key === key && item.locale === locale);
      if (!original?.fields.hero?.title) throw new Error(`Missing existing hero: ${key}:${locale}`);
      fields.hero = { title: original.fields.hero.title };
    }
    resources.push({ key, locale, fields });
  }
  for (let index = 0; index < 2; index++) addAlias(translations.en[index], key, index);
  for (const original of [
    source.templates.find((item) => item.key === key),
    translated.resources.find((item) => item.key === key && item.locale === "en"),
  ]) {
    addAlias(original?.fields.seo?.metaTitle, key, 0);
    addAlias(original?.fields.seo?.metaDescription, key, 1);
  }
}
addAlias(
  "Find answers about product selection, samples, ordering and export enquiries.",
  "faq-page",
  1,
);

const out = resolve(root, "output/seo");
mkdirSync(out, { recursive: true });
writeFileSync(
  resolve(out, "cms-seo-drafts.json"),
  JSON.stringify(
    {
      version: 1,
      reviewStatus: metadata.reviewStatus,
      // Quote metadata is code-owned: its existing Global has no SEO fields.
      resources: resources.filter((item) => item.key !== "request-a-quote"),
    },
    null,
    2,
  ) + "\n",
);
const escape = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
writeFileSync(
  resolve(out, "metadata-review.html"),
  `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>بازبینی سئوی گروه سام</title><style>body{font-family:Tahoma,sans-serif;max-width:1100px;margin:32px auto;padding:16px;line-height:1.9;background:#f4f5f7;color:#152239}article{background:white;padding:20px;margin:16px 0;border-radius:10px}p{margin:8px 0}code{color:#576579}h1{font-size:24px}h2{font-size:18px}</style><h1>متن سئوی پنج زبان — پیش‌نویس برای تأیید</h1><p>۱۵ صفحه، ۵ زبان. فقط عنوان و توضیحات جست‌وجو و اشتراک‌گذاری؛ بدون تغییر تصویر، نشانی، مشخصات فنی یا تنظیمات ایندکس.</p>${resources.map(({ key, locale, fields: { seo } }) => `<article lang="${locale}" dir="${["fa", "ar"].includes(locale) ? "rtl" : "ltr"}"><code>${escape(key)} · ${locale}</code><h2>${escape(seo.metaTitle)}</h2><p>${escape(seo.metaDescription)}</p></article>`).join("")}</html>`,
);

if (process.argv.includes("--sync-catalogs")) {
  for (const locale of codes) {
    const file = resolve(root, `apps/web/src/i18n/messages/${locale}.content.json`);
    const original = readFileSync(file, "utf8");
    const catalog = JSON.parse(original);
    for (const [text, alias] of aliases) {
      if (!alias.ambiguous) catalog[text] = metadata.pages[alias.key][locale][alias.index];
    }
    const content = JSON.stringify(catalog, null, 2) + "\n";
    writeFileSync(file, original.includes("\r\n") ? content.replaceAll("\n", "\r\n") : content);
  }
}
console.log(
  JSON.stringify({
    pages: allowed.size,
    languages: codes,
    reviewSets: resources.length,
    cmsDrafts: resources.filter((item) => item.key !== "request-a-quote").length,
    catalogSync: process.argv.includes("--sync-catalogs"),
    published: false,
  }),
);
