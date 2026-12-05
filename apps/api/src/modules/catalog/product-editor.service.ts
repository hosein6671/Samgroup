import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { SeoService } from "../seo/seo.service";
import { MediaService } from "../media/media.service";
import type { Prisma } from "../../prisma/generated/client";
import type { ProductEditorialEdit, ProductEditorQuery } from "./product-editor.dto";
import { productEditorialSections } from "./product-editorial-sections";
import type { ResolvedLocale } from "../../common/locale/resolved-locale";

const productSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  categoryId: true,
  category: { select: { name: true } },
} as const;
@Injectable()
export class ProductEditorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seo: SeoService,
    private readonly audit: AuditService,
    private readonly media?: MediaService,
  ) {}

  async list(query: ProductEditorQuery): Promise<{ items: unknown[]; total: number }> {
    const where: Prisma.ProductWhereInput = {
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { slug: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: productSelect,
        skip: (query.page - 1) * 20,
        take: 20,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total };
  }
  async images(id: string): Promise<unknown[]> {
    await this.assertProduct(id);
    if (!this.media) throw new NotFoundException("Product media is unavailable.");
    return this.media.listProductImages(id);
  }
  async uploadImage(
    id: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
    altText: string,
    actorId: string,
  ): Promise<Record<string, unknown>> {
    await this.assertProduct(id);
    if (!this.media) throw new NotFoundException("Product media is unavailable.");
    return this.media.uploadProductImage(id, file, altText, actorId);
  }
  async setPrimaryImage(id: string, imageId: string, actorId: string): Promise<void> {
    await this.assertProduct(id);
    if (!this.media) throw new NotFoundException("Product media is unavailable.");
    await this.media.setPrimaryProductImage(id, imageId, actorId);
  }
  async deleteImage(id: string, imageId: string, actorId: string): Promise<void> {
    await this.assertProduct(id);
    if (!this.media) throw new NotFoundException("Product media is unavailable.");
    await this.media.deleteProductImage(id, imageId, actorId);
  }
  private async assertProduct(id: string): Promise<void> {
    if (!(await this.prisma.product.findUnique({ where: { id }, select: { id: true } })))
      throw new NotFoundException("Product not found.");
  }
  async segments(
    id: string,
  ): Promise<{ assigned: string[]; available: { id: string; name: string; slug: string }[] }> {
    await this.assertProduct(id);
    const [assignedRows, available] = await Promise.all([
      this.prisma.productSegment.findMany({
        where: { productId: id },
        select: { segmentId: true },
      }),
      this.prisma.segment.findMany({
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, slug: true },
      }),
    ]);
    return { assigned: assignedRows.map((row) => row.segmentId), available };
  }
  /**
   * Replaces the whole Segment membership set for a Product — never assigns `Other` (ADR-008 §2:
   * no Segment row named `other` can exist, so an id that resolved to one would already have been
   * refused at creation), and rejects an id that names no real Segment rather than silently
   * dropping it.
   */
  async setSegments(
    id: string,
    segmentIds: string[],
    actorId: string,
  ): Promise<{ assigned: string[] }> {
    await this.assertProduct(id);
    const uniqueIds = [...new Set(segmentIds)];
    if (uniqueIds.length > 0) {
      const validCount = await this.prisma.segment.count({ where: { id: { in: uniqueIds } } });
      if (validCount !== uniqueIds.length)
        throw new BadRequestException("One or more Segments were not found.");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.productSegment.deleteMany({ where: { productId: id } });
      if (uniqueIds.length > 0)
        await tx.productSegment.createMany({
          data: uniqueIds.map((segmentId) => ({ productId: id, segmentId })),
        });
      await this.audit.append(
        { event: "product.segments_changed", actorId, subjectId: id, outcome: "success" },
        tx,
      );
    });
    return { assigned: uniqueIds };
  }
  async get(id: string, locale?: ResolvedLocale): Promise<Record<string, unknown>> {
    if (locale && !locale.isDefault) return this.getLocalized(id, locale);
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: { ...productSelect, editorialDraft: true },
    });
    if (!product) throw new NotFoundException("Product not found.");
    return {
      id: product.id,
      slug: product.slug,
      category: product.category.name,
      revision: String(product.editorialDraft?.revision ?? 0),
      fields: product.editorialDraft?.content
        ? {
            ...productEditorialSections(product.editorialDraft.content),
            ...(product.editorialDraft.content as Record<string, unknown>),
          }
        : {
            ...productEditorialSections(product.editorialDraft?.publishedSections),
            name: product.name,
            description: product.description ?? "",
            seo: await this.seo.readProductEditorial(id),
          },
    };
  }
  async save(
    id: string,
    actorId: string,
    input: ProductEditorialEdit,
    locale?: ResolvedLocale,
    actorEmail?: string,
  ): Promise<{ revision: string; slug: string }> {
    try {
      if (input.locale && (!locale || input.locale !== locale.code))
        throw new BadRequestException("Resolve the locale before saving.");
      if (locale && !locale.isDefault)
        return await this.saveLocalized(id, actorId, input, locale, actorEmail);
      return await this.prisma.$transaction(
        async (tx) => {
          const product = await tx.product.findUnique({
            where: { id },
            select: { slug: true, editorialDraft: { select: { revision: true, content: true } } },
          });
          if (!product) throw new NotFoundException("Product not found.");
          if ((product.editorialDraft?.revision ?? 0) !== input.revision)
            throw new ConflictException("Product changed. Reload before saving.");
          const revision = input.revision + 1;
          const sections = productEditorialSections({
            ...productEditorialSections(product.editorialDraft?.content),
            ...Object.fromEntries(
              Object.entries(input.content).filter(([, value]) => value !== undefined),
            ),
          });
          const content = JSON.parse(
            JSON.stringify({ ...input.content, ...sections }),
          ) as Prisma.InputJsonValue;
          const published =
            input.action === "publish"
              ? { publishedSections: JSON.parse(JSON.stringify(sections)) as Prisma.InputJsonValue }
              : {};
          await tx.productEditorialDraft.upsert({
            where: { productId: id },
            create: { productId: id, revision, content, ...published },
            update: { revision, content, ...published },
          });
          if (input.action === "publish") {
            await tx.product.update({
              where: { id },
              data: { name: input.content.name, description: input.content.description || null },
            });
            await this.seo.publishProductEditorial(id, input.content.seo, tx);
          }
          await this.audit.append(
            {
              event: input.action === "publish" ? "product.published" : "product.draft_saved",
              actorId,
              subjectId: id,
              outcome: "success",
            },
            tx,
          );
          return { revision: String(revision), slug: product.slug };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error: unknown) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        ["P2002", "P2034", "P2025"].includes(String(error.code))
      )
        throw new ConflictException("Product changed. Reload before saving.");
      throw error;
    }
  }

  private async getLocalized(id: string, locale: ResolvedLocale): Promise<Record<string, unknown>> {
    const product = await this.prisma.product.findUnique({ where: { id }, select: productSelect });
    if (!product) throw new NotFoundException("Product not found.");
    const draft = await this.prisma.productEditorialLocalization.findUnique({
      where: { productId_locale: { productId: id, locale: locale.code } },
    });
    const description = await this.prisma.contentTranslation.findUnique({
      where: {
        entityType_entityId_locale_field: {
          entityType: "Product",
          entityId: id,
          locale: locale.code,
          field: "description",
        },
      },
    });
    return {
      id,
      slug: product.slug,
      category: product.category.name,
      locale: locale.code,
      revision: String(draft?.revision ?? 0),
      fields: draft?.content ?? {
        name: product.name,
        description: description?.value ?? "",
        ...productEditorialSections(draft?.publishedSections),
        translationStatus:
          draft?.translationStatus === "HUMAN_REVIEWED" ? "human_reviewed" : "machine_draft",
        seo: await this.seo.readProductEditorial(id, locale.code),
      },
    };
  }

  private async saveLocalized(
    id: string,
    actorId: string,
    input: ProductEditorialEdit,
    locale: ResolvedLocale,
    actorEmail?: string,
  ): Promise<{ revision: string; slug: string }> {
    return this.prisma.$transaction(
      async (tx) => {
        const product = await tx.product.findUnique({
          where: { id },
          select: { name: true, slug: true },
        });
        if (!product) throw new NotFoundException("Product not found.");
        if (input.content.name !== product.name)
          throw new BadRequestException("Product names are unchanged in translated content.");
        const key = { productId_locale: { productId: id, locale: locale.code } };
        const draft = await tx.productEditorialLocalization.findUnique({ where: key });
        if ((draft?.revision ?? 0) !== input.revision)
          throw new ConflictException("Product changed. Reload before saving.");
        const revision = input.revision + 1;
        const sections = productEditorialSections({
          ...productEditorialSections(draft?.content),
          ...Object.fromEntries(
            Object.entries(input.content).filter(([, value]) => value !== undefined),
          ),
        });
        const translationStatus =
          input.content.translationStatus === "human_reviewed"
            ? ("HUMAN_REVIEWED" as const)
            : ("MACHINE_DRAFT" as const);
        const content = JSON.parse(
          JSON.stringify({ ...input.content, ...sections }),
        ) as Prisma.InputJsonValue;
        const published =
          input.action === "publish"
            ? {
                publishedSections: JSON.parse(JSON.stringify(sections)) as Prisma.InputJsonValue,
                translationStatus,
              }
            : {};
        await tx.productEditorialLocalization.upsert({
          where: key,
          create: { productId: id, locale: locale.code, revision, content, ...published },
          update: { revision, content, ...published },
        });
        if (input.action === "publish") {
          const translationKey = {
            entityType_entityId_locale_field: {
              entityType: "Product",
              entityId: id,
              locale: locale.code,
              field: "description",
            },
          };
          const before = await tx.contentTranslation.findUnique({ where: translationKey });
          const translated = await tx.contentTranslation.upsert({
            where: translationKey,
            create: {
              ...translationKey.entityType_entityId_locale_field,
              value: input.content.description,
              translationStatus,
            },
            update: { value: input.content.description, translationStatus },
          });
          if (!before || before.translationStatus !== translationStatus) {
            await tx.statusHistory.create({
              data: {
                entityType: "ContentTranslation",
                entityId: translated.id,
                fromStatus: before?.translationStatus.toLowerCase() ?? null,
                toStatus: translationStatus.toLowerCase(),
                changedById: actorId,
                changedByEmailSnapshot: actorEmail,
              },
            });
          }
          await this.seo.publishProductEditorial(id, input.content.seo, tx, locale.code);
        }
        await this.audit.append(
          {
            event: input.action === "publish" ? "product.published" : "product.draft_saved",
            actorId,
            subjectId: id,
            outcome: "success",
            locale: locale.code,
          },
          tx,
        );
        return { revision: String(revision), slug: product.slug };
      },
      { isolationLevel: "Serializable" },
    );
  }
}
