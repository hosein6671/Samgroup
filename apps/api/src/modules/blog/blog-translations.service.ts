import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { SeoAlternate } from "@sam-group/types";
import type { TranslationStatus } from "../../prisma/generated/client";

type PostIdentity = { id: string; slug: string };
type Field = { value: string; translationStatus: TranslationStatus };
export type BlogTranslationEvidence = {
  fields: Map<string, Partial<Record<"title" | "content" | "slug", Field>>>;
  publications: Map<string, Date>;
  slugOwners: Map<string, string>;
};
const key = (id: string, code: string): string => `${id}:${code}`;

/** Blog-owned read policy. Draft JSON is never selected by this service. */
@Injectable()
export class BlogTranslationsService {
  private readonly logger = new Logger(BlogTranslationsService.name);
  constructor(private readonly prisma: PrismaService) {}

  async load(posts: readonly PostIdentity[]): Promise<BlogTranslationEvidence> {
    const evidence: BlogTranslationEvidence = {
      fields: new Map(),
      publications: new Map(),
      slugOwners: new Map(),
    };
    if (!posts.length) return evidence;
    const ids = posts.map((post) => post.id);
    const [fields, publications] = await Promise.all([
      this.prisma.contentTranslation.findMany({
        where: {
          entityType: "BlogPost",
          entityId: { in: ids },
          field: { in: ["title", "content", "slug"] },
          localeRef: { isActive: true },
        },
        select: { entityId: true, locale: true, field: true, value: true, translationStatus: true },
        orderBy: [{ entityId: "asc" }, { locale: "asc" }, { field: "asc" }],
      }),
      this.prisma.blogEditorialLocalization.findMany({
        where: {
          blogPostId: { in: ids },
          publishedAt: { not: null },
          localeRef: { isActive: true },
        },
        select: { blogPostId: true, locale: true, publishedUpdatedAt: true },
      }),
    ]);
    for (const row of fields) {
      if (!["title", "content", "slug"].includes(row.field) || !row.value.trim()) continue;
      const values = evidence.fields.get(key(row.entityId, row.locale)) ?? {};
      values[row.field as "title" | "content" | "slug"] = {
        value: row.value,
        translationStatus: row.translationStatus,
      };
      evidence.fields.set(key(row.entityId, row.locale), values);
    }
    for (const row of publications)
      if (row.publishedUpdatedAt)
        evidence.publications.set(key(row.blogPostId, row.locale), row.publishedUpdatedAt);
    const candidateSlugs = [
      ...new Set([
        ...posts.map((post) => post.slug),
        ...fields.filter((row) => row.field === "slug").map((row) => row.value),
      ]),
    ];
    const claims = await this.prisma.contentTranslation.findMany({
      where: {
        entityType: "BlogPost",
        field: "slug",
        value: { in: candidateSlugs },
        localeRef: { isActive: true },
      },
      select: { entityId: true, locale: true, value: true },
    });
    for (const row of claims) {
      const claimKey = key(row.locale, row.value);
      const previous = evidence.slugOwners.get(claimKey);
      evidence.slugOwners.set(
        claimKey,
        previous === undefined || previous === row.entityId ? row.entityId : "ambiguous",
      );
    }
    return evidence;
  }

  fields(
    evidence: BlogTranslationEvidence,
    id: string,
    code: string,
  ): Partial<Record<"title" | "content" | "slug", Field>> {
    return evidence.fields.get(key(id, code)) ?? {};
  }

  safeSlug(
    post: PostIdentity,
    code: string,
    defaultCode: string,
    evidence: BlogTranslationEvidence,
  ): string | null {
    if (code === defaultCode) return post.slug;
    const slug = this.fields(evidence, post.id, code).slug?.value ?? post.slug;
    const owner = evidence.slugOwners.get(key(code, slug));
    if (owner && owner !== post.id) return null;
    return slug;
  }

  alternates(
    post: PostIdentity,
    defaultCode: string,
    evidence: BlogTranslationEvidence,
  ): SeoAlternate[] {
    const output: SeoAlternate[] = [];
    for (const [entryKey, fields] of evidence.fields) {
      if (!entryKey.startsWith(`${post.id}:`)) continue;
      const code = entryKey.slice(post.id.length + 1);
      if (
        code === defaultCode ||
        fields.title?.translationStatus !== "HUMAN_REVIEWED" ||
        fields.content?.translationStatus !== "HUMAN_REVIEWED"
      )
        continue;
      const slug = this.safeSlug(post, code, defaultCode, evidence);
      if (slug === null) {
        this.logger.warn(`Blog alternate omitted for locale ${code}: destination is shadowed.`);
        continue;
      }
      output.push({ locale: code, slug });
    }
    return output.sort((a, b) => a.locale.localeCompare(b.locale));
  }

  publicationTime(evidence: BlogTranslationEvidence, id: string, code: string): Date | undefined {
    return evidence.publications.get(key(id, code));
  }
}
