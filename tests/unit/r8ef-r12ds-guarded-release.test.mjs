import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import test from 'node:test';
import proofs from '../../docs/r8ef-r12ds-guarded-release-jan01.json' with { type: 'json' };
import profile from '../../scripts/profiles/r8ef-r12ds-jan01.json' with { type: 'json' };
import registry from '../../src/data/manuals/guarded-manual-releases.json' with { type: 'json' };
import initial from '../../src/data/manuals/initial-release.json' with { type: 'json' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
for (const proof of proofs) {
  test(`${proof.product_id} release binds reviewed guarded scope and retained assets`, async () => {
    const pin = profile.products[proof.product_id];
    const entry = registry.manuals.find(
      (m) => m.product_id === proof.product_id,
    );
    assert.equal(entry.projection, 'WITHHELD_OPERATIONS');
    assert.equal(entry.web_qa_status, 'PENDING_INDEPENDENT_PRODUCTION_W5');
    assert.equal(entry.source.sha256, pin.source);
    assert.equal(entry.source.version, null);
    assert.equal(entry.canonical_sha256, pin.canonical);
    assert.equal(proof.layout_sha256, pin.layout);
    assert.equal(proof.translation_qa_sha256, pin.qa);
    assert.equal(proof.source_web_qa_sha256, pin.webQa);
    assert.equal(proof.summary_delta_qa_sha256 ?? null, pin.summaryQa ?? null);
    assert.equal(proof.full_packet_sha256, pin.fullPacket);
    assert.equal(entry.translation_qa_sha256, pin.qa);
    assert.equal(entry.source_web_qa_sha256, pin.webQa);
    assert.equal(entry.summary_delta_qa_sha256 ?? null, pin.summaryQa ?? null);
    assert.equal(proof.packet_sha256, pin.packet);
    assert.equal(proof.source_mdx_sha256, pin.mdx);
    assert.equal(proof.previous_mdx_sha256, pin.previous);
    assert.equal(
      proof.publication_qualification,
      'PENDING_INDEPENDENT_PRODUCTION_W5',
    );
    assert.deepEqual(
      initial.find((m) => m.route === entry.route),
      proof.release_after,
    );
    const bytes = await readFile(`src/content/docs${entry.route}index.mdx`);
    const mdx = bytes.toString('utf8');
    assert.equal(sha(bytes), entry.mdx_sha256);
    assert.equal(entry.mdx_sha256, proof.release_after.mdx_sha256);
    const ids = [...mdx.matchAll(/data-translation-unit="([^"]+)"/g)].map(
      (m) => m[1],
    );
    assert.equal(ids.length, pin.unit_count);
    assert.equal(new Set(ids).size, pin.unit_count);
    assert.deepEqual(ids.toSorted(), pin.unit_ids.toSorted());
    for (const id of proof.withheld_unit_ids)
      assert(mdx.includes(`id="${id}"`));
    assert.deepEqual(proof.withheld_unit_ids, pin.held);
    assert.deepEqual(proof.withheld_figure_ids, pin.held_figures);
    assert.match(mdx, /原典に版番号や発行日の記載はありません。/);
    assert.doesNotMatch(mdx, /fidelity-preview|manual-fidelity-preview/);
    if (proof.product_id === 'r8ef') {
      assert(pin.held.includes('r8ef-w030'));
      assert.match(mdx, /その設定・確認の操作案内は保留/);
      assert.doesNotMatch(mdx, /1秒以内にID SETスイッチを素早く2回押す/);
    } else {
      assert(pin.held.includes('r12ds-w017'));
      assert.match(
        mdx,
        /最終機能設定／制御確認は、.*操作案内として掲載していません/,
      );
      assert.match(mdx, /信号強度・電圧のテレメトリーセンサー/);
      assert.doesNotMatch(mdx, /1秒以内に.*2回押/);
    }
    assert.equal(
      (mdx.match(/<ManualFigure\s/g) ?? []).length,
      pin.figure_count,
    );
    for (const figure of proof.visible_figures) {
      const name = figure.path.split('/').at(-1);
      assert.equal(
        sha(
          await readFile(
            `public/assets/radiolink/${proof.product_id}/web-ja-v1/${name}`,
          ),
        ),
        figure.sha256,
      );
      assert(mdx.includes(`figureId="${figure.figure_id}"`));
    }
    for (const id of pin.held_figures)
      assert(!mdx.includes(`figureId="${id}"`));
  });
}
test('held wiring diagrams have no same-byte public aliases', async () => {
  const blocked = Object.values(profile.products).flatMap(
    (p) => p.blocked_assets,
  );
  async function walk(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}/${item.name}`;
      if (item.isDirectory()) await walk(path);
      else {
        const size = (await stat(path)).size;
        for (const asset of blocked)
          if (size === asset.bytes)
            assert.notEqual(sha(await readFile(path)), asset.sha256, path);
      }
    }
  }
  await walk('public');
});
