# ADR-033: Localized Blog editorial drafts, publication and SEO

## Status

**Accepted, 30 November 2026.** The owner reviewed this proposal and explicitly instructed local
implementation. Related contract documentation, additive migrations, application code and local
validation are authorized. Production migration execution, publication, activation and deployment
remain separate operations under `AGENTS.md` section 4.

**Amends:** [ADR-025](./ADR-025-versioned-blog-editorial-drafts.md), adding a
non-default-locale editorial path alongside the existing default-locale draft. It closes the Blog
preparation gap identified in [ADR-029](./ADR-029-five-language-technical-readiness.md). Blog
ownership stays in Prisma / `sam_platform`; Payload gains no Blog collection or responsibility.

## Context

Local source inspection on 30 November 2026 found:

- `BlogPost` is the default-locale published projection. `BlogEditorialDraft` has one row per
  article and no locale dimension. The Admin editor saves title, slug, body, category, tags and
  SEO through `BlogAdminService`, with a revision check and a serializable publication transaction.
- Public reads already overlay `ContentTranslation` fields `title`, `slug` and `content`. There
  is no locale-aware editorial write path for those fields. Writing translation rows directly
  would bypass draft privacy, revision checks and the publication audit.
- `SeoMeta` already supports `(entityType, entityId, locale)`, but the Blog editorial methods in
  `SeoService` currently read/write English. Public Blog detail has no `SeoFields` property, as
  explicitly deferred by `API_CONTRACT_FINAL.md` section 2.3a.
- The public article metadata emits a canonical without translation alternates. The language
  switcher currently replaces the locale prefix, which cannot resolve a different translated slug.
  The Web sitemap enumerates default-locale articles rather than reviewed article translations.
- `BlogCategory` and `BlogTag` are intentionally non-localized (`DATA_MODEL.md` notes). Their
  vocabulary and media ownership are separate from article title/body translation.

These are source-inspection findings, not a new production audit. The deployed commit, data,
publication state and migration history have not been verified in this stage.

## Decision

### 1. Preserve the default-locale path and shared article identity

English remains the default. `BlogPost` and `BlogEditorialDraft` retain their current meaning,
keys and existing records. Default-locale create/save/publish behavior remains governed by ADR-025.
Completed Persian copy is an editorial translation input, not a new default or Admin reference
language. No article content is generated or imported during technical preparation.

Translations attach to an existing article. Article identity, base slug, category, tag membership,
author, media selection and the original publication date are shared. The translation editor
shows that shared information read-only and does not expose controls that write it. It does not
create another `BlogPost`, another article route hierarchy, or a Payload record per language.

### 2. Add an independent working draft for each non-default locale

Add a Prisma-owned `BlogEditorialLocalization` table, `blog_editorial_localizations`:

| Field                  | Meaning                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `blog_post_id`         | UUID FK to `blog_posts.id`, delete cascade                                                             |
| `locale`               | FK to `locales.code`, delete restrict / update cascade                                                 |
| `revision`             | Nonnegative integer concurrency token, initially zero                                                  |
| `content`              | JSON working snapshot: title, Markdown body, SEO input and draft translation status                    |
| `translation_status`   | Existing `translation_status` enum, describing the published translation; draft saves do not change it |
| `published_at`         | Nullable timestamp of first publication of this translation                                            |
| `published_updated_at` | Nullable timestamp of its latest successful publication                                                |
| `updated_at`           | Timestamp of the latest draft/publication write, never used as public translation freshness            |

The composite primary key is `(blog_post_id, locale)`. Publication timestamps are both null
before first publication, and both present afterwards. The database rejects default-locale rows
and prevents making a locale the default while it has localization rows, following the invariant
already used for Product localizations. This is additive: no existing default or translated
content is moved, rewritten, deleted or automatically marked reviewed.

`ContentTranslation` remains the only published store for translated `BlogPost.title` and
`BlogPost.content`. The new table stores the working copy and publication evidence, not a second
public body snapshot. Existing localized slug reads remain compatible; see section 4.

### 3. Validate and publish through the existing authorized Blog service

Extend the existing protected `GET /admin/blog/posts/:id` with `?locale=` and
`PATCH /admin/blog/posts/:id` with an optional body `locale`. An omitted or default locale keeps
the current contract. Resolve the locale through the active Locale service, never a second list
in Blog code. These are proposed contract changes until their Documentation gate is approved.

The non-default edit accepts only `revision`, `action`, `locale`, and localized content comprising
`title`, `content`, `seo` and `translationStatus`. Reject unknown/shared fields rather than
silently ignoring them. Preserve existing text-length, Markdown, URL and nested SEO validation.
A new translation starts with empty fields and a machine-draft status; it must not silently copy
default-language text into fields presented as translated.

- **Save draft:** advance only that locale's working revision and draft snapshot, with an audit
  event. Published translation rows, review status, SEO and publication timestamps do not change.
- **Publish:** inside one SERIALIZABLE transaction, check the locale revision and base article's
  published state; write title and body translation rows, their review statuses, locale SEO,
  publication timestamps, revision and audit event together. Preserve the translation's first
  `published_at` when republishing. Record changed review statuses through `StatusHistory` with
  the authenticated actor and the existing actor-email snapshot convention.
- A never-published or future-scheduled base article may have translation drafts, but cannot
  publish or publicly serve a translation. Its existing public 404 policy applies to every locale.
- A stale revision or serialization conflict is a 409 with no partial publication. A save in one
  language must not advance another language's revision or overwrite its draft.

Admin and Content Manager keep their existing Blog permissions. Audit events reuse the existing
`blog.draft_saved` / `blog.published` names with bounded locale metadata. No browser token, direct
database access, new role, generic translation writer or authorization bypass is introduced.

### 4. Preserve URLs and do not introduce translated-slug writes

Canonical article URLs remain `/{locale}/insights/{slug}`. The localized editor cannot change
`slug`; new translations use the article's existing base slug in that locale. The default editor's
existing base-slug editing behavior is unchanged. No Product slug registry is reused for Blog.

Preserve existing `ContentTranslation` slug rows and their read behavior. When one exists, use
that entity's existing localized slug as its destination; otherwise use the base slug. Before
advertising a destination as an alternate, the Blog service must establish that it resolves to
the same published article under the current resolver. Omit ambiguous/shadowed destinations and
report the conflict to staff; never switch the reader to another article. Automated slug repair,
new translated-slug writes, redirects and a Blog slug-namespace redesign need their own decision.

### 5. Public reads, metadata and sitemap use published evidence

New translations publish title and body atomically. Existing legacy translation rows remain
readable without a migration backfill or an invented review status. For partial legacy content,
fallback remains field-specific and must not become evidence of a complete translation.

Add actual served-language fields `titleLocale` and `contentLocale` to Blog detail so Web can
annotate mixed/fallback text accurately. Absence of a translated slug alone is not missing
editorial content; compute `meta.localeFallback` from served title/body. Existing shared category
and tag labels are not new translated entities. Never expose draft JSON or a working revision in
public responses.

Public `publishedAt` remains the original article's publication date. A translated response's
`updatedAt` comes from its last publication, not from a later draft save. Legacy rows without a
translation publication timestamp retain the base timestamp; do not invent one.

Close the public SEO deferral by adding `SeoFields` to article detail, read through `SeoService`
for the requested locale. Metadata, canonical, robots, social cards and Article JSON-LD consume
that result while respecting the existing global indexing gate. The rollout must remain compatible
with an older response lacking the additive fields; clients do not fabricate translation evidence.

An alternate requires an active locale, a published base article, nonblank published title/body
translation rows both marked `human_reviewed`, and an unambiguous URL for that same article.
`machine_draft` publication remains allowed for Blog under the hybrid policy, but is not advertised
as a reviewed alternate. Legacy rows qualify only from their real field-level review statuses.
Default-language content uses the existing published base record as evidence.

The switcher receives entity-specific destinations from the API's alternate evidence. When no
target translation can be established, it uses the target locale's home page. It does not guess
a localized slug by replacing a prefix.

Extend `GET /seo/sitemap-entries` to include eligible `BlogPost` locales through a Blog service
interface; SEO never reads Blog-owned models directly. Apply per-locale noindex/canonical policy,
and align entries with actual publication evidence. Web consumes those entries without duplicate
default-locale URLs or an English-only enumeration as the authority for translated articles.

## Consequences and limits

Every non-default language can have an independent article working copy without modifying current
published articles or another language's work. Publication stays atomic and auditable. No full
immutable revision archive, per-locale scheduling/unpublish operation, Blog category/tag
localization, per-locale media store, bulk Blog import or new search filter is added. Those features
must not be described as completed by this preparation.

Support follows active Locale data, including `fa/ar/hi/fr`, rather than embedding those four codes
in the new Blog services. Activation, actual translations, human review, production migrations and
deployment remain separate operations. Rollback after translation writes must preserve data;
dropping the new store is not a lossless rollback plan.

## Alternatives considered

- **Publish directly to ContentTranslation.** Rejected: it makes unfinished translations public
  and bypasses revision-controlled publication.
- **Add locale to the existing BlogEditorialDraft primary key.** Rejected: it changes the live
  default-locale draft identity and existing clients for no benefit over additive storage.
- **Store all locales inside one draft JSON/revision.** Rejected: unrelated translators contend
  on the same revision and can overwrite each other's work.
- **Store another published article body in the new table.** Rejected: ContentTranslation already
  owns the public translation; duplicating it creates competing publication sources.
- **Move Blog to Payload or create one BlogPost per language.** Rejected: both change established
  ownership or article identity and duplicate shared relationships.
- **Include translated-slug authoring in this gate.** Deferred: namespace conflicts and redirect
  behavior require a separate bounded decision, not an incidental translation-field change.

## Implementation gates

1. **Documentation:** accept this ADR, then approve precise updates to `DATA_MODEL.md`,
   `API_CONTRACT_FINAL.md` and the relevant i18n/SEO documentation before implementation.
2. **Database:** list the schema and new migration files; add localization storage and constraints;
   verify migration of a populated disposable database with existing English and legacy translations.
3. **Backend:** list Blog DTO/controller/service, SEO helper, sitemap/audit and test changes; implement
   locale-aware draft/publication/read contracts through owning service interfaces.
4. **Frontend:** list Admin editor/schema/action, Blog wire validation, article template/metadata,
   language navigation, sitemap and test changes. Retain the English Admin reference behavior and
   protect unsaved edits during language switching.
5. **Validation:** test draft privacy, rollback on failed publication, concurrent/stale revisions,
   locale independence, legacy partial fallback and language attributes, unknown/inactive locales,
   unpublished/scheduled base articles, reviewed alternates, noindex/canonical rules, ambiguous
   legacy slugs and publication-only freshness. Check five-language routes and mobile/desktop UI.
6. **DevOps:** separately reconcile deployed state, backups and migration/recovery steps; build the
   Linux package and obtain production-operation approval. No staging environment is introduced.

Before each implementation gate, report its exact intended files and obtain approval. Acceptance
of the design is not a report that code exists or that the deployed SAM Group Platform is ready.

## Local implementation evidence — 30 November 2026

The approved local implementation now includes `BlogEditorialLocalization` and migration
`20261130150000_localized_blog_editorial`, locale-aware Blog Admin validation/editing, atomic
publication, actual title/body language annotations, reviewed and resolvable alternates, locale SEO,
publication timestamps, and Blog-owned sitemap candidates. The default locale and existing Persian
content were not changed. Shared category/tag/media identity stays outside translation writes.

**Tested:** all preceding Prisma migrations were applied to a newly created, isolated PostgreSQL 18
database. A synthetic published English article and legacy Persian title were inserted before the
new migration; SQL fingerprints of both existing records were identical afterward. No production
database was used. The database test URL is opt-in and its database name must match
`sam_platform_disposable_*`.

| Executed command                                                                                                            | Final result                                                                         |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `pnpm --filter @sam-group/api test -- --runInBand` with the disposable Blog test URL                                        | 105 suites / 1,961 tests passed; 11 suites / 315 environment-dependent tests skipped |
| `pnpm --filter @sam-group/api test -- --runInBand src/modules/blog/blog-localization.integration.spec.ts` with the same URL | 15 PostgreSQL tests passed                                                           |
| `pnpm --filter @sam-group/web test`                                                                                         | 113 files / 1,956 tests passed                                                       |
| `pnpm --filter @sam-group/api type-check`                                                                                   | Passed                                                                               |
| `pnpm --filter @sam-group/web type-check`                                                                                   | Passed                                                                               |
| `pnpm lint`                                                                                                                 | Passed without warnings                                                              |
| `pnpm exec prisma validate`                                                                                                 | Passed                                                                               |
| `git diff --check`                                                                                                          | Passed                                                                               |

The render tests cover all five language codes and distinct title/body/TOC language attributes on
partial translations. They are server-rendered markup tests, not browser layout approval.

An intermediate added test attempted duplicate translated slug data and failed with
`Unique constraint failed on the fields: (entity_type, locale, value)`. The pre-existing
`content_translations_unique_slug` index in `0_init/migration.sql` rejects that state. The test now
asserts that rejection; no constraint was weakened. A translated slug shadowing another article's
base slug remains a separate tested case and is omitted from alternates/sitemap evidence.

**Not tested in this gate:** live deployment/migration, real editorial content, browser layout of the
new Blog editor/article at mobile and desktop sizes, and Linux production packaging. The earlier
Windows standalone packaging check failed with `EPERM: operation not permitted, symlink`; that is
not a successful production build and was not bypassed. Production readiness and the statement
“only translation and content remain” still require the outstanding validation and DevOps gates.
