import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const require = createRequire(import.meta.url);
const { Client } = createRequire(require.resolve("@prisma/adapter-pg"))("pg");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name) => args.find((value) => value.startsWith(name + "="))?.slice(name.length + 1);
const path =
  arg("--product-file") ??
  (existsSync(resolve(root, "content/PRODUCT_CONTENT_IMPORT.json"))
    ? resolve(root, "content/PRODUCT_CONTENT_IMPORT.json")
    : resolve(root, "docs/content/PRODUCT_CONTENT_IMPORT.five-language.json"));
const bytes = readFileSync(path);
const book = JSON.parse(bytes);
const codes = book.counts?.locales;
if (
  !Array.isArray(codes) ||
  !codes.length ||
  new Set(codes).size !== codes.length ||
  !codes.every((code) => typeof code === "string")
)
  throw Error("The publication packet has no valid locale set.");
const uri = new URL(process.env.DATABASE_URL ?? "");
const build = args.includes("--for-build");
if (build) {
  if (process.env.CI !== "true" || !["localhost", "127.0.0.1", "[::1]"].includes(uri.hostname))
    throw Error("Build-only locale preparation is restricted to loopback CI databases.");
} else {
  if (
    !args.includes("--apply") ||
    !arg("--operator") ||
    arg("--confirm-target") !== "sam_platform" ||
    uri.pathname !== "/sam_platform"
  )
    throw Error(
      "Locale publication requires explicit apply, operator and sam_platform confirmation.",
    );
  if (
    !book.translationPreparation?.ownerPublicationApproved ||
    arg("--expect-sha256") !== createHash("sha256").update(bytes).digest("hex")
  )
    throw Error("The final product translations are not approved under this exact file hash.");
  const manifestPath = existsSync(resolve(root, "content/cms-publication-manifest.json"))
    ? resolve(root, "content/cms-publication-manifest.json")
    : resolve(root, "output/release/cms-publication-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const receipt = JSON.parse(readFileSync(0, "utf8"));
  if (
    receipt.sha256 !== manifest.sha256 ||
    receipt.published !== true ||
    receipt.mediaPreserved !== true ||
    receipt.verified !== manifest.resources ||
    JSON.stringify([...receipt.locales].sort()) !== JSON.stringify([...codes].sort())
  )
    throw Error(
      "A complete published CMS receipt for this release is required before language activation.",
    );
}
const db = new Client({ connectionString: uri.href });
await db.connect();
try {
  const database = (await db.query("SELECT current_database() AS name")).rows[0].name;
  if (database !== decodeURIComponent(uri.pathname.slice(1)))
    throw Error("Unexpected activation database.");
  const locales = (
    await db.query("SELECT code,is_default FROM locales WHERE code=ANY($1::text[])", [codes])
  ).rows;
  if (
    locales.length !== codes.length ||
    locales.filter((row) => row.is_default).length !== 1 ||
    !locales.some((row) => row.code === "en" && row.is_default)
  )
    throw Error("Locale rows are missing or English is not the unchanged default.");
  if (!build) {
    const refs = book.products.map((product) => product.sourceRef);
    for (const code of codes) {
      const count =
        code === "en"
          ? (
              await db.query(
                `SELECT count(*)::int AS count FROM products p JOIN product_editorial_drafts d ON d.product_id=p.id
          WHERE p.source_ref=ANY($1::text[]) AND d.published_sections IS NOT NULL AND length(trim(p.description))>0`,
                [refs],
              )
            ).rows[0].count
          : (
              await db.query(
                `SELECT count(DISTINCT p.id)::int AS count FROM products p
          JOIN product_editorial_localizations l ON l.product_id=p.id
          JOIN content_translations t ON t.entity_id=p.id AND t.locale=l.locale AND t.field='description' AND t.entity_type='Product'
          WHERE p.source_ref=ANY($1::text[]) AND l.locale=$2 AND l.published_sections IS NOT NULL
          AND l.translation_status::text='human_reviewed' AND t.translation_status::text='human_reviewed' AND length(trim(t.value))>0`,
                [refs, code],
              )
            ).rows[0].count;
      if (count !== book.products.length)
        throw Error(`Published product translations are incomplete: ${code}:${count}`);
    }
  }
  await db.query("UPDATE locales SET is_active=true WHERE code=ANY($1::text[])", [codes]);
  console.log(
    JSON.stringify({
      activeLocales: codes,
      defaultLocale: "en",
      buildOnly: build,
      operator: arg("--operator") ?? null,
    }),
  );
} finally {
  await db.end();
}
