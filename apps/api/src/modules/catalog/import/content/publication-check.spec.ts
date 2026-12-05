import { publicationErrors } from "./publication-check";

const packet = (): {
  counts: { locales: string[] };
  translationPreparation: { ownerPublicationApproved: boolean };
  products: { slug: string; locales: Record<string, { translationStatus: string }> }[];
} => ({
  counts: { locales: ["en", "fa", "ar", "hi", "fr"] },
  translationPreparation: { ownerPublicationApproved: true },
  products: [
    {
      slug: "example",
      locales: Object.fromEntries(
        ["en", "fa", "ar", "hi", "fr"].map((code) => [
          code,
          { translationStatus: "human_reviewed" },
        ]),
      ),
    },
  ],
});

describe("final product publication gate", () => {
  it("accepts a complete reviewed set", () => {
    expect(publicationErrors(packet())).toEqual([]);
  });
  it("refuses an unapproved release and identifies unfinished languages", () => {
    const book = packet();
    book.translationPreparation.ownerPublicationApproved = false;
    book.products[0]!.locales["hi"]!.translationStatus = "machine_draft";
    delete book.products[0]!.locales["fr"];
    expect(publicationErrors(book)).toEqual([
      "Owner approval of the final translations is required.",
      "example:hi is not reviewed for publication.",
      "example:fr is not reviewed for publication.",
    ]);
  });
  it("refuses an empty or malformed manifest", () => {
    expect(publicationErrors(null)).not.toEqual([]);
    expect(publicationErrors({ products: [] })).not.toEqual([]);
    expect(publicationErrors({ ...packet(), products: [] })).not.toEqual([]);
  });
});
