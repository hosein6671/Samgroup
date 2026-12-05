# ADR-032: Technical readiness for English, Persian, Arabic, Hindi and French

## Status

**Accepted, 30 November 2026.** After reviewing the proposal, the owner explicitly instructed
implementation of the technical preparation. Local implementation and validation are authorized;
production migration execution, activation, content publication and deployment are not. Work
remains incremental and reviewable under `AGENTS.md` section 4.

**Amends:** the three-language Payload configuration freeze documented in
`docs/content/PAYLOAD_CONTENT_ARCHITECTURE.md`, expanding it to the five codes below. The default
locale, database ownership, authentication, URL namespace and deployment topology stay unchanged.
ADR-027 is the separately accepted decision for localized Product editorial storage and writes.

## Context

The owner is completing Persian content. That completed content will be the editorial input for
English, Arabic, Hindi and French translations. This does not make Persian the platform default
or change the source-reference behavior of the Admin Dashboard.

The owner reports that SAM Group Platform is deployed and that the current Persian work has not
yet reached the public deployment. This session inspected the local repository only; the deployed
commit, schema, active locale rows, content and operational recovery procedure are unverified.

Local source inspection on 30 November 2026 found:

- `apps/web` generates locale routes from the NestJS Locale endpoint and sets `lang` and `dir`
  from its records. Adding a route locale requires a rebuild.
- `apps/cms/src/localization.ts` accepts exactly `en`, `fa`, `ar`, with compile-time and runtime
  assertions. The baseline CMS migration also contains locale enums. Adding codes requires a
  reviewed schema migration, not just a new Locale row.
- The UI and built-in-copy catalog registries contain Persian only. English is currently the
  source-string fallback; it has no separately registered translation catalog.
- `apps/web/src/app/fonts.ts` loads Latin and Arabic-script families, but no Hindi-specific face.
- Product public editorial sections are projected only for `locale.code === "en"` in
  `apps/api/src/modules/catalog/products.service.ts`. ADR-027 proposes the missing localized
  storage, editor, publication and public-read support; it is not implemented by this document.
- Structural-page canonical metadata exists, but `structuralAlternates` does not yet advertise
  translated structural pages. Locale-aware SEO is not complete merely because a URL renders.
- Older i18n documentation promises no source changes when adding a language, while the later
  Payload content architecture explicitly requires a code/schema step. This proposal follows the
  actual split: data-driven routing, coordinated code and schema changes for Payload support.

## Decision

### 1. Prepare five languages, preserving existing behavior

| Code | Language | Direction | Preparation                                                              |
| ---- | -------- | --------- | ------------------------------------------------------------------------ |
| `en` | English  | `ltr`     | Keep the default locale; allow copy to be revised from completed Persian |
| `fa` | Persian  | `rtl`     | Preserve existing content and in-progress edits                          |
| `ar` | Arabic   | `rtl`     | Retain configured support and verify the complete rendering/editing path |
| `hi` | Hindi    | `ltr`     | Add coordinated platform/CMS support and Devanagari typography           |
| `fr` | French   | `ltr`     | Add coordinated platform/CMS support and verify Latin typography         |

`Locale` in `sam_platform` remains authoritative for active public languages and their direction.
Payload retains an explicit supported-locale configuration; its five-code assertions must agree
with this decision. Do not add a Payload connection to `sam_platform`, a CMS-to-API startup
dependency, an environment override of the supported set, or a reconciliation service.

Supporting a locale in code/schema and activating it publicly are separate operations. Preparation
must not activate `hi` or `fr` in the deployed Locale table or publish unfinished content. Existing
activation states are preserved. Exercise all five active locales in isolated local verification;
the current Admin language selector lists active locales, so pre-activation authoring on production
is not promised by this proposal and must not be enabled by an unreviewed selector change.

### 2. Prepare translation destinations without manufacturing content

- Keep the existing English source-string identifiers. Persian is an editorial translation input,
  not a new catalog key system, database default, or Admin reference language.
- Prepare UI and built-in-copy catalog loading, validation and coverage reporting for the target
  languages. An English override mechanism must allow an English translation revised from Persian
  without rewriting every component key; missing overrides retain existing English behavior.
- Missing translations remain visibly incomplete in preparation reports. Empty catalogs, copied
  English or successful fallback rendering are not evidence of translated content.
- CMS-owned content remains in Payload localized fields; Prisma-owned translations and SEO remain
  in their current owning modules. Do not copy editorial database content into message catalogs.
- Product description, applications, features, FAQ and SEO require the ADR-027 decision and its
  separately approved implementation. Assess Blog editing/publication for the same locale gap
  before claiming that only content entry remains; ADR-025 alone does not establish that coverage.
- Review the legal-content publisher and its tests, which derive required locales from
  `CMS_LOCALE_CODES`. Expanding support must not publish invented legal text or silently weaken
  its existing completeness/review checks. Report missing legal translations as content work.
- Do not change taxonomy vocabulary, Product names/slugs, grades, specification values, units,
  technical approval or publication permissions through translation preparation. ADR-020's
  translated taxonomy vocabulary deferral remains a separate approval dependency.

### 3. Typography and public navigation

Provide a licensed, self-hosted Devanagari-capable face using the existing font-loading approach.
Confirm the installed font loader's capabilities and review a sample before selecting the face
at the Frontend gate. Font selection is not a dependency upgrade. Preserve the selected Persian
typeface; verify Arabic shaping, diacritics and mixed Latin/Arabic text without assuming that
Persian visual QA covers Arabic. Test French accents and text expansion.

Language switching must resolve existing localized entity URLs through the established API
contracts, with the documented safe destination when a target translation is absent. Structural
URLs stay fixed English after the locale prefix. This proposal approves no new slug vocabulary
and does not weaken the ADR-011 namespace registry.

### 4. SEO and readiness must describe real translations

Complete the plumbing for localized metadata, sitemap entries and translation alternates across
structural and entity pages. A configured locale, catalog registration or English fallback is not
enough to add a translated alternate or sitemap URL. Use actual publication/translation evidence
from the owning service. Do not invent a translation-completeness API contract in Frontend code;
any required contract extension belongs to the Backend gate and its own file-level review.

Keep the global indexing policy unchanged. Technical readiness must not enable indexing or
publish content. Preserve existing draft/publish separation and human-review requirements.

### 5. Additive migration and deployment boundaries

Prepare migrations that preserve existing locale rows, content, identifiers and publication state.
Inventory every CMS locale/version enum in the current migration chain; do not assume that
changing only the baseline `_locales` enum covers all deployed tables. Verify the actual pinned
Payload/Postgres adapter's generated changes before committing to a migration mechanism.

Use migrations compatible with existing `en/fa/ar` data and idempotent locale provisioning that
does not overwrite existing activation, names or ordering. Avoid placeholder business data and
destructive reseeding. On a populated isolated database, verify old content before and after.

Production migration execution, backups, activation, build/restart, deployment and publishing are
separate operations requiring the corresponding approval. Before those operations, reconcile the
deployed commit/schema with the prepared version and verify recoverable backups of both databases.
Do not promise a lossless enum-removal or table-drop rollback after translated content is written;
document application compatibility and recovery for that state. No staging environment is added.

## Implementation gates and evidence

| Gate | Area          | Required result                                                                                                             |
| ---- | ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1    | Documentation | Owner accepts this ADR and resolves ADR-027; any necessary contract/spec updates are separately scoped                      |
| 2    | CMS           | Five-code config, generated types, reviewed locale/version-enum migration and tests; legal publisher impact checked         |
| 3    | Database      | Additive Locale provisioning and ADR-027 storage after acceptance; populated-data migration verification                    |
| 4    | Backend       | Locale-aware editorial writes/reads, publication and SEO evidence; Product and Blog gaps explicitly resolved                |
| 5    | Frontend      | Catalog destinations and reporting, English override support, Hindi font, language switching, rendering and SEO integration |
| 6    | Validation    | All five locales verified locally with fixtures; existing English/Persian behavior and draft privacy preserved              |
| 7    | DevOps        | Separately authorized deployment/recovery plan, followed by publication and activation only when content is ready           |

Before each implementation gate, list every intended file and obtain its implementation approval.
No dependency addition, ADR acceptance, production operation or content write is implied by this
document. Existing unrelated working-tree changes must be preserved.

Technical completion means validated content can be entered, saved as draft, published and served
in each locale through the established authorized paths without further source/schema changes.
Fixtures must cover missing translations, publication states, concurrent revisions, fallback
language annotations, metadata, switching, forms, search and pagination. Browser checks must cover
mobile and desktop, Arabic RTL, Hindi shaping, French expansion and existing Persian typography.
The final report must separate executed tests, source-inspection findings and untested production
behavior. Until then, the statement "only translation and content remain" is not a verified result.

Actual translation, factual/technical/legal review and content entry are outside this technical
preparation. A restriction needing another business/architecture approval is an explicit blocker,
not translation work and not a silently completed gate.

## Consequences

Five-language support becomes a coordinated, testable capability without changing the default
language or editorial ownership. Work spans several areas, so readiness requires more than adding
catalog files. Activation waits for reviewed content; existing content and in-progress Persian work
remain protected. Preparation can finish locally without changing the public deployment.

## Alternatives considered

- **Add Locale rows only.** Rejected: Payload rejects the new codes and database enums remain
  incompatible; this does not prepare localized authoring or publication.
- **Make Persian the default or change the Admin source reference.** Rejected: the owner explicitly
  requested Persian as the translation input only.
- **Change the CMS locale list through environment variables or cross-database reads.** Rejected:
  it reopens configuration drift or violates existing ownership/startup boundaries.
- **Activate unfinished locales and count English fallback as completion.** Rejected: reachability
  proves neither translation coverage nor correct language metadata.
- **Translate text before preparing publication paths.** Deferred: copy alone cannot resolve the
  Product editorial storage and publication gap identified by ADR-027.
