import assert from 'node:assert/strict';

// UI labels contain literal asterisks. Markdown would otherwise pair them as
// emphasis and silently display L1 / L4. Preserve the accepted source wording
// while escaping only this exact sentence in its independently accepted scope.
export function serializeRc8xPublicPage(page) {
  if (page.file === 'index.mdx') {
    const before = '[RC8X商品ページへ戻る](/radiolink/rc8x/)';
    const importMarker =
      "import ManualFigure from '../../../../../components/manuals/ManualFigure.astro';";
    assert.equal(
      page.mdx.split(before).length,
      2,
      'Expected unique RC8X product backlink',
    );
    assert.equal(
      page.mdx.split(importMarker).length,
      2,
      'Expected unique RC8X root import',
    );
    assert.doesNotMatch(
      page.mdx,
      /\bwithBase\b/,
      'Unexpected existing RC8X URL binding',
    );
    return page.mdx
      .replace(
        importMarker,
        "import { withBase } from '../../../../../lib/urls';\n" + importMarker,
      )
      .replace(
        before,
        "<a href={withBase('/radiolink/rc8x/')}>RC8X商品ページへ戻る</a>",
      );
  }
  if (page.file !== 'chapter-02.mdx') return page.mdx;
  const marker = '<span id="section-2.1.4"></span>';
  assert.equal(
    page.mdx.split(marker).length,
    2,
    'Expected unique RC8X sound section',
  );
  const start = page.mdx.indexOf(marker);
  const following = page.mdx.slice(start + marker.length);
  const next = following.search(/^<span id="section-[\d.]+"><\/span>$/m);
  assert.ok(next >= 0, 'Missing RC8X sound section end');
  const end = start + marker.length + next;
  const block = page.mdx.slice(start, end);
  const before = 'Durationは1回の音の長さで、L*1が最短、L*4が最長です。';
  const after = 'Durationは1回の音の長さで、L\\*1が最短、L\\*4が最長です。';
  assert.equal(
    block.split(before).length,
    2,
    'Accepted RC8X Duration sentence changed',
  );
  return (
    page.mdx.slice(0, start) +
    block.replace(before, after) +
    page.mdx.slice(end)
  );
}
