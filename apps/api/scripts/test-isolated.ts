// From the workspace root: pnpm exec tsx apps/api/scripts/test-isolated.ts <master.xlsx>
// The importer, onboarding and review suites need different snapshots of the same catalog.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildPlanFor } from "../src/modules/catalog/import/apply/__tests__/build-plan";
import { withDisposableClient } from "../src/modules/catalog/import/apply/__tests__/disposable-database";
import { executeBaseOilOnboardingPatch } from "../src/modules/catalog/import/apply/base-oil-executor";
import { baseOilOnboardingPatchHash } from "../src/modules/catalog/import/incremental/base-oil-patch";
import {
  assertDisposableDatabase,
  prismaApplyTransaction,
  runApplyOnDisposableDatabase,
} from "../src/modules/catalog/import/apply/disposable-harness";

const root = resolve(__dirname, "../../..");
const api = resolve(root, "apps/api");
const password = randomBytes(24).toString("hex");

function docker(...args: string[]): string {
  return execFileSync("docker", args, {
    encoding: "utf8",
    env: { ...process.env, POSTGRES_PASSWORD: password },
  }).trim();
}

async function run(): Promise<void> {
  const file = process.argv[2] ?? process.env.CATALOG_WORKBOOK;
  if (!file) throw new Error("Provide the approved master workbook path.");
  const workbook = resolve(file);
  const ledger = JSON.parse(
    readFileSync(
      resolve(api, "src/modules/catalog/import/data/catalog-identity-ledger.json"),
      "utf8",
    ),
  ) as {
    approvedMasterWorkbook: { sha256: string };
  };
  if (
    createHash("sha256").update(readFileSync(workbook)).digest("hex") !==
    ledger.approvedMasterWorkbook.sha256
  )
    throw new Error("The workbook does not match the approved master.");

  const id = docker(
    "run",
    "--rm",
    "-d",
    "-e",
    "POSTGRES_PASSWORD",
    "-e",
    "POSTGRES_DB=sam_platform",
    "-p",
    "127.0.0.1::5432",
    "postgres:17-alpine",
  );
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error("Unexpected container ID.");
  try {
    const port = /^127\.0\.0\.1:(\d+)$/.exec(docker("port", id, "5432/tcp"))?.[1];
    if (!port) throw new Error("Missing isolated PostgreSQL port.");
    const base = `postgresql://postgres:${password}@127.0.0.1:${port}`;
    const env = {
      ...process.env,
      DATABASE_URL: `${base}/sam_platform`,
      CATALOG_WORKBOOK: workbook,
      CATALOG_APPLY_TEST_ADMIN_URL: `${base}/postgres`,
      CATALOG_APPLY_TEST_ROLE: "postgres",
      SAM_TEST_AUTH_SESSIONS_DATABASE_URL: `${base}/sam_platform`,
    };
    const node = (...args: string[]): void => {
      execFileSync(process.execPath, args, { cwd: root, env, stdio: "inherit" });
    };
    function clone(suffix: string, template = "sam_platform"): string {
      const name = `sam_platform_disposable_${suffix}`;
      assertDisposableDatabase(name);
      docker("exec", id, "createdb", "-U", "postgres", "-T", template, name);
      return name;
    }

    for (let i = 0; i < 30; i++) {
      if (
        spawnSync("docker", ["exec", id, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"])
          .status === 0
      )
        break;
      if (i === 29) throw new Error("PostgreSQL readiness timeout");
      await new Promise<void>((done) => setTimeout(done, 1000));
    }
    // Match CI's reconciliation of the two product editorial migration histories.
    node("prisma/deploy-compatible.mjs", "--apply");
    const tsx = "node_modules/tsx/dist/cli.mjs";
    node(tsx, "prisma/seed.ts");
    node(tsx, "prisma/seed-categories.ts");
    const testEnv = {
      ...env,
      USER_MANAGEMENT_TEST_DATABASE_URL: `${base}/${clone("users")}`,
      BLOG_LOCALIZATION_TEST_DATABASE_URL: `${base}/${clone("blog")}`,
      PRODUCT_EDITOR_TEST_DATABASE_URL: `${base}/${clone("products")}`,
    };
    node(tsx, "prisma/seed-catalog.ts");
    const clean = clone("clean");
    execFileSync(process.execPath, [tsx, "prisma/seed-products-demo.ts"], {
      cwd: root,
      env: { ...env, SAM_ALLOW_DEMO_PRODUCT_SEED: "true" },
      stdio: "inherit",
    });
    const demo = clone("demo");
    const imported = clone("imported", demo);
    const connectionString = `${base}/${imported}`;
    await runApplyOnDisposableDatabase({
      connectionString,
      ...(await buildPlanFor(connectionString, workbook)),
      demoReplacementAuthorized: true,
    });
    const review = clone("review", imported);
    await withDisposableClient(`${base}/${review}`, (client) =>
      client.$transaction(
        (tx) =>
          executeBaseOilOnboardingPatch(prismaApplyTransaction(tx), {
            expectedDatabaseName: review,
            expectedPatchHash: baseOilOnboardingPatchHash(),
          }),
        { isolationLevel: "Serializable", maxWait: 20000, timeout: 60000 },
      ),
    );

    const groups = [
      [clean, "executor.integration|public-specification-security"],
      [imported, "base-oil-onboarding.integration"],
      [review, "catalog/review/(catalog-review|product-copy-review)-integration"],
    ] as const;
    function test(template: string, filter: string): void {
      const result = spawnSync(
        process.execPath,
        ["--experimental-vm-modules", "node_modules/jest/bin/jest.js", "--runInBand", filter],
        { cwd: api, stdio: "inherit", env: { ...testEnv, CATALOG_APPLY_TEST_TEMPLATE: template } },
      );
      if (result.error) throw result.error;
      if (result.status !== 0) process.exitCode = 1;
    }
    test(demo, "--testPathIgnorePatterns=" + groups.map(([, pattern]) => pattern).join("|"));
    for (const [template, pattern] of groups) test(template, pattern);
  } finally {
    docker("stop", id);
  }
}

void run().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message.replaceAll(password, "[redacted]")
      : "Isolated tests failed",
  );
  process.exitCode = 1;
});
