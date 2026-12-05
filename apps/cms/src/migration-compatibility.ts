import { sql, type MigrateUpArgs } from "@payloadcms/db-postgres";
import { PgDialect } from "@payloadcms/db-postgres/drizzle/pg-core";

/**
 * Parallel 3.92/3.94 histories added the same nullable security fields and lookup indexes.
 * Keep the original migrations and registry names; only make their additive statements repeatable.
 * Relationship renames and all other statements run unchanged.
 */
export async function compatibleSecurityUp(
  up: (args: MigrateUpArgs) => Promise<void>,
  args: MigrateUpArgs,
): Promise<void> {
  const dialect = new PgDialect();
  const db = new Proxy(args.db, {
    get(target, key, receiver) {
      if (key !== "execute") return Reflect.get(target, key, receiver);
      return async (query: Parameters<typeof args.db.execute>[0]): Promise<unknown> => {
        const compiled =
          typeof query === "string"
            ? { sql: query, params: [] }
            : dialect.sqlToQuery(query.getSQL());
        if (compiled.params.length)
          throw new Error("Compatibility wrapper accepts only the known static migration DDL.");
        const statement = compiled.sql
          .replace(
            /ADD COLUMN "(reset_password_requested_at|_objectkey)"/g,
            'ADD COLUMN IF NOT EXISTS "$1"',
          )
          .replace(/CREATE INDEX "/g, 'CREATE INDEX IF NOT EXISTS "');
        await target.execute(
          sql.raw(`DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
            AND table_name='users' AND column_name='reset_password_requested_at'
            AND (udt_name <> 'timestamptz' OR is_nullable <> 'YES')) THEN
            RAISE EXCEPTION 'Existing password-reset security column has an unexpected definition';
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
            AND table_name='media' AND column_name='_objectkey'
            AND (udt_name <> 'varchar' OR is_nullable <> 'YES')) THEN
            RAISE EXCEPTION 'Existing media object key has an unexpected definition';
          END IF;
        END $$;`),
        );
        return target.execute(sql.raw(statement));
      };
    },
  });
  await up({ ...args, db });
}
