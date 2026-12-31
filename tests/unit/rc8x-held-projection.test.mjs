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

test('unsupported component syntax and unbound asset inventories fail closed', () => {
  const run = (source, localRule) =>
    projectRc8xHolds(
      [{ ...page, mdx: source }],
      {
        ...map,
        sections: [
          {
            ...localRule,
            original_block_sha256: createHash('sha256')
              .update(source)
              .digest('hex'),
          },
        ],
      },
      { reviewOnly: true },
    );
  for (const tag of [
    '<ManualIcon src="/unsafe.png">x</ManualIcon>',
    '<ManualFigure src="/unsafe.png"',
  ])
    assert.throws(() => run(block + tag, rule), /Unsupported figure component/);
  assert.throws(
    () =>
      run(block, {
        ...rule,
        document: 'wrong.mdx',
        held_asset_paths: ['/assets/test.png'],
      }),
    /document changed/,
  );
  assert.throws(
    () => run(block, { ...rule, document: page.file }),
    /Held asset paths required/,
  );
  const retained = {
    ...rule,
    retained_figure_ids: ['TEST-001'],
    held_figure_ids: [],
    replacement_ja:
      '<ManualFigure figureId="TEST-001" src="/assets/test.png" />',
  };
  assert.throws(() => run(block, retained), /Retained asset paths required/);
});

test('page patches cannot change headings, span paragraphs, or bypass raw byte identity', () => {
  const footer = {
    file: 'back-matter.mdx',
    mdx: '## Support\r\n\r\nRead the manual.\r\n\r\nContact support.\r\n',
  };
  const patch = {
    document: footer.file,
    original_page_sha256: createHash('sha256').update(footer.mdx).digest('hex'),
    before: 'Read the manual.',
    replacement_ja: 'Operations remain withheld.',
  };
  const run = (p) =>
    projectRc8xHolds(
      [footer],
      { scope_complete: false, sections: [], page_replacements: [p] },
      { reviewOnly: true },
    );
  assert.match(run(patch).pages[0].mdx, /Operations remain withheld/);
  assert.throws(
    () =>
      run({
        ...patch,
        original_page_sha256: createHash('sha256')
          .update(footer.mdx.replaceAll('\r\n', '\n'))
          .digest('hex'),
      }),
    /page replacement changed/,
  );
  assert.throws(
    () => run({ ...patch, before: '## Support' }),
    /plain paragraph/,
  );
  assert.throws(
    () => run({ ...patch, before: 'the manual.' }),
    /start at a paragraph/,
  );
  assert.throws(
    () => run({ ...patch, replacement_ja: '## New heading' }),
    /plain paragraph/,
  );
  assert.throws(
    () => run({ ...patch, before: 'Invented by projection' }),
    /original paragraph boundary/,
  );
  assert.throws(
    () => run({ ...patch, before: 'Read the manual.\n\nContact support.\n' }),
    /span paragraphs/,
  );
  assert.throws(
    () =>
      run({
        ...patch,
        replacement_ja: 'First paragraph.\n\nSecond paragraph.',
      }),
    /span paragraphs/,
  );
  assert.throws(
    () => run({ ...patch, replacement_ja: 'New heading\n---' }),
    /single line/,
  );
});

test('an untouched later block cannot duplicate a preserved alias', () => {
  const source =
    block +
    '<span id="section-1.2"></span>\n### 1.2 Other\n<span id="old-name"></span>\n';
  assert.throws(
    () =>
      projectRc8xHolds([{ ...page, mdx: source }], map, { reviewOnly: true }),
    /Duplicate projected page marker/,
  );
  assert.throws(
    () =>
      projectRc8xHolds(
        [
          {
            ...page,
            mdx: source.replace(
              '<span id="old-name"></span>\n',
              "<span id='old-name'></span>\n",
            ),
          },
        ],
        map,
        { reviewOnly: true },
      ),
    /block changed/,
  );
  const singleQuoted = source.replace(
    /<span id="old-name"><\/span>\n$/,
    "<span id='old-name'></span>\n",
  );
  assert.throws(
    () =>
      projectRc8xHolds([{ ...page, mdx: singleQuoted }], map, {
        reviewOnly: true,
      }),
    /Duplicate projected page marker/,
  );
});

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
