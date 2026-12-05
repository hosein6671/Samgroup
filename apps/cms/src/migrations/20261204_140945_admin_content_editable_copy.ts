import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_contact_page_lists_pathways_source" AS ENUM('0', '1', '2', '3');
  CREATE TYPE "public"."enum_contact_page_seo_twitter_card_type" AS ENUM('summary', 'summary_large_image');
  CREATE TYPE "public"."enum_contact_page_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__contact_page_v_version_lists_pathways_source" AS ENUM('0', '1', '2', '3');
  CREATE TYPE "public"."enum__contact_page_v_version_seo_twitter_card_type" AS ENUM('summary', 'summary_large_image');
  CREATE TYPE "public"."enum__contact_page_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__contact_page_v_published_locale" AS ENUM('en', 'fa', 'ar', 'hi', 'fr');
  CREATE TYPE "public"."enum_product_finder_seo_twitter_card_type" AS ENUM('summary', 'summary_large_image');
  CREATE TYPE "public"."enum_product_finder_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__product_finder_v_version_seo_twitter_card_type" AS ENUM('summary', 'summary_large_image');
  CREATE TYPE "public"."enum__product_finder_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__product_finder_v_published_locale" AS ENUM('en', 'fa', 'ar', 'hi', 'fr');
  CREATE TABLE "contact_page_lists_pathways" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "source" "enum_contact_page_lists_pathways_source"
  );

  CREATE TABLE "contact_page_lists_pathways_locales" (
    "title" varchar,
    "detail" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" varchar NOT NULL
  );

  CREATE TABLE "contact_page" (
    "id" serial PRIMARY KEY NOT NULL,
    "seo_canonical_url" varchar,
    "seo_twitter_card_type" "enum_contact_page_seo_twitter_card_type" DEFAULT 'summary_large_image',
    "seo_robots_index" boolean DEFAULT true,
    "seo_robots_follow" boolean DEFAULT true,
    "_status" "enum_contact_page_status" DEFAULT 'draft',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "contact_page_locales" (
    "hero_eyebrow" varchar,
    "hero_heading" varchar,
    "hero_lead" varchar,
    "hero_action" varchar,
    "pathways_eyebrow" varchar,
    "pathways_heading" varchar,
    "directory_eyebrow" varchar,
    "directory_heading" varchar,
    "directory_lead" varchar,
    "faq_eyebrow" varchar,
    "faq_heading" varchar,
    "faq_action" varchar,
    "seo_meta_title" varchar,
    "seo_meta_description" varchar,
    "seo_og_title" varchar,
    "seo_og_description" varchar,
    "seo_twitter_title" varchar,
    "seo_twitter_description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "contact_page_texts" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer NOT NULL,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "text" varchar,
    "locale" "_locales"
  );

  CREATE TABLE "_contact_page_v_version_lists_pathways" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "source" "enum__contact_page_v_version_lists_pathways_source",
    "_uuid" varchar
  );

  CREATE TABLE "_contact_page_v_version_lists_pathways_locales" (
    "title" varchar,
    "detail" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "_contact_page_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "version_seo_canonical_url" varchar,
    "version_seo_twitter_card_type" "enum__contact_page_v_version_seo_twitter_card_type" DEFAULT 'summary_large_image',
    "version_seo_robots_index" boolean DEFAULT true,
    "version_seo_robots_follow" boolean DEFAULT true,
    "version__status" "enum__contact_page_v_version_status" DEFAULT 'draft',
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "snapshot" boolean,
    "published_locale" "enum__contact_page_v_published_locale",
    "latest" boolean
  );

  CREATE TABLE "_contact_page_v_locales" (
    "version_hero_eyebrow" varchar,
    "version_hero_heading" varchar,
    "version_hero_lead" varchar,
    "version_hero_action" varchar,
    "version_pathways_eyebrow" varchar,
    "version_pathways_heading" varchar,
    "version_directory_eyebrow" varchar,
    "version_directory_heading" varchar,
    "version_directory_lead" varchar,
    "version_faq_eyebrow" varchar,
    "version_faq_heading" varchar,
    "version_faq_action" varchar,
    "version_seo_meta_title" varchar,
    "version_seo_meta_description" varchar,
    "version_seo_og_title" varchar,
    "version_seo_og_description" varchar,
    "version_seo_twitter_title" varchar,
    "version_seo_twitter_description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "_contact_page_v_texts" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer NOT NULL,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "text" varchar,
    "locale" "_locales"
  );

  CREATE TABLE "product_finder" (
    "id" serial PRIMARY KEY NOT NULL,
    "seo_canonical_url" varchar,
    "seo_twitter_card_type" "enum_product_finder_seo_twitter_card_type" DEFAULT 'summary_large_image',
    "seo_robots_index" boolean DEFAULT true,
    "seo_robots_follow" boolean DEFAULT true,
    "_status" "enum_product_finder_status" DEFAULT 'draft',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "product_finder_locales" (
    "hero_heading" varchar,
    "hero_lead" varchar,
    "seo_meta_title" varchar,
    "seo_meta_description" varchar,
    "seo_og_title" varchar,
    "seo_og_description" varchar,
    "seo_twitter_title" varchar,
    "seo_twitter_description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "product_finder_texts" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer NOT NULL,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "text" varchar,
    "locale" "_locales"
  );

  CREATE TABLE "_product_finder_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "version_seo_canonical_url" varchar,
    "version_seo_twitter_card_type" "enum__product_finder_v_version_seo_twitter_card_type" DEFAULT 'summary_large_image',
    "version_seo_robots_index" boolean DEFAULT true,
    "version_seo_robots_follow" boolean DEFAULT true,
    "version__status" "enum__product_finder_v_version_status" DEFAULT 'draft',
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "snapshot" boolean,
    "published_locale" "enum__product_finder_v_published_locale",
    "latest" boolean
  );

  CREATE TABLE "_product_finder_v_locales" (
    "version_hero_heading" varchar,
    "version_hero_lead" varchar,
    "version_seo_meta_title" varchar,
    "version_seo_meta_description" varchar,
    "version_seo_og_title" varchar,
    "version_seo_og_description" varchar,
    "version_seo_twitter_title" varchar,
    "version_seo_twitter_description" varchar,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "_product_finder_v_texts" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer NOT NULL,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "text" varchar,
    "locale" "_locales"
  );

  ALTER TABLE "product_category_content_locales" ADD COLUMN "hero_primary_label" varchar;
  ALTER TABLE "product_category_content_locales" ADD COLUMN "hero_secondary_label" varchar;
  ALTER TABLE "product_category_content_locales" ADD COLUMN "closing_eyebrow" varchar;
  ALTER TABLE "product_category_content_locales" ADD COLUMN "closing_heading" varchar;
  ALTER TABLE "product_category_content_locales" ADD COLUMN "closing_description" varchar;
  ALTER TABLE "product_category_content_locales" ADD COLUMN "closing_action_label" varchar;
  ALTER TABLE "_product_category_content_v_locales" ADD COLUMN "version_hero_primary_label" varchar;
  ALTER TABLE "_product_category_content_v_locales" ADD COLUMN "version_hero_secondary_label" varchar;
  ALTER TABLE "_product_category_content_v_locales" ADD COLUMN "version_closing_eyebrow" varchar;
  ALTER TABLE "_product_category_content_v_locales" ADD COLUMN "version_closing_heading" varchar;
  ALTER TABLE "_product_category_content_v_locales" ADD COLUMN "version_closing_description" varchar;
  ALTER TABLE "_product_category_content_v_locales" ADD COLUMN "version_closing_action_label" varchar;
  ALTER TABLE "about_us_locales" ADD COLUMN "who_we_are_family_count_label" varchar;
  ALTER TABLE "_about_us_v_locales" ADD COLUMN "version_who_we_are_family_count_label" varchar;
  ALTER TABLE "customized_solutions_locales" ADD COLUMN "scope_eyebrow" varchar;
  ALTER TABLE "customized_solutions_locales" ADD COLUMN "scope_heading" varchar;
  ALTER TABLE "customized_solutions_locales" ADD COLUMN "scope_lead" varchar;
  ALTER TABLE "_customized_solutions_v_locales" ADD COLUMN "version_scope_eyebrow" varchar;
  ALTER TABLE "_customized_solutions_v_locales" ADD COLUMN "version_scope_heading" varchar;
  ALTER TABLE "_customized_solutions_v_locales" ADD COLUMN "version_scope_lead" varchar;
  ALTER TABLE "contact_page_lists_pathways" ADD CONSTRAINT "contact_page_lists_pathways_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contact_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contact_page_lists_pathways_locales" ADD CONSTRAINT "contact_page_lists_pathways_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contact_page_lists_pathways"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contact_page_locales" ADD CONSTRAINT "contact_page_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contact_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contact_page_texts" ADD CONSTRAINT "contact_page_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."contact_page"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_contact_page_v_version_lists_pathways" ADD CONSTRAINT "_contact_page_v_version_lists_pathways_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_contact_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_contact_page_v_version_lists_pathways_locales" ADD CONSTRAINT "_contact_page_v_version_lists_pathways_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_contact_page_v_version_lists_pathways"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_contact_page_v_locales" ADD CONSTRAINT "_contact_page_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_contact_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_contact_page_v_texts" ADD CONSTRAINT "_contact_page_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_contact_page_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "product_finder_locales" ADD CONSTRAINT "product_finder_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."product_finder"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "product_finder_texts" ADD CONSTRAINT "product_finder_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."product_finder"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_product_finder_v_locales" ADD CONSTRAINT "_product_finder_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_product_finder_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_product_finder_v_texts" ADD CONSTRAINT "_product_finder_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_product_finder_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "contact_page_lists_pathways_order_idx" ON "contact_page_lists_pathways" USING btree ("_order");
  CREATE INDEX "contact_page_lists_pathways_parent_id_idx" ON "contact_page_lists_pathways" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "contact_page_lists_pathways_locales_locale_parent_id_unique" ON "contact_page_lists_pathways_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "contact_page__status_idx" ON "contact_page" USING btree ("_status");
  CREATE UNIQUE INDEX "contact_page_locales_locale_parent_id_unique" ON "contact_page_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "contact_page_texts_order_parent" ON "contact_page_texts" USING btree ("order","parent_id");
  CREATE INDEX "contact_page_texts_locale_parent" ON "contact_page_texts" USING btree ("locale","parent_id");
  CREATE INDEX "_contact_page_v_version_lists_pathways_order_idx" ON "_contact_page_v_version_lists_pathways" USING btree ("_order");
  CREATE INDEX "_contact_page_v_version_lists_pathways_parent_id_idx" ON "_contact_page_v_version_lists_pathways" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_contact_page_v_version_lists_pathways_locales_locale_parent" ON "_contact_page_v_version_lists_pathways_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_contact_page_v_version_version__status_idx" ON "_contact_page_v" USING btree ("version__status");
  CREATE INDEX "_contact_page_v_created_at_idx" ON "_contact_page_v" USING btree ("created_at");
  CREATE INDEX "_contact_page_v_updated_at_idx" ON "_contact_page_v" USING btree ("updated_at");
  CREATE INDEX "_contact_page_v_snapshot_idx" ON "_contact_page_v" USING btree ("snapshot");
  CREATE INDEX "_contact_page_v_published_locale_idx" ON "_contact_page_v" USING btree ("published_locale");
  CREATE INDEX "_contact_page_v_latest_idx" ON "_contact_page_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_contact_page_v_locales_locale_parent_id_unique" ON "_contact_page_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_contact_page_v_texts_order_parent" ON "_contact_page_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_contact_page_v_texts_locale_parent" ON "_contact_page_v_texts" USING btree ("locale","parent_id");
  CREATE INDEX "product_finder__status_idx" ON "product_finder" USING btree ("_status");
  CREATE UNIQUE INDEX "product_finder_locales_locale_parent_id_unique" ON "product_finder_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "product_finder_texts_order_parent" ON "product_finder_texts" USING btree ("order","parent_id");
  CREATE INDEX "product_finder_texts_locale_parent" ON "product_finder_texts" USING btree ("locale","parent_id");
  CREATE INDEX "_product_finder_v_version_version__status_idx" ON "_product_finder_v" USING btree ("version__status");
  CREATE INDEX "_product_finder_v_created_at_idx" ON "_product_finder_v" USING btree ("created_at");
  CREATE INDEX "_product_finder_v_updated_at_idx" ON "_product_finder_v" USING btree ("updated_at");
  CREATE INDEX "_product_finder_v_snapshot_idx" ON "_product_finder_v" USING btree ("snapshot");
  CREATE INDEX "_product_finder_v_published_locale_idx" ON "_product_finder_v" USING btree ("published_locale");
  CREATE INDEX "_product_finder_v_latest_idx" ON "_product_finder_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_product_finder_v_locales_locale_parent_id_unique" ON "_product_finder_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_product_finder_v_texts_order_parent" ON "_product_finder_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_product_finder_v_texts_locale_parent" ON "_product_finder_v_texts" USING btree ("locale","parent_id");`);
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "contact_page_lists_pathways" CASCADE;
  DROP TABLE "contact_page_lists_pathways_locales" CASCADE;
  DROP TABLE "contact_page" CASCADE;
  DROP TABLE "contact_page_locales" CASCADE;
  DROP TABLE "contact_page_texts" CASCADE;
  DROP TABLE "_contact_page_v_version_lists_pathways" CASCADE;
  DROP TABLE "_contact_page_v_version_lists_pathways_locales" CASCADE;
  DROP TABLE "_contact_page_v" CASCADE;
  DROP TABLE "_contact_page_v_locales" CASCADE;
  DROP TABLE "_contact_page_v_texts" CASCADE;
  DROP TABLE "product_finder" CASCADE;
  DROP TABLE "product_finder_locales" CASCADE;
  DROP TABLE "product_finder_texts" CASCADE;
  DROP TABLE "_product_finder_v" CASCADE;
  DROP TABLE "_product_finder_v_locales" CASCADE;
  DROP TABLE "_product_finder_v_texts" CASCADE;
  ALTER TABLE "product_category_content_locales" DROP COLUMN "hero_primary_label";
  ALTER TABLE "product_category_content_locales" DROP COLUMN "hero_secondary_label";
  ALTER TABLE "product_category_content_locales" DROP COLUMN "closing_eyebrow";
  ALTER TABLE "product_category_content_locales" DROP COLUMN "closing_heading";
  ALTER TABLE "product_category_content_locales" DROP COLUMN "closing_description";
  ALTER TABLE "product_category_content_locales" DROP COLUMN "closing_action_label";
  ALTER TABLE "_product_category_content_v_locales" DROP COLUMN "version_hero_primary_label";
  ALTER TABLE "_product_category_content_v_locales" DROP COLUMN "version_hero_secondary_label";
  ALTER TABLE "_product_category_content_v_locales" DROP COLUMN "version_closing_eyebrow";
  ALTER TABLE "_product_category_content_v_locales" DROP COLUMN "version_closing_heading";
  ALTER TABLE "_product_category_content_v_locales" DROP COLUMN "version_closing_description";
  ALTER TABLE "_product_category_content_v_locales" DROP COLUMN "version_closing_action_label";
  ALTER TABLE "about_us_locales" DROP COLUMN "who_we_are_family_count_label";
  ALTER TABLE "_about_us_v_locales" DROP COLUMN "version_who_we_are_family_count_label";
  ALTER TABLE "customized_solutions_locales" DROP COLUMN "scope_eyebrow";
  ALTER TABLE "customized_solutions_locales" DROP COLUMN "scope_heading";
  ALTER TABLE "customized_solutions_locales" DROP COLUMN "scope_lead";
  ALTER TABLE "_customized_solutions_v_locales" DROP COLUMN "version_scope_eyebrow";
  ALTER TABLE "_customized_solutions_v_locales" DROP COLUMN "version_scope_heading";
  ALTER TABLE "_customized_solutions_v_locales" DROP COLUMN "version_scope_lead";
  DROP TYPE "public"."enum_contact_page_lists_pathways_source";
  DROP TYPE "public"."enum_contact_page_seo_twitter_card_type";
  DROP TYPE "public"."enum_contact_page_status";
  DROP TYPE "public"."enum__contact_page_v_version_lists_pathways_source";
  DROP TYPE "public"."enum__contact_page_v_version_seo_twitter_card_type";
  DROP TYPE "public"."enum__contact_page_v_version_status";
  DROP TYPE "public"."enum__contact_page_v_published_locale";
  DROP TYPE "public"."enum_product_finder_seo_twitter_card_type";
  DROP TYPE "public"."enum_product_finder_status";
  DROP TYPE "public"."enum__product_finder_v_version_seo_twitter_card_type";
  DROP TYPE "public"."enum__product_finder_v_version_status";
  DROP TYPE "public"."enum__product_finder_v_published_locale";`);
}
