import { getActiveLocales } from "@/lib/locales";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { AdminShell } from "@/features/admin/admin-shell";
import { SESSION_END_PATH } from "@/features/admin/admin-routes";
import { blogEditorSchema } from "@/features/admin/blog/blog-editor-schema";
import { BlogMediaManager } from "@/features/admin/blog/blog-media-manager";
import type { BlogMediaItem } from "@/features/admin/blog/media-actions";
import { ContentForm } from "@/features/admin/content/content-form";
import { requireAdminAccess } from "@/features/admin/session/require-admin";
import { getAdminAccessToken } from "@/features/admin/session/session";
import { apiGet } from "@/lib/api-client";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";
type Reference = { id: string; name: string };
export default async function BlogPostEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ locale?: string }>;
}): Promise<ReactNode> {
  const access = await requireAdminAccess("content");
  if (access.state !== "authorized")
    return (
      <AdminShell title="Edit article" user={access.state === "forbidden" ? access.user : null}>
        <p>Article editing is unavailable for this session.</p>
      </AdminShell>
    );
  const { id } = await params;
  const [locales, query] = await Promise.all([getActiveLocales(), searchParams]);
  const selected = query.locale
    ? locales.find((item) => item.code === query.locale)
    : locales.find((item) => item.isDefault);
  if (!selected)
    return (
      <AdminShell title="Edit article" user={access.user} current="blog">
        <p>The selected language is unavailable.</p>
      </AdminShell>
    );
  const editLocale = selected.isDefault ? undefined : selected.code;
  const token = await getAdminAccessToken();
  if (!token) redirect(SESSION_END_PATH);
  const [post, categories, tags, images] = await Promise.all([
    apiGet<{
      revision: string;
      publishedAt: string | null;
      fields: Record<string, unknown>;
      identity?: { slug: string; category: Reference; tags: Reference[] };
      translationWarnings?: string[];
    }>(`/admin/blog/posts/${encodeURIComponent(id)}`, editLocale ? { locale: editLocale } : {}, {
      accessToken: token,
    }),
    apiGet<Reference[]>("/admin/blog/categories", {}, { accessToken: token }),
    apiGet<Reference[]>("/admin/blog/tags", {}, { accessToken: token }),
    apiGet<BlogMediaItem[]>(
      `/admin/blog/posts/${encodeURIComponent(id)}/images`,
      {},
      { accessToken: token },
    ),
  ]);
  return (
    <AdminShell title="Edit article" user={access.user} current="blog">
      <Link href="/admin/blog/posts">All articles</Link>
      <nav className="ad-content-locales" aria-label="Article content language">
        <ul>
          {locales.map((item) => (
            <li key={item.code}>
              <a
                href={`/admin/blog/posts/${encodeURIComponent(id)}?locale=${item.code}`}
                lang={item.code}
                aria-current={item.code === selected.code ? "page" : undefined}
              >
                {item.nativeName}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {post.ok && categories.ok && tags.ok ? (
        <>
          <p className="ad-note">
            {post.data.publishedAt
              ? "This article is published. Your edits stay private until you publish again."
              : "This is a private draft."}
          </p>
          <p className="ad-note">Editing {selected.name} content.</p>
          {post.data.identity && (
            <p className="ad-note">
              Shared URL: {post.data.identity.slug} · Category: {post.data.identity.category.name}
            </p>
          )}
          {post.data.translationWarnings?.map((warning) => (
            <p className="ad-notice" key={warning}>
              {warning}
            </p>
          ))}
          {selected.isDefault && (
            <BlogMediaManager postId={id} initial={images.ok ? images.data : []} />
          )}
          <ContentForm
            key={`${id}:${selected.code}`}
            locale={editLocale}
            pageKey={id}
            resource="blog"
            revision={post.data.revision}
            operationId={randomUUID()}
            schema={blogEditorSchema(categories.data, tags.data, !selected.isDefault)}
            initial={post.data.fields}
          />
        </>
      ) : (
        <p className="ad-notice">The article could not be loaded.</p>
      )}
    </AdminShell>
  );
}
