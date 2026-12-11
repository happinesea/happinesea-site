import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import continuation from '../../src/data/manuals/continuation-web.json' with { type: 'json' };
import manuals from '../../src/lib/receiver-manuals.mjs';
import catalogue from '../../src/data/product-catalogue.json' with { type: 'json' };
import { productDetailPath } from '../../src/lib/product-materials.mjs';
import { isInitialManualRelease } from '../../src/lib/manual-release.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
test('TURBO PiX full source candidate retains all units and source assets without granting publication', () => {
  const manual = continuation.manuals[0];
  const text = readFileSync(
    'src/content/docs/manuals/turbo-pix/index.mdx',
    'utf8',
  );
  assert.equal(sha(Buffer.from(text)), manual.mdx_sha256);
  assert.equal(manual.source.page_count, 58);
  assert.equal(manual.unit_ids.length, 176);
  assert.deepEqual(
    [...text.matchAll(/data-translation-unit="([^"]+)"/g)].map((m) => m[1]),
    manual.unit_ids,
  );
  assert.equal(manual.source_figures_total, 114);
  assert.equal(manual.figures.length, 93);
  assert.equal((text.match(/<ManualFigure\s/g) ?? []).length, 93);
  for (const figure of manual.figures) {
    const name = figure.path.split('/').at(-1);
    assert(text.includes(`/assets/radiolink/turbo-pix/web-ja-v1/${name}`));
    assert.equal(
      sha(readFileSync(`public/assets/radiolink/turbo-pix/web-ja-v1/${name}`)),
      figure.sha256,
    );
  }
  assert.equal(
    productDetailPath(catalogue.find((p) => p.slug === 'turbo-pix')),
    '/radiolink/materials/turbo-pix/',
  );
  assert.equal(manual.publication_status, 'UNPUBLISHED');
  assert.equal(isInitialManualRelease(manual), false);
  assert.match(text, /^status: draft$/m);
  assert.match(text, /noindex, nofollow/);
  assert.match(text, /\/radiolink\/materials\/turbo-pix\//);
  assert.doesNotMatch(
    text,
    /この説明書に手順が掲載されていない操作|:::caution\[原典確認待ち\]/,
  );
  assert.equal(
    manuals.manuals.filter((m) => m.product_id === 'turbo-pix').length,
    1,
  );
});
