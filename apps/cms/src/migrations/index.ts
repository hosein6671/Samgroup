import { compatibleSecurityUp } from "../migration-compatibility";
import type { MigrateUpArgs } from "@payloadcms/db-postgres";
import * as migration_20260911_211822_production_baseline from "./20260911_211822_production_baseline";
import * as migration_20260914_224017_add_structural_pages_globals from "./20260914_224017_add_structural_pages_globals";
import * as migration_20260920_202200_request_a_quote_global from "./20260920_202200_request_a_quote_global";
import * as migration_20261010_181650_home_editable_lists from "./20261010_181650_home_editable_lists";
import * as migration_20261010_191356_home_photographs from "./20261010_191356_home_photographs";
import * as migration_20261011_173849_home_concept03 from "./20261011_173849_home_concept03";
import * as migration_20261012_133914_industry_card_links from "./20261012_133914_industry_card_links";
import * as migration_20261101_150943_payload_3_92 from "./20261101_150943_payload_3_92";
import * as migration_20261130_120000_five_language_locales from "./20261130_120000_five_language_locales";
import * as migration_20261204_140945_admin_content_editable_copy from "./20261204_140945_admin_content_editable_copy";
import * as migration_20261205_100544_payload_auth_security from "./20261205_100544_payload_auth_security";

export const migrations = [
  {
    up: migration_20260911_211822_production_baseline.up,
    down: migration_20260911_211822_production_baseline.down,
    name: "20260911_211822_production_baseline",
  },
  {
    up: migration_20260914_224017_add_structural_pages_globals.up,
    down: migration_20260914_224017_add_structural_pages_globals.down,
    name: "20260914_224017_add_structural_pages_globals",
  },
  {
    up: migration_20260920_202200_request_a_quote_global.up,
    down: migration_20260920_202200_request_a_quote_global.down,
    name: "20260920_202200_request_a_quote_global",
  },
  {
    up: migration_20261010_181650_home_editable_lists.up,
    down: migration_20261010_181650_home_editable_lists.down,
    name: "20261010_181650_home_editable_lists",
  },
  {
    up: migration_20261010_191356_home_photographs.up,
    down: migration_20261010_191356_home_photographs.down,
    name: "20261010_191356_home_photographs",
  },
  {
    up: migration_20261011_173849_home_concept03.up,
    down: migration_20261011_173849_home_concept03.down,
    name: "20261011_173849_home_concept03",
  },
  {
    up: migration_20261012_133914_industry_card_links.up,
    down: migration_20261012_133914_industry_card_links.down,
    name: "20261012_133914_industry_card_links",
  },
  {
    up: (args: MigrateUpArgs) =>
      compatibleSecurityUp(migration_20261101_150943_payload_3_92.up, args),
    down: migration_20261101_150943_payload_3_92.down,
    name: "20261101_150943_payload_3_92",
  },
  {
    up: migration_20261130_120000_five_language_locales.up,
    down: migration_20261130_120000_five_language_locales.down,
    name: "20261130_120000_five_language_locales",
  },
  {
    up: migration_20261204_140945_admin_content_editable_copy.up,
    down: migration_20261204_140945_admin_content_editable_copy.down,
    name: "20261204_140945_admin_content_editable_copy",
  },
  {
    up: (args: MigrateUpArgs) =>
      compatibleSecurityUp(migration_20261205_100544_payload_auth_security.up, args),
    down: migration_20261205_100544_payload_auth_security.down,
    name: "20261205_100544_payload_auth_security",
  },
];
