-- ADR-029: provision support without public activation; preserve every existing row.
INSERT INTO "locales" ("id", "code", "name", "native_name", "direction", "is_active", "is_default", "sort_order")
VALUES
  (gen_random_uuid(), 'hi', 'Hindi', 'हिन्दी', 'ltr', false, false, 4),
  (gen_random_uuid(), 'fr', 'French', 'Français', 'ltr', false, false, 5)
ON CONFLICT ("code") DO NOTHING;
