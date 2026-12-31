import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import GithubSlugger from 'github-slugger';

const read = (path) => readFile(path, 'utf8');
const json = async (path) => JSON.parse(await read(path));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const proofs = await json('docs/r6dsm-r8fm-guarded-release-dec30.json');
const registry = await json('src/data/manuals/guarded-manual-releases.json');
const initial = await json('src/data/manuals/initial-release.json');

for (const proof of proofs) {
  test(`${proof.product_id} guarded source, anchors and public figures remain bound`, async () => {
    const entry = registry.manuals.find(
      (m) => m.product_id === proof.product_id,
    );
    assert.equal(entry.projection, 'WITHHELD_OPERATIONS');
    assert.equal(entry.web_qa_status, 'PENDING_INDEPENDENT_PRODUCTION_W5');
    assert.equal(entry.source.sha256, proof.source_sha256);
    assert.equal(entry.source.version, null);
    assert.equal(entry.canonical_sha256, proof.canonical_sha256);
    assert.equal(entry.release_pages.length, 1);
    assert.deepEqual(
      initial.find((x) => x.route === entry.route),
      proof.release_after,
    );
    const bytes = await readFile(`src/content/docs${entry.route}index.mdx`);
    assert.equal(sha(bytes), entry.mdx_sha256);
    const mdx = bytes.toString('utf8');
    assert.match(mdx, /原典に版番号や発行日の記載はありません。/);
    assert.doesNotMatch(
      mdx,
      /\/manuals\/fidelity-preview\/|\/assets\/manual-fidelity-preview\//,
    );
    const ids = new Set(
      Array.from(mdx.matchAll(/\bid="([^"]+)"/g), (m) => m[1]),
    );
    const slugger = new GithubSlugger();
    for (const m of mdx.matchAll(/^#{1,6}[ \t]+([^\n]+)$/gm))
      ids.add(slugger.slug(m[1].trim()));
    for (const id of proof.legacy_ids)
      assert.ok(ids.has(id), `Missing legacy anchor ${id}`);
    for (const id of proof.withheld_unit_ids)
      assert.ok(mdx.includes(`id="${id}"`));
    const directory = `public/assets/radiolink/${proof.product_id}/web-ja-v1`;
    const expected = proof.visible_figures
      .map((f) => `${f.figure_id}.jpeg`)
      .sort();
    assert.deepEqual((await readdir(directory)).sort(), expected);
    for (const figure of proof.visible_figures)
      assert.equal(
        sha(await readFile(`${directory}/${figure.figure_id}.jpeg`)),
        figure.sha256,
      );
  });
}
