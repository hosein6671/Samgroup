import { StructuralContentService } from "./structural-content.service";
import { FaqPageService } from "./faq-page.service";
import { FaqController, FaqService } from "./faq.controller";
import { CategoryContentController, CategoryContentService } from "./category-content.controller";
import { CompanyEditorModule } from "./company-editor.module";
import { Module } from "@nestjs/common";

import { LocaleResolutionModule } from "../../common/locale/locale-resolution.module";
import { AboutUsService } from "./about-us.service";
import { ContentGlobalsController } from "./content-globals.controller";
import { ContentPagesController } from "./content-pages.controller";
import { ContentPagesService } from "./content-pages.service";
import { CustomizedSolutionsService } from "./customized-solutions.service";
import { ContactUsService } from "./contact-us.service";
import { PayloadClient } from "./payload.client";
import { QualityCertificationsService } from "./quality-certifications.service";
import { RequestAQuoteService } from "./request-a-quote.service";

/**
 * The Content module — ARCHITECTURE.md §Modules, "proxies/aggregates Payload CMS data".
 *
 * It imports no database module, and that is the point rather than an omission: Payload's content
 * lives in `sam_cms`, which `apps/api` may never open (ADR-002), so every read here is an HTTP call
 * to the CMS on the internal network. Nothing in this module touches Prisma, and nothing outside it
 * knows the CMS is reached over HTTP at all.
 *
 * `PayloadClient` is deliberately not exported. A future module that needs CMS content should
 * depend on a Content *service* interface, not on the transport — ARCHITECTURE.md §Modules again:
 * cross-module access goes through the other module's service interface.
 */
@Module({
  imports: [LocaleResolutionModule, CompanyEditorModule],
  exports: [CategoryContentService],
  controllers: [
    ContentGlobalsController,
    ContentPagesController,
    CategoryContentController,
    FaqController,
  ],
  providers: [
    StructuralContentService,
    FaqService,
    FaqPageService,
    CategoryContentService,
    AboutUsService,
    ContentPagesService,
    CustomizedSolutionsService,
    ContactUsService,
    PayloadClient,
    QualityCertificationsService,
    RequestAQuoteService,
  ],
})
export class ContentModule {}
