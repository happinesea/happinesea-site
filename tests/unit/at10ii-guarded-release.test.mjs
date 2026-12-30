import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(path, 'utf8');
const json = async (path) => JSON.parse(await read(path));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('AT10 II guarded edition is bound to seven pages and the original anchors', async () => {
  const registry = await json('src/data/manuals/guarded-manual-releases.json');
  const entry = registry.manuals.find(
    (manual) => manual.product_id === 'at10-ii',
  );
  const initial = await json('src/data/manuals/initial-release.json');
  assert.equal(entry.projection, 'WITHHELD_OPERATIONS');
  assert.equal(entry.source.version, null);
  assert.equal(entry.web_qa_status, 'PENDING_INDEPENDENT_PRODUCTION_W5');
  assert.equal(entry.release_pages.length, 7);
  for (const page of entry.release_pages) {
    const path = `src/content/docs${page.route}index.mdx`;
    const bytes = await readFile(path);
    assert.equal(sha(bytes), page.mdx_sha256, path);
    assert.equal(
      initial.find((row) => row.route === page.route)?.mdx_sha256,
      page.mdx_sha256,
    );
    assert.doesNotMatch(
      bytes.toString(),
      /\/manuals\/fidelity-preview\/|\/assets\/manual-fidelity-preview\//,
    );
  }
  const root = await read('src/content/docs/manuals/at10-ii/index.mdx');
  assert.match(root, /原典に版番号や発行日の記載はありません。/);
  const targets = JSON.parse(
    root.match(/<ManualAnchorCompatibility targets=\{(.+)\} \/>/)[1],
  );
  assert.equal(Object.keys(targets).length, 1496);
  for (const target of Object.values(targets))
    assert.match(target, /^\/manuals\/at10-ii\/(?:part-[1-6]\/)?#/);
});

test('only the three reviewed AT10 II images remain in the public manual namespace', async () => {
  const directory = 'public/assets/radiolink/at10-ii/web-ja-v1';
  const expected = new Map([
    [
      'at10ii-p1-f1.jpeg',
      'f3692444c3342373d8dae029cd5c37b1cebe207112d358a5ed655387bd41db6a',
    ],
    [
      'at10ii-p1-f2.jpeg',
      '371f39075784e048af8a2841121383fcb0608bba48660bed75fec937ae0840a2',
    ],
    [
      'at10ii-p2-f1.jpeg',
      '673f37a64c1396d09046ed239dc0e55d4458b42b0ee070cb500524ca7f17f854',
    ],
  ]);
  assert.deepEqual(
    (await readdir(directory)).sort(),
    [...expected.keys()].sort(),
  );
  for (const [name, digest] of expected)
    assert.equal(sha(await readFile(`${directory}/${name}`)), digest);
});
