import type { SeoFields } from "@sam-group/types";
import { normalizeSeo } from "./seo.normalizer";
import { BadRequestException, Controller, Get, Injectable, Param, Query } from "@nestjs/common";
import { LocaleQuery } from "../../common/locale/locale.query";
import { LocaleResolutionService } from "../../common/locale/locale-resolution.service";
import { withMeta } from "../../common/http/with-meta";
import { PayloadClient } from "./payload.client";

export const CATEGORY_CONTENT_KEYS = [
  "base-oils",
  "engine-oils-automotive-lubricants",
  "industrial-oils-lubricants",
  "lubricant-additives",
  "marine-oils-lubricants",
  "antifreeze-coolants",
];
const FIELDS = [
  "heroPrimaryLabel",
  "heroSecondaryLabel",
  "closingEyebrow",
  "closingHeading",
  "closingDescription",
  "closingActionLabel",
  "heroTitle",
  "heroSupportingText",
  "overviewHeading",
  "overviewText",
  "qualityHeading",
  "qualityIntro",
  "supplyHeading",
  "packagingSupplyText",
  "supplyTerms",
  "documentationHeading",
  "documentationIntro",
  "documentationNote",
  "applicationsHeading",
  "applicationsIntro",
];

@Injectable()
export class CategoryContentService {
  constructor(private readonly payload: PayloadClient) {}
  async read(
    key: string,
    locale: string,
  ): Promise<{ available: boolean; fields: Record<string, unknown>; seo?: SeoFields }> {
    if (!CATEGORY_CONTENT_KEYS.includes(key)) throw new BadRequestException("Unknown category.");
    // Each locale reads only its own published fields (no fallback). A field not yet translated
    // is simply absent, and the page keeps its built-in copy for it in that language.
    const result = await this.payload.find("product-category-content", {
      "where[categoryKey][equals]": key,
      "where[_status][equals]": "published",
      locale,
      "fallback-locale": "none",
      depth: "0",
      limit: "1",
    });
    const doc = result.docs[0];
    if (!doc || doc._status !== "published" || doc.categoryKey !== key)
      return { available: false, fields: {} };
    const fields: Record<string, unknown> = {};
    for (const field of FIELDS) {
      const value = doc[field];
      if (typeof value === "string" && value.trim()) fields[field] = value;
    }
    for (const flag of ["useSharedFaq", "useEditorialApplications"])
      if (typeof doc[flag] === "boolean") fields[flag] = doc[flag];
    if (doc.useEditorialApplications === true)
      fields.applicationNotes = Array.isArray(doc.applicationNotes)
        ? doc.applicationNotes.flatMap((row) =>
            row &&
            typeof row === "object" &&
            typeof row.title === "string" &&
            typeof row.description === "string"
              ? [{ title: row.title, description: row.description }]
              : [],
          )
        : [];
    return {
      available: true,
      fields,
      ...(doc.seo ? { seo: normalizeSeo(doc.seo, locale, []) } : {}),
    };
  }
  async sitemapPolicies(
    locale: string,
  ): Promise<Map<string, { translated: boolean; seo?: SeoFields }>> {
    const result = await this.payload.find("product-category-content", {
      "where[_status][equals]": "published",
      locale,
      "fallback-locale": "none",
      depth: "0",
      limit: "100",
    });
    const policies = new Map<string, { translated: boolean; seo?: SeoFields }>();
    for (const doc of result.docs) {
      if (
        doc._status === "published" &&
        typeof doc.categoryKey === "string" &&
        CATEGORY_CONTENT_KEYS.includes(doc.categoryKey)
      ) {
        // A shared slug is valid when the published narrative exists without locale fallback.
        const translated = [doc.heroTitle, doc.heroSupportingText, doc.overviewText].every(
          (value) => typeof value === "string" && value.trim().length > 0,
        );
        policies.set(doc.categoryKey, {
          translated,
          ...(doc.seo ? { seo: normalizeSeo(doc.seo, locale, []) } : {}),
        });
      }
    }
    return policies;
  }
}

@Controller("content/product-categories")
export class CategoryContentController {
  constructor(
    private readonly content: CategoryContentService,
    private readonly locales: LocaleResolutionService,
  ) {}
  @Get(":key")
  async read(
    @Param("key") key: string,
    @Query() query: LocaleQuery,
  ): Promise<ReturnType<typeof withMeta>> {
    const locale = await this.locales.resolve(query.locale);
    return withMeta(await this.content.read(key, locale.code), {});
  }
}
