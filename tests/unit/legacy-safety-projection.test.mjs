import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  access,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import test from 'node:test';
import snapshot from '../../src/data/legacy-compatibility.json' with { type: 'json' };
import original from '../fixtures/deferred-fixed-pages.json' with { type: 'json' };
import projection from '../../src/data/legacy-safety-projection-rc8x.json' with { type: 'json' };
import {
  legacySafetySnapshot,
  projectLegacySafetyHtml,
  withholdLegacySafetyAssets,
} from '../../scripts/lib/legacy-safety-projection.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const page = snapshot.pages.find((p) => p.id === 2122);
test('legacy guide projection is exact-source-bound and preserves unrelated pages and baseline snapshots', () => {
  const before = JSON.stringify(snapshot);
  const projected = projectLegacySafetyHtml(
    page,
    (route) => '/happinesea-site' + route,
  );
  assert(
    projected.includes(
      'data-legacy-safety-hold="rc8x-legacy-firmware-guide-hold"',
    ),
  );
  assert(
    projected.includes(
      '/happinesea-site/manuals/rc8x/chapter-02/#section-2.8.2',
    ),
  );
  assert(projected.includes('接続・通電・更新を実行しないでください。'));
  assert(
    projected.includes(
      '旧手順図は、更新によりカスタマイズ音声等がリセットされる場合があると注意しています。',
    ),
  );
  assert(
    page.content_html.includes(
      'カスタマイズ音声等、リセットされる事があります。',
    ),
  );
  assert.doesNotMatch(projected, /<img|RC8Xupdate|Step\s*1|PS3|DL1|手順は以下/);
  for (const change of [
    { content_html: page.content_html + ' ' },
    { source_body_sha256: 'changed' },
    { title: 'changed' },
    { target_route: '/changed' },
    { hero: { src: projection.original_asset.route } },
  ])
    assert.throws(() => projectLegacySafetyHtml({ ...page, ...change }));
  const other = snapshot.pages.find((p) => p.id !== 2122);
  assert.equal(projectLegacySafetyHtml(other), other.content_html);
  const view = legacySafetySnapshot(snapshot);
  assert.deepEqual(view.pages, snapshot.pages);
  assert.equal(
    view.assets.find((a) => a.target_route === projection.original_asset.route)
      .publication_status,
    'BLOCKED_SAFETY_REVIEW',
  );
  assert.equal(JSON.stringify(snapshot), before);
});

test('poster and derivative identities bind the preserved body and explicit original srcset', async () => {
  const source = original.find((p) => p.id === 2122);
  assert.equal(sha(source.content_html), projection.page.source_body_sha256);
  assert.equal(sha(page.content_html), projection.page.content_html_sha256);
  const srcset = source.content_html
    .match(/srcset="([^"]+)"/)[1]
    .split(',')
    .map((v) => new URL(v.trim().split(' ')[0]).pathname);
  assert.deepEqual(srcset.sort(), [...projection.blocked_paths].sort());
  const bytes = await readFile('public' + projection.original_asset.route);
  assert.equal(bytes.length, projection.original_asset.bytes);
  assert.equal(sha(bytes), projection.original_asset.sha256);
});

test('finalization removes the copied poster, proven derivatives and exact-byte aliases without deleting unrelated bytes', async () => {
  const output = await mkdtemp(join(tmpdir(), 'legacy-safety-test-'));
  try {
    const poster = join(output, projection.original_asset.route);
    await mkdir(dirname(poster), { recursive: true });
    await copyFile('public' + projection.original_asset.route, poster);
    const derivative = join(output, projection.blocked_paths[1]);
    await writeFile(derivative, 'Captured srcset route fixture');
    const alias = join(output, 'renamed-poster.bin');
    await copyFile(poster, alias);
    const unrelated = join(output, 'same-size-unrelated.bin');
    await writeFile(unrelated, Buffer.alloc(projection.original_asset.bytes));
    const removed = await withholdLegacySafetyAssets(output, 'public');
    assert.equal(removed.length, 3);
    for (const path of [poster, derivative, alias])
      await assert.rejects(access(path), { code: 'ENOENT' });
    await access(unrelated);
    assert.deepEqual(await withholdLegacySafetyAssets(output, 'public'), []);
    const ambiguous = join(
      output,
      projection.ambiguous_observed_paths[0].route,
    );
    await writeFile(ambiguous, 'Unidentified variant');
    await assert.rejects(
      withholdLegacySafetyAssets(output, 'public'),
      /Unreviewed legacy image variant/,
    );
  } finally {
    assert.ok(
      resolve(output).startsWith(
        resolve(tmpdir()) + sep + 'legacy-safety-test-',
      ),
    );
    await rm(output, { recursive: true });
  }
});
