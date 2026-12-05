import Image from "next/image";
import type { ReactNode } from "react";
import { structuralTranslator, type StructuralFields } from "@/features/content/structural-copy";

import { Arrow, LogoMark } from "@/features/site/logo-mark";

import { ANCHORS, INTRO as SOURCE_INTRO } from "../contact-data";

/**
 * 1 · Contact hero.
 *
 * The same construction the other corporate pages open with — eyebrow, display heading, lead, one
 * action — on the midnight surface with the blueprint field behind it. Its single action is an
 * in-page anchor rather than a route, for the reason `solutions-data.ts` states about its own hero:
 * the thing it is asking for is directly below.
 *
 * A Server Component. No state, no JavaScript.
 */
export function ContactHero({
  locale = "en",
  editorial,
}: { readonly locale?: string; readonly editorial?: StructuralFields } = {}): ReactNode {
  const t = structuralTranslator("contact-page", locale, editorial);
  const INTRO = {
    eyebrow: t(SOURCE_INTRO.eyebrow),
    heading: t(SOURCE_INTRO.heading),
    lead: t(SOURCE_INTRO.lead),
  };
  return (
    <section className="ct-hero" data-surface="midnight">
      <div className="fs-blueprint" aria-hidden="true" />

      <div className="fs-wrap ct-hero-inner">
        <div className="ct-hero-copy">
          <p className="fs-eyebrow">{INTRO.eyebrow}</p>
          <h1 className="fs-d1">{INTRO.heading}</h1>
          <p className="fs-lead ct-hero-lead">{INTRO.lead}</p>

          <p className="ct-hero-action">
            <a href={`#${ANCHORS.form}`} className="fs-btn fs-btn--gold">
              {t("Open the enquiry form")}
              <Arrow size={15} />
            </a>
          </p>
        </div>

        <figure className="ct-hero-media">
          <Image
            src="/images/home/cta-technical-conversation.webp"
            alt={t("Technical sales discussion about a petroleum product requirement")}
            fill
            priority
            sizes="(max-width: 900px) calc(100vw - 40px), 42vw"
          />
          <span className="fs-photo-brand" aria-hidden="true">
            <LogoMark height={18} />
            <span>SAM GROUP</span>
          </span>
          <figcaption>
            <span>{t("One enquiry route")}</span>
            {t("Product · quote · sample · documentation")}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
