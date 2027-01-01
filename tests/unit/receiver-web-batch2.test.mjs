import r8xmGuarded from '../../docs/r8xm-guarded-release-jan02.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import batch from '../../src/data/manuals/receiver-web-batch2.json' with { type: 'json' };
import all from '../../src/lib/receiver-manuals.mjs';
import { manualCards } from '../../src/lib/manual-directory.mjs';
import earlierGuarded from '../../docs/r6dsm-r8fm-guarded-release-dec30.json' with { type: 'json' };
import batch2Guarded from '../../docs/receiver-batch2-guarded-release-dec31.json' with { type: 'json' };
const guarded = [...earlierGuarded, ...batch2Guarded, ...r8xmGuarded];

const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
test('batch2 copies retain independent provenance, untranslated original figures and safe holds', () => {
  assert.equal(batch.manuals.length, 5);
  assert(
    batch.manuals.every((m) =>
      all.manuals.some((r) => r.product_id === m.product_id),
    ),
  );
  for (const m of batch.manuals) {
    const mdx = fs.readFileSync(
      `src/content/docs/manuals/${m.product_id}/index.mdx`,
    );
    const projection = guarded.find((p) => p.product_id === m.product_id);
    if (projection) {
      assert.equal(projection.release_before.mdx_sha256, m.mdx_sha256);
      assert.equal(
        projection.release_before.canonical_sha256,
        m.canonical_sha256,
      );
    }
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
    for (const f of m.figures.filter(
      (f) => !projection?.withheld_figure_ids?.includes(f.figure_id),
    ))
      assert.equal(
        sha(fs.readFileSync(`${dir}/${f.path.split('/').at(-1)}`)),
        f.sha256,
      );
    for (const id of m.withheld_figure_ids)
      assert(!fs.readdirSync(dir).some((name) => name.startsWith(id + '.')));
    if (m.withheld_unit_ids.length)
      assert.equal(m.publication_readiness, 'WEB_HOLD');
  }
});
