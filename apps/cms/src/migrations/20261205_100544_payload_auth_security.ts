import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";
import { compatibleSecurityUp } from "../migration-compatibility";

// Payload 3.94 adds password-reset replay protection and a nullable storage object key.
// Existing filenames, prefixes and editorial rows stay intact. The remaining DDL
// preserves relationships while normalizing long identifiers and adding lookup indexes.
async function applySecurityDdl({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "_product_category_content_v_version_application_notes" DROP CONSTRAINT "_product_category_content_v_version_application_notes_parent_id_fk";

  ALTER TABLE "_product_category_content_v" DROP CONSTRAINT "_product_category_content_v_parent_id_product_category_content_id_fk";

  ALTER TABLE "_customized_solutions_v_version_what_can_we_customize" DROP CONSTRAINT "_customized_solutions_v_version_what_can_we_customize_parent_id_fk";

  ALTER TABLE "_customized_solutions_v_locales" DROP CONSTRAINT "_customized_solutions_v_locales_version_seo_social_image_id_media_id_fk";

  ALTER TABLE "_customized_solutions_v_locales" DROP CONSTRAINT "_customized_solutions_v_locales_version_seo_twitter_image_id_media_id_fk";

  DROP INDEX "_product_category_content_v_version_application_notes_parent_id_idx";
  DROP INDEX "_product_category_content_v_version_application_notes_locale_idx";
  DROP INDEX "_customized_solutions_v_version_what_can_we_customize_parent_id_idx";
  DROP INDEX "_customized_solutions_v_version_what_can_we_customize_locale_idx";
  ALTER TABLE "users" ADD COLUMN "reset_password_requested_at" timestamp(3) with time zone;
  ALTER TABLE "media" ADD COLUMN "_objectkey" varchar;
  ALTER TABLE "_product_category_content_v_version_application_notes" ADD CONSTRAINT "_product_category_content_v_version_application_not_3838531c_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_product_category_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_product_category_content_v" ADD CONSTRAINT "_product_category_content_v_parent_id_product_categ_41a0e09b_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."product_category_content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_customized_solutions_v_version_what_can_we_customize" ADD CONSTRAINT "_customized_solutions_v_version_what_can_we_customi_8abcd070_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_customized_solutions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_customized_solutions_v_locales" ADD CONSTRAINT "_customized_solutions_v_locales_version_seo_social__a9a398c5_fk" FOREIGN KEY ("version_seo_social_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_customized_solutions_v_locales" ADD CONSTRAINT "_customized_solutions_v_locales_version_seo_twitter_357ac7cb_fk" FOREIGN KEY ("version_seo_twitter_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_locales_parent_id_idx" ON "pages_locales" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_locales_parent_id_idx" ON "_pages_v_locales" USING btree ("_parent_id");
  CREATE INDEX "media_locales_parent_id_idx" ON "media_locales" USING btree ("_parent_id");
  CREATE INDEX "product_category_content_locales_parent_id_idx" ON "product_category_content_locales" USING btree ("_parent_id");
  CREATE INDEX "_product_category_content_v_version_application_no_07615522_idx" ON "_product_category_content_v_version_application_notes" USING btree ("_parent_id");
  CREATE INDEX "_product_category_content_v_version_application_no_0f00b480_idx" ON "_product_category_content_v_version_application_notes" USING btree ("_locale");
  CREATE INDEX "_product_category_content_v_locales_parent_id_idx" ON "_product_category_content_v_locales" USING btree ("_parent_id");
  CREATE INDEX "faq_entries_locales_parent_id_idx" ON "faq_entries_locales" USING btree ("_parent_id");
  CREATE INDEX "_faq_entries_v_locales_parent_id_idx" ON "_faq_entries_v_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_who_we_are_positions_locales_parent_id_idx" ON "about_us_who_we_are_positions_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_expertise_items_locales_parent_id_idx" ON "about_us_expertise_items_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_competitive_advantages_items_locales_parent_id_idx" ON "about_us_competitive_advantages_items_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_team_functions_locales_parent_id_idx" ON "about_us_team_functions_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_quality_standards_items_locales_parent_id_idx" ON "about_us_quality_standards_items_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_closing_routes_locales_parent_id_idx" ON "about_us_closing_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "about_us_locales_parent_id_idx" ON "about_us_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_version_who_we_are_positions_locales_parent__idx" ON "_about_us_v_version_who_we_are_positions_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_version_expertise_items_locales_parent_id_idx" ON "_about_us_v_version_expertise_items_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_version_competitive_advantages_items_locales_idx" ON "_about_us_v_version_competitive_advantages_items_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_version_team_functions_locales_parent_id_idx" ON "_about_us_v_version_team_functions_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_version_quality_standards_items_locales_pare_idx" ON "_about_us_v_version_quality_standards_items_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_version_closing_routes_locales_parent_id_idx" ON "_about_us_v_version_closing_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "_about_us_v_locales_parent_id_idx" ON "_about_us_v_locales" USING btree ("_parent_id");
  CREATE INDEX "customized_solutions_process_steps_locales_parent_id_idx" ON "customized_solutions_process_steps_locales" USING btree ("_parent_id");
  CREATE INDEX "customized_solutions_locales_parent_id_idx" ON "customized_solutions_locales" USING btree ("_parent_id");
  CREATE INDEX "_customized_solutions_v_version_process_steps_locales_pa_idx" ON "_customized_solutions_v_version_process_steps_locales" USING btree ("_parent_id");
  CREATE INDEX "_customized_solutions_v_version_what_can_we_custom_2d4c575e_idx" ON "_customized_solutions_v_version_what_can_we_customize" USING btree ("_parent_id");
  CREATE INDEX "_customized_solutions_v_version_what_can_we_custom_a67aeddc_idx" ON "_customized_solutions_v_version_what_can_we_customize" USING btree ("_locale");
  CREATE INDEX "_customized_solutions_v_locales_parent_id_idx" ON "_customized_solutions_v_locales" USING btree ("_parent_id");
  CREATE INDEX "quality_approach_stages_locales_parent_id_idx" ON "quality_approach_stages_locales" USING btree ("_parent_id");
  CREATE INDEX "quality_laboratory_properties_locales_parent_id_idx" ON "quality_laboratory_properties_locales" USING btree ("_parent_id");
  CREATE INDEX "quality_laboratory_unpublished_locales_parent_id_idx" ON "quality_laboratory_unpublished_locales" USING btree ("_parent_id");
  CREATE INDEX "quality_documentation_documents_locales_parent_id_idx" ON "quality_documentation_documents_locales" USING btree ("_parent_id");
  CREATE INDEX "quality_closing_routes_locales_parent_id_idx" ON "quality_closing_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "quality_locales_parent_id_idx" ON "quality_locales" USING btree ("_parent_id");
  CREATE INDEX "_quality_v_version_approach_stages_locales_parent_id_idx" ON "_quality_v_version_approach_stages_locales" USING btree ("_parent_id");
  CREATE INDEX "_quality_v_version_laboratory_properties_locales_parent__idx" ON "_quality_v_version_laboratory_properties_locales" USING btree ("_parent_id");
  CREATE INDEX "_quality_v_version_laboratory_unpublished_locales_parent_idx" ON "_quality_v_version_laboratory_unpublished_locales" USING btree ("_parent_id");
  CREATE INDEX "_quality_v_version_documentation_documents_locales_paren_idx" ON "_quality_v_version_documentation_documents_locales" USING btree ("_parent_id");
  CREATE INDEX "_quality_v_version_closing_routes_locales_parent_id_idx" ON "_quality_v_version_closing_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "_quality_v_locales_parent_id_idx" ON "_quality_v_locales" USING btree ("_parent_id");
  CREATE INDEX "contact_us_locales_parent_id_idx" ON "contact_us_locales" USING btree ("_parent_id");
  CREATE INDEX "_contact_us_v_locales_parent_id_idx" ON "_contact_us_v_locales" USING btree ("_parent_id");
  CREATE INDEX "faq_page_locales_parent_id_idx" ON "faq_page_locales" USING btree ("_parent_id");
  CREATE INDEX "_faq_page_v_locales_parent_id_idx" ON "_faq_page_v_locales" USING btree ("_parent_id");
  CREATE INDEX "request_a_quote_locales_parent_id_idx" ON "request_a_quote_locales" USING btree ("_parent_id");
  CREATE INDEX "_request_a_quote_v_locales_parent_id_idx" ON "_request_a_quote_v_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_who_we_are_locales_parent_id_idx" ON "home_lists_who_we_are_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_trust_indicators_locales_parent_id_idx" ON "home_lists_trust_indicators_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_advantages_locales_parent_id_idx" ON "home_lists_advantages_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_industries_locales_parent_id_idx" ON "home_lists_industries_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_custom_steps_locales_parent_id_idx" ON "home_lists_custom_steps_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_hero_shots_locales_parent_id_idx" ON "home_lists_hero_shots_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_hero_facts_locales_parent_id_idx" ON "home_lists_hero_facts_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_families_locales_parent_id_idx" ON "home_lists_families_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_network_hubs_locales_parent_id_idx" ON "home_lists_network_hubs_locales" USING btree ("_parent_id");
  CREATE INDEX "home_lists_network_stats_locales_parent_id_idx" ON "home_lists_network_stats_locales" USING btree ("_parent_id");
  CREATE INDEX "home_locales_parent_id_idx" ON "home_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_who_we_are_locales_parent_id_idx" ON "_home_v_version_lists_who_we_are_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_trust_indicators_locales_parent_id_idx" ON "_home_v_version_lists_trust_indicators_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_advantages_locales_parent_id_idx" ON "_home_v_version_lists_advantages_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_industries_locales_parent_id_idx" ON "_home_v_version_lists_industries_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_custom_steps_locales_parent_id_idx" ON "_home_v_version_lists_custom_steps_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_hero_shots_locales_parent_id_idx" ON "_home_v_version_lists_hero_shots_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_hero_facts_locales_parent_id_idx" ON "_home_v_version_lists_hero_facts_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_families_locales_parent_id_idx" ON "_home_v_version_lists_families_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_network_hubs_locales_parent_id_idx" ON "_home_v_version_lists_network_hubs_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_lists_network_stats_locales_parent_id_idx" ON "_home_v_version_lists_network_stats_locales" USING btree ("_parent_id");
  CREATE INDEX "_home_v_locales_parent_id_idx" ON "_home_v_locales" USING btree ("_parent_id");
  CREATE INDEX "products_landing_lists_finder_facets_locales_parent_id_idx" ON "products_landing_lists_finder_facets_locales" USING btree ("_parent_id");
  CREATE INDEX "products_landing_lists_document_tiers_locales_parent_id_idx" ON "products_landing_lists_document_tiers_locales" USING btree ("_parent_id");
  CREATE INDEX "products_landing_lists_closing_routes_locales_parent_id_idx" ON "products_landing_lists_closing_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "products_landing_locales_parent_id_idx" ON "products_landing_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_landing_v_version_lists_finder_facets_locales__idx" ON "_products_landing_v_version_lists_finder_facets_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_landing_v_version_lists_document_tiers_locales_idx" ON "_products_landing_v_version_lists_document_tiers_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_landing_v_version_lists_closing_routes_locales_idx" ON "_products_landing_v_version_lists_closing_routes_locales" USING btree ("_parent_id");
  CREATE INDEX "_products_landing_v_locales_parent_id_idx" ON "_products_landing_v_locales" USING btree ("_parent_id");
  CREATE INDEX "export_logistics_lists_brief_fields_locales_parent_id_idx" ON "export_logistics_lists_brief_fields_locales" USING btree ("_parent_id");
  CREATE INDEX "export_logistics_lists_delivery_steps_locales_parent_id_idx" ON "export_logistics_lists_delivery_steps_locales" USING btree ("_parent_id");
  CREATE INDEX "export_logistics_lists_packaging_locales_parent_id_idx" ON "export_logistics_lists_packaging_locales" USING btree ("_parent_id");
  CREATE INDEX "export_logistics_lists_incoterms_locales_parent_id_idx" ON "export_logistics_lists_incoterms_locales" USING btree ("_parent_id");
  CREATE INDEX "export_logistics_locales_parent_id_idx" ON "export_logistics_locales" USING btree ("_parent_id");
  CREATE INDEX "_export_logistics_v_version_lists_brief_fields_locales_p_idx" ON "_export_logistics_v_version_lists_brief_fields_locales" USING btree ("_parent_id");
  CREATE INDEX "_export_logistics_v_version_lists_delivery_steps_locales_idx" ON "_export_logistics_v_version_lists_delivery_steps_locales" USING btree ("_parent_id");
  CREATE INDEX "_export_logistics_v_version_lists_packaging_locales_pare_idx" ON "_export_logistics_v_version_lists_packaging_locales" USING btree ("_parent_id");
  CREATE INDEX "_export_logistics_v_version_lists_incoterms_locales_pare_idx" ON "_export_logistics_v_version_lists_incoterms_locales" USING btree ("_parent_id");
  CREATE INDEX "_export_logistics_v_locales_parent_id_idx" ON "_export_logistics_v_locales" USING btree ("_parent_id");
  CREATE INDEX "contact_page_lists_pathways_locales_parent_id_idx" ON "contact_page_lists_pathways_locales" USING btree ("_parent_id");
  CREATE INDEX "contact_page_locales_parent_id_idx" ON "contact_page_locales" USING btree ("_parent_id");
  CREATE INDEX "_contact_page_v_version_lists_pathways_locales_parent_id_idx" ON "_contact_page_v_version_lists_pathways_locales" USING btree ("_parent_id");
  CREATE INDEX "_contact_page_v_locales_parent_id_idx" ON "_contact_page_v_locales" USING btree ("_parent_id");
  CREATE INDEX "product_finder_locales_parent_id_idx" ON "product_finder_locales" USING btree ("_parent_id");
  CREATE INDEX "_product_finder_v_locales_parent_id_idx" ON "_product_finder_v_locales" USING btree ("_parent_id");
  CREATE INDEX "header_lists_navigation_locales_parent_id_idx" ON "header_lists_navigation_locales" USING btree ("_parent_id");
  CREATE INDEX "header_locales_parent_id_idx" ON "header_locales" USING btree ("_parent_id");
  CREATE INDEX "_header_v_version_lists_navigation_locales_parent_id_idx" ON "_header_v_version_lists_navigation_locales" USING btree ("_parent_id");
  CREATE INDEX "_header_v_locales_parent_id_idx" ON "_header_v_locales" USING btree ("_parent_id");
  CREATE INDEX "footer_lists_columns_locales_parent_id_idx" ON "footer_lists_columns_locales" USING btree ("_parent_id");
  CREATE INDEX "footer_lists_company_links_locales_parent_id_idx" ON "footer_lists_company_links_locales" USING btree ("_parent_id");
  CREATE INDEX "footer_locales_parent_id_idx" ON "footer_locales" USING btree ("_parent_id");
  CREATE INDEX "_footer_v_version_lists_columns_locales_parent_id_idx" ON "_footer_v_version_lists_columns_locales" USING btree ("_parent_id");
  CREATE INDEX "_footer_v_version_lists_company_links_locales_parent_id_idx" ON "_footer_v_version_lists_company_links_locales" USING btree ("_parent_id");
  CREATE INDEX "_footer_v_locales_parent_id_idx" ON "_footer_v_locales" USING btree ("_parent_id");`);
}

// `payload migrate` loads the files in this directory directly -- the deploy log says so:
// "Reading migration files from /cms-cli/src/migrations". It never reads the `migrations`
// array in ./index.ts, so the `compatibleSecurityUp` entry there does not run on deploy and
// this migration reached production as raw DDL. The columns below were already added by the
// parallel 3.92 history in 20261101_150943_payload_3_92, so `ADD COLUMN` aborted the release
// with `column "reset_password_requested_at" of relation "users" already exists`. Wrapping the
// exported `up` here puts the compatibility adapter in both paths: it makes only the repeated
// additive column and index statements restatable, verifies the existing columns really are
// the nullable timestamptz/varchar this migration expects, and leaves the relationship DDL
// untouched. Double wrapping through ./index.ts is harmless -- both rewrites are idempotent.
export async function up(args: MigrateUpArgs): Promise<void> {
  await compatibleSecurityUp(applySecurityDdl, args);
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "_product_category_content_v_version_application_notes" DROP CONSTRAINT "_product_category_content_v_version_application_not_3838531c_fk";

  ALTER TABLE "_product_category_content_v" DROP CONSTRAINT "_product_category_content_v_parent_id_product_categ_41a0e09b_fk";

  ALTER TABLE "_customized_solutions_v_version_what_can_we_customize" DROP CONSTRAINT "_customized_solutions_v_version_what_can_we_customi_8abcd070_fk";

  ALTER TABLE "_customized_solutions_v_locales" DROP CONSTRAINT "_customized_solutions_v_locales_version_seo_social__a9a398c5_fk";

  ALTER TABLE "_customized_solutions_v_locales" DROP CONSTRAINT "_customized_solutions_v_locales_version_seo_twitter_357ac7cb_fk";

  DROP INDEX "pages_locales_parent_id_idx";
  DROP INDEX "_pages_v_locales_parent_id_idx";
  DROP INDEX "media_locales_parent_id_idx";
  DROP INDEX "product_category_content_locales_parent_id_idx";
  DROP INDEX "_product_category_content_v_version_application_no_07615522_idx";
  DROP INDEX "_product_category_content_v_version_application_no_0f00b480_idx";
  DROP INDEX "_product_category_content_v_locales_parent_id_idx";
  DROP INDEX "faq_entries_locales_parent_id_idx";
  DROP INDEX "_faq_entries_v_locales_parent_id_idx";
  DROP INDEX "about_us_who_we_are_positions_locales_parent_id_idx";
  DROP INDEX "about_us_expertise_items_locales_parent_id_idx";
  DROP INDEX "about_us_competitive_advantages_items_locales_parent_id_idx";
  DROP INDEX "about_us_team_functions_locales_parent_id_idx";
  DROP INDEX "about_us_quality_standards_items_locales_parent_id_idx";
  DROP INDEX "about_us_closing_routes_locales_parent_id_idx";
  DROP INDEX "about_us_locales_parent_id_idx";
  DROP INDEX "_about_us_v_version_who_we_are_positions_locales_parent__idx";
  DROP INDEX "_about_us_v_version_expertise_items_locales_parent_id_idx";
  DROP INDEX "_about_us_v_version_competitive_advantages_items_locales_idx";
  DROP INDEX "_about_us_v_version_team_functions_locales_parent_id_idx";
  DROP INDEX "_about_us_v_version_quality_standards_items_locales_pare_idx";
  DROP INDEX "_about_us_v_version_closing_routes_locales_parent_id_idx";
  DROP INDEX "_about_us_v_locales_parent_id_idx";
  DROP INDEX "customized_solutions_process_steps_locales_parent_id_idx";
  DROP INDEX "customized_solutions_locales_parent_id_idx";
  DROP INDEX "_customized_solutions_v_version_process_steps_locales_pa_idx";
  DROP INDEX "_customized_solutions_v_version_what_can_we_custom_2d4c575e_idx";
  DROP INDEX "_customized_solutions_v_version_what_can_we_custom_a67aeddc_idx";
  DROP INDEX "_customized_solutions_v_locales_parent_id_idx";
  DROP INDEX "quality_approach_stages_locales_parent_id_idx";
  DROP INDEX "quality_laboratory_properties_locales_parent_id_idx";
  DROP INDEX "quality_laboratory_unpublished_locales_parent_id_idx";
  DROP INDEX "quality_documentation_documents_locales_parent_id_idx";
  DROP INDEX "quality_closing_routes_locales_parent_id_idx";
  DROP INDEX "quality_locales_parent_id_idx";
  DROP INDEX "_quality_v_version_approach_stages_locales_parent_id_idx";
  DROP INDEX "_quality_v_version_laboratory_properties_locales_parent__idx";
  DROP INDEX "_quality_v_version_laboratory_unpublished_locales_parent_idx";
  DROP INDEX "_quality_v_version_documentation_documents_locales_paren_idx";
  DROP INDEX "_quality_v_version_closing_routes_locales_parent_id_idx";
  DROP INDEX "_quality_v_locales_parent_id_idx";
  DROP INDEX "contact_us_locales_parent_id_idx";
  DROP INDEX "_contact_us_v_locales_parent_id_idx";
  DROP INDEX "faq_page_locales_parent_id_idx";
  DROP INDEX "_faq_page_v_locales_parent_id_idx";
  DROP INDEX "request_a_quote_locales_parent_id_idx";
  DROP INDEX "_request_a_quote_v_locales_parent_id_idx";
  DROP INDEX "home_lists_who_we_are_locales_parent_id_idx";
  DROP INDEX "home_lists_trust_indicators_locales_parent_id_idx";
  DROP INDEX "home_lists_advantages_locales_parent_id_idx";
  DROP INDEX "home_lists_industries_locales_parent_id_idx";
  DROP INDEX "home_lists_custom_steps_locales_parent_id_idx";
  DROP INDEX "home_lists_hero_shots_locales_parent_id_idx";
  DROP INDEX "home_lists_hero_facts_locales_parent_id_idx";
  DROP INDEX "home_lists_families_locales_parent_id_idx";
  DROP INDEX "home_lists_network_hubs_locales_parent_id_idx";
  DROP INDEX "home_lists_network_stats_locales_parent_id_idx";
  DROP INDEX "home_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_who_we_are_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_trust_indicators_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_advantages_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_industries_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_custom_steps_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_hero_shots_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_hero_facts_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_families_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_network_hubs_locales_parent_id_idx";
  DROP INDEX "_home_v_version_lists_network_stats_locales_parent_id_idx";
  DROP INDEX "_home_v_locales_parent_id_idx";
  DROP INDEX "products_landing_lists_finder_facets_locales_parent_id_idx";
  DROP INDEX "products_landing_lists_document_tiers_locales_parent_id_idx";
  DROP INDEX "products_landing_lists_closing_routes_locales_parent_id_idx";
  DROP INDEX "products_landing_locales_parent_id_idx";
  DROP INDEX "_products_landing_v_version_lists_finder_facets_locales__idx";
  DROP INDEX "_products_landing_v_version_lists_document_tiers_locales_idx";
  DROP INDEX "_products_landing_v_version_lists_closing_routes_locales_idx";
  DROP INDEX "_products_landing_v_locales_parent_id_idx";
  DROP INDEX "export_logistics_lists_brief_fields_locales_parent_id_idx";
  DROP INDEX "export_logistics_lists_delivery_steps_locales_parent_id_idx";
  DROP INDEX "export_logistics_lists_packaging_locales_parent_id_idx";
  DROP INDEX "export_logistics_lists_incoterms_locales_parent_id_idx";
  DROP INDEX "export_logistics_locales_parent_id_idx";
  DROP INDEX "_export_logistics_v_version_lists_brief_fields_locales_p_idx";
  DROP INDEX "_export_logistics_v_version_lists_delivery_steps_locales_idx";
  DROP INDEX "_export_logistics_v_version_lists_packaging_locales_pare_idx";
  DROP INDEX "_export_logistics_v_version_lists_incoterms_locales_pare_idx";
  DROP INDEX "_export_logistics_v_locales_parent_id_idx";
  DROP INDEX "contact_page_lists_pathways_locales_parent_id_idx";
  DROP INDEX "contact_page_locales_parent_id_idx";
  DROP INDEX "_contact_page_v_version_lists_pathways_locales_parent_id_idx";
  DROP INDEX "_contact_page_v_locales_parent_id_idx";
  DROP INDEX "product_finder_locales_parent_id_idx";
  DROP INDEX "_product_finder_v_locales_parent_id_idx";
  DROP INDEX "header_lists_navigation_locales_parent_id_idx";
  DROP INDEX "header_locales_parent_id_idx";
  DROP INDEX "_header_v_version_lists_navigation_locales_parent_id_idx";
  DROP INDEX "_header_v_locales_parent_id_idx";
  DROP INDEX "footer_lists_columns_locales_parent_id_idx";
  DROP INDEX "footer_lists_company_links_locales_parent_id_idx";
  DROP INDEX "footer_locales_parent_id_idx";
  DROP INDEX "_footer_v_version_lists_columns_locales_parent_id_idx";
  DROP INDEX "_footer_v_version_lists_company_links_locales_parent_id_idx";
  DROP INDEX "_footer_v_locales_parent_id_idx";
  ALTER TABLE "_product_category_content_v_version_application_notes" ADD CONSTRAINT "_product_category_content_v_version_application_notes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_product_category_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_product_category_content_v" ADD CONSTRAINT "_product_category_content_v_parent_id_product_category_content_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."product_category_content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_customized_solutions_v_version_what_can_we_customize" ADD CONSTRAINT "_customized_solutions_v_version_what_can_we_customize_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_customized_solutions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_customized_solutions_v_locales" ADD CONSTRAINT "_customized_solutions_v_locales_version_seo_social_image_id_media_id_fk" FOREIGN KEY ("version_seo_social_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_customized_solutions_v_locales" ADD CONSTRAINT "_customized_solutions_v_locales_version_seo_twitter_image_id_media_id_fk" FOREIGN KEY ("version_seo_twitter_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "_product_category_content_v_version_application_notes_parent_id_idx" ON "_product_category_content_v_version_application_notes" USING btree ("_parent_id");
  CREATE INDEX "_product_category_content_v_version_application_notes_locale_idx" ON "_product_category_content_v_version_application_notes" USING btree ("_locale");
  CREATE INDEX "_customized_solutions_v_version_what_can_we_customize_parent_id_idx" ON "_customized_solutions_v_version_what_can_we_customize" USING btree ("_parent_id");
  CREATE INDEX "_customized_solutions_v_version_what_can_we_customize_locale_idx" ON "_customized_solutions_v_version_what_can_we_customize" USING btree ("_locale");
  ALTER TABLE "users" DROP COLUMN "reset_password_requested_at";
  ALTER TABLE "media" DROP COLUMN "_objectkey";`);
}
