import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";
import { mkdtemp, readdir, readFile, writeFile, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";

const require = createRequire(import.meta.url);
// Reuse the PostgreSQL driver pinned by the existing Prisma adapter.
const { Client } = createRequire(require.resolve("@prisma/adapter-pg"))("pg");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrations = join(root, "prisma/migrations");
const cli = join(dirname(require.resolve("prisma/package.json")), "build/index.js");
const deployed = "20261028100000_product_editorial_localizations";
const parallel = "20261130121000_localized_product_editorial";
const run = promisify(execFile);
const apply = process.argv.includes("--apply");
const url = new URL(process.env.DATABASE_URL ?? "");
if (
  url.pathname !== "/sam_platform" &&
  !/^\/sam_platform_disposable_[a-z0-9_]+$/.test(url.pathname)
)
  throw new Error(
    "Compatibility deployment accepts only sam_platform or an explicit disposable test database.",
  );
const client = new Client({ connectionString: url.href });
const compact = (value) => value.replace(/\s+/g, " ").trim();
let temporary;

async function prisma(args, config) {
  const result = await run(
    process.execPath,
    [cli, ...args, ...(config ? ["--config", config] : [])],
    {
      cwd: root,
      env: process.env,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
}
async function history() {
  const exists = (await client.query("SELECT to_regclass('public._prisma_migrations') AS name"))
    .rows[0].name;
  if (!exists) return new Map();
  const rows = (
    await client.query(
      'SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations"',
    )
  ).rows;
  if (rows.some((row) => !row.finished_at && !row.rolled_back_at))
    throw new Error(
      "An unfinished migration needs explicit investigation before compatibility deployment.",
    );
  return new Map(
    rows
      .filter((row) => row.finished_at && !row.rolled_back_at)
      .map((row) => [row.migration_name, row]),
  );
}
async function verifyChecksum(name, rows) {
  if (!rows.has(name)) return;
  const source = await readFile(join(migrations, name, "migration.sql"), "utf8");
  const lf = source.replaceAll("\r\n", "\n");
  const hashes = [source, lf, lf.replaceAll("\n", "\r\n")].map((value) =>
    createHash("sha256").update(value).digest("hex"),
  );
  if (!hashes.includes(rows.get(name).checksum))
    throw new Error(`Applied migration differs from its original file: ${name}`);
}
async function verifyTable() {
  const actual = (
    await client.query(`SELECT column_name, udt_name, is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name='product_editorial_localizations'`)
  ).rows;
  const expected = {
    product_id: ["uuid", "NO"],
    locale: ["text", "NO"],
    revision: ["int4", "NO"],
    content: ["jsonb", "NO"],
    published_sections: ["jsonb", "YES"],
    translation_status: ["translation_status", "NO"],
    updated_at: ["timestamptz", "NO"],
  };
  for (const [name, [type, nullable]] of Object.entries(expected)) {
    const column = actual.find((row) => row.column_name === name);
    if (!column || column.udt_name !== type || column.is_nullable !== nullable)
      throw new Error(`Localization schema mismatch: ${name}`);
  }
  const primary = (
    await client.query(`SELECT array_agg(a.attname::text ORDER BY u.ord) AS columns
    FROM pg_constraint c CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum,ord)
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=u.attnum
    WHERE c.conrelid='product_editorial_localizations'::regclass AND c.contype='p' GROUP BY c.oid`)
  ).rows;
  if (JSON.stringify(primary[0]?.columns) !== JSON.stringify(["product_id", "locale"]))
    throw new Error("Unexpected localization primary key.");
  const relations = (
    await client.query(`SELECT c.conname,c.confdeltype,c.confupdtype,t.relname AS parent,
    a.attname AS column FROM pg_constraint c JOIN pg_class t ON t.oid=c.confrelid
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    WHERE c.conrelid='product_editorial_localizations'::regclass AND c.contype='f'`)
  ).rows;
  if (
    !relations.some(
      (row) => row.parent === "products" && row.column === "product_id" && row.confdeltype === "c",
    ) ||
    !relations.some(
      (row) =>
        row.parent === "locales" &&
        row.column === "locale" &&
        row.confdeltype === "r" &&
        row.confupdtype === "c",
    )
  )
    throw new Error("Unexpected localization ownership relationships.");
  return relations;
}

async function completeParallelMigration() {
  const relationships = await verifyTable();
  let source = (await readFile(join(migrations, parallel, "migration.sql"), "utf8")).replaceAll(
    "\r\n",
    "\n",
  );
  source = source.replace(/CREATE TABLE "product_editorial_localizations" \([\s\S]*?\n\);\s*/, "");
  if (source.includes('CREATE TABLE "product_editorial_localizations"'))
    throw new Error("Could not isolate the known overlapping table creation.");
  for (const match of [
    ...source.matchAll(
      /CREATE FUNCTION (\w+)\(\) RETURNS trigger LANGUAGE plpgsql AS \$\$([\s\S]*?)\$\$;/g,
    ),
  ]) {
    const existing = (
      await client.query(
        "SELECT prosrc FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=$1 AND pronargs=0",
        [match[1]],
      )
    ).rows;
    if (existing.length) {
      if (existing.length !== 1 || compact(existing[0].prosrc) !== compact(match[2]))
        throw new Error(`Unexpected existing migration function: ${match[1]}`);
      source = source.replace(match[0], "");
    }
  }
  for (const match of [
    ...source.matchAll(/CREATE TRIGGER (\w+) ([\s\S]*?)FOR EACH ROW EXECUTE FUNCTION (\w+)\(\);/g),
  ]) {
    const table =
      match[1] === "product_editorial_non_default" ? "product_editorial_localizations" : "locales";
    const expectedType = table === "locales" ? 19 : 23;
    const existing = (
      await client.query(
        `SELECT p.proname,t.tgtype FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid=$1::regclass AND t.tgname=$2`,
        [table, match[1]],
      )
    ).rows;
    if (existing.length) {
      if (existing[0].proname !== match[3] || existing[0].tgtype !== expectedType)
        throw new Error(`Unexpected existing migration trigger: ${match[1]}`);
      source = source.replace(match[0], "");
    }
  }
  const metadata = (
    await client.query(`SELECT udt_name,is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name='admin_audit_events' AND column_name='metadata'`)
  ).rows[0];
  if (metadata && (metadata.udt_name !== "jsonb" || metadata.is_nullable !== "YES"))
    throw new Error("Existing audit metadata does not match the approved nullable JSONB column.");
  source = source.replace('ADD COLUMN "metadata"', 'ADD COLUMN IF NOT EXISTS "metadata"');
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  try {
    await client.query(source);
    // Both Prisma schemas declare cascade on Product identity updates; retain every relationship.
    const product = relationships.find((row) => row.parent === "products");
    if (product.confupdtype !== "c") {
      const name = '"' + product.conname.replaceAll('"', '""') + '"';
      await client.query(`ALTER TABLE "product_editorial_localizations" DROP CONSTRAINT ${name},
        ADD CONSTRAINT ${name} FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }
    await client.query(
      'ALTER TABLE "product_editorial_localizations" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP',
    );
    await verifyTable();
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

try {
  await client.connect();
  const database = (await client.query("SELECT current_database() AS name")).rows[0].name;
  if (database !== decodeURIComponent(url.pathname.slice(1)))
    throw new Error("Unexpected database.");
  let rows = await history();
  for (const name of [deployed, parallel]) await verifyChecksum(name, rows);
  const table = (
    await client.query("SELECT to_regclass('public.product_editorial_localizations') AS name")
  ).rows[0].name;
  if (table) {
    await verifyTable();
    if (!rows.has(deployed) && !rows.has(parallel))
      throw new Error("Untracked localization table: refusing to guess its migration history.");
  }
  console.log(
    JSON.stringify({
      database,
      mode: apply ? "apply" : "check",
      deployedHistory: rows.has(deployed),
      parallelHistory: rows.has(parallel),
      tablePresent: !!table,
    }),
  );
  if (apply) {
    const lock = (await client.query("SELECT pg_try_advisory_lock(730901, 27032) AS acquired"))
      .rows[0].acquired;
    if (!lock) throw new Error("Another compatible deployment is already running.");
    if (table && !rows.has(deployed) && rows.has(parallel))
      await prisma(["migrate", "resolve", "--applied", deployed]);
    temporary = await mkdtemp(join(tmpdir(), "sam-migration-compat-"));
    const subset = join(temporary, "migrations");
    for (const item of await readdir(migrations, { withFileTypes: true })) {
      if (item.isDirectory() && item.name <= deployed)
        await cp(join(migrations, item.name), join(subset, item.name), { recursive: true });
      else if (item.name === "migration_lock.toml")
        await cp(join(migrations, item.name), join(subset, item.name));
    }
    const config = join(temporary, "prisma.config.mjs");
    await writeFile(
      config,
      `export default {schema:${JSON.stringify(join(root, "prisma/schema.prisma"))},migrations:{path:${JSON.stringify(subset)}},datasource:{url:process.env.DATABASE_URL}};\n`,
    );
    await prisma(["migrate", "deploy"], config);
    rows = await history();
    if (!rows.has(parallel)) {
      await completeParallelMigration();
      await prisma(["migrate", "resolve", "--applied", parallel]);
    }
    await prisma(["migrate", "deploy"]);
    console.log(JSON.stringify({ compatibleDeployment: "passed", historicalFilesChanged: false }));
  }
} finally {
  await client.end();
  if (temporary) {
    const parent = resolve(tmpdir()) + sep;
    if (!resolve(temporary).startsWith(parent + "sam-migration-compat-"))
      throw new Error("Unexpected temporary cleanup path.");
    await rm(temporary, { recursive: true });
  }
}
