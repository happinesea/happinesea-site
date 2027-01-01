import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { buildRc8xFullReview } from './rc8x-full-review.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const acceptanceKey = 'full_book_acceptance_2026_12_28';
const acceptanceSha =
  '61896b26669834fac217da73f6e6810f9bbaa10e3bbfe6e0db5bb1c68369f101';
const reviewedBanner =
  ':::caution[レビュー用・操作案内の公開保留]\n' +
  '版と条件が未確認のため、この候補を根拠に送信機や受信機を設定・操作しないでください。\n:::';
const readerBanner =
  ':::caution[操作・設定に関する注意]\n' +
  '適用する版と条件が未確認のため、本書を根拠に送信機や受信機を設定・操作しないでください。\n:::';

// Product adapter: reuse the exact four accepted review documents. Routing,
// public-copy generation and legacy-anchor handling belong to the shared
// release builder. This prepares a candidate; it grants no publication rights.
export async function prepareRc8xGuardedPublication(upstream) {
  const ledger = JSON.parse(
    await readFile(
      join(upstream, 'docs/manual-quality-reaudit-web-qa.json'),
      'utf8',
    ),
  );
  const accepted = ledger.continuation_dec27_pending_scope[acceptanceKey];
  assert.equal(
    sha(JSON.stringify(accepted)),
    acceptanceSha,
    'RC8X acceptance changed',
  );
  assert.equal(accepted.W3, 'PASS_FULL_SOURCE_SCOPE_WITH_SOURCE_HOLDS');
  assert.equal(accepted.W5, 'PASS_GUARDED_REVIEW_FULL_BOOK');
  assert.equal(accepted.publication_readiness, 'WEB_HOLD');

  const review = await buildRc8xFullReview(upstream, true, {
    siteRevision: 'f794f7924debdfc23ea8e68b89b22e166c8732be',
  });
  const receiptText = review.files.get(
    '.superpowers/rc8x-full-withheld-receipt.json',
  );
  assert.equal(
    sha(receiptText),
    accepted.receipt_sha256,
    'Reviewed generation changed',
  );
  const receipt = JSON.parse(receiptText);
  const source = (
    await readFile(join(upstream, 'sources/source-inventory.jsonl'), 'utf8')
  )
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .find(
      (entry) =>
        entry.sha256 === receipt.source.sha256 && entry.language === 'en',
    );
  assert.ok(
    source?.document_id,
    'Missing exact official source inventory entry',
  );
  const pages = receipt.pages.map((page) => {
    const file = page.route.endsWith('/rc8x-full/')
      ? 'index.mdx'
      : page.route.split('/').at(-2) + '.mdx';
    const entries = [...review.files].filter(
      ([name]) => name.endsWith('.mdx') && basename(name) === file,
    );
    assert.equal(
      entries.length,
      1,
      'Missing or duplicate reviewed page: ' + file,
    );
    const mdx = entries[0][1];
    assert.equal(sha(mdx), page.mdx_sha256, 'Reviewed MDX changed: ' + file);
    assert.equal(
      mdx.split(reviewedBanner).length,
      2,
      'Missing exact safety banner',
    );
    return {
      route: page.route.replace('/fidelity-preview/rc8x-full/', '/rc8x/'),
      file,
      title: mdx.match(/^title: (.+)$/m)[1],
      mdx,
    };
  });
  assert.equal(pages.length, 4);

  // A reproducible composite snapshot gives the multi-file canonical an actual
  // byte identity. Per-file originals and reviewed edits remain in the receipt.
  const snapshotParts = [];
  for (const file of [
    '.superpowers/rc8x-full-front-matter-edited.md',
    '.superpowers/rc8x-full-chapter-01-edited.md',
    '.superpowers/rc8x-full-chapter-02-edited.md',
  ]) {
    const text = review.files.get(file);
    assert.equal(typeof text, 'string', 'Missing edited canonical snapshot');
    snapshotParts.push(text.replaceAll('\r\n', '\n').trim());
  }
  snapshotParts.push(
    (await readFile(join(upstream, 'manuals/rc8x/ja/back-matter.md'), 'utf8'))
      .replaceAll('\r\n', '\n')
      .trim(),
  );
  const canonicalSnapshot = snapshotParts.join('\n\n') + '\n';
  return {
    slug: 'rc8x',
    model: 'RC8X',
    pages,
    originalMdx: execFileSync(
      'git',
      [
        'show',
        'f794f7924debdfc23ea8e68b89b22e166c8732be:src/content/docs/manuals/rc8x/index.mdx',
      ],
      { encoding: 'utf8' },
    ),
    assets: new Map(),
    release: {
      source,
      publication_status: 'UNPUBLISHED',
      withheld_unit_ids: [],
      operational_scope_hold: true,
      edition_label: '原典2024.5.17版に対応する日本語Web版',
      canonical_sha256: sha(canonicalSnapshot),
      canonical_identity:
        'generated composite canonical snapshot; four source documents',
      source_sha256: receipt.source.sha256,
      source_review_record_sha256: acceptanceSha,
      reviewed_receipt_sha256: accepted.receipt_sha256,
      publication_readiness: 'WEB_HOLD',
      production_candidate_qa: 'NOT_EXECUTED',
      publication_authorization: 'NOT_GRANTED',
    },
    transformPage: (mdx) =>
      mdx.replace(reviewedBanner, readerBanner).trimEnd() + '\n',
    provenance: {
      source_acceptance: `docs/manual-quality-reaudit-web-qa.json#continuation_dec27_pending_scope.${acceptanceKey}`,
      source_acceptance_sha256: acceptanceSha,
      original_receipt: receipt,
      public_scope:
        'Source explanation with existing operation/applicability holds retained',
      deferred: 'Figure text localization, PDF/DOCX, Knowledge, AI',
    },
    canonicalSnapshot,
  };
}
