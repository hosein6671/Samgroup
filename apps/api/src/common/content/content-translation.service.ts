import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../prisma/prisma.service";
import type { Prisma, TranslationStatus } from "../../prisma/generated/client";

import type { ContentEntityType } from "./content-entity-type";
import type { ResolvedLocale } from "../locale/resolved-locale";

/**
 * Rows with the requested locale overlaid, plus whether anything was left untranslated.
 *
 * API_CONTRACT_FINAL.md §3 requires `meta.localeFallback` on the response, and composing the
 * envelope is the controller's job — so the flag travels beside the data rather than inside it.
 */
type LocalizedRows<T> = {
  rows: T[];
  localeFallback: boolean;
};

/**
 * The one implementation of `content_translations` reads, shared by every module that serves
 * Prisma-owned localized content (Category, Product, BlogPost).
 *
 * It lives in `common/` rather than in a feature module because it is request-handling policy
 * — the §3 fallback contract — not ownership of an entity. It reads `content_translations`
 * directly and no other table: that table has no owning module, it is a generic sidecar to
 * whichever entity a caller names through `ContentEntityType`.
 *
 * What it deliberately does NOT do is decide which fields are translatable. The caller passes
 * them, because `content_translations.field` is an unconstrained string and only the module
 * that owns an entity knows which of its columns have translation rows.
 */
@Injectable()
export class ContentTranslationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Overlays the requested locale's translations onto default-locale rows.
   *
   * One query for the whole page, never one per row: the N+1 this avoids is six queries for a
   * category list and up to `limit` queries for a product page.
   *
   * A field with no translation row keeps the base row's value and raises `localeFallback` —
   * but only when the base actually holds something. A column that is null in the default
   * locale too (`Product.description`) has nothing to fall back TO, and reporting it as a
   * fallback would make the frontend offer a "not yet translated" notice for content that
   * does not exist in any locale.
   */
  async localize<T extends { id: string }>(
    entityType: ContentEntityType,
    rows: T[],
    fields: readonly (keyof T & string)[],
    locale: ResolvedLocale,
    fallbackFields: readonly (keyof T & string)[] = fields,
  ): Promise<LocalizedRows<T>> {
    // The default locale's values are the rows themselves, so there is nothing to look up and
    // nothing that can fall back.
    if (locale.isDefault || rows.length === 0 || fields.length === 0) {
      return { rows, localeFallback: false };
    }

    const translations = await this.prisma.contentTranslation.findMany({
      where: {
        entityType,
        entityId: { in: rows.map((row) => row.id) },
        locale: locale.code,
        field: { in: [...fields] },
      },
      select: { entityId: true, field: true, value: true },
    });

    const byEntity = new Map<string, Map<string, string>>();

    for (const translation of translations) {
      const values = byEntity.get(translation.entityId) ?? new Map<string, string>();

      values.set(translation.field, translation.value);
      byEntity.set(translation.entityId, values);
    }

    let localeFallback = false;

    const localized = rows.map((row) => {
      const values = byEntity.get(row.id);
      const translated = { ...row };

      for (const field of fields) {
        const value = values?.get(field);

        if (value === undefined) {
          if (fallbackFields.includes(field) && row[field] !== null && row[field] !== undefined) {
            localeFallback = true;
          }

          continue;
        }

        // `keyof T & string` keeps callers honest about which fields they name, but TypeScript
        // cannot prove a generic indexed property accepts a string, so the write goes through
        // a plain record view of the same object.
        (translated as Record<string, unknown>)[field] = value;
      }

      return translated;
    });

    return { rows: localized, localeFallback };
  }

  /**
   * The entity a locale-specific slug names — API_CONTRACT_FINAL.md §2.3, where `:slug` is
   * "the locale-specific slug resolved via ContentTranslation".
   *
   * Null means this locale has no such translated slug; the caller decides whether to fall
   * back to the base row's own slug, because a translated slug and a default-locale slug are
   * looked up in different tables and only the owning module knows the second one.
   */
  async findEntityIdBySlug(
    entityType: ContentEntityType,
    slug: string,
    locale: ResolvedLocale,
  ): Promise<string | null> {
    const translation = await this.prisma.contentTranslation.findFirst({
      where: { entityType, locale: locale.code, field: "slug", value: slug },
      select: { entityId: true },
    });

    return translation?.entityId ?? null;
  }

  /**
   * Every ACTIVE locale that carries a real translated slug for one entity, ordered by code.
   *
   * The raw material for `hreflang` alternates (INTERNATIONALIZATION_STRATEGY.md §4). `slug`
   * is the field that decides, not `name`: an alternate exists to name a distinct crawlable
   * URL, and a locale with a translated name but no translated slug has no separate URL to
   * point at — it resolves to the default-locale path, which is the same page.
   *
   * `localeRef: { isActive: true }` filters through the relation `content_translations`
   * already has, so this stays one query and this service keeps reading nothing but its own
   * table. Deactivating a language must not leave `hreflang` advertising paths the site no
   * longer serves — and §4 would rather omit a locale than point a crawler at a dead one.
   *
   * The default locale is absent from the result by construction: its slug is the entity's
   * own column, not a `content_translations` row. The caller supplies it, because only the
   * module that owns the entity can read that column.
   */
  /** Reviewed, nonblank description locales: evidence for same-slug Product alternates. */
  async findReviewedDescriptionLocales(
    entityType: ContentEntityType,
    entityId: string,
  ): Promise<string[]> {
    return (await this.findReviewedDescriptions(entityType, [entityId])).map((row) => row.locale);
  }

  async findReviewedDescriptions(
    entityType: ContentEntityType,
    entityIds: string[],
  ): Promise<{ entityId: string; locale: string }[]> {
    if (!entityIds.length) return [];
    const rows = await this.prisma.contentTranslation.findMany({
      where: {
        entityType,
        entityId: { in: entityIds },
        field: "description",
        translationStatus: "HUMAN_REVIEWED",
        localeRef: { isActive: true },
      },
      select: { entityId: true, locale: true, value: true },
    });
    return rows
      .filter((row) => row.value.trim())
      .map(({ entityId, locale }) => ({ entityId, locale }));
  }

  async findTranslatedSlugs(
    entityType: ContentEntityType,
    entityId: string,
  ): Promise<{ locale: string; slug: string }[]> {
    const rows = await this.prisma.contentTranslation.findMany({
      // The scalar half matches @@index([entityType, entityId]); `localeRef` becomes a join
      // against `locales`, which is a six-row table.
      where: { entityType, entityId, field: "slug", localeRef: { isActive: true } },
      // Ordered so two requests for the same entity emit alternates in the same order —
      // `content_translations` has no natural ordering column.
      orderBy: { locale: "asc" },
      select: { locale: true, value: true },
    });

    return rows.map((row) => ({ locale: row.locale, slug: row.value }));
  }

  /**
   * The same read as `findTranslatedSlugs`, for MANY entities at once — the sitemap's raw
   * material (`GET /seo/sitemap-entries`), where the per-entity form would mean one query per
   * category.
   *
   * Identical rules, and for the identical reasons: `field: "slug"` because an entry exists to
   * name a distinct crawlable URL and a locale with a translated name but no translated slug
   * has none; `localeRef: { isActive: true }` because deactivating a language must not leave a
   * sitemap advertising paths the site no longer serves; and the default locale absent by
   * construction, since its slug is the entity's own column rather than a row here.
   *
   * `entityId` travels back in each row — with many entities in flight the caller can no longer
   * infer it from the call.
   */
  async findTranslatedSlugsForEntities(
    entityType: ContentEntityType,
    entityIds: string[],
  ): Promise<{ entityId: string; locale: string; slug: string }[]> {
    if (entityIds.length === 0) {
      return [];
    }

    const rows = await this.prisma.contentTranslation.findMany({
      where: {
        entityType,
        entityId: { in: entityIds },
        field: "slug",
        localeRef: { isActive: true },
      },
      // `content_translations` has no natural ordering column, and the caller emits rows in the
      // order they arrive — this is what makes two requests produce the same sitemap.
      orderBy: [{ entityId: "asc" }, { locale: "asc" }],
      select: { entityId: true, locale: true, value: true },
    });

    return rows.map((row) => ({ entityId: row.entityId, locale: row.locale, slug: row.value }));
  }

  /**
   * Entities whose translated text contains `query` — the localized half of `GET /products?q=`
   * (§2.7). Without it, a Persian search term could only ever match the English base row.
   *
   * Case-insensitive `contains`, matching the base-row search the caller pairs this with.
   * Never called for the default locale: those values live on the entity's own columns and
   * `content_translations` holds no rows for them.
   */
  async findEntityIdsByTranslatedValue(
    entityType: ContentEntityType,
    fields: readonly string[],
    query: string,
    locale: ResolvedLocale,
  ): Promise<string[]> {
    const matches = await this.prisma.contentTranslation.findMany({
      where: {
        entityType,
        locale: locale.code,
        field: { in: [...fields] },
        value: { contains: query, mode: "insensitive" },
      },
      select: { entityId: true },
      distinct: ["entityId"],
    });

    return matches.map((match) => match.entityId);
  }

  /** One translated field's stored value, or null when the locale has none (ADR-027 editor). */
  async readField(
    entityType: ContentEntityType,
    entityId: string,
    locale: string,
    field: string,
  ): Promise<string | null> {
    const row = await this.prisma.contentTranslation.findUnique({
      where: { entityType_entityId_locale_field: { entityType, entityId, locale, field } },
      select: { value: true },
    });
    return row?.value ?? null;
  }

  /**
   * Writes, or removes, one translated field inside the caller's transaction (ADR-027 §3).
   *
   * An empty value removes the row instead of storing "": an absent translation is what the
   * read path already treats as "fall back to the default locale", and an empty string would
   * instead publish a blank field.
   */
  async publishField(
    entityType: ContentEntityType,
    entityId: string,
    locale: string,
    field: string,
    value: string,
    translationStatus: TranslationStatus,
    tx: Prisma.TransactionClient,
    reviewer?: { id: string; email?: string },
  ): Promise<void> {
    const where = { entityType_entityId_locale_field: { entityType, entityId, locale, field } };
    if (value.trim() === "") {
      await tx.contentTranslation.deleteMany({ where: { entityType, entityId, locale, field } });
      return;
    }
    const previous = reviewer ? await tx.contentTranslation.findUnique({ where }) : null;
    const translated = await tx.contentTranslation.upsert({
      where,
      create: { entityType, entityId, locale, field, value, translationStatus },
      update: { value, translationStatus },
    });
    if (reviewer && (!previous || previous.translationStatus !== translationStatus)) {
      await tx.statusHistory.create({
        data: {
          entityType: "ContentTranslation",
          entityId: translated.id,
          fromStatus: previous?.translationStatus.toLowerCase() ?? null,
          toStatus: translationStatus.toLowerCase(),
          changedById: reviewer.id,
          changedByEmailSnapshot: reviewer.email,
        },
      });
    }
  }
}

export type { LocalizedRows };
