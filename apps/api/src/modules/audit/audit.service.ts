import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import type { Prisma } from "../../prisma/generated/client";
import { SecurityAlertService } from "./security-alert.service";
import type { AlertContext } from "./security-alerts";

export type AuditEventName =
  | "product.draft_saved"
  | "product.published"
  | "product.localization_draft_saved"
  | "product.localization_published"
  | "product.grade_relabelled"
  | "product.taxonomy_changed"
  | "product.application_group_changed"
  | "application_group.created"
  | "application_group.updated"
  | "application_group.deleted"
  | "product.image_uploaded"
  | "product.image_primary_changed"
  | "product.image_removed"
  | "product.segments_changed"
  | "blog.post_created"
  | "blog.draft_saved"
  | "blog.published"
  | "blog.category_created"
  | "blog.tag_created"
  | "blog.image_uploaded"
  | "blog.image_primary_changed"
  | "blog.image_removed"
  | "category.image_uploaded"
  | "category.image_removed"
  | "segment.created"
  | "redirect.created"
  | "redirect.updated"
  | "redirect.deleted"
  | "auth.login"
  | "auth.refresh"
  | "auth.logout"
  | "access.denied"
  | "user.created"
  | "user.role_changed"
  | "user.status_changed";
export type AuditEntry = {
  event: AuditEventName;
  outcome: "success" | "failure";
  actorId?: string;
  subjectId?: string;
  httpStatus?: number;
  /** Bounded publication metadata; arbitrary request bodies are never accepted. */
  locale?: string;
};

export type AuditFilters = {
  actorId?: string;
  event?: AuditEventName;
  outcome?: "success" | "failure";
  from?: string;
  to?: string;
};

@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: SecurityAlertService,
  ) {}
  /**
   * Records one event, then hands it to the owner's alerts. `context` (the request's address) is
   * used only for the alert and is never stored — the trail keeps no IP addresses.
   */
  async append(
    entry: AuditEntry,
    transaction?: Prisma.TransactionClient,
    context?: AlertContext,
  ): Promise<void> {
    // Explicit projection: even an untyped caller cannot persist request bodies or secrets.
    await (transaction ?? this.prisma).adminAuditEvent.create({
      data: {
        event: entry.event,
        outcome: entry.outcome,
        actorId: entry.actorId,
        subjectId: entry.subjectId,
        httpStatus: entry.httpStatus,
        ...(entry.locale ? { metadata: { locale: entry.locale } } : {}),
      },
    });
    this.alerts.observe(entry, context);
  }
  async list(
    page: number,
    filters: AuditFilters = {},
  ): Promise<{
    items: {
      id: string;
      occurredAt: Date;
      actorId: string | null;
      subjectId: string | null;
      event: string;
      outcome: string;
      httpStatus: number | null;
    }[];
    total: number;
  }> {
    const where: Prisma.AdminAuditEventWhereInput = {
      actorId: filters.actorId,
      event: filters.event,
      outcome: filters.outcome,
      occurredAt: {
        ...(filters.from ? { gte: new Date(filters.from) } : {}),
        ...(filters.to ? { lte: new Date(filters.to) } : {}),
      },
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.adminAuditEvent.findMany({
        where,
        skip: (page - 1) * 50,
        take: 50,
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          occurredAt: true,
          actorId: true,
          subjectId: true,
          event: true,
          outcome: true,
          httpStatus: true,
        },
      }),
      this.prisma.adminAuditEvent.count({ where }),
    ]);
    return { items, total };
  }
}
