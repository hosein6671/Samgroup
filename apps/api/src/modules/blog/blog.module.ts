import { BlogTranslationsService } from "./blog-translations.service";
import { Module } from "@nestjs/common";

import { ContentTranslationModule } from "../../common/content/content-translation.module";
import { LocaleResolutionModule } from "../../common/locale/locale-resolution.module";
import { PrismaModule } from "../../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { IdentityModule } from "../identity/identity.module";
import { MediaModule } from "../media/media.module";
import { SeoMetaModule } from "../seo/seo-meta.module";

import { BlogAdminController } from "./blog-admin.controller";
import { BlogAdminService } from "./blog-admin.service";
import { BlogPostsController } from "./blog-posts.controller";
import { BlogPostsService } from "./blog-posts.service";

/**
 * The Blog module — ARCHITECTURE.md §Modules. Owns `BlogPost`, `BlogCategory`, `BlogTag` and
 * `BlogPostTag` in sam_platform, and nothing else.
 *
 * Blog content is **Prisma-owned**, not Payload-owned: SEO_ARCHITECTURE.md §5 states it directly
 * ("Payload holds no blog content and no blog SEO") and FRONTEND_ARCHITECTURE.md gives the Insights
 * routes `Prisma (BlogPost, BlogCategory, BlogTag)` as their data source. Nothing in this module
 * touches the CMS, and it must not gain a Payload dependency without a decision that changes that
 * ownership.
 *
 * `BlogPostsService` exports publication evidence to the SEO module through the
 * ADR-030 sitemap candidate interface. SEO never reads Blog-owned tables directly.
 *
 * Admin editing consumes SEO and owner-scoped Media service interfaces. The Blog module does not
 * query either module's tables directly, and media ownership is always fixed to BlogPost.
 */
@Module({
  imports: [
    PrismaModule,
    LocaleResolutionModule,
    ContentTranslationModule,
    AuditModule,
    IdentityModule,
    SeoMetaModule,
    MediaModule,
  ],
  controllers: [BlogPostsController, BlogAdminController],
  providers: [BlogPostsService, BlogAdminService, BlogTranslationsService],
  exports: [BlogPostsService],
})
export class BlogModule {}
