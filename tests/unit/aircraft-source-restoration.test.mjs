import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import batch from '../../docs/aircraft-source-restoration-dec12.json' with { type: 'json' };
import data from '../../src/data/manuals/remaining-web.json' with { type: 'json' };
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
for (const receipt of batch.products)
  test(`${receipt.product_id}: full aircraft text and source figures retain the recorded minimal isolations`, () => {
    const bytes = readFileSync(receipt.site_page);
    const text = bytes.toString('utf8');
    const manual = data.manuals.find(
      (m) => m.route === receipt.candidate_route,
    );
    assert.equal(sha(bytes), receipt.candidate_mdx_sha256);
    assert.equal(manual.mdx_sha256, receipt.candidate_mdx_sha256);
    assert.equal(manual.canonical_sha256, receipt.canonical_sha256);
    assert.equal(manual.source.sha256, receipt.source.sha256);
    assert.equal(
      receipt.isolations.length,
      { D460: 3, SU27: 3, F125: 2, F121: 2, 'F121 Pro': 2 }[receipt.product_id],
    );
    assert.equal(
      manual.figures.length,
      { D460: 50, SU27: 51, F125: 100, F121: 102, 'F121 Pro': 73 }[
        receipt.product_id
      ],
    );
    assert.equal(
      (text.match(/<ManualFigure\s/g) ?? []).length,
      manual.figures.length,
    );
    assert.deepEqual(
      [...text.matchAll(/data-translation-unit="([^"]+)"/g)].map((m) => m[1]),
      receipt.unit_ids,
    );
    const body = text
      .replace(/<span id="同梱品一覧"><\/span>\s*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    assert.equal(sha(body), receipt.source_minus_isolations_normalized_sha256);
    for (const cut of receipt.isolations)
      assert(!text.includes(cut.exact_removed_text));
    for (const preserved of receipt.source_issues_retained_without_isolation ??
      [])
      assert(text.includes(preserved.restored_exact_text));
    for (const id of receipt.compatibility_anchor_ids)
      assert(text.includes(`id="${id}"`));
    for (const figure of manual.figures)
      assert.equal(
        sha(
          readFileSync(
            `public/assets/radiolink${manual.route.slice('/manuals'.length)}web-ja-v1/${figure.path.split('/').at(-1)}`,
          ),
        ),
        figure.sha256,
      );
    assert.doesNotMatch(
      text,
      /この説明書に手順が掲載されていない操作|:::caution\[原典確認待ち\]/,
    );
    assert.equal(manual.publication_status, 'UNPUBLISHED');
    assert.match(text, /^status: draft$/m);
    assert.match(text, /noindex, nofollow/);
  });
