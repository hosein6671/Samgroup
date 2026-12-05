#!/bin/sh
# Publishes the reviewed product content (five finalized languages, ADR-027), the Turbine oil grade
# display labels (ADR-028), the product classification corrections (ADR-030) and the application
# groups (ADR-029) on the VPS, in one guided run:
#
#   sh ./deploy/product-content.sh
#
# 1. Shows what would change, writing nothing.
# 2. Stops if anything is refused or in error.
# 3. Asks you to type "yes", then publishes through the same guarded CLIs, with the file hash the
#    check just printed.
#
# Safe to run again: every step skips what is already in place. The application groups are checked
# after the classification step has run, because the groups of a family follow its products.
# The content file is the one inside the current API image.
set -eu

run() { sh ./deploy/compose.sh --profile operations run --rm -T platform-migrate "$@"; }
run_cms() { sh ./deploy/compose.sh --profile operations run --rm -T cms-migrate "$@"; }
FILE=/app/content/PRODUCT_CONTENT_IMPORT.json
CONTENT="dist/modules/catalog/import/content/content-import.run.js"
GRADES="dist/modules/catalog/grade-relabel/grade-relabel.run.js"
TAXONOMY="dist/modules/catalog/taxonomy-fix/taxonomy-fix.run.js"
GROUPS="dist/modules/catalog/application-groups-seed/application-groups-seed.run.js"


# Both content stores must pass their publication checks before any content is written.
run node dist/modules/catalog/import/content/publication-check.js "$FILE"
CMS_FILE=/cms-cli/content/cms-publication.json
CMS_IMPORT=src/editorial/import-editor-snapshot.ts
cms_hash="$(run_cms node -p "require('/cms-cli/content/cms-publication-manifest.json').sha256")"
cms_check="$(run_cms node --import tsx "$CMS_IMPORT" "$CMS_FILE" --production)"
actual_cms_hash="$(printf '%s\n' "$cms_check" | sed -n 's/.*"sha256":"\([0-9a-f]*\)".*/\1/p' | head -n 1)"
if [ "$cms_hash" != "$actual_cms_hash" ]; then
  echo "CMS publication hash differs from the release manifest. Nothing was written." >&2
  exit 1
fi
echo "$cms_check"


# Replacement permission is bounded to the reviewed packet's existing product identities.
replace_slugs="$(run node -e 'const p=require("/app/content/PRODUCT_CONTENT_IMPORT.json");for(const x of p.products){if(!/^[a-z0-9][a-z0-9-]*$/.test(x.slug))throw Error("Invalid release slug");console.log(x.slug)}')"
set --
for slug in $replace_slugs; do set -- "$@" --replace "$slug"; done

echo "== 1/4 Product content — check only"
if ! check="$(run node "$CONTENT" --prepare-inactive --file "$FILE" "$@" 2>&1)"; then
  echo "$check"
  echo
  echo "Stopped: some products are refused or in error. Nothing was written."
  exit 1
fi
echo "$check"
hash="$(echo "$check" | sed -n 's/^SHA-256 *//p')"

echo
echo "== 2/4 Turbine oil grade labels — check only"
relabel=yes
if ! grades="$(run node "$GRADES" 2>&1)"; then
  echo "$grades"
  echo "Grade labels will be skipped."
  relabel=no
else
  echo "$grades"
fi

echo
echo "== 3/4 Product classification — check only"
if ! taxonomy="$(run node "$TAXONOMY" 2>&1)"; then
  echo "$taxonomy"
  echo
  echo "Stopped: the classification check failed. Nothing was written."
  exit 1
fi
echo "$taxonomy"

echo
echo "== 4/4 Application groups are checked after step 3 is written."
echo
printf 'Type yes to publish the above: '
read -r answer
[ "$answer" = "yes" ] || { echo "Cancelled. Content publication is incomplete."; exit 1; }

sh ./deploy/compose.sh --profile operations run --rm -T \
  -e SAM_ALLOW_PRODUCT_CONTENT_IMPORT=true platform-migrate \
  node "$CONTENT" --prepare-inactive --file "$FILE" "$@" --apply --confirm-target sam_platform \
  --expect-sha256 "$hash" --operator "${SAM_OPERATOR:-$(whoami)}"

if [ "$relabel" = yes ]; then
  sh ./deploy/compose.sh --profile operations run --rm -T \
    -e SAM_ALLOW_GRADE_RELABEL=true platform-migrate \
    node "$GRADES" --apply --confirm-target sam_platform
fi
sh ./deploy/compose.sh --profile operations run --rm -T \
  -e SAM_ALLOW_TAXONOMY_FIX=true platform-migrate \
  node "$TAXONOMY" --apply --confirm-target sam_platform

echo
echo "== 4/4 Application groups"
if ! seed="$(run node "$GROUPS" 2>&1)"; then
  echo "$seed"
  echo "Stopped before the groups: steps 1-3 are written, nothing of step 4."
  exit 1
fi
echo "$seed"
sh ./deploy/compose.sh --profile operations run --rm -T \
  -e SAM_ALLOW_APPLICATION_GROUP_SEED=true platform-migrate \
  node "$GROUPS" --apply --confirm-target sam_platform

echo "== CMS content — publish all finalized languages"
cms_result="$(run_cms node --import tsx "$CMS_IMPORT" "$CMS_FILE" --production --apply \
  --publish-approved "--approve-sha256=$cms_hash" "--operator=${SAM_OPERATOR:-$(whoami)}")"
printf '%s\n' "$cms_result"
cms_receipt="$(printf '%s\n' "$cms_result" | sed -n '/^{"verified":/p' | tail -n 1)"
[ -n "$cms_receipt" ] || { echo "Missing CMS publication receipt." >&2; exit 1; }
echo "== Activate languages after both content stores are verified"
printf '%s\n' "$cms_receipt" | run node prisma/activate-release-locales.mjs \
  --apply --confirm-target=sam_platform "--expect-sha256=$hash" \
  "--operator=${SAM_OPERATOR:-$(whoami)}" "--product-file=$FILE"


echo "Done. All finalized language content is published."
