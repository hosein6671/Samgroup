import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { pathToFileURL } from "node:url";

type MigrationSnapshot = {
  version: string;
  tables: Record<
    string,
    {
      columns: Record<string, Record<string, unknown>>;
      foreignKeys: Record<string, Record<string, unknown>>;
    }
  >;
  enums: Record<string, unknown>;
};

const snapshot = (name: string): MigrationSnapshot =>
  JSON.parse(readFileSync(new URL(`./migrations/${name}.json`, import.meta.url), "utf8"));

test("the Payload security migration preserves existing content columns, locales and media relationships", () => {
  const before = snapshot("20261204_140945_admin_content_editable_copy");
  const after = snapshot("20261205_100544_payload_auth_security");
  assert.equal(after.version, before.version);
  assert.deepEqual(Object.keys(after.tables).sort(), Object.keys(before.tables).sort());
  assert.deepEqual(after.enums, before.enums);

  const added: string[] = [];
  for (const [tableName, table] of Object.entries(before.tables)) {
    const previous = table as {
      columns: Record<string, unknown>;
      foreignKeys: Record<string, Record<string, unknown>>;
    };
    const current = after.tables[tableName];
    assert.ok(current, `table lost: ${tableName}`);
    for (const [column, definition] of Object.entries(previous.columns)) {
      assert.deepEqual(current.columns[column], definition, `${tableName}.${column}`);
    }
    for (const [column, definition] of Object.entries(current.columns)) {
      if (!(column in previous.columns)) {
        added.push(`${tableName}.${column}`);
        assert.equal(definition.notNull, false);
      }
    }
    // Payload now shortens long identifiers; their targets and delete/update behavior must survive.
    const relation = ({
      name: _name,
      ...definition
    }: Record<string, unknown>): Record<string, unknown> => definition;
    for (const foreignKey of Object.values(previous.foreignKeys)) {
      assert.ok(
        Object.values(current.foreignKeys).some((candidate) => {
          try {
            assert.deepEqual(relation(candidate as Record<string, unknown>), relation(foreignKey));
            return true;
          } catch {
            return false;
          }
        }),
        `relationship lost from ${tableName}`,
      );
    }
  }
  assert.deepEqual(added.sort(), [
    "public.media._objectkey",
    "public.users.reset_password_requested_at",
  ]);
  const source = readFileSync(
    new URL("./migrations/20261205_100544_payload_auth_security.ts", import.meta.url),
    "utf8",
  ).split("export async function down")[0];
  assert.ok(source);
  assert.doesNotMatch(source, /\b(?:DROP\s+TABLE|DROP\s+COLUMN|DELETE\s+FROM|TRUNCATE)\b/i);
});

test("the upgraded storage adapter keeps legacy image keys with a missing or null object key", async () => {
  const require = createRequire(import.meta.url);
  const storage = createRequire(require.resolve("@payloadcms/storage-s3"));
  const { getStorageFilePath } = await import(
    pathToFileURL(storage.resolve("@payloadcms/plugin-cloud-storage/utilities")).href
  );
  for (const objectKey of [undefined, null]) {
    const key = await getStorageFilePath({
      collectionPrefix: "",
      doc: { prefix: "editorial", _objectKey: objectKey },
      filename: "existing-product.jpg",
      req: {},
    });
    assert.equal(key, "editorial/existing-product.jpg");
  }
});
