import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_request_a_quote_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__request_a_quote_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__request_a_quote_v_published_locale" AS ENUM('en', 'fa', 'ar');
  CREATE TABLE "request_a_quote" (
    "id" serial PRIMARY KEY NOT NULL,
    "image_id" integer,
    "_status" "enum_request_a_quote_status" DEFAULT 'draft',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "request_a_quote_locales" (
    "eyebrow" varchar,
    "heading" varchar,
    "lead" varchar,
    "image_caption" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "_request_a_quote_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "version_image_id" integer,
    "version__status" "enum__request_a_quote_v_version_status" DEFAULT 'draft',
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "snapshot" boolean,
    "published_locale" "enum__request_a_quote_v_published_locale",
    "latest" boolean
  );

  CREATE TABLE "_request_a_quote_v_locales" (
    "version_eyebrow" varchar,
    "version_heading" varchar,
    "version_lead" varchar,
    "version_image_caption" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  ALTER TABLE "request_a_quote" ADD CONSTRAINT "request_a_quote_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "request_a_quote_locales" ADD CONSTRAINT "request_a_quote_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."request_a_quote"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_request_a_quote_v" ADD CONSTRAINT "_request_a_quote_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_request_a_quote_v_locales" ADD CONSTRAINT "_request_a_quote_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_request_a_quote_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "request_a_quote_image_idx" ON "request_a_quote" USING btree ("image_id");
  CREATE INDEX "request_a_quote__status_idx" ON "request_a_quote" USING btree ("_status");
  CREATE UNIQUE INDEX "request_a_quote_locales_locale_parent_id_unique" ON "request_a_quote_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_request_a_quote_v_version_version_image_idx" ON "_request_a_quote_v" USING btree ("version_image_id");
  CREATE INDEX "_request_a_quote_v_version_version__status_idx" ON "_request_a_quote_v" USING btree ("version__status");
  CREATE INDEX "_request_a_quote_v_created_at_idx" ON "_request_a_quote_v" USING btree ("created_at");
  CREATE INDEX "_request_a_quote_v_updated_at_idx" ON "_request_a_quote_v" USING btree ("updated_at");
  CREATE INDEX "_request_a_quote_v_snapshot_idx" ON "_request_a_quote_v" USING btree ("snapshot");
  CREATE INDEX "_request_a_quote_v_published_locale_idx" ON "_request_a_quote_v" USING btree ("published_locale");
  CREATE INDEX "_request_a_quote_v_latest_idx" ON "_request_a_quote_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_request_a_quote_v_locales_locale_parent_id_unique" ON "_request_a_quote_v_locales" USING btree ("_locale","_parent_id");`);
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "request_a_quote" CASCADE;
  DROP TABLE "request_a_quote_locales" CASCADE;
  DROP TABLE "_request_a_quote_v" CASCADE;
  DROP TABLE "_request_a_quote_v_locales" CASCADE;
  DROP TYPE "public"."enum_request_a_quote_status";
  DROP TYPE "public"."enum__request_a_quote_v_version_status";
  DROP TYPE "public"."enum__request_a_quote_v_published_locale";`);
}
