import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const targets = ["en", "ar", "hi", "fr"];
// Display-name translations approved by the owner on 5 December 2026; slugs stay unchanged.
const approvedTypeNames = JSON.parse(
  readFileSync(
    new URL("../../api/src/modules/catalog/taxonomy-fix/product-type-names.json", import.meta.url),
    "utf8",
  ),
);
const typeSlugs = [
  "engine-oils",
  "industrial-oils",
  "lubricant-additives",
  "gear-oils",
  "marine-oils",
  "hydraulic-oils",
  "antifreeze-coolants",
  "greases",
];
const controlledVocabulary = new Map(
  [
    "Engine Oils",
    "Industrial Oils",
    "Lubricant Additives",
    "Gear Oils",
    "Marine Oils",
    "Hydraulic Oils",
    "Antifreeze Coolants",
    "Greases",
  ].map((name, index) => [name, typeSlugs[index]]),
);
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const write = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
};

export function sourceDigest(values) {
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
}

export function validateAuthored(source, authored) {
  const values = [...new Set(source.entries.map((entry) => entry.source))];
  if (sourceDigest(values) !== authored.sourceDigest)
    throw new Error("Persian source changed; recheck translation bindings before building.");
  const translations = new Map();
  for (const [index, ...texts] of authored.rows) {
    if (!Number.isInteger(index) || !values[index] || translations.has(values[index]))
      throw new Error(`Invalid or duplicate source index: ${index}`);
    if (
      texts.length !== targets.length ||
      texts.some((text) => typeof text !== "string" || !text.trim())
    )
      throw new Error(`Incomplete four-language translation: ${index}`);
    const placeholders = (text) => [...text.matchAll(/\{\w+\}/gu)].map((match) => match[0]).sort();
    for (const text of texts)
      if (JSON.stringify(placeholders(text)) !== JSON.stringify(placeholders(values[index])))
        throw new Error(`Changed template placeholders: ${index}`);
    translations.set(
      values[index],
      Object.fromEntries(targets.map((locale, i) => [locale, texts[i]])),
    );
  }
  for (const [index, reference] of authored.aliases ?? []) {
    if (!values[index] || translations.has(values[index]) || !translations.has(values[reference]))
      throw new Error(`Invalid translation alias: ${index}:${reference}`);
    translations.set(values[index], translations.get(values[reference]));
  }
  return { values, translations };
}

function assign(root, path, value) {
  let node = root;
  for (const part of path.slice(0, -1)) node = node[part];
  node[path.at(-1)] = value;
}

export function generate(sourcePath, authoredPath, outputRoot) {
  const source = read(sourcePath);
  const authored = read(authoredPath);
  const { values, translations } = validateAuthored(source, authored);
  const updatedSources = new Map(
    (authored.sourceOverrides ?? []).map(([index, value]) => [values[index], value]),
  );
  for (const [index, reference] of authored.aliases ?? [])
    updatedSources.set(values[index], updatedSources.get(values[reference]) ?? values[reference]);
  const fieldOverrides = new Map(
    (authored.fieldOverrides ?? []).map((entry) => [
      `${entry.resource}:${entry.path.join(".")}`,
      entry,
    ]),
  );
  const fieldOverride = (entry) => fieldOverrides.get(`${entry.resource}:${entry.path?.join(".")}`);
  const translate = (entry, locale) =>
    fieldOverride(entry)?.translations[locale] ?? translations.get(entry.source)?.[locale];
  const review = [],
    missing = [],
    resources = [],
    counts = {};
  const warnings = new Set(authored.sourceReviewRequired ?? []);
  for (const locale of targets) {
    const ui = {},
      content = {};
    for (const entry of source.entries) {
      const retainedVocabulary = entry.kind === "ui" && controlledVocabulary.has(entry.key);
      const retainEnglishUi =
        locale === "en" &&
        entry.kind === "ui" &&
        authored.englishUiSourceRetained &&
        !(authored.englishUiOverrideSources ?? []).includes(values.indexOf(entry.source));
      const translation = retainedVocabulary
        ? (approvedTypeNames[locale]?.[controlledVocabulary.get(entry.key)] ?? entry.key)
        : retainEnglishUi
          ? entry.key
          : translate(entry, locale);
      if (translation === undefined) {
        missing.push({
          id: entry.id,
          locale,
          kind: entry.kind,
          resource: entry.resource,
          path: entry.path,
          source: entry.source,
        });
        continue;
      }
      const placeholders = (value) =>
        [...value.matchAll(/\{\w+\}/gu)].map((match) => match[0]).sort();
      if (JSON.stringify(placeholders(entry.source)) !== JSON.stringify(placeholders(translation)))
        throw new Error(`Changed placeholders in ${entry.id}:${locale}`);
      if (entry.kind === "ui") ui[entry.key] = translation;
      if (entry.kind === "built-in-copy") content[entry.key] = translation;
      review.push({
        ...entry,
        source: fieldOverride(entry)?.source ?? updatedSources.get(entry.source) ?? entry.source,
        locale,
        translation,
        status: retainedVocabulary
          ? "owner-approved-controlled-vocabulary"
          : warnings.has(values.indexOf(entry.source))
            ? "source_review_required"
            : "authored_draft",
      });
    }
    for (const template of source.templates) {
      const entries = source.entries.filter(
        (entry) => entry.kind === "cms" && entry.resource === template.key,
      );
      if (
        entries.some(
          (entry) =>
            translate(entry, locale) === undefined || warnings.has(values.indexOf(entry.source)),
        )
      )
        continue;
      const copy = structuredClone(template);
      for (const entry of entries) assign(copy.fields, entry.path, translate(entry, locale));
      const rewriteLinks = (node) => {
        if (!node || typeof node !== "object") return;
        for (const [key, value] of Object.entries(node)) {
          if (key === "href" && typeof value === "string" && /^\/fa(?:\/|#|\?|$)/u.test(value))
            node[key] = value.replace(/^\/fa/u, "/" + locale);
          else rewriteLinks(value);
        }
      };
      rewriteLinks(copy.fields);
      resources.push({ ...copy, locale });
    }
    write(resolve(outputRoot, "catalogs", `${locale}.json`), ui);
    write(resolve(outputRoot, "catalogs", `${locale}.content.json`), content);
    counts[locale] = {
      ui: Object.keys(ui).length,
      builtInCopy: Object.keys(content).length,
      cmsResources: resources.filter((entry) => entry.locale === locale).length,
    };
  }
  write(resolve(outputRoot, "cms-drafts.json"), {
    version: 1,
    reviewStatus: "authored_draft",
    resources,
  });
  const persianResources = [];
  for (const template of source.templates) {
    const changed = source.entries.filter(
      (entry) =>
        entry.kind === "cms" &&
        entry.resource === template.key &&
        (fieldOverride(entry) || updatedSources.has(entry.source)),
    );
    if (!changed.length) continue;
    const copy = structuredClone(template);
    for (const entry of changed)
      assign(
        copy.fields,
        entry.path,
        fieldOverride(entry)?.source ?? updatedSources.get(entry.source),
      );
    persianResources.push({ ...copy, locale: "fa" });
  }
  write(resolve(outputRoot, "aligned-fa-drafts.json"), {
    version: 1,
    reviewStatus: "authored_draft",
    resources: persianResources,
  });
  const faUi = {},
    faContent = {};
  for (const entry of source.entries) {
    const text = updatedSources.get(entry.source) ?? entry.source;
    if (entry.kind === "ui") faUi[entry.key] = text;
    if (entry.kind === "built-in-copy") faContent[entry.key] = text;
  }
  write(resolve(outputRoot, "catalogs", "fa.json"), faUi);
  write(resolve(outputRoot, "catalogs", "fa.content.json"), faContent);
  write(resolve(outputRoot, "review.json"), {
    version: 1,
    status: "authored_draft",
    entries: review,
  });
  write(resolve(outputRoot, "missing.json"), missing);
  const manifest = {
    version: 1,
    status: "authored_draft",
    sourceLocale: "fa",
    authoring: "Direct translation by the assistant in SAM Group's voice; no translation service",
    uniqueSources: values.length,
    translatedSources: translations.size,
    remainingSources: values.length - translations.size,
    catalogs: counts,
    imagesIncluded: false,
    productIdentityChanged: false,
    requiresHumanReview: true,
    readyToPublish: false,
  };
  write(resolve(outputRoot, "manifest.json"), manifest);
  const embedded = JSON.stringify(review).replace(/</gu, "\\u003c");
  writeFileSync(
    resolve(outputRoot, "review.html"),
    `<!doctype html>
<html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>بازبینی ترجمه‌های گروه سام</title>
<style>body{font:16px/1.8 Tahoma,Arial,sans-serif;background:#f3f4f6;color:#101936;margin:0}main{max-width:1100px;margin:auto;padding:28px}h1{font-size:25px}label{display:inline-block;margin:8px}input,select,button{font:inherit;padding:9px;border:1px solid #8791a8;border-radius:6px;max-width:100%;background:white;color:inherit}button{cursor:pointer;min-width:80px}*:focus-visible{outline:3px solid #ad7200;outline-offset:3px}article{background:white;border:1px solid #d6dae2;border-radius:8px;padding:20px;margin:16px 0}article h2{font-size:13px;font-weight:normal;overflow-wrap:anywhere;color:#536078}article p{white-space:pre-wrap;overflow-wrap:anywhere;margin:10px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:24px}.target{border-inline-start:1px solid #d6dae2;padding-inline-start:20px}small{color:#536078}.controls{background:#e8ebf1;border-radius:8px;padding:12px}nav{display:flex;gap:16px;align-items:center;margin-top:24px}.note{border-right:4px solid #ad7200;padding:12px;background:#fff8e6}@media(max-width:700px){main{padding:16px}.pair{grid-template-columns:1fr}.target{border:0;padding:0;border-top:1px solid #d6dae2}}</style>
<main><h1>بازبینی ترجمه‌های گروه سام</h1><p class="note">پیش‌نویس ترجمهٔ مستقیم با لحن گروه سام؛ این نسخه هنوز برای انتشار نهایی تأیید نشده است. نام‌ها و کدهای فنی محصول و تصاویر، موضوع این بسته نیستند.</p>
<div class="controls"><label>زبان <select id="locale"><option value="en">English</option><option value="ar">العربية</option><option value="hi">हिन्दी</option><option value="fr">Français</option></select></label>
<label>بخش <select id="kind"><option value="">همه</option><option value="cms">محتوای پنل</option><option value="ui">رابط</option><option value="built-in-copy">متن پیش‌فرض</option></select></label>
<label>جست‌وجو <input id="search" type="search" placeholder="متن یا نام صفحه"></label></div>
<p id="count" role="status" aria-live="polite"></p><section id="rows" aria-label="متن فارسی و ترجمه"></section>
<nav aria-label="صفحه‌بندی ترجمه‌ها"><button id="previous">قبلی</button><span id="page"></span><button id="next">بعدی</button></nav></main>
<script type="application/json" id="data">${embedded}</script>
<script>
const entries=JSON.parse(document.getElementById('data').textContent);let page=0,filtered=[];const size=40;
const el=id=>document.getElementById(id);const text=(tag,value,parent)=>{const node=document.createElement(tag);node.textContent=value;parent.append(node);return node};
function render(){const q=el('search').value.toLocaleLowerCase();filtered=entries.filter(row=>row.locale===el('locale').value&&(!el('kind').value||row.kind===el('kind').value)&&[row.source,row.translation,row.resource,row.key].some(value=>(value||'').toLocaleLowerCase().includes(q)));const last=Math.max(0,Math.ceil(filtered.length/size)-1);page=Math.min(page,last);el('rows').replaceChildren();for(const row of filtered.slice(page*size,(page+1)*size)){const article=document.createElement('article');text('h2',[row.resource||row.kind,row.path?.join('.')||row.key].filter(Boolean).join(' / '),article).dir='auto';const pair=document.createElement('div');pair.className='pair';const source=document.createElement('div');text('small','فارسیِ مبنا',source);text('p',row.source,source).dir='auto';const target=document.createElement('div');target.className='target';target.dir=row.locale==='ar'?'rtl':'ltr';target.lang=row.locale;text('small',row.status==='retained-controlled-vocabulary'?'نام کنترل‌شده؛ حفظ انگلیسی طبق مصوبه':'پیش‌نویس ترجمه',target).dir='rtl';text('p',row.translation,target);pair.append(source,target);article.append(pair);el('rows').append(article)}el('count').textContent=filtered.length+' مورد؛ ۴۰ مورد در هر صفحه';el('page').textContent=(page+1)+' / '+(last+1);el('previous').disabled=page===0;el('next').disabled=page===last}
for(const id of ['locale','kind','search'])el(id).addEventListener('input',()=>{page=0;render()});el('previous').onclick=()=>{page--;render()};el('next').onclick=()=>{page++;render()};render();
</script></html>`,
  );
  console.log(JSON.stringify(manifest));
  return manifest;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  generate(resolve(process.argv[2]), resolve(process.argv[3]), resolve(process.argv[4]));
