import r8xmGuarded from '../../docs/r8xm-guarded-release-jan02.json' with { type: 'json' };
import receiverCandidates from '../../docs/r6f-r6fg-guarded-release-jan01.json' with { type: 'json' };
import batch3Guarded from '../../docs/r8ef-r12ds-guarded-release-jan01.json' with { type: 'json' };
import receiverBatch2 from '../../docs/receiver-batch2-guarded-release-dec31.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import batch from '../../docs/full-source-batch-dec12.json' with { type: 'json' };
import data from '../../src/lib/receiver-manuals.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
test('full-source batch preserves complete unit bodies and all figures with only the recorded source-safety isolations', () => {
  const established = [
    '/manuals/at10-ii/',
    '/manuals/twc/',
    '/manuals/pixhawk/',
    '/manuals/crossrace/',
    '/manuals/mini-pix/',
    '/manuals/at9s-pro/',
    '/manuals/ld-a40/',
    '/manuals/2-4g-micro-1w/',
    '/manuals/f722/',
    '/manuals/elrs-915mhz/',
    '/manuals/am32-70a/',
    '/manuals/bds200/',
    '/manuals/ld-b20/',
    '/manuals/cl9030/',
    '/manuals/cb86-plus/',
    '/manuals/ts100-m10n/',
    '/manuals/vds200/',
    '/manuals/d16pro-200/',
    '/manuals/r12dse/',
    '/manuals/r4fgm/',
    '/manuals/r16sm/',
    '/manuals/r16f/',
    '/manuals/r6fg/',
    '/manuals/prm-03/',
    '/manuals/su04/',
    '/manuals/sui04/',
    '/manuals/trainer-cable/',
    '/manuals/cm120/',
    '/manuals/2-4g-nano-1w/',
    '/manuals/915mhz-1w/',
    '/manuals/re15a-2s/',
  ];
  const approved = [
    'crossrace-pro',
    'crossflight',
    'crossflight-ce',
    't12d',
    'wolf-qav250',
    't8s-bt',
    'm435',
    'a560',
    'f108',
    'f450',
    't16d',
  ].map((slug) => `/manuals/${slug}/`);
  established.push(
    ...[
      '/manuals/r6f/',
      '/manuals/r8ef/',
      '/manuals/r6ds/',
      '/manuals/r9ds/',
      '/manuals/r8xm/',
      '/manuals/er16-2-4g/',
      '/manuals/r12f/',
      '/manuals/r8fgh/',
      '/manuals/r7fg/',
      '/manuals/ts100-m8n/',
      '/manuals/prm-01/',
    ],
  );
  established.push(
    '/manuals/rc4gs-v3-official-edition/',
    '/manuals/rc6gs-v3-official-edition/',
    '/manuals/t8fb-bt/',
  );
  const routes = batch.products.map((r) => r.route);
  assert.equal(new Set(routes).size, routes.length);
  assert(established.every((route) => routes.includes(route)));
  assert(
    routes.every(
      (route) =>
        established.includes(route) ||
        approved.includes(route) ||
        [
          '/manuals/d460/',
          '/manuals/su27/',
          '/manuals/f125/',
          '/manuals/f121/',
          '/manuals/f121-pro/',
          '/manuals/byme-db/',
        ].includes(route),
    ),
  );
  const isolated = batch.products.flatMap((r) => r.preserved_withheld_units);
  assert.equal(new Set(isolated).size, isolated.length);
  assert.deepEqual(
    batch.products
      .filter((r) => r.preserved_withheld_units.length)
      .map((r) => r.route)
      .sort(),
    [
      '/manuals/bds200/',
      '/manuals/d16pro-200/',
      '/manuals/elrs-915mhz/',
      '/manuals/ld-b20/',
      '/manuals/prm-03/',
      '/manuals/trainer-cable/',
      '/manuals/vds200/',
    ],
  );
  assert.deepEqual(
    batch.products.find((r) => r.route === '/manuals/d16pro-200/')
      .preserved_withheld_units,
    ['d16pro-p2-battery-removal-ambiguous'],
  );
  assert.deepEqual(
    batch.products.find((r) => r.route === '/manuals/ld-b20/')
      .preserved_withheld_units,
    [
      'ld_b20_drone_soccer-p14-u03',
      'ld_b20_drone_soccer-p15-u01',
      'ld_b20_drone_soccer-p15-u02',
      'ld_b20_drone_soccer-p20-u03',
      'ld_b20_drone_soccer-p13-f1-unit',
      'ld_b20_drone_soccer-p13-f2-unit',
      'ld_b20_drone_soccer-p14-f1-unit',
      'ld_b20_drone_soccer-p2-u03',
    ],
  );
  assert.deepEqual(
    batch.products.find((r) => r.route === '/manuals/bds200/')
      .preserved_withheld_units,
    ['bds200-p15-row3'],
  );
  assert(isolated.includes('d16pro-p2-battery-removal-ambiguous'));
  const firmware = batch.products.find(
    (r) => r.route === '/manuals/elrs-915mhz/',
  );
  assert.equal(firmware.specific_source_issue.id, 'elrs915receiver-ri02');
  assert.equal(firmware.preserved_withheld_units.length, 22);
  assert(
    firmware.preserved_withheld_units.every(
      (id) =>
        /^elrs915receiver-p[789]-/.test(id) ||
        id === firmware.region_scope_isolation.unit_id,
    ),
  );
  assert.equal(firmware.isolated_figure_ids.length, 10);
  const trainer = batch.products.find(
    (r) => r.route === '/manuals/trainer-cable/',
  );
  assert.deepEqual(trainer.preserved_withheld_units, [
    'trainercable-p3-u08',
    'trainercable-p5-u04',
  ]);
  const trainerText = readFileSync(
    'src/content/docs/manuals/trainer-cable/index.mdx',
    'utf8',
  );
  assert.match(
    trainerText,
    /正常に動作することを確認してから講習に使用してください/,
  );
  assert.doesNotMatch(
    trainerText,
    /A\.従来のHOLDモード：教官側|TRAINER MIX: ON と表示されれば/,
  );

  const prm = batch.products.find((r) => r.route === '/manuals/prm-03/');
  assert.deepEqual(prm.preserved_withheld_units, ['prm03-w026', 'prm03-w051']);
  assert.deepEqual(prm.isolated_figure_ids, ['prm03-p3-f2']);
  const prmText = readFileSync(
    'src/content/docs/manuals/prm-03/index.mdx',
    'utf8',
  );
  assert.match(prmText, /もう一端をPIXのTELEMポートに接続してください/);
  assert.doesNotMatch(
    prmText,
    /PIXまたはAPMのTELEMポート|figureId="prm03-p3-f2"/,
  );
  for (const figureId of [
    'prm03-p1-f2',
    'prm03-p5-f2',
    'prm03-p6-f2',
    'prm03-p7-f2',
  ]) {
    assert(prmText.includes(`figureId="${figureId}"`));
  }
  const prmProof = JSON.parse(
    readFileSync('docs/prm03-port-dependency-isolation-dec12.json', 'utf8'),
  );
  assert.equal(prmProof.before_mdx_sha256, prm.source_candidate_sha256);
  assert.equal(prmProof.after_mdx_sha256, prm.mdx_sha256);
  assert.equal(prmProof.preserved.new_reader_warnings, 0);
  assert.equal(prmProof.preserved.images_edited, 0);
  assert.equal(prmProof.verification.nonisolated_blocks_comparison, 'PASS');

  const twc = batch.products.find((r) => r.route === '/manuals/twc/');
  assert.equal(
    twc.document_scope,
    'CONFIRMED_OFFICIAL_HTML_ONLY_NOT_FULL_PRODUCT_MANUAL',
  );
  assert.equal(twc.units, 21);
  assert.equal(twc.figures, 4);
  const twcText = readFileSync(
    'src/content/docs/manuals/twc/index.mdx',
    'utf8',
  );
  assert.match(twcText, /ハードウェアV1\.0\.2以上/);
  assert.match(twcText, /PPM受信機には、バッテリーや電源装置を接続しない/);
  assert.match(twcText, /最大値を\+120、最小値を−120/);
  assert.match(twcText, /PPM MINを450/);
  assert.doesNotMatch(twcText, /画面の例示値を他機へ一律適用しません/);

  for (const receipt of batch.products) {
    const manual = data.manuals.find((m) => m.route === receipt.route);
    if (receipt.route === '/manuals/at10-ii/') {
      // The historical full-source receipt remains intact. The public edition
      // is now the separately pinned guarded projection of that same PDF.
      const proof = JSON.parse(
        readFileSync('docs/at10ii-guarded-release-dec30.json', 'utf8'),
      );
      assert.equal(receipt.source_sha256, proof.source_sha256);
      assert.equal(manual.source.sha256, proof.source_sha256);
      assert.equal(manual.canonical_sha256, proof.canonical_sha256);
      assert.equal(manual.projection, 'WITHHELD_OPERATIONS');
      continue;
    }
    const projection = [
      ...receiverBatch2,
      ...receiverCandidates,
      ...batch3Guarded,
      ...r8xmGuarded,
    ].find((p) => p.release_after.route === receipt.route);
    if (projection) {
      assert.equal(receipt.source_sha256, projection.source_sha256);
      assert.equal(receipt.mdx_sha256, projection.release_before.mdx_sha256);
      assert.equal(
        receipt.canonical_sha256,
        projection.release_before.canonical_sha256,
      );
      assert.equal(manual.source.sha256, projection.source_sha256);
      assert.equal(manual.canonical_sha256, projection.canonical_sha256);
      assert.equal(manual.mdx_sha256, projection.release_after.mdx_sha256);
      assert.equal(manual.projection, 'WITHHELD_OPERATIONS');
      continue;
    }
    assert.equal(manual.canonical_sha256, receipt.canonical_sha256);
    assert.equal(manual.source.sha256, receipt.source_sha256);
    const bytes = readFileSync(`src/content/docs${receipt.route}index.mdx`);
    assert.equal(sha(bytes), receipt.mdx_sha256);
    assert.equal(manual.mdx_sha256, receipt.mdx_sha256);
    assert.deepEqual(
      manual.withheld_unit_ids,
      receipt.preserved_withheld_units,
    );
    assert.deepEqual(
      manual.withheld_figure_ids,
      receipt.isolated_figure_ids ?? [],
    );
    if (!receipt.preserved_withheld_units.length)
      assert.equal(sha(bytes), receipt.source_candidate_sha256);
    const text = bytes.toString('utf8').replaceAll('\r\n', '\n');
    const blocks = [
      ...text.matchAll(
        /<span id="([^"]+)" data-translation-unit="\1"><\/span>/g,
      ),
    ];
    assert.equal(blocks.length, receipt.units);
    const unisolated = blocks
      .map((m, i) =>
        receipt.preserved_withheld_units.includes(m[1])
          ? ''
          : text.slice(m.index, blocks[i + 1]?.index ?? text.length),
      )
      .join('');
    assert.equal(sha(unisolated), receipt.nonisolated_unit_blocks_sha256);
    assert.equal(
      (text.match(/<ManualFigure\s/g) ?? []).length,
      receipt.figures,
    );
    assert.equal(manual.figures.length, receipt.figures);
    for (const figure of manual.figures)
      assert.equal(
        sha(
          readFileSync(
            `public/assets/radiolink${receipt.route.slice('/manuals'.length)}web-ja-v1/${figure.path.split('/').at(-1)}`,
          ),
        ),
        figure.sha256,
      );
    assert.equal(manual.publication_status, 'UNPUBLISHED');
    assert.match(text, /^status: draft$/m);
    assert.match(text, /noindex, nofollow/);
  }
});

test('source-copy corrections restore specification tables and isolate only the recorded critical rows', () => {
  const proof = JSON.parse(
    readFileSync('docs/source-copy-and-critical-rows-dec13.json', 'utf8'),
  );
  assert.equal(proof.new_reader_notices, 0);
  assert.equal(proof.original_figures_edited, 0);
  for (const item of proof.products) {
    const text = readFileSync(`src/content/docs${item.route}index.mdx`, 'utf8');
    assert.equal(sha(Buffer.from(text)), item.after_mdx_sha256);
    assert(item.source_unit_ids_preserved);
    assert(item.assets_unchanged);
    assert.doesNotMatch(
      text,
      /独立安全確認まで保留|実行保留|実施は保留|意味確認待ち/,
    );
    for (const id of item.whole_unit_isolations) {
      const matches = [
        ...text.matchAll(
          /<span id="([^"]+)" data-translation-unit="\1"><\/span>/g,
        ),
      ];
      const index = matches.findIndex((m) => m[1] === id);
      const body = text.slice(
        matches[index].index + matches[index][0].length,
        matches[index + 1]?.index ?? text.length,
      );
      assert.equal(body.trim(), '', id);
    }
    for (const cut of item.clause_isolations)
      assert(!text.includes(cut.exact_removed_text));
  }
  const ld = readFileSync('src/content/docs/manuals/ld-b20/index.mdx', 'utf8');
  assert.match(ld, /\| 最大充電電力 \| 60 W \|/);
  assert.match(ld, /\| 出力電圧 \| DC 2\.5～18 V \|/);
  assert.match(
    ld,
    /\| 対応バッテリー \| LiPo\/LiHv\/LiFe（2～4S）、NiMH（2～12S） \|/,
  );
  assert.match(ld, /飛行後はディスアームが成功したことを確認してください/);
  assert.match(ld, /注：アーム時はスロットルを最下位置にしてください/);
  const am32 = readFileSync(
    'src/content/docs/manuals/am32-70a/index.mdx',
    'utf8',
  );
  assert.match(
    am32,
    /\| 自動タイミング進角 \| モーターの進角を動的に調整し、レース／flower flying（原文表記）に適します。 \|/,
  );
});

test('VDS200 isolates only the source instruction to handle an armed propeller', () => {
  const proof = JSON.parse(
    readFileSync('docs/vds200-single-instruction-isolation-dec13.json'),
  );
  const bytes = readFileSync('src/content/docs/manuals/vds200/index.mdx');
  assert.equal(sha(bytes), proof.after_mdx_sha256);
  const text = bytes.toString();
  const cell =
    '<span id="vds200-text-153" data-translation-unit="vds200-text-153"></span>{""}</td>';
  assert.equal(text.split(cell).length, 2);
  assert(!text.includes(proof.original_japanese));
  const restored = text.replace(
    cell,
    '<span id="vds200-text-153" data-translation-unit="vds200-text-153"></span>{' +
      JSON.stringify(proof.original_japanese) +
      '}</td>',
  );
  assert.equal(sha(Buffer.from(restored)), proof.before_mdx_sha256);
  assert.deepEqual(
    batch.products.find((r) => r.route === proof.route)
      .preserved_withheld_units,
    [proof.isolated_unit],
  );
  assert.equal(proof.new_reader_notice, false);
});
