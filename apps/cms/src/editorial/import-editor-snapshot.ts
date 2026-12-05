import { createHash } from "node:crypto";
import { validatePublication, mediaReferences, assertMediaPreserved } from "./publication-policy";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { getPayload, type PayloadRequest } from "payload";
import config from "../payload.config";
import { mergeSnapshot, usableSnapshotContent } from "./editor-snapshot";
import { CMS_LOCALE_CODES, type CmsLocaleCode } from "../localization";

const args = process.argv.slice(2);
const input = args.find((item) => !item.startsWith("--"));
const apply = args.includes("--apply");
const verifyOnly = args.includes("--verify");
const saveDrafts = args.includes("--save-drafts");
const publishApproved = args.includes("--publish-approved");
const production = args.includes("--production");
const approvedHash = args
  .find((item) => item.startsWith("--approve-sha256="))
  ?.slice("--approve-sha256=".length);
const operator = args.find((item) => item.startsWith("--operator="))?.slice("--operator=".length);
if (!input) throw new Error("Usage: import-editor-snapshot.ts SNAPSHOT [--apply]");
const uri = new URL(process.env.DATABASE_URI ?? "");
const sourceBytes = readFileSync(resolve(input), "utf8");
const snapshot = JSON.parse(sourceBytes);
const sha256 = createHash("sha256").update(sourceBytes).digest("hex");
validatePublication({
  uri,
  production,
  apply,
  saveDrafts,
  publishApproved,
  approvedHash,
  actualHash: sha256,
  operator,
  reviewStatus: snapshot.reviewStatus,
  nodeEnv: process.env.NODE_ENV,
});
if (snapshot.version !== 1 || !Array.isArray(snapshot.resources))
  throw new Error("Invalid snapshot.");
type Resource = { key: string; locale: CmsLocaleCode; fields: Record<string, unknown> };
const resources: Resource[] = snapshot.resources;
const overlayPath = args.find((item) => item.startsWith("--overlay="))?.slice("--overlay=".length);
if (overlayPath) {
  const overlay = JSON.parse(readFileSync(resolve(overlayPath), "utf8"));
  if (overlay.locale !== "fa" || overlay.formCopyExcluded !== true || !overlay.fieldUpdates)
    throw new Error("Expected reviewed Persian copy with form changes excluded.");
  for (const [key, fields] of Object.entries(overlay.fieldUpdates)) {
    const existing = resources.find((item) => item.key === key && item.locale === "fa");
    if (existing)
      existing.fields = mergeSnapshot(existing.fields, fields) as Record<string, unknown>;
    else resources.push({ key, locale: "fa", fields: fields as Record<string, unknown> });
  }
}
const base = await config;
const globals = new Set<string>(base.globals.map((item) => item.slug));
for (const item of resources) {
  if (
    !(CMS_LOCALE_CODES as readonly string[]).includes(item.locale) ||
    !item.fields ||
    typeof item.fields !== "object"
  )
    throw new Error("Invalid resource.");
  if (
    !globals.has(item.key) &&
    !item.key.startsWith("category-") &&
    !/^faq-[0-9a-f-]{36}$/.test(item.key)
  )
    throw new Error("Unknown resource.");
}
// No schema push: migrations are reviewed/applied separately before importing editorial data.
const payload = await getPayload({
  config: {
    ...base,
    db: {
      ...postgresAdapter({ push: false, pool: { connectionString: uri.href } }),
      allowIDOnCreate: false,
      name: "postgres",
    },
  },
});
type LocalDocument =
  | Awaited<ReturnType<typeof payload.findGlobal>>
  | Awaited<ReturnType<typeof payload.find>>["docs"][number]
  | null;
const read = async (
  item: Resource,
  locale: Resource["locale"] | "all" = item.locale,
  req?: Partial<PayloadRequest>,
  draft = saveDrafts,
): Promise<LocalDocument> => {
  const options = {
    locale,
    fallbackLocale: false as const,
    depth: 0,
    overrideAccess: true,
    draft,
    req,
  };
  if (globals.has(item.key)) return payload.findGlobal({ ...options, slug: item.key as never });
  const faq = item.key.startsWith("faq-");
  const found = await payload.find({
    ...options,
    collection: faq ? "faq-entries" : "product-category-content",
    limit: 1,
    where: faq
      ? { entryKey: { equals: item.key.slice(4) } }
      : { categoryKey: { equals: item.key.slice(9) } },
  });
  return found.docs[0] ?? null;
};
const localeOrder = [...CMS_LOCALE_CODES.filter((code) => code !== "fa"), "fa"];
const plan = resources
  .filter(usableSnapshotContent)
  .sort((a, b) => localeOrder.indexOf(a.locale) - localeOrder.indexOf(b.locale));
console.log(
  JSON.stringify({
    mode: verifyOnly ? "verify" : apply ? "apply" : "dry-run",
    status: saveDrafts ? "draft" : "published",
    sha256,
    operator: operator ?? null,
    read: resources.length,
    import: plan.length,
    emptyTranslationsSkipped: resources.length - plan.length,
  }),
);
if (verifyOnly) {
  let failures = 0;
  for (const item of plan) {
    const actual = await read(item);
    if (!matches(item.fields, actual)) {
      failures++;
      console.log(
        JSON.stringify({
          key: item.key,
          locale: item.locale,
          differences: diff(item.fields, actual),
        }),
      );
    }
  }
  console.log(JSON.stringify({ verified: plan.length - failures, failed: failures }));
  await payload.destroy();
  process.exit(failures ? 1 : 0);
}
if (!apply) {
  await payload.destroy();
  process.exit(0);
}

const backupPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../tmp",
  `local-before-import-${Date.now()}.json`,
);
const backup = [];
for (const key of [...new Set(plan.map((item) => item.key))]) {
  const item = plan.find((item) => item.key === key)!;
  backup.push({
    key,
    document: await read(item, "all"),
    ...(saveDrafts ? { publishedDocument: await read(item, "all", undefined, false) } : {}),
  });
}
mkdirSync(dirname(backupPath), { recursive: true });
writeFileSync(
  backupPath,
  JSON.stringify({ version: 1, database: "local sam_cms", resources: backup }, null, 2) + "\n",
  { flag: "wx" },
);
const transactionID = await payload.db.beginTransaction({ isolationLevel: "serializable" });
if (transactionID === null) throw new Error("Atomic import requires transactions.");
const req = { transactionID };
try {
  for (const item of plan) {
    const current = await read(item, item.locale, req);
    const fields = Object.fromEntries(
      Object.entries(item.fields).map(([key, value]) => [
        key,
        mergeSnapshot((current as Record<string, unknown> | null)?.[key], value),
      ]),
    );
    const data = { ...fields, _status: saveDrafts ? "draft" : "published" };
    const options = { locale: item.locale, overrideAccess: true, depth: 0, draft: saveDrafts, req };
    if (globals.has(item.key))
      await payload.updateGlobal({ ...options, slug: item.key as never, data: data as never });
    else {
      const faq = item.key.startsWith("faq-");
      const collection = faq ? "faq-entries" : "product-category-content";
      if (current)
        await payload.update({ ...options, collection, id: current.id, data: data as never });
      else
        await payload.create({
          ...options,
          collection,
          data: {
            ...data,
            ...(faq ? { entryKey: item.key.slice(4) } : { categoryKey: item.key.slice(9) }),
          } as never,
        });
    }
  }
  for (const entry of backup) {
    const item = plan.find((resource) => resource.key === entry.key)!;
    const fields = globals.has(item.key)
      ? base.globals.find((global) => global.slug === item.key)?.fields
      : base.collections.find(
          (collection) =>
            collection.slug ===
            (item.key.startsWith("faq-") ? "faq-entries" : "product-category-content"),
        )?.fields;
    const after = await read(item, "all", req);
    assertMediaPreserved(
      mediaReferences(entry.document, fields),
      mediaReferences(after, fields),
      item.key,
    );
  }
  for (const item of plan) {
    if (!matches(item.fields, await read(item, item.locale, req)))
      throw new Error(`Transaction comparison failed: ${item.key}:${item.locale}`);
  }
  if (saveDrafts) {
    for (const entry of backup) {
      const item = plan.find((resource) => resource.key === entry.key)!;
      const published = await read(item, "all", req, false);
      if (JSON.stringify(published) !== JSON.stringify(entry.publishedDocument))
        throw new Error(`Draft import changed published content: ${entry.key}`);
    }
  }
  await payload.db.commitTransaction(transactionID);
  console.log(JSON.stringify({ imported: plan.length, backupPath }));
} catch (error) {
  await payload.db.rollbackTransaction(transactionID);
  await payload.destroy();
  throw error;
}

function matches(expected: unknown, actual: unknown): boolean {
  if (typeof expected === "string")
    return typeof actual === "string" && expected.trim() === actual.trim();
  if (Array.isArray(expected))
    return (
      (expected.length === 0 && actual === null) ||
      (Array.isArray(actual) &&
        expected.length === actual.length &&
        expected.every((value, index) => matches(value, actual[index])))
    );
  if (expected && typeof expected === "object")
    return Boolean(
      actual &&
      typeof actual === "object" &&
      Object.entries(expected).every(([key, value]) =>
        matches(value, (actual as Record<string, unknown>)[key]),
      ),
    );
  return (
    expected === actual || ((expected === null || expected === undefined) && actual === undefined)
  );
}
function diff(expected: unknown, actual: unknown, path = ""): string[] {
  if (matches(expected, actual)) return [];
  if (Array.isArray(expected))
    return !Array.isArray(actual)
      ? [
          `${path}: expected array(${expected.length}), actual ${actual === null ? "null" : typeof actual}`,
        ]
      : expected.flatMap((item, index) => diff(item, actual[index], `${path}[${index}]`));
  if (expected && typeof expected === "object" && actual && typeof actual === "object")
    return Object.entries(expected).flatMap(([key, value]) =>
      diff(value, (actual as Record<string, unknown>)[key], `${path}.${key}`),
    );
  return [`${path}: ${typeof expected} vs ${actual === null ? "null" : typeof actual}`];
}
const failures = [];
for (const item of plan) {
  const actual = await read(item);
  if (
    !matches(item.fields, actual) ||
    (!saveDrafts && (!actual || !("_status" in actual) || actual._status !== "published"))
  )
    failures.push(`${item.key}:${item.locale}`);
}
await payload.destroy();
if (failures.length) throw new Error(`Content comparison failed: ${failures.join(", ")}`);
console.log(
  JSON.stringify({
    verified: plan.length,
    published: !saveDrafts,
    sha256,
    mediaPreserved: true,
    locales: [...new Set(plan.map((item) => item.locale))],
    comparison: "all imported fields match the captured editor content",
  }),
);
process.exit(0);
