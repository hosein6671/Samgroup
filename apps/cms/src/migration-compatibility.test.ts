import assert from "node:assert/strict";
import test from "node:test";
import { sql, type MigrateUpArgs } from "@payloadcms/db-postgres";
import { PgDialect } from "@payloadcms/db-postgres/drizzle/pg-core";
import { compatibleSecurityUp } from "./migration-compatibility";

test("parallel security histories repeat only additive column/index statements and keep relationship DDL", async () => {
  const statements: string[] = [];
  const dialect = new PgDialect();
  const args = {
    db: {
      execute: async (query: ReturnType<typeof sql.raw>): Promise<void> => {
        statements.push(dialect.sqlToQuery(query).sql);
      },
    },
  } as unknown as MigrateUpArgs;
  await compatibleSecurityUp(async ({ db }) => {
    await db.execute(
      sql.raw(
        'ALTER TABLE "users" ADD COLUMN "reset_password_requested_at" timestamp(3) with time zone; CREATE INDEX "lookup" ON "users"("id"); ALTER TABLE "child" ADD CONSTRAINT "owner" FOREIGN KEY ("owner_id") REFERENCES "users"("id");',
      ),
    );
  }, args);
  assert.match(statements[0]!, /unexpected definition/);
  assert.match(statements[1]!, /ADD COLUMN IF NOT EXISTS "reset_password_requested_at"/);
  assert.match(statements[1]!, /CREATE INDEX IF NOT EXISTS "lookup"/);
  assert.match(
    statements[1]!,
    /ADD CONSTRAINT "owner" FOREIGN KEY \("owner_id"\) REFERENCES "users"\("id"\)/,
  );
});

test("the compatibility adapter refuses parameterized statements", async () => {
  const args = {
    db: { execute: async (): Promise<void> => undefined },
  } as unknown as MigrateUpArgs;
  await assert.rejects(
    compatibleSecurityUp(async ({ db }) => {
      await db.execute(sql`SELECT ${"unexpected parameter"}`);
    }, args),
    /known static migration DDL/,
  );
});
