import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ROOT = new URL("../src/i18n/messages/", import.meta.url);

function readCatalog(locale, suffix) {
  const catalog = JSON.parse(readFileSync(new URL(`${locale}${suffix}.json`, ROOT), "utf8"));
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    throw new Error(`${locale}${suffix}: expected a translation object`);
  }
  for (const [source, translation] of Object.entries(catalog)) {
    if (!source.trim() || typeof translation !== "string" || !translation.trim()) {
      throw new Error(`${locale}${suffix}: blank or invalid catalog entry`);
    }
    const placeholders = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    if (JSON.stringify(placeholders(source)) !== JSON.stringify(placeholders(translation))) {
      throw new Error(`${locale}${suffix}: placeholder mismatch for ${JSON.stringify(source)}`);
    }
  }
  return catalog;
}

/** Catalog coverage only: CMS/Product/Blog content and human review are not measured here. */
export function translationReport() {
  return ["", ".content"].map((suffix) => {
    const persian = readCatalog("fa", suffix);
    const sources = Object.keys(persian);
    return {
      catalog: suffix ? "built-in-copy" : "ui",
      sourceEntries: sources.length,
      languages: ["en", "fa", "ar", "hi", "fr"].map((locale) => {
        const target = readCatalog(locale, suffix);
        const missing = sources.filter((key) => !Object.hasOwn(target, key));
        const unchanged = sources.filter((key) => target[key] === key);
        return {
          locale,
          entries: sources.length - missing.length,
          missing: missing.map((key) => ({ key, persian: persian[key] })),
          unchangedFromEnglish: unchanged,
          unknownKeys: Object.keys(target).filter((key) => !Object.hasOwn(persian, key)),
          // English source fallback remains supported; this count is overrides, not readiness.
          mode: locale === "en" ? "english-overrides" : "translation",
        };
      }),
    };
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = translationReport();
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    console.log("Catalog coverage only; published content and review status are not included.");
    for (const group of report) {
      console.log(`${group.catalog}: ${group.sourceEntries} source entries`);
      for (const language of group.languages) {
        console.log(
          `  ${language.locale}: ${language.entries} entries, ${language.missing.length} missing, ` +
            `${language.unchangedFromEnglish.length} unchanged (${language.mode})`,
        );
      }
    }
  }
}
