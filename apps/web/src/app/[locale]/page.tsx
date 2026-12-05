import { structuralMetadata } from "@/features/content/structural-seo";
import { contentText } from "@/i18n/localize-content";
import { publishedStructural } from "@/features/content/published-structural";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { HomeExperience } from "@/features/home/home-experience";
import { getPrivacyPolicyHref } from "@/features/legal/privacy-policy";
import { getActiveLocales } from "@/lib/locales";
import { getBlogPosts } from "@/lib/blog";

import type { BlogPostListItemResponse } from "@sam-group/types";

/**
 * The Sam Group flagship homepage, on its canonical route.
 *
 * `HomeExperience` is rendered **unchanged** — its own header note already said the lift would be
 * "this file unchanged", and it is: the component takes no props, reads no locale, and supplies
 * the `#main-content` target the root layout's skip link points at. Swapping `home-data.ts` from
 * fixtures to a Payload fetch is still the separate change it always was.
 *
 * ── What this route does and does not prove ─────────────────────────────────
 *
 * It began as the verification route for P1's topology: generated locales, a locale-correct
 * `<html lang dir>`, and a canonical tree separate from the proof tree. It is **not** a launched
 * page yet. The remaining visible launch gaps are reviewed Persian/Arabic copy and their approved
 * Arabic-script typeface pairing; until those gates close, those locale routes still render this
 * English editorial draft.
 *
 * That is why the `[locale]` layout keeps `robots: { index: false, follow: false }`.
 *
 * The title and description are the ones the deleted `app/layout.tsx` carried. They moved here
 * rather than to the layout because they describe this page rather than the tree — the proof
 * homepage inherited them from the root layout only because it had no metadata of its own.
 */
const HOME_TITLE = "Base Oils & Lubricant Supply | SAM Group";
const HOME_DESCRIPTION =
  "Source base oils, lubricant additives, automotive, industrial and marine lubricants, and coolants through SAM Group, with your technical and supply requirements in view.";

/**
 * Locale-aware homepage metadata.
 *
 * The canonical points to the current locale only. `hreflang` is deliberately absent while the
 * homepage body is still the same English editorial draft in all three locale routes: advertising
 * unreviewed translations as language alternatives would be a false signal. The launch-content
 * gate can add alternates as each locale receives reviewed copy.
 */
export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const canonical = `/${locale}`;

  return structuralMetadata("home", locale, {
    title: contentText(locale, HOME_TITLE),
    description: contentText(locale, HOME_DESCRIPTION),
    alternates: { canonical },
    openGraph: {
      type: "website",
      siteName: "SAM Group",
      title: contentText(locale, HOME_TITLE),
      description: contentText(locale, HOME_DESCRIPTION),
      url: canonical,
      locale,
      images: [
        {
          url: "/images/home/journey-requirement-to-supply.webp",
          width: 1672,
          height: 941,
          alt: contentText(locale, "SAM Group petroleum product review and supply planning"),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: contentText(locale, HOME_TITLE),
      description: contentText(locale, HOME_DESCRIPTION),
      images: ["/images/home/journey-requirement-to-supply.webp"],
    },
  });
}

/* Kept as named constants above so visible copy and social metadata cannot drift independently. */
export const HOME_SEO = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
} as const;

/** How many published articles the Insights section shows — the workbook calls it "3 Latest". */
const RECENT_POST_COUNT = 3;

/**
 * The newest published articles, newest first — `GET /blog/posts`' own default order.
 *
 * Best-effort, matching `insights/[slug]/page.tsx`'s `findRecentPosts`: `getBlogPosts` reports
 * every API condition as a value rather than throwing, and an unreachable blog service becomes an
 * empty array here, not a broken homepage. An empty array is exactly what the section already
 * renders as — the CTA-only state — so a failed fetch degrades to the same thing a genuinely
 * empty catalog would.
 */
async function findRecentPosts(locale: string): Promise<BlogPostListItemResponse[]> {
  const result = await getBlogPosts(locale, { page: 1 });

  if (!result.ok) return [];

  return result.posts.slice(0, RECENT_POST_COUNT);
}

/**
 * The two values the shared chrome needs, and the reason this page became `async`.
 *
 * `HomeExperience` renders `SiteNav`/`SiteFooter`, and NAV-1 made both of those take the route's
 * locale and the active locale set rather than guessing. The locale is this route's own segment;
 * the set is `GET /locales` through the same memoized reader `app/[locale]/layout.tsx` already
 * awaits on every render, so this adds no request — it reads a promise that is already resolved
 * by the time this component runs.
 */
export default async function HomePage({
  params,
}: {
  // A Promise in Next 15 — awaited below rather than destructured in the signature.
  readonly params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  // Four independent reads — none consumes another's result — run together so the route pays
  // for the slowest of them rather than their sum.
  const [locales, privacyPolicyHref, editorial, recentPosts] = await Promise.all([
    getActiveLocales(),
    // `null` unless a Privacy Policy is published — see `features/legal/privacy-policy.ts`.
    getPrivacyPolicyHref(locale),
    publishedStructural("home", locale),
    findRecentPosts(locale),
  ]);

  return (
    <HomeExperience
      editorial={editorial?.fields}
      locale={locale}
      locales={locales}
      privacyPolicyHref={privacyPolicyHref}
      recentPosts={recentPosts}
    />
  );
}
