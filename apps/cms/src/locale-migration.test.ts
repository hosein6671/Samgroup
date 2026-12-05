import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CMS_LOCALE_CODES } from "./localization";

test("the language migration expands every CMS locale enum without changing other schema", () => {
  const before = JSON.parse(
    readFileSync(
      new URL("./migrations/20261012_133914_industry_card_links.json", import.meta.url),
      "utf8",
    ),
  );
  const after = JSON.parse(
    readFileSync(
      new URL("./migrations/20261130_120000_five_language_locales.json", import.meta.url),
      "utf8",
    ),
  );
  const migration = readFileSync(
    new URL("./migrations/20261130_120000_five_language_locales.ts", import.meta.url),
    "utf8",
  );
  let expanded = 0;
  for (const [key, value] of Object.entries(before.enums)) {
    const definition = value as { schema: string; name: string; values: string[] };
    if (JSON.stringify(definition.values) !== JSON.stringify(["en", "fa", "ar"])) continue;
    expanded++;
    assert.deepEqual(after.enums[key].values, [...CMS_LOCALE_CODES]);
    for (const code of ["hi", "fr"]) {
      assert.ok(
        migration.includes(
          `ALTER TYPE "${definition.schema}"."${definition.name}" ADD VALUE IF NOT EXISTS '${code}';`,
        ),
        key,
      );
    }
    after.enums[key].values = definition.values;
  }
  assert.ok(expanded > 1, "must cover version publication enums as well as _locales");
  assert.equal(after.prevId, before.id);
  after.id = before.id;
  after.prevId = before.prevId;
  assert.deepEqual(after, before);
});
