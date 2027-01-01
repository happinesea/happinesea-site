import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import batch from '../../src/data/manuals/receiver-web-batch5.json' with { type: 'json' };
import pilot from '../../src/data/manuals/receiver-web-pilot.json' with { type: 'json' };
import batch2 from '../../src/data/manuals/receiver-web-batch2.json' with { type: 'json' };
import batch3 from '../../src/data/manuals/receiver-web-batch3.json' with { type: 'json' };
import batch4 from '../../src/data/manuals/receiver-web-batch4.json' with { type: 'json' };
import all from '../../src/lib/receiver-manuals.mjs';
import { manualCards } from '../../src/lib/manual-directory.mjs';

import receiverGuarded from '../../docs/r6f-r6fg-guarded-release-jan01.json' with { type: 'json' };
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
test('batch5 copies retain independent provenance, untranslated original figures and safe holds', () => {
  assert(
    batch.manuals.every((m) =>
      all.manuals.some((r) => r.product_id === m.product_id),
    ),
  );
  assert.equal(
    new Set(all.manuals.map((m) => m.product_id)).size,
    all.manuals.length,
  );
  assert(all.manuals.length >= 20);
  assert.equal(
    batch.manuals.length,
    batch.production_scope === 'SHORT_FOUR' ? 4 : 5,
  );
  // Protect the historical batch scope without counting later independent batches.
  const expectedIds = [
    ...pilot.manuals,
    ...batch2.manuals,
    ...batch3.manuals,
    ...batch4.manuals,
    ...batch.manuals,
  ]
    .map((m) => m.product_id)
    .sort();
  assert.equal(expectedIds.length, 20 + batch.manuals.length);
  assert.deepEqual(
    all.manuals
      .filter((m) => expectedIds.includes(m.product_id))
      .map((m) => m.product_id)
      .sort(),
    expectedIds,
  );
  for (const m of batch.manuals) {
    const mdx = fs.readFileSync(
      `src/content/docs/manuals/${m.product_id}/index.mdx`,
    );
    const projection = receiverGuarded.find(
      (p) => p.product_id === m.product_id,
    );
    if (projection)
      assert.equal(projection.release_before.mdx_sha256, m.mdx_sha256);
    assert.equal(
      sha(mdx),
      projection?.release_after.mdx_sha256 ?? m.mdx_sha256,
    );
    assert.equal(
      (mdx.toString().match(/data-translation-unit=/g) ?? []).length,
      m.unit_ids.length,
    );
    assert.equal(m.figure_localization, 'DEFERRED');
    assert.equal(m.pdf, 'DEFERRED');
    assert.equal(m.knowledge, 'DEFERRED');
    assert.equal(m.publication_status, 'UNPUBLISHED');
    assert(!mdx.toString().includes('PDFをダウンロード'));
    assert(
      manualCards
        .find((c) => c.id === m.product_id)
        .links.some((l) => l.href === m.route),
    );
    const dir = `public/assets/radiolink/${m.product_id}/web-ja-v1`;
    for (const f of projection?.visible_figures ?? m.figures)
      assert.equal(
        sha(fs.readFileSync(`${dir}/${f.path.split('/').at(-1)}`)),
        f.sha256,
      );
    for (const id of m.withheld_figure_ids) {
      assert(!mdx.toString().includes(`figureId="${id}"`));
      if (m.product_id === 'prm-03' && id === 'prm03-p3-f2') {
        const proof = JSON.parse(
          fs.readFileSync(
            'docs/prm03-port-dependency-isolation-dec12.json',
            'utf8',
          ),
        );
        const retained = proof.isolations.find(
          (item) => item.figure_id === id,
        ).retained_asset;
        assert.equal(retained.path, `${dir}/${id}.jpeg`);
        assert.equal(sha(fs.readFileSync(retained.path)), retained.sha256);
      } else {
        assert(!fs.readdirSync(dir).some((name) => name.startsWith(id + '.')));
      }
    }
    if (m.withheld_unit_ids.length)
      assert.equal(m.publication_readiness, 'WEB_HOLD');
  }
});
