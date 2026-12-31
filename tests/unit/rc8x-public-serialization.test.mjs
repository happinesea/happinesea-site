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
