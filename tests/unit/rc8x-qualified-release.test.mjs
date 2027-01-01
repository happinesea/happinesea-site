import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import test from 'node:test';
import profile from '../../scripts/profiles/rc8x-qualified-release-dec31.json' with { type: 'json' };
import proof from '../../docs/rc8x-qualified-release-dec31.json' with { type: 'json' };
import registry from '../../src/data/manuals/guarded-manual-releases.json' with { type: 'json' };
import initial from '../../src/data/manuals/initial-release.json' with { type: 'json' };
import historicalInventory from '../../docs/rc8x-rc8p-publication-inventory.json' with { type: 'json' };
import { projectAcceptedRc8xRelease } from '../../scripts/lib/rc8x-qualified-release.mjs';
import { collectHeadings } from '../../scripts/lib/rc8x-full-review.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
test('separate accepted-source gate rejects unpinned projection input', async () => {
  await assert.rejects(
    projectAcceptedRc8xRelease({ mapBytes: Buffer.from('{}') }),
    /Accepted RC8X source artifact changed/,
  );
});

test('RC8X public candidate binds all accepted scope while production W5 stays separate', async () => {
  assert.equal(proof.source_revision, profile.source_revision);
  assert.equal(proof.source_sha256, profile.source_sha256);
  assert.equal(proof.original_receipt_sha256, profile.original_receipt_sha256);
  assert.equal(
    proof.hold_map_sha256,
    profile.source_files[
      'manuals/rc8x/ja/full-publication-hold-map-final.json'
    ],
  );
  assert.equal(
    proof.source_qa_sha256,
    profile.source_files[
      'manuals/rc8x/ja/full-publication-hold-map-final-qa.json'
    ],
  );
  assert.equal(
    proof.source_asset_inventory_sha256,
    profile.source_files[
      'manuals/rc8x/ja/full-publication-hold-map-r5-author-inventory.json'
    ],
  );
  assert.equal(proof.source_scope_complete, true);
  assert.equal(proof.source_full_readiness, 'WEB_HOLD');
  assert.equal(proof.production_w5, 'PENDING_INDEPENDENT');
  assert.equal(
    proof.publication_qualification,
    'PENDING_INDEPENDENT_PRODUCTION_W5',
  );
  assert.equal(proof.applied_sections.length, 95);
  assert.equal(proof.unchanged_numbered_blocks.length, 19);
  assert.equal(
    new Set([...proof.applied_sections, ...proof.unchanged_numbered_blocks])
      .size,
    114,
  );
  assert.equal(proof.removed_figure_ids.length, 183);
  assert.equal(proof.retained_assets.length, 39);
  assert.equal(proof.denied_assets.length, 171);
  const entry = registry.manuals.find((m) => m.product_id === 'rc8x');
  assert.equal(entry.source_full_readiness, 'WEB_HOLD');
  assert.equal(entry.web_qa_status, 'PENDING_INDEPENDENT_PRODUCTION_W5');
  assert.equal(entry.hold_map_sha256, proof.hold_map_sha256);
  assert.deepEqual(
    entry.withheld_unit_ids,
    proof.applied_sections.map((s) => 'section-' + s),
  );
  assert.deepEqual(
    entry.release_pages.map((page) => ({
      route: page.route,
      canonical_sha256: page.canonical_sha256,
      mdx_sha256: page.mdx_sha256,
    })),
    proof.initial_release_after,
  );
  let figures = 0;
  const sections = [];
  for (const page of proof.pages) {
    const bytes = await readFile(`src/content/docs/manuals/rc8x/${page.file}`);
    const mdx = bytes.toString('utf8');
    assert.equal(sha(bytes), page.mdx_sha256);
    assert.equal(
      initial.find((r) => r.route === page.route).mdx_sha256,
      page.mdx_sha256,
    );
    assert.doesNotMatch(
      mdx,
      /fidelity-preview|<ManualVideo\b|youtube(?:-nocookie)?\.com|youtu\.be/,
    );
    const ids = new Set(
      [...mdx.matchAll(/\bid="([^"]+)"/g)]
        .map((m) => m[1])
        .concat(collectHeadings(mdx).map((h) => h.id)),
    );
    for (const id of page.legacy_ids)
      assert(ids.has(id), `${page.route}#${id}`);
    sections.push(
      ...[...mdx.matchAll(/^<span id="section-([\d.]+)"><\/span>$/gm)].map(
        (m) => m[1],
      ),
    );
    figures += (mdx.match(/<Manual(?:Figure|Icon)\b/g) ?? []).length;
    for (const asset of proof.denied_assets) assert(!mdx.includes(asset.path));
  }
  assert.equal(sections.length, 114);
  assert.equal(new Set(sections).size, 114);
  assert.equal(figures, 39);
  assert.equal(
    sha(await readFile('scripts/lib/rc8x-held-projection.mjs')),
    profile.review_compiler_sha256,
  );
});

test('all public denied paths and same-byte aliases stay absent; safe bytes remain unchanged', async () => {
  for (const asset of proof.retained_assets)
    assert.equal(sha(await readFile('public' + asset.path)), asset.sha256);
  for (const asset of proof.denied_assets)
    await assert.rejects(readFile('public' + asset.path), { code: 'ENOENT' });
  const sizes = new Set(proof.denied_assets.map((a) => a.bytes));
  const denied = new Set(proof.denied_assets.map((a) => a.sha256));
  async function walk(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}/${item.name}`;
      if (item.isDirectory()) await walk(path);
      else if (item.isFile() && sizes.has((await stat(path)).size))
        assert(!denied.has(sha(await readFile(path))), path);
    }
  }
  await walk('public');
});

test('RC8P dependency repair changes exactly three shared figure tags and preserves other bytes', async () => {
  assert.equal(proof.dependent_rc8p_repairs.length, 2);
  assert.equal(
    proof.dependent_rc8p_repairs.flatMap((p) => p.figures).length,
    3,
  );
  for (const page of proof.dependent_rc8p_repairs) {
    const after = await readFile(page.file, 'utf8');
    assert.equal(sha(after), page.after_sha256);
    let original = after;
    for (const figure of page.figures) {
      const asset = historicalInventory.products
        .find((p) => p.product === 'rc8p')
        .assets.find((a) => a.figure_id === figure.figure_id);
      assert.equal(asset.src, figure.path);
      const tag = `<ManualFigure\n  src="${asset.src}"\n  width={${asset.width}}\n  height={${asset.height}}\n  alt="RC8P ${asset.section}"\n  caption="RC8P ${asset.section}"\n  figureId="${asset.figure_id}"\n/>`;
      const replacement = `<span id="${figure.figure_id}" data-withheld-source-figure="${figure.figure_id}"></span>\n\n:::caution[図の掲載保留]\nこの図は掲載していません。省略された図を根拠に取り付け・配線・通電・ファイル操作を実行しないでください。対象機器と適用条件の確認が必要です。\n:::`;
      assert.equal(original.split(replacement).length, 2);
      original = original.replace(replacement, tag);
    }
    assert.equal(sha(original), page.before_sha256);
  }
});
