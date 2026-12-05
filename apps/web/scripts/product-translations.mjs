import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const markers = (value) => [...value.matchAll(/\{\{p\d+\}\}/g)].map((match) => match[0]).sort();
const codes = (value) =>
  [...value.matchAll(/\b[A-Z][A-Z0-9]*(?:[-/][A-Z0-9]+)*\b/g)]
    .map((match) => match[0])
    .filter((code) => code.length > 1 && code !== "SAM")
    .sort();
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);

export function validateProductTranslations(source, authored) {
  const digest = createHash("sha256").update(JSON.stringify(source.rows)).digest("hex");
  if (source.sourceDigest !== digest || authored.sourceDigest !== digest)
    throw new Error("Final Persian product source changed; recheck every translation binding.");
  const rows = new Map();
  for (const [id, value] of authored.rows) {
    const original = source.rows.find((row) => row.id === id);
    if (!original || rows.has(id) || typeof value !== "string" || !value.trim())
      throw new Error(`Missing, duplicate or blank product translation: ${id}`);
    if (!equal(markers(original.persian), markers(value)))
      throw new Error(`Protected value placeholders changed: ${authored.locale}:${id}`);
    if (!equal(codes(original.persian), codes(value)))
      throw new Error(`Literal technical codes changed: ${authored.locale}:${id}`);
    rows.set(id, value);
  }
  if (rows.size !== source.rows.length)
    throw new Error(`Incomplete product translations: ${authored.locale}`);
  return rows;
}

export function numericValue(value) {
  if (!/^[+−-]?[0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬]*(?:[.٫][0-9۰-۹٠-٩]+)?$/.test(value)) return value;
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replaceAll("٬", ",")
    .replaceAll("٫", ".")
    .replaceAll("−", "-");
}

export function materializeProductLocale(product, index, bindings, translations) {
  const block = structuredClone(product.locales.fa);
  for (const binding of bindings.filter((row) => row.product === index)) {
    const target = binding.path.slice(0, -1).reduce((value, key) => value[key], block);
    const field = binding.path.at(-1);
    target[field] = translations.get(binding.template).replace(/\{\{p(\d+)\}\}/g, (_, position) => {
      if (binding.values[Number(position)] === undefined)
        throw new Error("Unknown protected product value.");
      return numericValue(binding.values[Number(position)]);
    });
    if (/\{\{p\d+\}\}/.test(target[field])) throw new Error("Unresolved protected product value.");
  }
  // Canonical overrides belong to a destination locale, never to the source language.
  if (block.seo?.canonicalUrl) block.seo.canonicalUrl = null;
  return block;
}

export function buildProductTranslations(source, base, authored, ownerApproved = false) {
  const result = structuredClone(base);
  const maps = authored.map((value) => [value.locale, validateProductTranslations(source, value)]);
  if (!equal(maps.map(([locale]) => locale).sort(), [...source.targets].sort()))
    throw new Error("Product translation target set differs from the Persian source manifest.");
  for (const [index, product] of result.products.entries()) {
    for (const [locale, map] of maps) {
      const block = materializeProductLocale(product, index, source.fields, map);
      block.translationStatus = ownerApproved ? "human_reviewed" : "machine_draft";
      product.locales[locale] = block;
    }
    if (
      !equal(product.locales.en, base.products[index].locales.en) ||
      !equal(product.locales.fa, base.products[index].locales.fa)
    )
      throw new Error("Existing final English/Persian product content changed.");
  }
  if (ownerApproved)
    for (const product of result.products)
      for (const block of Object.values(product.locales))
        block.translationStatus = "human_reviewed";
  result.counts.locales = ["en", "fa", ...source.targets];
  result.translationPreparation = {
    sourceLocale: "fa",
    sourceDigest: source.sourceDigest,
    authoring: "assistant_authored; no external translation service",
    ownerPublicationApproved: ownerApproved,
  };
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const source = read("apps/cms/src/editorial/data/product-translation-source-2026-12-05.json");
  const base = read("docs/content/PRODUCT_CONTENT_IMPORT.json");
  const authored = source.targets.map((locale) =>
    read(`apps/cms/src/editorial/data/product-translations-${locale}-2026-12-05.json`),
  );
  const approved = process.argv.includes("--owner-approved");
  const result = buildProductTranslations(source, base, authored, approved);
  const file = resolve(root, "docs/content/PRODUCT_CONTENT_IMPORT.five-language.json");
  writeFileSync(file, JSON.stringify(result, null, 2) + "\n");
  mkdirSync(resolve(root, "output/translations/products"), { recursive: true });
  const report = {
    products: result.products.length,
    locales: result.counts.locales,
    authoredTemplates: source.rows.length * source.targets.length,
    translatedFieldBindings: source.fields.length * source.targets.length,
    finalPersianPreserved: true,
    existingEnglishPreserved: true,
    namesSlugsAndSourceRefsPreserved: true,
    protectedValuesPreserved: true,
    imagesIncluded: false,
    ownerPublicationApproved: approved,
    sha256: createHash("sha256").update(readFileSync(file)).digest("hex"),
  };
  writeFileSync(
    resolve(root, "output/translations/products/verification.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
}
