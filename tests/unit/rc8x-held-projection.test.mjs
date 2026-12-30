import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { projectRc8xHolds } from '../../scripts/lib/rc8x-held-projection.mjs';

const block =
  '<span id="section-1.1"></span>\n### 1.1 Function\n' +
  '<span id="old-name"></span>\nUnconfirmed operation example.\n' +
  '#### Hidden detail\n<ManualFigure figureId="TEST-001" src="/assets/test.png" />\n';
const page = {
  route: '/manuals/rc8x/chapter-01/',
  file: 'chapter-01.mdx',
  mdx: block,
};
const rule = {
  section_id: '1.1',
  original_block_sha256: createHash('sha256').update(block).digest('hex'),
  held_figure_ids: ['TEST-001'],
  replacement_ja: 'This is a non-operation source explanation.',
};
const map = { scope_complete: false, sections: [rule] };

test('scoped projection hides instructions and figures while retaining destinations', () => {
  const result = projectRc8xHolds([page], map, { reviewOnly: true });
  const output = result.pages[0].mdx;
  assert.doesNotMatch(output, /Unconfirmed operation|<ManualFigure/);
  for (const id of ['section-1.1', 'old-name', 'hidden-detail', 'TEST-001'])
    assert.ok(output.includes(`id="${id}"`));
  assert.match(output, /### 1.1 Function/);
  assert.match(output, /non-operation source explanation/);
  assert.equal(page.mdx, block);
  assert.equal(result.production_eligible, false);
  assert.deepEqual(result.removed_figure_ids, ['TEST-001']);
});

test('incomplete scope cannot silently become a public release', () => {
  assert.throws(() => projectRc8xHolds([page], map), /review-only/);
  assert.throws(
    () =>
      projectRc8xHolds(
        [page],
        { ...map, scope_complete: true },
        { reviewOnly: true },
      ),
    /separately accepted/,
  );
  assert.throws(
    () =>
      projectRc8xHolds([{ ...page, mdx: block + 'changed' }], map, {
        reviewOnly: true,
      }),
    /block changed/,
  );
  assert.throws(
    () =>
      projectRc8xHolds(
        [page],
        { ...map, sections: [rule, rule] },
        { reviewOnly: true },
      ),
    /Duplicate/,
  );
  assert.throws(
    () =>
      projectRc8xHolds(
        [page],
        { ...map, sections: [{ ...rule, held_figure_ids: [] }] },
        { reviewOnly: true },
      ),
    /inventory/,
  );
});

test('an alias preceding the next numbered section stays at that boundary', () => {
  const first = block + '\n<span id="next-section-old-name"></span>\n';
  const combined =
    first + '<span id="section-1.2"></span>\n### 1.2 Next\nUnchanged text.\n';
  const localRule = {
    ...rule,
    original_block_sha256: createHash('sha256').update(first).digest('hex'),
  };
  const output = projectRc8xHolds(
    [{ ...page, mdx: combined }],
    { ...map, sections: [localRule] },
    { reviewOnly: true },
  ).pages[0].mdx;
  assert.ok(
    output.indexOf('next-section-old-name') >
      output.indexOf(rule.replacement_ja),
  );
  assert.match(
    output,
    /id="next-section-old-name"><\/span>\s*<span id="section-1.2"/,
  );
  assert.match(output, /1.2 Next\nUnchanged text/);
});
