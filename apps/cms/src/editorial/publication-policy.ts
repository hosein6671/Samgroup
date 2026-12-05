type PublicationOptions = {
  uri: URL;
  production: boolean;
  apply: boolean;
  saveDrafts: boolean;
  publishApproved: boolean;
  approvedHash?: string;
  actualHash: string;
  operator?: string;
  reviewStatus?: string;
  nodeEnv?: string;
};

/** Content publication is an explicit, hash-bound operator action, separate from drafting. */
export function validatePublication(options: PublicationOptions): void {
  const {
    uri,
    production,
    apply,
    saveDrafts,
    publishApproved,
    approvedHash,
    actualHash,
    operator,
  } = options;
  if (uri.pathname !== "/sam_cms") throw new Error("Editorial imports accept only sam_cms.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(uri.hostname);
  if (!local && !(production && uri.hostname === "postgres" && options.nodeEnv === "production"))
    throw new Error(
      "A non-local import requires the explicit production flag and the private Compose database.",
    );
  if (publishApproved && (!apply || saveDrafts))
    throw new Error("Approved publication requires --apply and cannot save drafts.");
  if (apply && ((production && !local) || publishApproved)) {
    if (!publishApproved || !operator?.trim() || approvedHash !== actualHash)
      throw new Error(
        "Publication requires --publish-approved, --operator and the exact --approve-sha256.",
      );
  }
  if (
    apply &&
    ["machine_draft", "authored_draft"].includes(options.reviewStatus ?? "") &&
    !saveDrafts &&
    !publishApproved
  )
    throw new Error(
      "Unreviewed translations cannot be published. Use --save-drafts or explicit approved publication.",
    );
}

type FieldShape = {
  name?: string;
  type?: string;
  localized?: boolean;
  relationTo?: unknown;
  fields?: FieldShape[];
  tabs?: FieldShape[];
  blocks?: (FieldShape & { slug?: string })[];
};
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Capture upload references through their actual schema paths, including localized array rows. */
export function mediaReferences(document: unknown, fields: unknown): Map<string, number> {
  const references = new Map<string, number>();
  const add = (value: unknown): void => {
    if (
      typeof value === "number" ||
      (typeof value === "string" && /^(?:\d+|[0-9a-f]{8}-[0-9a-f-]{27})$/i.test(value))
    ) {
      const key = String(value);
      references.set(key, (references.get(key) ?? 0) + 1);
    } else if (Array.isArray(value)) value.forEach(add);
    else if (record(value)) {
      if ("id" in value) add(value.id);
      else if ("value" in value && value.relationTo === "media") add(value.value);
      else Object.values(value).forEach(add);
    }
  };
  const richText = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(richText);
    else if (record(value)) {
      if (value.type === "upload" && value.relationTo === "media") add(value.value);
      else Object.values(value).forEach(richText);
    }
  };
  const walk = (value: unknown, schema: FieldShape[]): void => {
    if (!record(value)) return;
    for (const field of schema) {
      if (field.tabs) {
        for (const tab of field.tabs) walk(tab.name ? value[tab.name] : value, tab.fields ?? []);
        continue;
      }
      const raw = field.name ? value[field.name] : value;
      if (
        field.type === "upload" ||
        (field.type === "relationship" &&
          (field.relationTo === "media" ||
            (Array.isArray(field.relationTo) && field.relationTo.includes("media"))))
      ) {
        add(raw);
        continue;
      }
      if (field.type === "richText") {
        richText(raw);
        continue;
      }
      const values = field.localized && record(raw) ? Object.values(raw) : [raw];
      for (const item of values) {
        const rows = Array.isArray(item) ? item : [item];
        for (const row of rows) {
          if (field.fields) walk(row, field.fields);
          if (field.blocks && record(row))
            walk(row, field.blocks.find((block) => block.slug === row.blockType)?.fields ?? []);
        }
      }
    }
  };
  walk(document, Array.isArray(fields) ? (fields as FieldShape[]) : []);
  return references;
}

export function assertMediaPreserved(
  before: Map<string, number>,
  after: Map<string, number>,
  key: string,
): void {
  for (const [id, count] of before)
    if ((after.get(id) ?? 0) < count)
      throw new Error(
        `Publication would remove an existing media reference from ${key}; transaction refused.`,
      );
}
