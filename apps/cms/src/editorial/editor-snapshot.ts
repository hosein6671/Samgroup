export type VisibleField = {
  label: string;
  kind?: string;
  value?: unknown;
  children?: VisibleField[];
  rows?: VisibleField[][];
};

export type SnapshotField = {
  name: string;
  label: string;
  type: string;
  fields?: SnapshotField[];
};

export function usableSnapshotContent(item: {
  key: string;
  fields: Record<string, unknown>;
}): boolean {
  if (/^faq-[0-9a-f-]{36}$/.test(item.key))
    return Boolean(
      String(item.fields.question ?? "").trim() && String(item.fields.answer ?? "").trim(),
    );
  if (["about-us", "customized-solutions", "quality-certifications"].includes(item.key))
    return Boolean((item.fields.hero as { title?: string } | undefined)?.title?.trim());
  return true;
}

const label = (text: string): string => {
  const value = text.replaceAll("_", " ").trim();
  return value.charAt(0).toUpperCase() + value.slice(1);
};

/** Recover field names from visible labels using the resource's own editor schema. */
export function readVisibleFields(
  schema: readonly SnapshotField[],
  nodes: readonly VisibleField[],
  richText: (markdown: string) => unknown,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const consumed = new Set<VisibleField>();
  for (const field of schema) {
    if (field.name === "lists" && field.fields) {
      const listNodes = nodes.filter(
        (node) =>
          node.rows !== undefined && field.fields!.some((item) => label(item.label) === node.label),
      );
      if (listNodes.length) {
        result.lists = readVisibleFields(field.fields, listNodes, richText);
        listNodes.forEach((node) => consumed.add(node));
      }
      continue;
    }
    const matches = nodes.filter(
      (node) =>
        node.label === label(field.label) &&
        (field.type === "array"
          ? node.rows !== undefined
          : field.fields
            ? node.children !== undefined
            : node.value !== undefined),
    );
    if (matches.length > 1) throw new Error(`Ambiguous field: ${field.name}`);
    const node = matches[0];
    if (!node) continue; // New local fields and media selections are intentionally absent.
    consumed.add(node);
    if (field.type === "array") {
      if (!node.rows) throw new Error(`Missing rows: ${field.name}`);
      result[field.name] = node.rows.map((row) =>
        readVisibleFields(field.fields ?? [], row, richText),
      );
    } else if (field.fields) {
      result[field.name] = readVisibleFields(field.fields, node.children ?? [], richText);
    } else if (field.type === "richText") {
      if (typeof node.value !== "string") throw new Error(`Invalid rich text: ${field.name}`);
      result[field.name] = richText(node.value);
    } else if (field.type === "stringArray") {
      result[field.name] = String(node.value ?? "")
        .split("\n")
        .filter(Boolean);
    } else if (field.type === "number") {
      const value = node.value === "" ? null : Number(node.value);
      if (value !== null && !Number.isFinite(value))
        throw new Error(`Invalid number: ${field.name}`);
      result[field.name] = value;
    } else if (field.type === "email" && node.value === "") {
      result[field.name] = null;
    } else {
      result[field.name] = node.value === "" && field.type === "select" ? null : node.value;
    }
  }
  const unknown = nodes.filter((node) => !consumed.has(node));
  if (unknown.length)
    throw new Error(`Unmapped visible fields: ${unknown.map((node) => node.label).join(", ")}`);
  return result;
}

/** Keep local row identities and omitted fields; never reuse identifiers from another database. */
export function mergeSnapshot(current: unknown, incoming: unknown): unknown {
  if (Array.isArray(incoming)) {
    const prior = Array.isArray(current) ? current : [];
    return incoming.map((row, index) => {
      const source = row && typeof row === "object" ? row.source : undefined;
      const existing =
        source === undefined ? prior[index] : prior.find((item) => item?.source === source);
      return mergeSnapshot(existing, row);
    });
  }
  if (incoming && typeof incoming === "object") {
    const prior = current && typeof current === "object" && !Array.isArray(current) ? current : {};
    return Object.fromEntries([
      ...Object.entries(prior),
      ...Object.entries(incoming).map(([key, value]) => [
        key,
        mergeSnapshot((prior as Record<string, unknown>)[key], value),
      ]),
    ]);
  }
  return incoming;
}

/** Empty editor placeholders retain the page's built-in copy; an explicit empty list stays empty. */
export function fillSnapshotFallback(
  value: unknown,
  fallback: unknown,
  translate: (text: string) => string,
): unknown {
  if ((value === null || value === undefined || value === "") && typeof fallback === "string")
    return translate(fallback);
  if (
    Array.isArray(value) ||
    ((value === null || value === undefined) && Array.isArray(fallback))
  ) {
    const rows = Array.isArray(value) ? value : (fallback as unknown[]);
    return rows.map((row, index) =>
      fillSnapshotFallback(
        row,
        Array.isArray(fallback)
          ? row?.source === undefined
            ? fallback[index]
            : (fallback.find((entry) => entry?.source === row.source) ?? fallback[index])
          : undefined,
        translate,
      ),
    );
  }
  if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
    const record =
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    return Object.fromEntries(
      [...new Set([...Object.keys(fallback), ...Object.keys(record)])].map((key) => [
        key,
        fillSnapshotFallback(record[key], (fallback as Record<string, unknown>)[key], translate),
      ]),
    );
  }
  return value;
}
