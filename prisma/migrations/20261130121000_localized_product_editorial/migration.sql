-- ADR-027: additive storage. Existing default-locale rows are not rewritten.
CREATE TABLE "product_editorial_localizations" (
  "product_id" UUID NOT NULL,
  "locale" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0 CHECK ("revision" >= 0),
  "content" JSONB NOT NULL,
  "published_sections" JSONB,
  "translation_status" "translation_status" NOT NULL DEFAULT 'machine_draft',
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_editorial_localizations_pkey" PRIMARY KEY ("product_id", "locale"),
  CONSTRAINT "product_editorial_localizations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "product_editorial_localizations_locale_fkey" FOREIGN KEY ("locale") REFERENCES "locales"("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE FUNCTION reject_default_product_localization() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "locales" WHERE "code" = NEW."locale" AND "is_default") THEN
    RAISE EXCEPTION 'Default locale uses the existing product editorial store' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER product_editorial_non_default BEFORE INSERT OR UPDATE ON "product_editorial_localizations"
FOR EACH ROW EXECUTE FUNCTION reject_default_product_localization();

CREATE FUNCTION prevent_localized_product_default() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."is_default" AND EXISTS (SELECT 1 FROM "product_editorial_localizations" WHERE "locale" = OLD."code") THEN
    RAISE EXCEPTION 'A localized product locale cannot become the default' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER product_localization_default_guard BEFORE UPDATE OF "is_default" ON "locales"
FOR EACH ROW EXECUTE FUNCTION prevent_localized_product_default();

ALTER TABLE "admin_audit_events" ADD COLUMN "metadata" JSONB;
