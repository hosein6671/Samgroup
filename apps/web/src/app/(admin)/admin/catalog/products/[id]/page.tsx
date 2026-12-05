import { getActiveLocales } from "@/lib/locales";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminShell } from "@/features/admin/admin-shell";
import { requireAdminAccess } from "@/features/admin/session/require-admin";
import { getAdminAccessToken } from "@/features/admin/session/session";
import { SESSION_END_PATH } from "@/features/admin/admin-routes";
import { apiGet } from "@/lib/api-client";
import { ContentForm } from "@/features/admin/content/content-form";
import { PRODUCT_EDITOR_SCHEMA } from "@/features/admin/catalog/products/product-editor-schema";
import { ProductMediaManager } from "@/features/admin/catalog/products/product-media-manager";
import type { ProductMediaItem } from "@/features/admin/catalog/products/media-actions";
import { ProductSegmentManager } from "@/features/admin/catalog/products/product-segment-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit product · SAM Group Admin" };
export default async function ProductEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ locale?: string }>;
}): Promise<ReactNode> {
  const access = await requireAdminAccess("content");
  if (access.state !== "authorized")
    return (
      <AdminShell title="Edit product" user={access.state === "forbidden" ? access.user : null}>
        <p>Product editing is unavailable for this session.</p>
      </AdminShell>
    );
  const { id } = await params;
  const locales = await getActiveLocales();
  const query = await searchParams;
  const selected =
    locales.find((item) => item.code === query.locale) ?? locales.find((item) => item.isDefault);
  if (!selected) throw new Error("No default locale is available.");
  const editLocale = selected.isDefault ? undefined : selected.code;
  const schema = selected.isDefault
    ? PRODUCT_EDITOR_SCHEMA
    : [
        ...PRODUCT_EDITOR_SCHEMA.filter((field) => field.name !== "name"),
        {
          name: "translationStatus",
          label: "Translation review",
          type: "select",
          options: [
            { label: "Machine draft / awaiting review", value: "machine_draft" },
            { label: "Human reviewed", value: "human_reviewed" },
          ],
        },
      ];
  const token = await getAdminAccessToken();
  if (!token) redirect(SESSION_END_PATH);
  const result = await apiGet<{
    revision: string;
    slug: string;
    category: string;
    fields: Record<string, unknown>;
  }>(`/admin/products/${encodeURIComponent(id)}`, editLocale ? { locale: editLocale } : {}, {
    accessToken: token,
  });
  const images = await apiGet<ProductMediaItem[]>(
    `/admin/products/${encodeURIComponent(id)}/images`,
    {},
    { accessToken: token },
  );
  const segments = await apiGet<{
    assigned: string[];
    available: { id: string; name: string; slug: string }[];
  }>(`/admin/products/${encodeURIComponent(id)}/segments`, {}, { accessToken: token });
  if (!result.ok && result.reason === "http" && result.status === 401) redirect(SESSION_END_PATH);
  return (
    <AdminShell title="Edit product" user={access.user} current="products">
      <p>
        <Link className="ad-link" href="/admin/catalog/products">
          All products
        </Link>
      </p>
      <nav className="ad-content-locales" aria-label="Product content language">
        <ul>
          {locales.map((item) => (
            <li key={item.code}>
              <a
                href={`/admin/catalog/products/${encodeURIComponent(id)}?locale=${item.code}`}
                aria-current={item.code === selected.code ? "page" : undefined}
                lang={item.code}
              >
                {item.nativeName}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {result.ok && typeof result.data.revision === "string" && result.data.fields ? (
        <>
          <p className="ad-note">
            {result.data.category} · {selected.name} content. Drafts stay private until published.
            Product URLs and technical approvals are unchanged by this editor.
          </p>
          <p>
            <Link className="ad-link" href={`/${selected.code}/products/${result.data.slug}`}>
              View published product
            </Link>
          </p>
          <ProductMediaManager productId={id} initial={images.ok ? images.data : []} />
          <ProductSegmentManager
            productId={id}
            initial={segments.ok ? segments.data : { assigned: [], available: [] }}
          />
          {!selected.isDefault && (
            <p className="ad-note">Product name: {String(result.data.fields.name ?? "")}</p>
          )}
          <ContentForm
            key={`${id}:${selected.code}`}
            locale={editLocale}
            pageKey={id}
            resource="product"
            revision={result.data.revision}
            operationId={randomUUID()}
            schema={schema}
            initial={result.data.fields}
          />
        </>
      ) : (
        <p className="ad-notice">The product could not be loaded. Please try again.</p>
      )}
    </AdminShell>
  );
}
