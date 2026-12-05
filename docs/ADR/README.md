# Architecture Decision Records

Each ADR captures a decision that was genuinely contested — where more than one reasonable option existed and one was chosen for stated reasons — not routine choices. Format: Status, Context, Decision, Consequences, Alternatives Considered.

| ADR                                                                   | Decision                                                                                                                                  | Status   |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| [ADR-001](./ADR-001-monorepo.md)                                      | Monorepo with pnpm workspaces + Turborepo                                                                                                 | Accepted |
| [ADR-002](./ADR-002-two-databases.md)                                 | Two independent Postgres databases (Prisma vs. Payload), not a shared database with schemas                                               | Accepted |
| [ADR-003](./ADR-003-api-gateway.md)                                   | NestJS as the single API gateway; `apps/web` never calls Payload directly                                                                 | Accepted |
| [ADR-004](./ADR-004-freeze-decisions.md)                              | Password hashing algorithm (argon2id) and version-pinning strategy at Architecture Freeze                                                 | Accepted |
| [ADR-005](./ADR-005-vps-docker-deployment.md)                         | VPS-only deployment with Docker; `apps/web` is not deployed to Vercel                                                                     | Accepted |
| [ADR-006](./ADR-006-payload-admin-authentication.md)                  | Payload Admin uses separate authentication; no SSO bridge, no synced accounts, no shared cookies                                          | Accepted |
| [ADR-007](./ADR-007-product-taxonomy-v2.md)                           | Product Taxonomy v2; canonical Product Detail routes supersede the no-`[productSlug]` rule                                                | Accepted |
| [ADR-008](./ADR-008-b2-filter-contract-and-segment-vocabulary.md)     | Segment slugs, `Other` as vocabulary rather than a row, and the `GET /products` taxonomy filter contract                                  | Accepted |
| [ADR-009](./ADR-009-product-family-canonical-identifier.md)           | A Product Family has one canonical identifier — its default-locale `Category.slug`                                                        | Accepted |
| [ADR-010](./ADR-010-products-slug-namespace-and-collision-policy.md)  | Product Family and Product Detail share one `products/` slug namespace; Family precedence, reserved slugs, and a symmetric collision rule | Accepted |
| [ADR-011](./ADR-011-products-slug-namespace-enforcement.md)           | A shared, database-maintained slug claim registry enforces that namespace; ADR-010 §6's mechanism deferral is closed                      | Accepted |
| [ADR-012](./ADR-012-application-session-and-account-status.md)        | Refresh sessions in `sam_platform` with rotation; `active`/`disabled` account status; `apps/web` owns the browser cookie                  | Accepted |
| [ADR-013](./ADR-013-lead-assignment-and-status-workflow.md)           | Lead assignment and status workflow                                                                                                       | Accepted | 20 August 2026 |
| [ADR-014](./ADR-014-catalog-technical-data-and-provenance.md)         | Catalog technical data: Grades, normalized Specifications, immutable provenance and approval-gated publication                            | Accepted |
| [ADR-015](./ADR-015-catalog-import-identity-and-apply.md)             | Persistent `Product.sourceRef`, database-enforced import idempotency, and the guarded transactional apply                                 | Accepted |
| [ADR-016](./ADR-016-catalog-technical-review-api.md)                  | Admin-only catalog technical-review API: transactional approval, evidence-hash concurrency, immutable review history                      | Accepted |
| [ADR-017](./ADR-017-versioned-review-hash-and-atomic-invalidation.md) | Versioned subject-specific review hashes, atomic invalidation of stale approvals, and immutable source identity                           | Accepted |
| [ADR-018](./ADR-018-bounded-incremental-catalog-patches.md)           | Named, bounded and transactional incremental catalog patches without repair, approval or public-source leakage                            | Accepted |
| [ADR-019](./ADR-019-product-copy-review-subject.md)                   | Product copy as a third review subject, giving the 66 drafted descriptions an approval path                                               | Accepted |
| [ADR-020](./ADR-020-product-type-vocabulary-and-finder-scope.md)      | The eight Product Type slugs and display names are approved vocabulary, and may be shown as a public Finder filter axis                   | Accepted |
| ADR-021 — _reserved, not yet written_                                 | Privacy-policy revision binding, so the published revision identifier and `ACTIVE_PRIVACY_POLICY_REVISION` cannot drift                   | Open     |
| [ADR-022](./ADR-022-public-visual-system-boundary.md)                 | Flagship dark/navy/brass is the public-site identity; `packages/ui` remains the Admin and shared-primitives system                        | Accepted |
| [ADR-023](./ADR-023-admin-brand-alignment.md)                         | Admin brand alignment with SAM navy/brass; existing security and ownership boundaries retained                                            | Accepted |
| [ADR-024](./ADR-024-unified-catalogue-editor-proposal.md)             | Unified catalogue editor, Admin user management and activity/security audit                                                               | Accepted |
| [ADR-025](./ADR-025-versioned-blog-editorial-drafts.md)               | Versioned blog drafts preserve the published projection until an explicit, atomic publish                                                 | Accepted |
| [ADR-026](./ADR-026-admin-managed-segment-creation.md)                | Admin-only create-and-list for Segment rows from `/admin`; closes ADR-008 §7's Admin/API-writes deferral                                  | Accepted |
| [ADR-027](./ADR-027-localized-product-editorial-content.md)           | Localized product description, applications, features, FAQ and SEO, plus a guarded content import CLI                                     | Accepted |
| [ADR-028](./ADR-028-product-grade-display-label.md)                   | Public display label for Product Grades, keeping the verbatim source label for identity and provenance                                    | Accepted |
| [ADR-029](./ADR-029-product-application-groups.md)                    | Per-family application groups (machine groups) as an Admin-managed taxonomy for the Product Family page                                   | Accepted |
| [ADR-030](./ADR-030-admin-owned-product-classification.md)            | Product Family, Product Type and Segments are Admin-owned after the initial import; five gear rows move to Engine Oils                    | Accepted |
| [ADR-031](./ADR-031-release-image-registry-on-vps.md)                 | Release images are copied to a registry on the VPS and pulled from there, because the VPS cannot download from GHCR reliably              | Accepted |
| [ADR-032](./ADR-032-five-language-technical-readiness.md)             | Five-language technical readiness; English default and publication gates retained                                                         | Accepted |
| [ADR-033](./ADR-033-localized-blog-editorial-content.md)              | Locale-specific Blog editorial drafts, reviewed publication and SEO evidence                                                              | Accepted |

**ADR-021 is reserved, not free.** No file carries that number yet, but two live documents already
cite it for the policy-revision decision — [`docs/legal/DRAFT-privacy-policy-REVIEW-ONLY.md`](../legal/DRAFT-privacy-policy-REVIEW-ONLY.md)
(publication blocker 6) and [`docs/legal/OWNER-QUESTIONNAIRE-privacy-policy.md`](../legal/OWNER-QUESTIONNAIRE-privacy-policy.md)
(question 21). Do not assign it to anything else.

These twenty-five accepted decisions, together with the folder structure, API strategy, and CMS strategy documented elsewhere in `docs/`, make up the frozen architecture — see [`CLAUDE.md`](../../CLAUDE.md) and [`AI_CONTEXT.md`](../../AI_CONTEXT.md) at the repo root for what "frozen" means in practice.

## Adding a new ADR

Only write one for a decision with real alternatives and lasting consequence — not for routine implementation choices. Number sequentially, follow the existing template, and link it from this table.
