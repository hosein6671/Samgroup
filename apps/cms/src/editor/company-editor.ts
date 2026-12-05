import { StructuralPages, validStructuralContent } from "../globals/structural-pages";
import { FaqPage, validFaqPage } from "../globals/faq-page";
import { categoryApplicationsFields, validCategoryApplications } from "./category-applications";
import { faqFields, validFaqFields } from "../collections/faq-entries";
import type { FaqEntry } from "../payload-types";
import { categorySeoFields, validCategorySeo } from "./category-seo";
import type { ProductCategoryContent as CategoryDocument } from "../payload-types";
import { createHash } from "node:crypto";
import type { Endpoint, Field, GlobalConfig, PayloadRequest } from "payload";
import { editorAuthenticated } from "./editor-auth";
import { AboutUs } from "../globals/about-us";
import { CustomizedSolutions } from "../globals/customized-solutions";
import { QualityCertifications } from "../globals/quality-certifications";
import { ContactUs } from "../globals/contact-us";
import { RequestAQuote, validRequestAQuote } from "../globals/request-a-quote";

import {
  CATEGORY_KEYS,
  categoryTextFields,
  categoryActionFields,
  validCategoryActions,
} from "../collections/product-category-content";
import { CMS_DEFAULT_LOCALE, CMS_LOCALE_CODES, type CmsLocaleCode } from "../localization";

const resources = [
  AboutUs,
  CustomizedSolutions,
  QualityCertifications,
  ContactUs,
  FaqPage,
  RequestAQuote,
  ...StructuralPages,
];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply = (data: unknown, status = 200): Response =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
function names(fields: Field[]): string[] {
  return fields.flatMap((field) => {
    if ("name" in field && field.name)
      return field.name.startsWith("_") || ["id", "createdAt", "updatedAt"].includes(field.name)
        ? []
        : [field.name];
    if (field.type === "tabs")
      return field.tabs.flatMap((tab) =>
        "name" in tab && tab.name ? [tab.name] : names(tab.fields),
      );
    if ("fields" in field) return names(field.fields);
    return [];
  });
}
function project(config: GlobalConfig, value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(names(config.fields).map((key) => [key, value[key] ?? null]));
}

type EditorField = {
  name: string;
  label: string;
  type: string;
  hasMany?: boolean;
  fields?: EditorField[];
  options?: { label: string; value: string }[];
  description?: string;
  rich?: boolean;
};
export function editorFields(fields: Field[]): EditorField[] {
  return fields.flatMap((field) => {
    if (field.type === "tabs") return field.tabs.flatMap((tab) => editorFields(tab.fields));
    if (!("name" in field) || !field.name)
      return "fields" in field ? editorFields(field.fields) : [];
    if (field.name.startsWith("_") || ["id", "createdAt", "updatedAt"].includes(field.name))
      return [];
    if (field.type === "relationship") return [];
    const label =
      typeof field.label === "string"
        ? field.label
        : field.name.replace(/([a-z])([A-Z])/g, "$1 $2");
    const item: EditorField = {
      name: field.name,
      label,
      type: field.type === "text" && field.hasMany ? "stringArray" : field.type,
    };
    const description = (field as { admin?: { description?: unknown } }).admin?.description;
    if (typeof description === "string") item.description = description;
    if ((field as { custom?: { rich?: unknown } }).custom?.rich === true) item.rich = true;
    if (field.type === "upload") {
      if (field.relationTo !== "media") return [];
      item.type = "media";
    }
    if ("fields" in field) item.fields = editorFields(field.fields);
    if (field.type === "select") item.hasMany = field.hasMany === true;
    if (field.type === "select")
      item.options = field.options.map((option) =>
        typeof option === "string"
          ? { label: option, value: option }
          : {
              label: typeof option.label === "string" ? option.label : option.value,
              value: option.value,
            },
      );
    return [item];
  });
}

export const companyEditor: Endpoint = {
  path: "/editor/company/:key",
  method: "post",
  handler: async (req) => {
    if (!editorAuthenticated(req)) return reply({ error: "Forbidden" }, 403);
    const key = String(req.routeParams?.["key"] ?? "");
    const faqKey = key.startsWith("faq-") && uuid.test(key.slice(4)) ? key.slice(4) : null;
    const categoryKey = key.startsWith("category-") ? key.slice(9) : null;
    const config = faqKey
      ? ({ slug: key, fields: faqFields } as GlobalConfig)
      : categoryKey && CATEGORY_KEYS.includes(categoryKey)
        ? ({
            slug: key,
            fields: [
              ...categoryTextFields,
              ...categoryActionFields,
              ...categoryApplicationsFields,
              ...categorySeoFields,
            ],
          } as GlobalConfig)
        : resources.find((item) => item.slug === key);
    if (!config) return reply({ error: "Unknown resource" }, 404);
    let body: Record<string, unknown>;
    try {
      if (!req.text) return reply({ error: "Invalid request" }, 400);
      const text = await req.text();
      if (text.length > 200000) return reply({ error: "Content is too large" }, 400);
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        return reply({ error: "Invalid request" }, 400);
      body = parsed as Record<string, unknown>;
    } catch {
      return reply({ error: "Invalid request" }, 400);
    }
    if (typeof body.actorId !== "string" || !uuid.test(body.actorId))
      return reply({ error: "Invalid actor" }, 400);
    // The locale being read or edited. Absent means the default locale, exactly as before; any
    // other value must be one of Payload's configured locales (the NestJS API has already resolved
    // it against the active `Locale` table).
    const locale = body.locale === undefined ? CMS_DEFAULT_LOCALE : body.locale;
    if (typeof locale !== "string" || !(CMS_LOCALE_CODES as readonly string[]).includes(locale))
      return reply({ error: "Invalid locale" }, 400);
    const editLocale = locale as CmsLocaleCode;
    const slug = config.slug as
      | "about-us"
      | "customized-solutions"
      | "quality-certifications"
      | "contact-us"
      | "faq-page"
      | "home"
      | "contact-page"
      | "product-finder"
      | "products-landing"
      | "export-logistics"
      | "header"
      | "footer";
    const read = async (transactionReq?: PayloadRequest): Promise<Record<string, unknown>> => {
      if (faqKey) {
        const found = await req.payload.find({
          collection: "faq-entries",
          where: { entryKey: { equals: faqKey } },
          limit: 1,
          draft: true,
          locale: editLocale,
          fallbackLocale: false,
          depth: 0,
          overrideAccess: true,
          req: transactionReq,
        });
        return found.docs[0]
          ? { ...found.docs[0], relatedCategoryKeys: found.docs[0].relatedCategoryKeys ?? [] }
          : {};
      }
      if (categoryKey) {
        const found = await req.payload.find({
          collection: "product-category-content",
          where: { categoryKey: { equals: categoryKey } },
          limit: 1,
          locale: editLocale,
          fallbackLocale: false,
          draft: true,
          depth: 0,
          overrideAccess: true,
          req: transactionReq,
        });
        return found.docs[0] ? { ...found.docs[0] } : {};
      }
      return {
        ...(await req.payload.findGlobal({
          slug,
          locale: editLocale,
          fallbackLocale: false,
          draft: true,
          depth: 0,
          overrideAccess: true,
          req: transactionReq,
        })),
      };
    };
    if (body.action === "read") {
      const doc = await read();
      return reply({
        key: slug,
        revision: doc.updatedAt ?? "initial",
        fields: project(config, { ...doc }),
        schema: editorFields(config.fields),
      });
    }
    if (
      !["save-draft", "publish"].includes(String(body.action)) ||
      typeof body.operationId !== "string" ||
      !uuid.test(body.operationId) ||
      typeof body.revision !== "string" ||
      !body.fields ||
      typeof body.fields !== "object" ||
      Array.isArray(body.fields)
    )
      return reply({ error: "Invalid edit" }, 400);
    if (
      Object.keys(body).some(
        (key) =>
          !["actorId", "operationId", "revision", "action", "fields", "locale"].includes(key),
      )
    )
      return reply({ error: "Unknown request field" }, 400);
    const fields = body.fields as Record<string, unknown>;
    const allowed = names(config.fields);
    if (Object.keys(fields).some((key) => !allowed.includes(key)))
      return reply({ error: "Unknown content field" }, 400);
    if (
      categoryKey &&
      categoryTextFields.some((field) => {
        if (!("name" in field)) return true;
        const value = fields[field.name];
        return (
          typeof value !== "string" ||
          !value.trim() ||
          ("maxLength" in field &&
            typeof field.maxLength === "number" &&
            value.length > field.maxLength)
        );
      })
    )
      return reply({ error: "Check the content fields." }, 400);
    if (categoryKey && !validCategoryActions(fields))
      return reply({ error: "Check action text fields." }, 400);
    if (categoryKey && !validCategorySeo(fields.seo))
      return reply({ error: "Check the SEO fields." }, 400);
    if (faqKey && !validFaqFields(fields)) return reply({ error: "Check the FAQ fields." }, 400);
    if (categoryKey && !validCategoryApplications(fields))
      return reply({ error: "Check applications fields." }, 400);
    if (key === "faq-page" && !validFaqPage(fields))
      return reply({ error: "Check page content and SEO fields." }, 400);
    if (key === "request-a-quote" && !validRequestAQuote(fields))
      return reply({ error: "Check page content fields." }, 400);
    if (StructuralPages.some((page) => page.slug === key) && !validStructuralContent(key, fields))
      return reply({ error: "Check page fields." }, 400);
    const requestHash = createHash("sha256")
      .update(JSON.stringify({ resource: slug, ...body }))
      .digest("hex");
    const transactionID = await req.payload.db.beginTransaction({ isolationLevel: "serializable" });
    if (transactionID === null) return reply({ error: "Transactions unavailable" }, 503);
    req.transactionID = transactionID;
    const transactionReq = req;
    try {
      const prior = await req.payload.find({
        collection: "editorial-events",
        where: { operationId: { equals: body.operationId } },
        limit: 1,
        overrideAccess: true,
        req: transactionReq,
      });
      if (prior.docs[0]) {
        await req.payload.db.rollbackTransaction(transactionID);
        return prior.docs[0].requestHash === requestHash
          ? reply({ revision: prior.docs[0].revision, saved: true })
          : reply({ error: "Operation already used" }, 409);
      }
      const current = await read(transactionReq);
      if ((current.updatedAt ?? "initial") !== body.revision) {
        await req.payload.db.rollbackTransaction(transactionID);
        return reply({ error: "Content changed. Reload before saving." }, 409);
      }
      const options = {
        locale: editLocale,
        overrideAccess: true,
        depth: 0,
        draft: body.action === "save-draft",
        req: transactionReq,
      };
      const data = {
        ...fields,
        _status: body.action === "publish" ? ("published" as const) : ("draft" as const),
      };
      const updated = faqKey
        ? typeof current.id === "number"
          ? await req.payload.update({
              ...options,
              collection: "faq-entries",
              id: current.id,
              data,
            })
          : await req.payload.create({
              ...options,
              collection: "faq-entries",
              data: { ...data, entryKey: faqKey } as Omit<
                FaqEntry,
                "id" | "createdAt" | "updatedAt"
              >,
            })
        : categoryKey
          ? typeof current.id === "number"
            ? await req.payload.update({
                ...options,
                collection: "product-category-content",
                id: current.id,
                data,
              })
            : await req.payload.create({
                ...options,
                collection: "product-category-content",
                data: { ...data, categoryKey } as Omit<
                  CategoryDocument,
                  "id" | "createdAt" | "updatedAt"
                >,
              })
          : await req.payload.updateGlobal({ ...options, slug, data });
      const revision = updated.updatedAt ?? "initial";
      await req.payload.create({
        collection: "editorial-events",
        overrideAccess: true,
        req: transactionReq,
        data: {
          operationId: body.operationId,
          actorId: body.actorId,
          // The default locale keeps its bare resource name, so existing history reads unchanged;
          // another locale's edit is recorded as `slug:locale`.
          resource: editLocale === CMS_DEFAULT_LOCALE ? slug : `${slug}:${editLocale}`,
          action: body.action as "save-draft" | "publish",
          requestHash,
          revision,
        },
      });
      await req.payload.db.commitTransaction(transactionID);
      // Verify the durable receipt outside the transaction: a lost commit acknowledgement is never reported as success.
      const receipt = await req.payload.find({
        collection: "editorial-events",
        where: { operationId: { equals: body.operationId } },
        limit: 1,
        overrideAccess: true,
      });
      if (receipt.docs[0]?.requestHash !== requestHash)
        return reply({ error: "Save was not confirmed. Reload before retrying." }, 503);
      return reply({ revision, saved: true });
    } catch (error: unknown) {
      await req.payload.db.rollbackTransaction(transactionID);
      // A serialization loser must reload instead of overwriting the winner's draft.
      try {
        const latest = await read();
        if ((latest.updatedAt ?? "initial") !== body.revision)
          return reply({ error: "Content changed. Reload before saving." }, 409);
      } catch {
        // Keep an unavailable database distinct from a confirmed conflict.
      }
      const status =
        typeof error === "object" && error !== null && "status" in error ? error.status : undefined;
      return reply(
        {
          error:
            status === 400
              ? "Check the content fields."
              : "Content could not be saved. Reload before retrying.",
        },
        status === 400 ? 400 : 503,
      );
    }
  },
};
