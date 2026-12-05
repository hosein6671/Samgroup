import type { LocaleResponse } from "@sam-group/types";
import type { ReactNode } from "react";

export function contentLanguage(
  locales: readonly LocaleResponse[],
  requested: string | string[] | undefined,
): string {
  return (
    locales.find((item) => item.code === requested)?.code ??
    locales.find((item) => item.isDefault)?.code ??
    "en"
  );
}

export function contentLanguageHref(path: string, locale: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}locale=${encodeURIComponent(locale)}`;
}

export function ContentLanguages({
  locales,
  locale,
  path,
}: {
  readonly locales: readonly LocaleResponse[];
  readonly locale: string;
  readonly path: string;
}): ReactNode {
  if (locales.length < 2) return null;
  return (
    <nav className="ad-content-locales" aria-label="Content language">
      <ul>
        {locales.map((item) => (
          <li key={item.code}>
            <a
              href={contentLanguageHref(path, item.code)}
              aria-current={item.code === locale ? "page" : undefined}
            >
              {item.nativeName} <span>{item.code.toUpperCase()}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
