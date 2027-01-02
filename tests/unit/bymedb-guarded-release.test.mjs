import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import test from 'node:test';
import proofList from '../../docs/bymedb-guarded-release-jan02.json' with { type: 'json' };
import pin from '../../scripts/profiles/bymedb-jan02.json' with { type: 'json' };
import registry from '../../src/data/manuals/guarded-manual-releases.json' with { type: 'json' };
import initial from '../../src/data/manuals/initial-release.json' with { type: 'json' };
const sha = (b) => createHash('sha256').update(b).digest('hex');

test('Byme-DB guarded candidate binds the accepted ledger scope and preserves original assets', async () => {
  const p = proofList[0];
  const entry = registry.manuals.find((m) => m.product_id === pin.slug);
  assert.equal(p.source_product, 'bymedb');
  assert.equal(entry.source.sha256, pin.source);
  assert.equal(entry.source.version, 'V1.0');
  assert.equal(entry.canonical_sha256, pin.canonical);
  assert.equal(entry.translation_qa_sha256, pin.qa);
  assert.equal(entry.source_ledger_sha256, pin.ledger_sha256);
  assert.equal(p.source_ledger_sha256, pin.ledger_sha256);
  assert.equal(p.layout_sha256, pin.layout);
  assert.equal(p.full_packet_sha256, pin.fullPacket);
  assert.equal(p.packet_sha256, pin.packet);
  assert.equal(p.source_mdx_sha256, pin.mdx);
  assert.equal(entry.web_qa_status, 'PENDING_INDEPENDENT_PRODUCTION_W5');
  assert.deepEqual(
    initial.find((x) => x.route === entry.route),
    p.release_after,
  );
  const bytes = await readFile('src/content/docs/manuals/byme-db/index.mdx');
  const mdx = bytes.toString('utf8');
  assert.equal(sha(bytes), entry.mdx_sha256);
  assert.equal(entry.mdx_sha256, p.release_after.mdx_sha256);
  const ids = [...mdx.matchAll(/data-translation-unit="([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(ids.toSorted(), pin.unit_ids.toSorted());
  assert.equal(new Set(ids).size, 66);
  assert.deepEqual(p.withheld_unit_ids, pin.held);
  assert.deepEqual(p.withheld_figure_ids, pin.held_figures);
  for (const id of pin.held) assert(mdx.includes('id="' + id + '"'));
  assert.match(mdx, /14\+/);
  assert.match(mdx, /ブレードの回転による負傷/);
  assert.match(mdx, /操作・接続の案内を保留/);
  assert.equal((mdx.match(/<ManualFigure\s/g) ?? []).length, 25);
  assert.match(mdx, /role="logo"/);
  for (const f of p.visible_figures) {
    assert.equal(
      sha(
        await readFile(
          'public/assets/radiolink/byme-db/web-ja-v1/' +
            f.path.split('/').at(-1),
        ),
      ),
      f.sha256,
    );
    assert(mdx.includes('figureId="' + f.figure_id + '"'));
  }
  for (const id of pin.held_figures)
    assert(!mdx.includes('figureId="' + id + '"'));
});

test('held Byme-DB source images have no same-byte public aliases', async () => {
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = dir + '/' + e.name;
      if (e.isDirectory()) await walk(path);
      else {
        const size = (await stat(path)).size;
        for (const blocked of pin.blocked_assets)
          if (size === blocked.bytes)
            assert.notEqual(sha(await readFile(path)), blocked.sha256, path);
      }
    }
  }
  await walk('public');
});
