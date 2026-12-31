import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeRc8xPublicPage } from '../../scripts/lib/rc8x-public-serialization.mjs';
const sentence = 'Durationは1回の音の長さで、L*1が最短、L*4が最長です。';
const prefix =
  'Keep L*1 elsewhere.\n<span id="section-2.1.4"></span>\n### Sound\n';
const suffix = '\n<span id="section-2.1.5"></span>\nKeep L*4 elsewhere.\n';
const page = { file: 'chapter-02.mdx', mdx: prefix + sentence + suffix };
test('only accepted sound UI literals are escaped for public Markdown rendering', () => {
  assert.equal(
    serializeRc8xPublicPage(page),
    prefix + sentence.replaceAll('*', '\\*') + suffix,
  );
  assert.equal(
    serializeRc8xPublicPage({ ...page, file: 'chapter-01.mdx' }),
    page.mdx,
  );
});
test('missing repeated or changed Duration scope fails closed', () => {
  for (const mdx of [
    sentence,
    prefix + suffix,
    prefix + sentence + sentence + suffix,
    prefix + sentence.replace('最短', '最長') + suffix,
    prefix + sentence,
  ])
    assert.throws(() => serializeRc8xPublicPage({ ...page, mdx }));
});

test('the exact source root product backlink uses the existing base-aware URL helper', () => {
  const original =
    "import ManualFigure from '../../../../../components/manuals/ManualFigure.astro';\n\n[RC8X商品ページへ戻る](/radiolink/rc8x/)\n";
  const result = serializeRc8xPublicPage({ file: 'index.mdx', mdx: original });
  assert.match(
    result,
    /import \{ withBase \} from '\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/lib\/urls';/,
  );
  assert(
    result.includes(
      "<a href={withBase('/radiolink/rc8x/')}>RC8X商品ページへ戻る</a>",
    ),
  );
  assert(!result.includes('](/radiolink/rc8x/)'));
  for (const mdx of [
    original + original,
    original.replace('商品', '製品'),
    original.replace('import ManualFigure', 'import Other'),
    original + 'withBase',
  ])
    assert.throws(() => serializeRc8xPublicPage({ file: 'index.mdx', mdx }));
});
