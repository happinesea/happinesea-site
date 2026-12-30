import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import remaining from '../../src/data/manuals/remaining-web.json' with { type: 'json' };
import restorations from '../../src/data/manuals/fidelity-restorations.json' with { type: 'json' };
import copyDeltas from '../../docs/source-copy-and-critical-rows-dec13.json' with { type: 'json' };

const sha = (value) => createHash('sha256').update(value).digest('hex');

test('Remaining manual candidates isolate held units and images and preserve source hashes', () => {
  assert.equal(remaining.manuals.length, 41);
  assert.equal(
    new Set(remaining.manuals.map((m) => m.inventory_product_id)).size,
    41,
  );
  for (const manual of remaining.manuals) {
    if (manual.product_id === 'at10-ii') {
      const proof = JSON.parse(
        readFileSync('docs/at10ii-guarded-release-dec30.json', 'utf8'),
      );
      assert.equal(manual.source.sha256, proof.source_sha256);
      assert.equal(
        sha(readFileSync('src/content/docs/manuals/at10-ii/index.mdx')),
        proof.release_after[0].mdx_sha256,
      );
      continue;
    }
    const dir = `public/assets/radiolink/${manual.product_id}/web-ja-v1`;
    const mdx = readFileSync(
      `src/content/docs/manuals/${manual.product_id}/index.mdx`,
    );
    assert.equal(sha(mdx), manual.mdx_sha256);
    assert.match(mdx.toString(), /status: draft[\s\S]*noindex, nofollow/);
    assert.equal(manual.publication_status, 'UNPUBLISHED');
    assert.equal(
      manual.publication_readiness,
      [
        'ld-a40',
        'f450',
        'a560',
        'f108',
        'm435',
        't8s-bt',
        't8fb-bt',
        'crossflight-ce',
        'crossflight',
        'crossrace-pro',
        'crossrace',
        'at10-ii',
        'pixhawk',
        'mini-pix',
        'pix6',
        'at9s-pro',
        'wolf-qav250',
        't16d',
        't12d',
        'rc4gs-v3-official-edition',
        'rc6gs-v3-official-edition',
      ].includes(manual.product_id)
        ? 'WEB_QA_REQUIRED'
        : 'WEB_HOLD',
    );
    if (manual.product_id === 'rc4gs-v3-official-edition') {
      assert.equal(manual.product_route, '/radiolink/rc4gs-v3/');
      assert(existsSync('src/content/docs/manuals/rc4gs-v3/index.mdx'));
    }
    if (manual.product_id === 't16d') {
      const text = mdx.toString();
      assert.equal((text.match(/<span id="section-/g) ?? []).length, 67);
      assert.match(text, /:::caution\[安全上の注意\]/);
      assert.equal(manual.unit_ids.length, 143);
      assert.equal(manual.source_figures_total, 163);
      assert.deepEqual(manual.withheld_unit_ids, ['t16d-transmitter-4-9']);
      assert(text.includes('data-translation-unit="t16d-transmitter-4-9"'));
      assert(!text.includes('figureId="t16d-figure-41-0"'));
      assert(text.includes('figureId="t16d-figure-41-2"'));
    }
    if (manual.product_id === 'f405') {
      assert.equal(
        manual.source.document_scope,
        'QUICK_START_GUIDE_NOT_FULL_MANUAL',
      );
      assert.match(mdx.toString(), /^title: F405 V1\.1 日本語クイックガイド$/m);
    }
    if (
      ['f121', 'f121-pro', 'ts100-m10n', 'vds200'].includes(
        manual.product_id,
      ) &&
      !manual.projection?.startsWith('FULL_SOURCE_')
    ) {
      assert(manual.withheld_notice_count > 0);
      assert(manual.withheld_notice_count < manual.withheld_unit_ids.length);
    }
    if (manual.product_id === 'ts100-m10n') {
      assert.equal(manual.source.page_count, null);
      assert.match(mdx.toString(), /対象はTS100 V2\.0（M10N）です/);
    }
    if (manual.product_id === 'f125') {
      const text = mdx.toString();
      assert.equal(manual.source_figures_total, 100);
      assert.match(text, /CM120の給電元の出力電圧は5 Vを超えてはなりません/);
      assert.match(text, /FPVゴーグルのMicro USB充電端子はDC 5 V専用/);
      assert.match(text, /スロットルスティックを直ちに最下位置/);
      assert.doesNotMatch(text, /CH5スイッチを後方へ/);
      assert.match(text, /原典表記で25 MW/);
      assert.match(text, /原典では既定の送信出力は200 MW/);
    }
    if (manual.product_id === 'd460') {
      assert.match(mdx.toString(), /^## 第1章 D460の概要$/m);
      // Full source uses a document H1; the shared renderer demotes it beneath Starlight's H1.
      assert.match(mdx.toString(), /^# D460（PNP）取扱説明書$/m);
    }
    if (manual.product_id === 'd16pro-200') {
      const text = mdx.toString();
      assert.equal(manual.unit_ids.length, 74);
      assert.deepEqual(manual.withheld_unit_ids, [
        'd16pro-p2-battery-removal-ambiguous',
      ]);
      assert.equal(manual.source_figures_total, 42);
      assert.match(
        text,
        /ディスアームが完了したことを確認[\s\S]*?具体的にいつバッテリーを取り外すかは、原典の記載から確認できていません[\s\S]*?9\. 離陸時/,
      );
      assert(!text.includes('Please unplug the battery until'));
      assert.match(
        text,
        /figureId="d16pro-p1-f3"[\s\S]*?figureId="d16pro-p1-f2"[\s\S]*?figureId="d16pro-p1-f1"/,
      );
      assert.doesNotMatch(text, /不明のためnull|scopeを維持/);
    }
    const shown = manual.figures.flatMap(
      (figure) => figure.source_figure_ids ?? [figure.figure_id],
    );
    assert.equal(new Set(shown).size, shown.length);
    assert(!shown.some((id) => manual.withheld_figure_ids.includes(id)));
    assert.equal(
      shown.length + manual.withheld_figure_ids.length,
      manual.source_figures_total,
    );
    const restored = restorations.manuals.filter(
      (entry) => entry.route === manual.route && entry.partial_unit,
    );
    const blocks = mdx
      .toString()
      .split(/^<span id="([^"]+)" data-translation-unit="\1"><\/span>\s*$/m);
    const sections = new Map();
    for (let i = 1; i < blocks.length; i += 2)
      sections.set(blocks[i], blocks[i + 1]);
    for (const entry of restored) {
      assert.equal(entry.canonical_sha256, manual.canonical_sha256);
      assert.equal(entry.mdx_sha256, manual.mdx_sha256);
      assert(manual.withheld_unit_ids.includes(entry.partial_unit));
      const section = sections.get(entry.partial_unit);
      assert(section, entry.partial_unit);
      if (entry.restored_table_count > 0) assert.match(section, /^\|.+\|$/m);
      else assert(section.split('\n').some((line) => /^[^#\s]/.test(line)));
      assert.doesNotMatch(section, /:::caution\[原典確認待ち\]/);
      assert(entry.remaining_review.length > 0);
    }
    assert.equal(
      (mdx.toString().match(/:::caution\[原典確認待ち\]/g) ?? []).length,
      (manual.withheld_notice_count ?? manual.withheld_unit_ids.length) -
        new Set(
          restored
            .filter((entry) => entry.notice_removed !== false)
            .map((entry) => entry.partial_unit),
        ).size,
      manual.route,
    );
    for (const figure of manual.figures) {
      assert(
        mdx
          .toString()
          .includes(
            `/assets/radiolink/${manual.product_id}/web-ja-v1/${figure.path.split('/').at(-1)}`,
          ),
      );
      assert.equal(
        sha(readFileSync(`${dir}/${figure.path.split('/').at(-1)}`)),
        figure.sha256,
      );
    }
    for (const id of manual.withheld_figure_ids) {
      assert(!mdx.includes(`figureId="${id}"`));
      const delta = copyDeltas.products.find(
        (entry) => entry.route === manual.route,
      );
      if (delta?.isolated_figures.includes(id)) {
        // Preserve existing download bytes while removing the unsafe dependent figure from HTML.
        const original = delta.metadata_before.figures.find(
          (figure) => figure.figure_id === id,
        );
        assert(original, id);
        assert.equal(
          sha(readFileSync(`${dir}/${original.path.split('/').at(-1)}`)),
          original.sha256,
        );
      } else {
        assert(
          !existsSync(dir) ||
            !readdirSync(dir).some((filename) => filename.startsWith(id + '.')),
        );
      }
    }
  }
});
