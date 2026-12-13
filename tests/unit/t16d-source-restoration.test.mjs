import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import receipt from '../../docs/t16d-source-restoration-dec12.json' with { type: 'json' };
import data from '../../src/data/manuals/remaining-web.json' with { type: 'json' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
test('T16D restores canonical labels and full figures while isolating only the conflicting destructive-reset operation', () => {
  const bytes = readFileSync('src/content/docs/manuals/t16d/index.mdx');
  const text = bytes.toString('utf8');
  const m = data.manuals.find((m) => m.product_id === 't16d');
  assert.equal(sha(bytes), receipt.candidate_mdx_sha256);
  assert.equal(m.mdx_sha256, receipt.candidate_mdx_sha256);
  assert.equal(m.canonical_sha256, receipt.canonical_sha256);
  assert.equal((text.match(/data-translation-unit=/g) ?? []).length, 143);
  assert.equal((text.match(/<span id="section-/g) ?? []).length, 67);
  assert.equal(m.figures.length, 162);
  assert.equal((text.match(/<ManualFigure\s/g) ?? []).length, 162);
  assert.deepEqual(m.withheld_figure_ids, ['t16d-figure-41-0']);
  for (const addition of receipt.canonical_additions)
    assert(text.includes(addition.exact_restored_text));
  for (const cut of receipt.isolations) {
    assert(!text.includes(cut.exact_removed_text));
    assert(!text.includes(cut.exact_removed_figure_mdx));
  }
  assert(text.includes('figureId="t16d-figure-41-2"'));
  assert.match(text, /Factory Reset/);
  assert.match(text, /すべてのモデル|全モデル/);
  for (const a of receipt.assets)
    if (a.rendered)
      assert.equal(sha(readFileSync('public' + a.public_url)), a.sha256);
  assert.equal(m.publication_status, 'UNPUBLISHED');
  assert.match(text, /status: draft/);
  assert.match(text, /noindex, nofollow/);
});
