import { FAMILIES } from "@/features/products/products-data";
import Link from "next/link";
import { AdminShell } from "@/features/admin/admin-shell";
import { requireAdminAccess } from "@/features/admin/session/require-admin";
import type { ReactNode } from "react";
import { getActiveLocales } from "@/lib/locales";
import {
  ContentLanguages,
  contentLanguage,
  contentLanguageHref,
} from "@/features/admin/content/content-language";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string | string[] }>;
}): Promise<ReactNode> {
  const access = await requireAdminAccess("content");
  const locales = access.state === "authorized" ? await getActiveLocales().catch(() => []) : [];
  const locale = contentLanguage(locales, (await searchParams).locale);
  return (
    <AdminShell
      title="Website content"
      user={access.state === "authorized" || access.state === "forbidden" ? access.user : null}
      current="content"
    >
      {access.state !== "authorized" ? (
        <p>Content editing is not available for this session.</p>
      ) : (
        <>
          <ContentLanguages locales={locales} locale={locale} path="/admin/content" />
          <p className="ad-note">
            Edit page content in each language, save drafts and publish reviewed changes.
          </p>
          <div className="ad-module-grid">
            {[
              ["about-us", "About us"],
              ["customized-solutions", "Customized solutions"],
              ["quality-certifications", "Quality & certifications"],
              ["contact-page", "Contact page"],
              ["contact-us", "Contact details"],
              ["product-finder", "Product Finder page"],
              ["request-a-quote", "Request a Quote page"],
              ["faq-page", "FAQ page & SEO"],
              ["home", "Home page"],
              ["products-landing", "Products landing page"],
              ["export-logistics", "Export & logistics"],
              ["header", "Header navigation"],
              ["footer", "Footer"],
            ].map(([key, label]) => (
              <Link
                className="ad-module-card"
                key={key}
                href={contentLanguageHref("/admin/content/" + key, locale)}
              >
                {label}
              </Link>
            ))}
          </div>
          <Link className="ad-module-card" href={contentLanguageHref("/admin/faqs", locale)}>
            Shared FAQ library
          </Link>
          <h2>Product category content</h2>
          <div className="ad-module-grid">
            {FAMILIES.map((family) => (
              <Link
                className="ad-module-card"
                key={family.id}
                href={contentLanguageHref("/admin/content/category-" + family.id, locale)}
              >
                {family.name}
              </Link>
            ))}
          </div>
        </>
      )}
    </AdminShell>
  );
}
