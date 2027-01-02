import bymedbGuarded from '../../docs/bymedb-guarded-release-jan02.json' with { type: 'json' };
import r8xmGuarded from '../../docs/r8xm-guarded-release-jan02.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import batch from '../../docs/critical-source-restoration-dec12.json' with { type: 'json' };
import pilot from '../../src/data/manuals/receiver-web-pilot.json' with { type: 'json' };
import remaining from '../../src/data/manuals/remaining-web.json' with { type: 'json' };
import restorations from '../../src/data/manuals/fidelity-restorations.json' with { type: 'json' };
import released from '../../src/data/manuals/initial-release.json' with { type: 'json' };
import earlierGuarded from '../../docs/r6dsm-r8fm-guarded-release-dec30.json' with { type: 'json' };
import batch2Guarded from '../../docs/receiver-batch2-guarded-release-dec31.json' with { type: 'json' };
import receiverCandidates from '../../docs/r6f-r6fg-guarded-release-jan01.json' with { type: 'json' };
import batch3Guarded from '../../docs/r8ef-r12ds-guarded-release-jan01.json' with { type: 'json' };
const receiverGuarded = [
  ...earlierGuarded,
  ...batch2Guarded,
  ...receiverCandidates,
  ...batch3Guarded,
];

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const normalized = (text) => text.replace(/\s+/g, ' ').trim();
const metadata = [...pilot.manuals, ...remaining.manuals];

for (const receipt of batch.products) {
  test(`${receipt.site_product_id}: critical source issue isolation preserves the remaining full source`, () => {
    const bytes = readFileSync(receipt.site_page);
    const text = bytes.toString('utf8');
    const matches = metadata.filter(
      (entry) =>
        entry.product_id === receipt.site_product_id &&
        entry.route === receipt.route,
    );
    assert.equal(matches.length, 1);
    const manual = matches[0];
    const guarded = receiverGuarded.find(
      (entry) => entry.product_id === receipt.site_product_id,
    );
    if (guarded) {
      // Preserve the historical receipt binding while checking the newer projection.
      assert.equal(
        guarded.release_before.mdx_sha256,
        receipt.candidate_mdx_sha256,
      );
      assert.equal(
        guarded.release_before.canonical_sha256,
        receipt.canonical_sha256,
      );
      assert.equal(sha(bytes), guarded.release_after.mdx_sha256);
      assert.equal(manual.source.sha256, receipt.source.sha256);
      assert.deepEqual(
        [...text.matchAll(/data-translation-unit="([^"]+)"/g)].map((m) => m[1]),
        receipt.unit_ids,
      );
      assert(
        manual.withheld_unit_ids.every((id) =>
          guarded.withheld_unit_ids.includes(id),
        ),
      );
      return;
    }
    assert.equal(sha(bytes), receipt.candidate_mdx_sha256);
    assert.equal(manual.mdx_sha256, receipt.candidate_mdx_sha256);
    assert.equal(manual.canonical_sha256, receipt.canonical_sha256);
    assert.equal(manual.source.sha256, receipt.source.sha256);
    assert.equal(
      sha(normalized(text)),
      receipt.source_minus_isolations_normalized_sha256,
    );
    for (const [field, value] of Object.entries(
      receipt.preserved_publication_fields,
    ))
      assert.deepEqual(manual[field], value, `${receipt.route}: ${field}`);
    const unitIds = [...text.matchAll(/data-translation-unit="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.deepEqual(unitIds, receipt.unit_ids);
    assert.deepEqual(unitIds, manual.unit_ids);
    assert.equal(new Set(unitIds).size, unitIds.length);
    for (const id of receipt.old_explicit_anchor_ids)
      assert(text.includes(`id="${id}"`));
    assert.equal(
      (text.match(/<ManualFigure\s/g) ?? []).length,
      receipt.counts.source_figure_count,
    );
    assert.equal(manual.figures.length, receipt.counts.source_figure_count);
    assert.deepEqual(manual.withheld_figure_ids, []);
    for (const asset of receipt.assets) {
      assert(text.includes(`figureId="${asset.figure_id}"`));
      assert.equal(
        sha(readFileSync('public' + asset.public_url)),
        asset.display_sha256,
      );
      const figure = manual.figures.find(
        (entry) => entry.figure_id === asset.figure_id,
      );
      assert(figure);
      assert.equal(figure.sha256, asset.display_sha256);
    }
    for (const warning of receipt.manufacturer_warning_texts)
      assert(normalized(text).includes(normalized(warning)));
    assert(receipt.manufacturer_warning_texts.length > 0);
    for (const cut of receipt.isolations)
      assert(!text.includes(cut.exact_removed_text));
    assert.deepEqual(manual.withheld_unit_ids, [
      ...new Set(receipt.isolations.map((entry) => entry.unit_id)),
    ]);
    const partial = restorations.manuals.filter(
      (entry) =>
        entry.product_id === receipt.site_product_id &&
        entry.route === receipt.route &&
        entry.partial_unit,
    );
    assert.deepEqual(
      partial.map((entry) => entry.partial_unit),
      receipt.partial_unit_ids,
    );
    for (const entry of partial) {
      assert.equal(entry.notice_removed, false);
      assert.equal(entry.mdx_sha256, receipt.candidate_mdx_sha256);
      assert.equal(entry.canonical_sha256, receipt.canonical_sha256);
    }
    assert.equal(manual.withheld_notice_count, 0);
    const memberships = released.filter(
      (entry) => entry.route === receipt.route,
    );
    assert.equal(memberships.length, 1);
    assert.equal(memberships[0].mdx_sha256, receipt.candidate_mdx_sha256);
    assert.equal(memberships[0].canonical_sha256, receipt.canonical_sha256);
    assert.equal(manual.publication_status, 'UNPUBLISHED');
    assert.match(text, /^status: draft$/m);
    assert.match(text, /noindex, nofollow/);
    assert.doesNotMatch(
      text,
      /この説明書に手順が掲載されていない操作|:::caution\[原典確認待ち\]/,
    );
  });
}

test('critical restoration updates no unrelated metadata records or release memberships', () => {
  for (const snapshot of batch.metadata_preservation) {
    const parsed = JSON.parse(readFileSync(snapshot.path, 'utf8'));
    const records = Array.isArray(parsed) ? parsed : parsed.manuals;
    if (snapshot.path === 'src/data/manuals/initial-release.json') {
      const proof = JSON.parse(
        readFileSync('docs/at10ii-guarded-release-dec30.json', 'utf8'),
      );
      const index = records.findIndex(
        (entry) => entry.route === proof.release_before.route,
      );
      assert.deepEqual(
        records.slice(index, index + proof.release_after.length),
        proof.release_after,
      );
      records.splice(index, proof.release_after.length, proof.release_before);
    }
    const vdsProof = JSON.parse(
      readFileSync(
        'docs/vds200-single-instruction-isolation-dec13.json',
        'utf8',
      ),
    );
    const vdsIndex = records.findIndex(
      (entry) => entry.route === vdsProof.route,
    );
    if (snapshot.path === 'src/data/manuals/remaining-web.json') {
      assert.deepEqual(records[vdsIndex], vdsProof.metadata_after);
      records[vdsIndex] = vdsProof.metadata_before;
    } else if (snapshot.path === 'src/data/manuals/initial-release.json') {
      assert.deepEqual(records[vdsIndex], vdsProof.release_after);
      records[vdsIndex] = vdsProof.release_before;
    }
    const copyDelta = JSON.parse(
      readFileSync('docs/source-copy-and-critical-rows-dec13.json', 'utf8'),
    );
    for (const proof of copyDelta.products) {
      const index = records.findIndex((entry) => entry.route === proof.route);
      if (snapshot.path === 'src/data/manuals/remaining-web.json') {
        assert.equal(
          sha(JSON.stringify(records[index])),
          proof.metadata_after_sha256,
        );
        records[index] = proof.metadata_before;
      } else if (snapshot.path === 'src/data/manuals/initial-release.json') {
        assert.deepEqual(records[index], proof.release_after);
        records[index] = proof.release_before;
      }
    }
    if (snapshot.path === 'src/data/manuals/remaining-web.json') {
      const proof = JSON.parse(
        readFileSync('docs/rc4gs-v3-source-copy-delta-dec14.json', 'utf8'),
      );
      const index = records.findIndex((entry) => entry.route === proof.route);
      assert.deepEqual(records[index], proof.metadata_after);
      records[index] = proof.metadata_before;

      const f450 = JSON.parse(
        readFileSync(
          'docs/f450-attitude-example-source-copy-dec17.json',
          'utf8',
        ),
      );
      const f450Index = records.findIndex(
        (entry) => entry.route === f450.route,
      );
      assert.deepEqual(records[f450Index], f450.metadata_after);
      records[f450Index] = f450.metadata_before;
    }
    const twcProof = JSON.parse(
      readFileSync('docs/twc-official-html-restoration-dec13.json', 'utf8'),
    );
    const twcIndex = records.findIndex(
      (entry) => entry.route === twcProof.route,
    );
    if (snapshot.path === 'src/data/manuals/remaining-web.json') {
      assert.equal(
        sha(JSON.stringify(records[twcIndex])),
        twcProof.metadata_after_sha256,
      );
      records[twcIndex] = twcProof.metadata_before;
    } else if (snapshot.path === 'src/data/manuals/initial-release.json') {
      assert.deepEqual(records[twcIndex], twcProof.release_entry_after);
      records[twcIndex] = twcProof.release_entry_before;
    }
    if (snapshot.path === 'src/data/manuals/initial-release.json') {
      for (const proof of [...r8xmGuarded, ...bymedbGuarded]) {
        const index = records.findIndex(
          (entry) => entry.route === proof.release_after.route,
        );
        assert.deepEqual(records[index], proof.release_after);
        records[index] = proof.release_before;
      }
    }
    // Later source-bound PRM03 isolation changes only this existing release binding.
    // Reconstruct that historical field for the immutable unrelated-record audit.
    if (snapshot.path === 'src/data/manuals/initial-release.json') {
      for (const proof of receiverGuarded) {
        const index = records.findIndex(
          (entry) => entry.route === proof.release_after.route,
        );
        assert.deepEqual(records[index], proof.release_after);
        records[index] = proof.release_before;
      }
      const proof = JSON.parse(
        readFileSync('docs/prm03-port-dependency-isolation-dec12.json', 'utf8'),
      );
      const entry = records.find((item) => item.route === proof.route);
      assert.equal(entry.canonical_sha256, proof.canonical_sha256);
      assert.equal(entry.mdx_sha256, proof.after_mdx_sha256);
      entry.mdx_sha256 = proof.before_mdx_sha256;
    }
    if (snapshot.path === 'src/data/manuals/initial-release.json') {
      const proof = JSON.parse(
        readFileSync('docs/r8fg-v21-web-quality-release.json', 'utf8'),
      );
      const index = records.findIndex(
        (entry) => entry.route === proof.release_after.route,
      );
      assert.deepEqual(records[index], proof.release_after);
      records[index] = proof.release_before;
    }
    if (snapshot.path === 'src/data/manuals/initial-release.json') {
      const proof = JSON.parse(
        readFileSync('docs/rc8x-qualified-release-dec31.json', 'utf8'),
      );
      assert.deepEqual(
        proof.initial_release_before.map((r) => r.route),
        proof.initial_release_after.map((r) => r.route),
      );
      for (const before of proof.initial_release_before)
        assert.equal(
          before.mdx_sha256,
          proof.pages.find((p) => p.route === before.route).previous_mdx_sha256,
        );
      for (const release of proof.initial_release_after) {
        const index = records.findIndex((r) => r.route === release.route);
        assert.deepEqual(records[index], release);
        records.splice(index, 1);
      }
    }
    const unaffected = records.filter(
      (entry) => !snapshot.excluded_routes.includes(entry.route),
    );
    assert.equal(unaffected.length, snapshot.unrelated_records_count);
    assert.equal(
      sha(JSON.stringify(unaffected)),
      snapshot.unrelated_records_sha256,
    );
  }
});

test('critical source distinctions are not changed into technical guarantees', () => {
  const r6dsm = readFileSync(
    'src/content/docs/manuals/r6dsm/index.mdx',
    'utf8',
  );
  const cm210 = readFileSync(
    'src/content/docs/manuals/cm210/index.mdx',
    'utf8',
  );
  const r12ds = readFileSync(
    'src/content/docs/manuals/r12ds/index.mdx',
    'utf8',
  );
  assert.match(r6dsm, /原文「in one second」/);
  assert.match(r6dsm, /バインド手順の実行は保留/);
  assert.match(cm210, /電源電圧が3.7Vへ低下/);
  assert.match(r12ds, /図の4\.6～10 V\/DCと仕様欄の4\.8～10 Vが一致しない/);
  assert.match(r12ds, /動作電圧 \| 仕様欄は4\.8～10 V/);
  assert.match(r12ds, /寸法 \| 50×31\.5×14\.5 mm/);
  assert.match(r12ds, /PWM図は11チャンネル出力/);
});

test('RC4GS V3 draft restores the official rain condition without changing any other source content or publication fields', () => {
  const proof = JSON.parse(
    readFileSync('docs/rc4gs-v3-source-copy-delta-dec14.json', 'utf8'),
  );
  const text = readFileSync(proof.site_page, 'utf8');
  assert.equal(sha(text), proof.mdx_sha256);
  assert.equal(
    sha(text.replace(proof.new_japanese_prefix, proof.old_japanese_prefix)),
    proof.before_mdx_sha256,
  );
  assert(
    !text.includes(
      'この箇所は悪天候時の使用禁止との適用関係が確認されるまで保留します。',
    ),
  );
  assert(text.includes(proof.new_japanese_prefix));
  assert(text.includes('status: draft'));
  assert(text.includes('noindex, nofollow'));
  assert.deepEqual(
    [...text.matchAll(/data-translation-unit="([^"]+)"/g)].map((m) => m[1]),
    proof.unit_ids,
  );
  assert.deepEqual(
    [...text.matchAll(/figureId="([^"]+)"/g)].map((m) => m[1]),
    proof.figure_ids,
  );
  const fields = [
    'publication_readiness',
    'publication_status',
    'draft_scope',
    'route',
    'product_route',
    'withheld_unit_ids',
    'withheld_figure_ids',
  ];
  for (const field of fields)
    assert.deepEqual(proof.metadata_after[field], proof.metadata_before[field]);
  assert.equal(
    released.filter((entry) => entry.route === proof.route).length,
    0,
  );
});

test('F450 ATTITUDE example restores exactly the official table in its draft', () => {
  const proof = JSON.parse(
    readFileSync('docs/f450-attitude-example-source-copy-dec17.json', 'utf8'),
  );
  const body = readFileSync('src/content/docs/manuals/f450/index.mdx', 'utf8');
  const table = `\n${proof.source.table}\n`;
  assert.equal(sha(body), proof.after_mdx_sha256);
  assert.equal(sha(body.replace(table, '')), proof.before_mdx_sha256);
  assert.equal(body.split(table).length, 2);
  assert.equal(proof.source.rows.length, proof.table_rows);
  assert.match(body, /^status: draft$/m);
  assert.match(body, /content: noindex, nofollow/);
});

for (const receipt of JSON.parse(
  readFileSync('docs/transmitter-fcc-source-restoration.json', 'utf8'),
)) {
  test(`${receipt.route}: restores the source FCC statement ahead of the existing contents`, () => {
    const page = readFileSync(receipt.site_page, 'utf8').replace(/\r\n/g, '\n');
    const blocks = [
      ...page.matchAll(/^## FCCに関する記載\n[\s\S]*?(?=\n\n## 目次)/gm),
    ];
    assert.equal(blocks.length, 1);
    assert.equal(sha(blocks[0][0]), receipt.restored_block_sha256);
  });
}
