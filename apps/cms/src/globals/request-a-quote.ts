import type { Field, GlobalConfig } from "payload";
import { editorOnly, publishedForService } from "../access";

export const requestAQuoteTextLimits: Record<string, number> = {
  eyebrow: 150,
  heading: 300,
  lead: 500,
};

export function validRequestAQuote(fields: Record<string, unknown>): boolean {
  return Object.entries(requestAQuoteTextLimits).every(
    ([key, max]) =>
      typeof fields[key] === "string" && !!fields[key].trim() && fields[key].length <= max,
  );
}

/**
 * Optional — the route this Global feeds
 * (`app/[locale]/contact-us/request-a-quote/page.tsx`) has no figure slot in its current layout,
 * so nothing renders this yet. Kept here rather than left out, matching `about-us.ts`'s
 * `imageFields()`: adding the slot later is then a frontend-only change, not a second Global
 * edit and a second migration.
 */
const imageFields: Field[] = [
  {
    name: "image",
    type: "upload",
    relationTo: "media",
    localized: false,
    admin: { description: "Optional. Not yet rendered anywhere — see this field's own note." },
  },
  {
    name: "imageCaption",
    type: "text",
    localized: true,
    admin: { description: "Optional caption. Unused while `image` has no render slot." },
  },
];

export const RequestAQuote: GlobalConfig = {
  slug: "request-a-quote",
  access: { read: publishedForService, update: () => false, readVersions: editorOnly },
  versions: { drafts: true },
  fields: [
    ...Object.entries(requestAQuoteTextLimits).map(([name, maxLength]) => ({
      name,
      type: "textarea" as const,
      required: true,
      localized: true,
      maxLength,
    })),
    ...imageFields,
  ],
};
