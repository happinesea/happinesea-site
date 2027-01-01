import r8xmGuarded from '../../docs/r8xm-guarded-release-jan02.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import data from '../../src/data/manuals/receiver-web-pilot.json' with { type: 'json' };
import catalogue from '../../src/data/product-catalogue.json' with { type: 'json' };
import { manualCards } from '../../src/lib/manual-directory.mjs';
import earlierGuarded from '../../docs/r6dsm-r8fm-guarded-release-dec30.json' with { type: 'json' };
import batch2Guarded from '../../docs/receiver-batch2-guarded-release-dec31.json' with { type: 'json' };
import receiverGuarded from '../../docs/r6f-r6fg-guarded-release-jan01.json' with { type: 'json' };
import batch3Guarded from '../../docs/r8ef-r12ds-guarded-release-jan01.json' with { type: 'json' };
const guarded = [
  ...earlierGuarded,
  ...batch2Guarded,
  ...receiverGuarded,
  ...batch3Guarded,
  ...r8xmGuarded,
];

const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
test('five receiver publication copies retain source/canonical identities and safe holds', () => {
  assert.equal(data.manuals.length, 5);
  for (const manual of data.manuals) {
    const mdx = fs.readFileSync(
      `src/content/docs/manuals/${manual.product_id}/index.mdx`,
    );
    const projection = guarded.find((p) => p.product_id === manual.product_id);
    if (projection) {
      assert.equal(projection.release_before.mdx_sha256, manual.mdx_sha256);
      assert.equal(
        projection.release_before.canonical_sha256,
        manual.canonical_sha256,
      );
    }
    assert.equal(
      sha(mdx),
      projection?.release_after.mdx_sha256 ?? manual.mdx_sha256,
    );
    assert.equal(manual.pdf, 'DEFERRED');
    assert.equal(manual.knowledge, 'DEFERRED');
    assert.equal(manual.publication_status, 'UNPUBLISHED');
    assert.equal(
      (mdx.toString().match(/data-translation-unit=/g) ?? []).length,
      manual.unit_ids.length,
    );
    assert(!mdx.toString().includes('PDFをダウンロード'));
    assert(!mdx.toString().includes('TECHNICAL_CONFIRMATION_REQUIRED'));
    assert(
      catalogue.find((p) => p.id === manual.product_id).detailPath ===
        manual.product_route,
    );
    assert(
      manualCards
        .find((m) => m.id === manual.product_id)
        .links.some((l) => l.href === manual.route),
    );
    for (const f of projection?.visible_figures ?? manual.figures) {
      const file = `public/assets/radiolink/${manual.product_id}/web-ja-v1/${(f.path ?? manual.figures.find((item) => item.figure_id === f.figure_id).path).split('/').at(-1)}`;
      assert.equal(sha(fs.readFileSync(file)), f.sha256);
    }
    const assets = fs.readdirSync(
      `public/assets/radiolink/${manual.product_id}/web-ja-v1`,
    );
    for (const id of manual.withheld_figure_ids) {
      assert(!assets.some((name) => name.startsWith(`${id}.`)));
      assert(!mdx.toString().includes(`figureId="${id}"`));
    }
  }
});
