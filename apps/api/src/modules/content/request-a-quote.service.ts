import { Injectable } from "@nestjs/common";

import { readContentGlobal } from "./content-global.reader";
import { toRequestAQuoteContent } from "./request-a-quote.projection";
import { PayloadClient } from "./payload.client";

import type { ContentGlobalResult } from "./content-global.reader";
import type { ResolvedLocale } from "../../common/locale/resolved-locale";
import type { RequestAQuoteContent } from "@sam-group/types";

@Injectable()
export class RequestAQuoteService {
  constructor(private readonly payload: PayloadClient) {}

  /**
   * A custom fallback marker, like `ContactUsService`'s: this Global has no `hero` group for the
   * shared reader's default marker (`doc.hero.title`) to read, so the locale-translation check
   * reads `heading` directly instead.
   */
  find(locale: ResolvedLocale): Promise<ContentGlobalResult<RequestAQuoteContent>> {
    return readContentGlobal(
      this.payload,
      "request-a-quote",
      locale,
      toRequestAQuoteContent,
      (doc) => {
        const heading = doc.heading;
        return typeof heading === "string" ? heading.trim() : "";
      },
    );
  }
}
