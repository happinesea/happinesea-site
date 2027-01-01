import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { prepareRc8xGuardedPublication } from './lib/rc8x-guarded-publication.mjs';
import { projectRc8xHolds } from './lib/rc8x-held-projection.mjs';

assert.ok(
  !process.env.CI && process.env.PUBLICATION_MODE !== 'production',
  'Incomplete RC8X hold scopes are local review only',
);
const upstream = process.argv[2];
assert.ok(upstream, 'Expected source repository path');
const directory = join(upstream, 'manuals/rc8x/ja');
const mapBytes = await readFile(
  join(directory, 'full-publication-hold-map-r1.json'),
);
const qaBytes = await readFile(
  join(directory, 'full-publication-hold-map-r1-qa.json'),
);
const map = JSON.parse(mapBytes);
const qa = JSON.parse(qaBytes);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(mapBytes), qa.hold_map_sha256, 'Scoped source QA is stale');
assert.equal(qa.result, 'PASS_LIMITED_NON_OPERATION_SOURCE_DELTA_W3');
assert.equal(qa.independent_of_author, true, 'Independent source QA required');
assert.equal(qa.scope_complete, false, 'Unexpected scoped QA gate');
assert.equal(qa.p0_count + qa.p1_count, 0);
const prepared = await prepareRc8xGuardedPublication(upstream);
assert.equal(map.source_sha256, prepared.release.source_sha256);
assert.equal(
  map.reviewed_full_receipt_sha256,
  prepared.release.reviewed_receipt_sha256,
);
const projected = projectRc8xHolds(prepared.pages, map, { reviewOnly: true });
const output = '.superpowers/rc8x-scoped-held-review';
await mkdir(output, { recursive: true });
for (const page of projected.pages) {
  assert.match(page.file, /^(?:index|chapter-0[12]|back-matter)\.mdx$/);
  await writeFile(join(output, page.file), page.mdx);
}
await writeFile(
  join(output, 'receipt.json'),
  JSON.stringify(
    {
      ...projected,
      pages: projected.pages.map(({ mdx, ...page }) => ({
        ...page,
        mdx_sha256: sha(mdx),
      })),
      hold_map_sha256: sha(mapBytes),
      scoped_source_qa_sha256: sha(qaBytes),
      source_full_receipt_sha256: prepared.release.reviewed_receipt_sha256,
      remaining_asset_dependencies: map.additional_legacy_assets,
      shared_asset_dependencies: map.known_shared_asset_dependencies,
      web_qa: 'NOT_EXECUTED',
      publication_status: 'UNPUBLISHED',
    },
    null,
    2,
  ) + '\n',
);
console.log(
  JSON.stringify({
    output,
    sections: projected.applied_sections,
    removed_figures: projected.removed_figure_ids.length,
    production_eligible: false,
  }),
);
