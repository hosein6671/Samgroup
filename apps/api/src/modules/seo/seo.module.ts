import { LocalizationModule } from "../localization/localization.module";
import { BlogModule } from "../blog/blog.module";
import { ContentModule } from "../content/content.module";
import { Module } from "@nestjs/common";

import { ContentTranslationModule } from "../../common/content/content-translation.module";
import { LocaleResolutionModule } from "../../common/locale/locale-resolution.module";
import { PrismaModule } from "../../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { CatalogModule } from "../catalog/catalog.module";
import { IdentityModule } from "../identity/identity.module";

import { RedirectsAdminController } from "./redirects-admin.controller";
import { RedirectsAdminService } from "./redirects-admin.service";
import { RedirectsService } from "./redirects.service";
import { SeoController } from "./seo.controller";
import { SitemapService } from "./sitemap.service";

/**
 * The SEO module's site-wide half — named in ARCHITECTURE.md §Modules. Owns `seo_meta` and
 * `redirects` in sam_platform, and nothing else; `SeoService` and the per-entity reads live in
 * SeoMetaModule beside it, for the dependency-direction reason documented there.
 *
 * CatalogModule is imported for `CategoriesService`: the sitemap enumerates category pages, and
 * ARCHITECTURE.md requires that to go through the module that owns `categories` rather than a
 * query issued here. LocaleResolutionModule supplies the platform default locale, which reaches
 * the `Locale` table through its owner, LocalizationModule.
 *
 * Nothing is exported. Catalog consumes SeoMetaModule directly, and no module consumes this one.
 */
@Module({
  imports: [
    PrismaModule,
    ContentTranslationModule,
    LocaleResolutionModule,
    LocalizationModule,
    CatalogModule,
    BlogModule,
    ContentModule,
    IdentityModule,
    AuditModule,
  ],
  controllers: [SeoController, RedirectsAdminController],
  providers: [RedirectsService, SitemapService, RedirectsAdminService],
})
export class SeoModule {}
