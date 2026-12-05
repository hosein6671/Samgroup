import { StructuralContentService } from "./structural-content.service";
import { FaqPageService, type FaqPageContent } from "./faq-page.service";
import { Controller, Get, HttpStatus, Param, Query } from "@nestjs/common";

import { ApiException } from "../../common/http/api.exception";
import { ErrorCode } from "../../common/http/error-code";
import { withMeta } from "../../common/http/with-meta";
import { LocaleResolutionService } from "../../common/locale/locale-resolution.service";
import { LocaleQuery } from "../../common/locale/locale.query";
import { AboutUsService } from "./about-us.service";
import { CustomizedSolutionsService } from "./customized-solutions.service";
import { ContactUsService } from "./contact-us.service";
import { QualityCertificationsService } from "./quality-certifications.service";
import { RequestAQuoteService } from "./request-a-quote.service";

import type { ContentGlobalResult } from "./content-global.reader";
import type { ResponseWithMeta } from "../../common/http/with-meta";
import type { ResolvedLocale } from "../../common/locale/resolved-locale";
import type {
  AboutUsContent,
  ContentGlobalResponse,
  CustomizedSolutionsContent,
  ContactUsContent,
  QualityCertificationsContent,
  RequestAQuoteContent,
} from "@sam-group/types";

const UNKNOWN_GLOBAL_MESSAGE = "No content global is served under that name.";

/** Everything a company Global's service has to offer this controller. */
type ContentGlobalReader<T> = {
  find(locale: ResolvedLocale): Promise<ContentGlobalResult<T>>;
};

/** What any recognised Global can answer with. */
type ServedGlobal = ContentGlobalResponse<
  | AboutUsContent
  | ContactUsContent
  | CustomizedSolutionsContent
  | QualityCertificationsContent
  | FaqPageContent
  | RequestAQuoteContent
>;

/**
 * `GET /content/globals/:name` — the company Globals, one name at a time.
 *
 * ── The path is the frozen one ─────────────────────────────────────────────
 *
 * API_CONTRACT_FINAL.md §Content already specifies this route and lists the eight names it will
 * eventually answer to. **Four are implemented** — `about-us`, `customized-solutions`,
 * `quality-certifications` and `contact-us`, the last as the bounded contact-channel slice §2.4b
 * describes — and the remaining four (`home`, `products-landing`, `export-logistics`, `faq-page`)
 * are separate gates. The `readers` map below is the authority on which name is which. An
 * unimplemented name is a 404 **here**, before any request reaches Payload: the CMS is not a
 * routing table, and a typo must not become an upstream error.
 *
 * ── Why one controller and not one per Global ──────────────────────────────
 *
 * Because the contract is one endpoint. The response *shape* differs per Global — a company page is
 * a bespoke schema, which is the whole reason each is a Global rather than a row in a generic
 * collection — so each name is dispatched to its own service and its own projection, while the
 * envelope, the locale handling and the failure semantics stay identical. Adding another approved
 * Global is its own bounded service and projection plus one dispatch entry in the `readers` map
 * below; the shared route, envelope and 404 semantics are unchanged by it. Nothing structural.
 */
@Controller("content/globals")
export class ContentGlobalsController {
  private readonly readers: Readonly<Record<string, ContentGlobalReader<unknown>>>;

  constructor(
    aboutUs: AboutUsService,
    customizedSolutions: CustomizedSolutionsService,
    qualityCertifications: QualityCertificationsService,
    contactUs: ContactUsService,
    private readonly localeResolution: LocaleResolutionService,
    faqPage: FaqPageService,
    structural: StructuralContentService,
    requestAQuote: RequestAQuoteService,
  ) {
    this.readers = {
      ...Object.fromEntries(
        (
          [
            "home",
            "products-landing",
            "export-logistics",
            "contact-page",
            "product-finder",
            "header",
            "footer",
          ] as const
        ).map((scope) => [
          scope,
          { find: (locale: ResolvedLocale) => structural.read(scope, locale) },
        ]),
      ),
      "about-us": aboutUs,
      "customized-solutions": customizedSolutions,
      "quality-certifications": qualityCertifications,
      "contact-us": contactUs,
      "faq-page": faqPage,
      "request-a-quote": requestAQuote,
    };
  }

  /**
   * ── The one 404 this endpoint may answer ──────────────────────────────────
   *
   * An unrecognised name, and nothing else. A recognised Global with nothing published answers 200
   * with `available: false`. The two conditions read alike from a distance and are not alike at
   * all: one says the API serves no such resource, the other says an editor has not published one
   * yet, and only the first is a fact about the URL.
   */
  @Get(":name")
  async findOne(
    @Param("name") name: string,
    @Query() query: LocaleQuery,
  ): Promise<ResponseWithMeta<ServedGlobal>> {
    const reader = Object.prototype.hasOwnProperty.call(this.readers, name)
      ? this.readers[name]
      : undefined;

    if (reader === undefined) {
      throw new ApiException(HttpStatus.NOT_FOUND, ErrorCode.NotFound, UNKNOWN_GLOBAL_MESSAGE);
    }

    const locale = await this.localeResolution.resolve(query.locale);
    const { response, localeFallback } = await reader.find(locale);

    return withMeta(response as ServedGlobal, localeFallback ? { localeFallback: true } : {});
  }
}
