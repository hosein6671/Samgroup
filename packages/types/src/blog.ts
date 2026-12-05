/**
 * The Blog / Insights resources' wire shapes.
 *
 * Shared rather than declared inside `apps/web` so the frontend client and any later consumer read
 * one declaration, on the same arrangement `catalog.ts` already uses: `apps/api` keeps its own DTOs
 * and this is a transcription of them, not `tsc`-enforced agreement with the backend.
 *
 * ── What is deliberately absent ─────────────────────────────────────────────
 *
 * No `author`, no `excerpt`, no `readingTime`, no related posts and no `featured` flag. The optional
 * featured image comes from the primary BlogPost-owned Media record rather than a BlogPost column.
 *
 * `authorId` is the one column that DOES exist and is still not on the wire. A byline is a
 * statement about who wrote a piece; `users` holds no rows, the demo content has no author, and
 * publishing an attributed name is exactly the unapproved claim CLAUDE.md §4 rules out.
 */

/**
 * The category a post belongs to. `BlogPost.categoryId` is NOT NULL, so every post has exactly one.
 *
 * Two fields, matching `ProductSegmentResponse`'s reasoning: a blog category is a navigation facet,
 * and nothing addresses one by id.
 *
 * **Not localized.** `BlogCategory` is not one of the entity types `content_translations` covers
 * (see `apps/api`'s `common/content/content-entity-type.ts`), so these are the row's own values in
 * every locale — see the note in `apps/api`'s `blog-posts.service.ts`.
 */
export type BlogCategoryResponse = {
  name: string;
  slug: string;
};

/** One tag on a post. Same two fields, not localized, for the same reason. */
export type BlogTagResponse = {
  name: string;
  slug: string;
};

export type BlogImageResponse = {
  url: string;
  altText: string | null;
};

/**
 * One row of `GET /blog/posts`.
 *
 * `title` and `slug` carry the REQUESTED locale's values, resolved server-side from
 * `content_translations`; the row's own columns hold the default locale
 * (INTERNATIONALIZATION_STRATEGY.md §3).
 *
 * `content` is **not** on the list row. A blog body is the longest text the platform stores and a
 * page of twenty of them would be a payload measured in hundreds of kilobytes for text no list
 * layout renders. There is no `excerpt` column to serve in its place, and deriving one by cutting
 * the body at a character count would publish a sentence the editor did not write.
 */
export type BlogPostListItemResponse = {
  id: string;
  title: string;
  slug: string;
  /**
   * ISO 8601, and never null: both endpoints serve published posts only, and "published" is
   * `publishedAt` set and in the past (API_CONTRACT_FINAL.md §6).
   */
  publishedAt: string;
  /** ISO 8601. Feeds the sitemap's `lastModified` for this post (SEO_ARCHITECTURE.md §4). */
  updatedAt: string;
  category: BlogCategoryResponse;
  featuredImage: BlogImageResponse | null;
};

/** One post, as `GET /blog/posts/:slug` serves it. */
export type BlogPostDetailResponse = {
  /** Additive fields; older API responses remain readable by Web during rollout. */
  titleLocale?: string;
  contentLocale?: string;
  seo?: import("@sam-group/types").SeoFields;
  id: string;
  title: string;
  slug: string;
  /**
   * The body, verbatim, as Markdown source. Rendered client-side through a sanitizing Markdown
   * pipeline (`renderMarkdown` in `apps/web`) — never trusted as raw HTML.
   */
  content: string;
  /** ISO 8601, never null. See the list row. */
  publishedAt: string;
  /** ISO 8601. Feeds `dateModified` in the Article JSON-LD (SEO_ARCHITECTURE.md §8). */
  updatedAt: string;
  category: BlogCategoryResponse;
  /** Empty when the post carries no tags — which is every post while no tag vocabulary exists. */
  tags: BlogTagResponse[];
  featuredImage: BlogImageResponse | null;
};
