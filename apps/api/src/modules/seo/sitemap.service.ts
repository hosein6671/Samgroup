import { LocalesService } from "../localization/locales.service";
import { CategoryContentService } from "../content/category-content.controller";
import { Injectable, Logger } from "@nestjs/common";

// Value imports, not `import type`: emitDecoratorMetadata writes constructor parameter types
// into design:paramtypes at runtime, and a type-only import erases to nothing.
import { ContentEntityType } from "../../common/content/content-entity-type";
import { ContentTranslationService } from "../../common/content/content-translation.service";
import { LocaleResolutionService } from "../../common/locale/locale-resolution.service";
import { PrismaService } from "../../prisma/prisma.service";
import { CategoriesService } from "../catalog/categories.service";
import { BlogPostsService } from "../blog/blog-posts.service";
import { ProductsService } from "../catalog/products.service";

import type { SitemapEntryResponse } from "./dto/sitemap-entry.response";

/**
 * The site-wide sitemap read — API_CONTRACT_FINAL.md §2.8, §3 ("one entry per entity per
 * translated locale").
 *
 * Separate from SeoService for the same reason RedirectsService is: that service describes one
 * entity's metadata for one request, while this enumerates every indexable entity across every
 * locale and is scoped to no entity at all.
 *
 * WHAT IS NOT HERE, and why:
 *
 * - **Structural pages** (`/about-us`, `/faq`, the legal pages, …). Their URLs are fixed
 *   English segments in `apps/web`'s route tree (FRONTEND_ARCHITECTURE.md §2) and exist in no
 *   table. Listing them here would mean hardcoding the frontend's routes into the API, and a
 *   page added to `apps/web` would then be silently missing from the sitemap.
 * Product and Blog candidates arrive through their owning service interfaces.
 * SEO applies its own publication policies without reading their database models.
 */
@Injectable()
export class SitemapService {
  private readonly logger = new Logger(SitemapService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    private readonly translations: ContentTranslationService,
    private readonly localeResolution: LocaleResolutionService,
    private readonly categoryContent: CategoryContentService,
    private readonly products: ProductsService,
    private readonly blog: BlogPostsService,
    private readonly locales: LocalesService,
  ) {}

  /**
   * Every indexable entity, once per locale it is genuinely translated into.
   *
   * Unparameterized, like `/seo/redirects` and unlike every content-bearing endpoint: the
   * consumer is `app/sitemap.ts`, which sits outside `[locale]` and produces one document
   * covering every language. A `?locale=` filter would hand it a partial sitemap.
   */
  async findEntries(): Promise<SitemapEntryResponse[]> {
    const [candidates, locale, active] = await Promise.all([
      // Read through CategoriesService, not `prisma.category`: `categories` belongs to the
      // Catalog module and ARCHITECTURE.md §Modules routes cross-module access through the
      // owning module's service interface.
      this.categories.findSitemapCandidates(),
      // The platform default's code, resolved from the `Locale` table rather than assumed to
      // be "en". `resolve()` with no argument is precisely this endpoint's case — a request
      // that named no locale — and it already raises the bootstrap failure when no ACTIVE
      // locale carries `isDefault`. The `Locale` table is not queried here: LocaleResolution
      // reads it through LocalesService, which LocalizationModule owns.
      this.localeResolution.resolve(),
      this.locales.findActive(),
    ]);

    const entityIds = candidates.map((candidate) => candidate.id);
    // Keep independent sources parallel. A failed locale must not erase unrelated URLs
    // or expose a page whose indexing policy could not be read.
    const [productEntries, blogEntries, translated, excluded, policies] = await Promise.all([
      this.productEntries(locale.defaultCode),
      this.blogEntries(locale.defaultCode),
      entityIds.length
        ? this.translations.findTranslatedSlugsForEntities(ContentEntityType.Category, entityIds)
        : [],
      entityIds.length
        ? this.findExcludedPairs(ContentEntityType.Category, entityIds)
        : new Set<string>(),
      Promise.all(
        (entityIds.length ? active : []).map(async ({ code }) => {
          try {
            return { code, pages: await this.categoryContent.sitemapPolicies(code) };
          } catch {
            this.logger.warn(
              `Category policies unavailable for ${code}, omitting these sitemap entries`,
            );
            return { code, pages: null };
          }
        }),
      ),
    ]);

    const slugsByEntity = new Map<string, { locale: string; slug: string }[]>();

    for (const row of translated) {
      const rows = slugsByEntity.get(row.entityId) ?? [];

      rows.push({ locale: row.locale, slug: row.slug });
      slugsByEntity.set(row.entityId, rows);
    }

    const entries: SitemapEntryResponse[] = [];
    const policyByLocale = new Map(policies.map(({ code, pages }) => [code, pages]));
    const keys = new Map(candidates.map(({ id, slug }) => [id, slug]));

    for (const candidate of candidates) {
      // The default locale's slug is the entity's own column, always present, and emitted
      // first — the same ordering SeoService.buildAlternates produces, so an entity's sitemap
      // entries and its hreflang alternates cannot disagree about which locale is x-default.
      entries.push({
        entityType: ContentEntityType.Category,
        entityId: candidate.id,
        locale: locale.defaultCode,
        slug: candidate.slug,
      });

      const slugs = new Map(
        (slugsByEntity.get(candidate.id) ?? []).map((row) => [row.locale, row.slug]),
      );
      for (const { code, pages } of policies) {
        if (!slugs.has(code) && pages?.get(candidate.slug)?.translated)
          slugs.set(code, candidate.slug);
      }
      for (const [code, slug] of [...slugs].sort(([a], [b]) => a.localeCompare(b))) {
        // A `slug` translation row written FOR the default locale is skipped rather than
        // emitted twice: the base column is authoritative for that locale, and a duplicate
        // <url> is a sitemap error. Same guard as buildAlternates.
        if (code === locale.defaultCode) {
          continue;
        }

        entries.push({
          entityType: ContentEntityType.Category,
          entityId: candidate.id,
          locale: code,
          slug,
        });
      }
    }

    // Both source queries are ordered, so the result is already deterministic without a sort:
    // entities by id, and within an entity the default locale followed by the rest by code.
    return [
      ...entries.flatMap((entry) => {
        const key = keys.get(entry.entityId);
        const pages = policyByLocale.get(entry.locale);
        if (!pages) return [];
        const policy = key ? pages.get(key)?.seo : undefined;
        if (policy)
          return policy.robotsIndex
            ? [{ ...entry, ...(policy.canonicalUrl ? { canonicalUrl: policy.canonicalUrl } : {}) }]
            : [];
        return excluded.has(pairKey(entry.entityId, entry.locale)) ? [] : [entry];
      }),
      ...productEntries,
      ...blogEntries,
    ];
  }

  private async blogEntries(defaultCode: string): Promise<SitemapEntryResponse[]> {
    const candidates = await this.blog.findSitemapCandidates(defaultCode);
    if (!candidates.length) return [];
    const policies = await this.prisma.seoMeta.findMany({
      where: {
        entityType: ContentEntityType.BlogPost,
        entityId: { in: [...new Set(candidates.map((row) => row.id))] },
      },
      select: { entityId: true, locale: true, robotsIndex: true, canonicalUrl: true },
    });
    const byPair = new Map(policies.map((row) => [`${row.entityId}:${row.locale}`, row]));
    return candidates.flatMap((row) => {
      const policy = byPair.get(`${row.id}:${row.locale}`);
      if (policy?.robotsIndex === false) return [];
      return [
        {
          entityType: ContentEntityType.BlogPost,
          entityId: row.id,
          locale: row.locale,
          slug: row.slug,
          lastModified: row.lastModified,
          ...(policy?.canonicalUrl ? { canonicalUrl: policy.canonicalUrl } : {}),
        },
      ];
    });
  }

  private async productEntries(defaultCode: string): Promise<SitemapEntryResponse[]> {
    const candidates = await this.products.findEditorialSitemapCandidates(defaultCode);
    if (!candidates.length) return [];
    const policies = await this.prisma.seoMeta.findMany({
      where: {
        entityType: ContentEntityType.Product,
        entityId: { in: candidates.map((row) => row.id) },
      },
      select: { entityId: true, locale: true, robotsIndex: true, canonicalUrl: true },
    });
    const byPair = new Map(policies.map((row) => [`${row.entityId}:${row.locale}`, row]));
    return candidates.flatMap((row) =>
      row.locales.flatMap((code) => {
        const policy = byPair.get(`${row.id}:${code}`);
        if (policy?.robotsIndex === false) return [];
        return [
          {
            entityType: ContentEntityType.Product,
            entityId: row.id,
            locale: code,
            slug: row.slug,
            ...(policy?.canonicalUrl ? { canonicalUrl: policy.canonicalUrl } : {}),
          },
        ];
      }),
    );
  }

  /**
   * The (entity, locale) pairs an editor has explicitly marked `noindex`.
   *
   * A `noindex` page listed in a sitemap sends a crawler two contradictory instructions, so
   * SEO_ARCHITECTURE.md §2/§7's `robotsIndex: false` has to be honored here and not only in
   * the `<meta name="robots">` tag.
   *
   * Deliberately an EXCLUSION set built from `robotsIndex = false`, never an inclusion set
   * built from `= true`: an entity with no `seo_meta` row at all is indexable, which is what
   * `SeoService` already assumes when it normalizes a missing record to `robotsIndex: true`.
   * Inverting the query would drop every entity nobody has written SEO for — most of them.
   * (`robots_index` is NOT NULL with a `true` default in schema.prisma, so a stored NULL is
   * not reachable; only a deliberate `false` matches.)
   *
   * `seo_meta` is read directly because this module owns that table — the same read
   * RedirectsService makes of `redirects`.
   */
  private async findExcludedPairs(
    entityType: ContentEntityType,
    entityIds: string[],
  ): Promise<Set<string>> {
    const rows = await this.prisma.seoMeta.findMany({
      // Matches @@index([entityType, entityId]); `robotsIndex` narrows in memory over a set
      // that is already one row per entity per locale.
      where: { entityType, entityId: { in: entityIds }, robotsIndex: false },
      select: { entityId: true, locale: true },
    });

    return new Set(rows.map((row) => pairKey(row.entityId, row.locale)));
  }
}

/**
 * `seo_meta` is unique on (entityType, entityId, locale) and this set is already scoped to one
 * entityType, so the remaining two identify a row. A uuid contains no colon, so no two pairs
 * can collide on the joined key.
 */
function pairKey(entityId: string, locale: string): string {
  return `${entityId}:${locale}`;
}
