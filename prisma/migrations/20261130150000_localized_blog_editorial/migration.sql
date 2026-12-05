-- ADR-030: additive store; existing articles, drafts and translation rows are untouched.
CREATE TABLE "blog_editorial_localizations" (
 "blog_post_id" UUID NOT NULL, "locale" TEXT NOT NULL,
 "revision" INTEGER NOT NULL DEFAULT 0 CHECK ("revision" >= 0),
 "content" JSONB NOT NULL,
 "translation_status" "translation_status" NOT NULL DEFAULT 'machine_draft',
 "published_at" TIMESTAMPTZ(6), "published_updated_at" TIMESTAMPTZ(6),
 "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "blog_editorial_localizations_pkey" PRIMARY KEY ("blog_post_id", "locale"),
 CONSTRAINT "blog_editorial_localizations_post_fkey" FOREIGN KEY ("blog_post_id") REFERENCES "blog_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "blog_editorial_localizations_locale_fkey" FOREIGN KEY ("locale") REFERENCES "locales"("code") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "blog_localized_publication_times" CHECK (
  ("published_at" IS NULL AND "published_updated_at" IS NULL) OR
  ("published_at" IS NOT NULL AND "published_updated_at" IS NOT NULL AND "published_updated_at" >= "published_at")
 )
);
CREATE FUNCTION reject_default_blog_localization() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM "locales" WHERE "code" = NEW."locale" AND "is_default") THEN
  RAISE EXCEPTION 'Default locale uses the existing Blog editorial store' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER blog_editorial_non_default BEFORE INSERT OR UPDATE ON "blog_editorial_localizations"
FOR EACH ROW EXECUTE FUNCTION reject_default_blog_localization();
CREATE FUNCTION prevent_localized_blog_default() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."is_default" AND EXISTS (SELECT 1 FROM "blog_editorial_localizations" WHERE "locale" = OLD."code") THEN
  RAISE EXCEPTION 'A localized Blog locale cannot become the default' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER blog_localization_default_guard BEFORE UPDATE OF "is_default" ON "locales"
FOR EACH ROW EXECUTE FUNCTION prevent_localized_blog_default();
