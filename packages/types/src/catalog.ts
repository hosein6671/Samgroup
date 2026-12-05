/**
 * The catalog resources' wire shapes — API_CONTRACT_FINAL.md §2.3.
 *
 * Shared rather than declared inside `apps/web` so the frontend client and any later consumer
 * read one declaration. The same caveat as `api.ts` applies: `apps/api` keeps its own DTOs and is
 * untouched in this gate, so this is a transcription of the contract, not `tsc`-enforced
 * agreement with the backend.
 */

import type { SeoFields } from "./seo";

/**
 * One category, as `GET /categories` and `GET /categories/:slug` both serve it.
 *
 * `name` and `slug` carry the REQUESTED locale's values, resolved server-side from
 * `content_translations`; the row's own columns hold the default locale
 * (INTERNATIONALIZATION_STRATEGY.md §3). A category is therefore reachable at a translated slug
 * and answers with the same `id` — which is why `id`, not `slug`, is the join key, while `slug`
 * in the DEFAULT locale is the canonical Product Family identifier (ADR-009 §1).
 *
 * ── `seo` is deliberately not modelled ──────────────────────────────────────
 *
 * `GET /categories/:slug` additionally carries `seo: SeoFields` (§2.3) — `GET /categories` does
 * not. It is absent here on purpose rather than by oversight: consuming it is explicitly out of
 * scope for the first integration gate, extra JSON properties do not affect parsing, and a
 * declared shape that nothing reads is surface that can drift unnoticed. It is added, with
 * `SeoFields` from this same package, by the gate that consumes it.
 */
export type CategoryResponse = {
  id: string;
  name: string;
  /** The requested locale's slug. In the default locale this is the canonical family identifier. */
  slug: string;
  /** Null for a top-level category — the six Product Families the site is built around. */
  parentId: string | null;
  /**
   * The Admin-managed "process" photograph for the family page's v2 photography slot — `null`
   * when nothing has been uploaded yet, in which case the page renders its own labelled
   * placeholder. Populated by `GET /categories/:slug` (the one caller this gate has); absent
   * from `GET /categories`' list rows on the wire, same as `seo` above.
   */
  processImage: { id: string; url: string; altText: string | null } | null;
};

/**
 * One row of `GET /products` — API_CONTRACT_FINAL.md §2.7, transcribed from `apps/api`'s own
 * `ProductListItemResponse` field for field.
 *
 * `name`, `slug` and `description` carry the REQUESTED locale's values, resolved server-side from
 * `content_translations`, on the same fallback rule as `CategoryResponse`.
 *
 * ── What the list deliberately does NOT carry ───────────────────────────────
 *
 * **No `segments`, no `productType`, no `specifications`, no full `images` gallery, no `seo`.**
 * All are `GET /products/:slug` fields and the backend's `PRODUCT_SELECT` is explicit that the
 * list stays without them — taxonomy because ADR-008 made `?segment=`/`?productType=` list-only
 * *filters* rather than list *fields*, the rest because a card renders one photo and a summary,
 * not a gallery or a technical sheet. A consumer that needs a product's Segments, or its full
 * image set, reads the detail endpoint; widening this shape further is a backend gate, not a
 * frontend one.
 *
 * `featuredImage` is the one exception: the product's PRIMARY image only, fetched as one batched
 * query for the whole page (`MediaService.findPrimaryProductImages`) rather than a join per row —
 * `null` for a product with no approved image yet, which a card renders as its placeholder glyph.
 *
 * `createdAt` is modelled because it is on the wire and this type claims to be the row. Nothing in
 * `apps/web` reads it yet — the list is served in the API's default `name` order.
 */
/** A product's application group within its family (ADR-029). */
export type ProductApplicationGroupResponse = {
  slug: string;
  name: string;
  sortOrder: number;
};

export type ProductListItemResponse = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** The owning category's id — never its slug. Join key, not a route segment. */
  categoryId: string;
  featuredImage: ProductImageResponse | null;
  /**
   * The machine or application group within the product's family (ADR-029), localized; null when
   * the product has none. `sortOrder` orders groups within the family.
   */
  applicationGroup: ProductApplicationGroupResponse | null;
  /** ISO 8601. */
  createdAt: string;
};

/**
 * One Segment a product belongs to — ADR-007 §4, where Segment ↔ Product is many-to-many.
 *
 * `name` and `slug` only, and the omissions are the backend's decision rather than this file
 * declaring less than the wire carries: the internal id is withheld because a Segment is a
 * navigation/facet axis and never URL ancestry, and `sortOrder` is withheld because it decides the
 * order of the array and has no meaning once the array is ordered.
 */
export type ProductSegmentResponse = {
  name: string;
  slug: string;
};

/** A product's PRIMARY Product Type — single-valued in v2, and null while no ProductType row is approved. */
export type ProductTypeResponse = {
  name: string;
  slug: string;
};

/**
 * A Specification's grade facet, when the fact belongs to one grade of the product rather than
 * to the product as a whole. `label` is the source's exact wording, verbatim. `gradeSystem` is
 * null when the label has not been safely classified against `sae`/`iso_vg`/`nlgi` yet.
 */
export type ProductSpecificationGradeResponse = {
  label: string;
  gradeSystem: "sae" | "iso_vg" | "nlgi" | null;
};

/** The shape of a normalized value — never what the property is. Null on every legacy row. */
export type ProductSpecificationValueType =
  "point" | "range" | "minimum" | "maximum" | "text" | "report_only" | "code" | "pair";

/**
 * One `Specification` row, returned verbatim.
 *
 * `Specification` is not one of the entity types `content_translations` covers, so there is no
 * translated form — these values read the same in every locale.
 *
 * `value` is always the correct printed text (the `specifications_normalized_complete` CHECK
 * guarantees a non-empty `displayValue` on every typed row) — a caller never reconstructs one
 * from the numeric fields below. Those exist so a caller can distinguish WHAT KIND of value a
 * row is — a single reading, a floor, a ceiling, a range, or a coupled pair — never to re-derive
 * its text. `numericMin`/`numericMax`/`pairFirst`/`pairSecond` are decimal strings, never
 * JavaScript numbers: `numeric(20,6)` does not fit in a double.
 *
 * `method`, `qualifier` and `resultBasis` mirror the API's own `v_specification_public`
 * allow-list. `qualifier` is the test CONDITION a numeric column cannot express — distinct from
 * `method`, and never merged into it. `resultBasis` is never null — the column defaults to
 * `unspecified` rather than imply a claim the source never made. `grade` is null for a
 * Product-level fact.
 */
export type ProductSpecificationResponse = {
  id: string;
  key: string;
  value: string;
  unit: string | null;
  method: string | null;
  qualifier: string | null;
  resultBasis: "average" | "typical" | "specification_limit" | "measured" | "unspecified";
  valueType: ProductSpecificationValueType | null;
  numericMin: string | null;
  numericMax: string | null;
  pairFirst: string | null;
  pairSecond: string | null;
  grade: ProductSpecificationGradeResponse | null;
};

/**
 * One public product image.
 *
 * "Public" is expressed by the API as `type = image`, not by a visibility flag: COA, SDS, TDS and
 * every other document are `file`/`document` rows and are excluded by that filter, which is why a
 * consumer can render this array without having to check anything itself.
 */
export type ProductImageResponse = {
  id: string;
  url: string;
  altText: string | null;
};

/**
 * One `ProductGrade` of a Product, independent of whether any Specification attached to it has
 * been approved yet. `id` is on the wire — unlike `ProductSegmentResponse`/`ProductTypeResponse`
 * — because a grade selector needs a stable value to select by, and a Specification's own
 * `grade` facet carries no id to correlate back to one of these. `hasApprovedData` is the one
 * fact this type adds: whether at least one approved Specification exists for this grade. A
 * grade may appear here with `hasApprovedData: false` — the grade a selector must still show,
 * marked as under review, never silently omitted.
 */
export type ProductGradeSummaryResponse = {
  id: string;
  label: string;
  gradeSystem: "sae" | "iso_vg" | "nlgi" | null;
  hasApprovedData: boolean;
};

/**
 * One product, as `GET /products/:slug` serves it — API_CONTRACT_FINAL.md §2.3, transcribed from
 * `apps/api`'s own `ProductDetailResponse` field for field.
 *
 * `name`, `slug` and `description` carry the REQUESTED locale's values; so do `category`,
 * `segments` and `productType`, each resolved through the same `content_translations` overlay. When
 * any of them fell back to the default locale the response says so in `meta.localeFallback` — which
 * is envelope metadata rather than a field here, and is surfaced by the client alongside the record.
 *
 * ── What is on the wire and is NOT declared ─────────────────────────────────
 *
 * `createdAt` is on this endpoint and is modelled, because this type claims to be the record.
 * Nothing else is omitted: unlike `CategoryResponse`, whose `seo` block is deliberately unmodelled
 * until a gate consumes it, this shape is declared complete because the Product Detail page reads
 * across most of it and a half-declared record would invite the next reader to guess.
 *
 * `seo` is declared and **not yet consumed** — the page's `generateMetadata` reads `name` and
 * `description` directly. Wiring `SeoFields` through to the Metadata API is the SEO gate's work,
 * and doing it here would be that gate arriving early.
 */
export type ProductEditorialSections = {
  applications: { title: string; description: string }[];
  features: { title: string; description: string }[];
  faq: { question: string; answer: string }[];
};

export type ProductDetailResponse = {
  /**
   * Published editorial sections for the requested locale, or the default locale's when that
   * locale has none (ADR-027 §4); absent until first publication in either.
   */
  editorial?: ProductEditorialSections;
  /** The locale `editorial` is actually written in. Present exactly when `editorial` is. */
  editorialLocale?: string;
  editorialDirection?: "ltr" | "rtl";
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** ISO 8601. */
  createdAt: string;
  /** The owning Product Family, localized in the same request rather than a second round trip. */
  category: CategoryResponse;
  /** Ordered by the Segment's publishing order. Empty when the product belongs to no Segment. */
  segments: ProductSegmentResponse[];
  /** Null when the product has no primary Product Type — the state of every row in Phase 1. */
  productType: ProductTypeResponse | null;
  /**
   * The machine or application group within the product's family (ADR-029), localized; null when
   * the product has none. `sortOrder` orders groups within the family.
   */
  applicationGroup: ProductApplicationGroupResponse | null;
  /** Ordered by the grade's publishing order. Empty for a leaf product whose one distinguishing
   * grade is already in its own name rather than a separate `ProductGrade` row — this catalog
   * uses both conventions, and an empty array here means the second one, not a data gap. */
  grades: ProductGradeSummaryResponse[];
  specifications: ProductSpecificationResponse[];
  images: ProductImageResponse[];
  seo: SeoFields;
};
