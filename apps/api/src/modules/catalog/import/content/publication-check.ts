import { readFileSync } from "node:fs";

/** A release must not silently publish an incomplete or still-unreviewed language set. */
export function publicationErrors(value: unknown): string[] {
  if (!value || typeof value !== "object") return ["Invalid product publication packet."];
  const book = value as {
    counts?: { locales?: unknown };
    products?: unknown;
    translationPreparation?: { ownerPublicationApproved?: boolean };
  };
  const codes = book.counts?.locales;
  if (
    !Array.isArray(codes) ||
    !codes.length ||
    !codes.every((code) => typeof code === "string") ||
    new Set(codes).size !== codes.length ||
    !Array.isArray(book.products) ||
    !book.products.length
  )
    return ["The publication packet has no complete language manifest."];
  const errors: string[] = [];
  if (book.translationPreparation?.ownerPublicationApproved !== true)
    errors.push("Owner approval of the final translations is required.");
  for (const [index, entry] of book.products.entries()) {
    const product = entry as {
      slug?: string;
      locales?: Record<string, { translationStatus?: string }>;
    };
    for (const code of codes)
      if (product.locales?.[code]?.translationStatus !== "human_reviewed")
        errors.push(`${product.slug ?? index}:${code} is not reviewed for publication.`);
  }
  return errors;
}
if (require.main === module) {
  const file = process.argv[2];
  if (!file) throw new Error("A product publication file is required.");
  const errors = publicationErrors(JSON.parse(readFileSync(file, "utf8")));
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("All product language blocks are reviewed for publication.");
}
