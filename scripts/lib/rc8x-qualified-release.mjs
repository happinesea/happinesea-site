import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { projectRc8xHolds } from './rc8x-held-projection.mjs';
import profile from '../profiles/rc8x-qualified-release-dec31.json' with { type: 'json' };

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sourceDirectory = 'manuals/rc8x/ja/';
const readPinned = (bytes, name) => {
  assert.equal(
    sha(bytes),
    profile.source_files[sourceDirectory + name],
    `Accepted RC8X source artifact changed: ${name}`,
  );
  return JSON.parse(bytes);
};

// Separate release-candidate gate. The existing partial/review compiler remains
// unchanged and cannot accept scope_complete=true or produce a public candidate.
// Independent source W3 qualifies this editorial scope; production W5 is separate.
export async function projectAcceptedRc8xRelease({
  pages,
  mapBytes,
  qaBytes,
  inventoryBytes,
  reviewedReceiptSha256,
}) {
  const map = readPinned(mapBytes, 'full-publication-hold-map-final.json');
  const qa = readPinned(qaBytes, 'full-publication-hold-map-final-qa.json');
  const inventory = readPinned(
    inventoryBytes,
    'full-publication-hold-map-r5-author-inventory.json',
  );
  assert.equal(
    sha(await readFile(new URL('./rc8x-held-projection.mjs', import.meta.url))),
    profile.review_compiler_sha256,
    'Accepted review compiler changed',
  );
  assert.equal(reviewedReceiptSha256, profile.original_receipt_sha256);
  assert.equal(map.reviewed_full_receipt_sha256, reviewedReceiptSha256);
  assert.equal(qa.reviewed_full_receipt_sha256, reviewedReceiptSha256);
  assert.equal(inventory.reviewed_full_receipt_sha256, reviewedReceiptSha256);
  for (const record of [map, qa, inventory])
    assert.equal(record.source_sha256, profile.source_sha256);
  assert.equal(map.scope_complete, true);
  assert.equal(qa.scope_complete, true);
  assert.equal(map.source_full_translation_preserved, true);
  assert.equal(qa.source_full_translation_preserved, true);
  assert.equal(map.status, 'SOURCE_SCOPE_ACCEPTED_PRODUCTION_W5_REQUIRED');
  assert.equal(qa.result, 'PASS_SOURCE_WIDE_NON_OPERATION_PROJECTION_W3');
  assert.equal(qa.independent_of_new_projection_author, true);
  assert.equal(qa.p0_count + qa.p1_count + qa.p2_count, 0);
  assert.equal(qa.production_candidate_W5, 'NOT_EXECUTED');
  assert.equal(qa.hold_map_sha256, sha(mapBytes));
  assert.equal(qa.author_inventory_sha256, sha(inventoryBytes));
  assert.equal(qa.reviewed_draft_sha256, inventory.hold_map_sha256);
  assert.equal(pages.length, 4);
  assert.deepEqual(
    pages.map((p) => p.file).sort(),
    Object.keys(profile.fixed_mdx).sort(),
  );
  for (const page of pages)
    assert.equal(sha(page.mdx), profile.fixed_mdx[page.file], page.file);
  const numbered = pages.flatMap((page) =>
    [...page.mdx.matchAll(/^<span id="section-([\d.]+)"><\/span>$/gm)].map(
      (m) => m[1],
    ),
  );
  const projectedIds = map.sections.map((s) => s.section_id);
  const unchanged = numbered.filter((id) => !projectedIds.includes(id));
  assert.equal(numbered.length, profile.scope.numbered_blocks);
  assert.equal(new Set(numbered).size, profile.scope.numbered_blocks);
  assert.equal(projectedIds.length, profile.scope.projected_blocks);
  assert.equal(unchanged.length, profile.scope.unchanged_blocks);
  assert.deepEqual(unchanged, qa.unchanged_numbered_blocks);
  assert.equal(qa.numbered_source_blocks, numbered.length);
  assert.equal(qa.projected_numbered_blocks, projectedIds.length);
  assert.equal(qa.reused_independently_accepted_projection_blocks, 16);
  assert.equal(qa.independently_reviewed_new_projection_blocks, 79);
  assert.equal(map.page_replacements.length, 1);
  assert.equal(qa.unnumbered_backmatter_paragraphs_replaced, 1);

  const assets = Object.entries(inventory.full_manual_asset_projection);
  const retained = assets.filter(([, a]) => a.projected_asset === 'RETAIN');
  const denied = assets.filter(([, a]) =>
    ['WITHHOLD', 'WITHHOLD_LEGACY_ORPHAN'].includes(a.projected_asset),
  );
  assert.equal(retained.length, profile.scope.retained_assets);
  assert.equal(denied.length, profile.scope.denied_assets);
  assert.equal(retained.length + denied.length, assets.length);
  assert.equal(qa.retained_asset_files, retained.length);
  assert.equal(qa.denied_asset_files, denied.length);
  assert.equal(
    qa.retained_figure_placements,
    profile.scope.retained_placements,
  );
  assert.equal(qa.held_figure_placements, profile.scope.held_placements);
  const deniedHashes = new Set(denied.map(([, a]) => a.sha256));
  assert.ok(retained.every(([, a]) => !deniedHashes.has(a.sha256)));
  for (const [path, asset] of assets) {
    assert.match(
      path,
      /^\/assets\/radiolink\/rc8x\/full-manual\/image-\d{3}\.webp$/,
    );
    assert.match(asset.sha256, /^[a-f0-9]{64}$/);
  }

  const projected = projectRc8xHolds(
    pages,
    { ...map, scope_complete: false },
    { reviewOnly: true },
  );
  assert.deepEqual(
    projected.applied_sections,
    numbered.filter((id) => projectedIds.includes(id)),
  );
  assert.equal(
    projected.removed_figure_ids.length,
    profile.scope.held_placements,
  );
  const expectedPlacements = retained.flatMap(([path, asset]) =>
    asset.fixed_mdx_placements
      .filter((p) => p.projected_placement === 'RETAIN')
      .map((p) => ({ ...p, path })),
  );
  const shown = projected.pages.flatMap((page) =>
    [...page.mdx.matchAll(/<Manual(?:Figure|Icon)\b[^>]*\/>/g)].map(
      ([tag]) => ({
        document: page.file,
        figure_id: tag.match(/\bfigureId="([^"]+)"/)?.[1],
        path: tag.match(/\bsrc="([^"]+)"/)?.[1],
      }),
    ),
  );
  assert.equal(shown.length, profile.scope.retained_placements);
  assert.deepEqual(
    shown.map((p) => `${p.document}:${p.figure_id}:${p.path}`).sort(),
    expectedPlacements
      .map((p) => `${p.document}:${p.figure_id}:${p.path}`)
      .sort(),
  );
  for (const page of projected.pages) {
    assert.doesNotMatch(
      page.mdx,
      /<ManualVideo\b|youtube(?:-nocookie)?\.com|youtu\.be/,
    );
    for (const [path] of denied) assert.ok(!page.mdx.includes(path), path);
    const urls = new Set(
      [...page.mdx.matchAll(/https?:\/\/[^\s)"'<>}]+/g)].map((m) => m[0]),
    );
    for (const link of inventory.removed_operator_link_placements)
      if (link.document === page.file) assert.ok(!urls.has(link.url), link.url);
  }
  return {
    ...projected,
    source_scope_complete: true,
    public_candidate: true,
    production_eligible: false,
    production_w5: 'PENDING_INDEPENDENT',
    hold_map_sha256: sha(mapBytes),
    source_qa_sha256: sha(qaBytes),
    inventory_sha256: sha(inventoryBytes),
    retained,
    denied,
    unchanged_numbered_blocks: unchanged,
  };
}
