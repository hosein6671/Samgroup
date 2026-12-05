import { type MigrateUpArgs, type MigrateDownArgs, sql } from "@payloadcms/db-postgres";

/** ADR-029: additive enum expansion; existing content and publication state are untouched. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TYPE "public"."_locales" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."_locales" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__pages_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__pages_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__product_category_content_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__product_category_content_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__faq_entries_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__faq_entries_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__about_us_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__about_us_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__customized_solutions_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__customized_solutions_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__quality_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__quality_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__contact_us_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__contact_us_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__faq_page_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__faq_page_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__request_a_quote_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__request_a_quote_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__home_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__home_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__products_landing_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__products_landing_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__export_logistics_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__export_logistics_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__header_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__header_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  ALTER TYPE "public"."enum__footer_v_published_locale" ADD VALUE IF NOT EXISTS 'hi';
  ALTER TYPE "public"."enum__footer_v_published_locale" ADD VALUE IF NOT EXISTS 'fr';
  `);
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error(
    "Locale enum expansion cannot be safely reversed after content writes. Keep the additive schema and roll back the application, or restore a verified backup.",
  );
}
