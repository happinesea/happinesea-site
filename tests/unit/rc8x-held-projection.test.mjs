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

test('retained glossary icons are source-exact and fully partitioned from held figures', () => {
  const icon = '<ManualIcon src="/assets/icon.png" figureId="ICON-1" />';
  const source = block + icon + '\n';
  const retainedRule = {
    ...rule,
    original_block_sha256: createHash('sha256').update(source).digest('hex'),
    held_asset_paths: ['/assets/test.png'],
    retained_figure_ids: ['ICON-1'],
    retained_asset_paths: ['/assets/icon.png'],
    replacement_ja: 'Source glossary\n' + icon,
  };
  const run = (localRule) =>
    projectRc8xHolds(
      [{ ...page, mdx: source }],
      { ...map, sections: [localRule] },
      { reviewOnly: true },
    );
  const result = run(retainedRule);
  assert.deepEqual(result.removed_figure_ids, ['TEST-001']);
  assert.ok(result.pages[0].mdx.includes(icon));
  assert.equal(result.pages[0].mdx.match(/id="ICON-1"/g).length, 1);
  assert.throws(
    () =>
      run({
        ...retainedRule,
        replacement_ja: retainedRule.replacement_ja.replace(
          '/assets/icon.png',
          '/assets/other.png',
        ),
      }),
    /Retained figure changed/,
  );
  assert.throws(
    () => run({ ...retainedRule, held_asset_paths: ['/assets/wrong.png'] }),
    /asset inventory/,
  );
  assert.throws(
    () => run({ ...retainedRule, retained_figure_ids: [] }),
    /inventory/,
  );
  assert.throws(
    () =>
      run({
        ...retainedRule,
        replacement_ja: retainedRule.replacement_ja + '\n![extra](/unsafe.png)',
      }),
    /Unbound replacement media/,
  );
});

test('retained source subheadings keep their natural targets without synthetic duplicates', () => {
  const retainedRule = {
    ...rule,
    retained_heading_ids: ['hidden-detail'],
    replacement_ja: '#### Hidden detail\nReviewed specification',
  };
  const output = projectRc8xHolds(
    [page],
    { ...map, sections: [retainedRule] },
    { reviewOnly: true },
  ).pages[0].mdx;
  assert.doesNotMatch(output, /<span id="hidden-detail"/);
  assert.match(output, /#### Hidden detail/);
  assert.throws(
    () =>
      projectRc8xHolds(
        [page],
        {
          ...map,
          sections: [{ ...retainedRule, replacement_ja: 'Removed title' }],
        },
        { reviewOnly: true },
      ),
    /Retained heading disappeared/,
  );
});

test('page-level procedural copy changes require exact page identity and boundary', () => {
  const patch = {
    document: page.file,
    original_page_sha256: createHash('sha256').update(block).digest('hex'),
    before: 'Reviewed footer',
    replacement_ja: 'Non-operation footer',
  };
  // A separate page avoids overlapping a numbered section replacement.
  const footer = {
    file: 'back-matter.mdx',
    route: '/manuals/rc8x/back-matter/',
    mdx: 'Reviewed footer',
  };
  const footerPatch = {
    ...patch,
    document: footer.file,
    original_page_sha256: createHash('sha256').update(footer.mdx).digest('hex'),
  };
  assert.match(
    projectRc8xHolds(
      [page, footer],
      { ...map, page_replacements: [footerPatch] },
      { reviewOnly: true },
    ).pages[1].mdx,
    /Non-operation footer/,
  );
  assert.throws(
    () =>
      projectRc8xHolds(
        [page],
        { ...map, page_replacements: [footerPatch] },
        { reviewOnly: true },
      ),
    /Some page replacements/,
  );
  assert.throws(
    () =>
      projectRc8xHolds(
        [page, footer],
        {
          ...map,
          page_replacements: [
            { ...footerPatch, original_page_sha256: '0'.repeat(64) },
          ],
        },
        { reviewOnly: true },
      ),
    /page replacement changed/,
  );
});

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
