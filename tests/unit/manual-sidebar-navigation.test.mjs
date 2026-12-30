import { initialManualReleaseEntries } from '../../src/lib/manual-release.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import receiverManuals from '../../src/lib/receiver-manuals.mjs';
import { categoryIds } from '../../src/lib/radiolink-categories.mjs';
import {
  catalogueManualSidebar,
  manualSidebar,
  manualAnchorTargets,
} from '../../scripts/lib/manual-navigation.mjs';

const root = new URL('../../', import.meta.url);
const inventory = JSON.parse(
  readFileSync(new URL('src/data/manuals/existing-ja.json', root)),
);

test('each reviewed top-level topic has a chapter route with all its semantic blocks exactly once', () => {
  for (const manual of inventory.manuals.filter(
    (entry) => entry.publication_status === 'publication_copy',
  )) {
    const groups = [];
    for (const section of manual.semantic_sections) {
      if (section.depth === 2) groups.push([]);
      if (groups.length) groups.at(-1).push(section);
    }
    assert(groups.length > 1);
    const pages = groups.map((group, index) => {
      const path = `src/content/docs${manual.route}chapter-${String(index + 1).padStart(2, '0')}.mdx`;
      const mdx = readFileSync(new URL(path, root), 'utf8');
      for (const section of group) {
        assert(
          mdx.includes(`section="${section.id}"`),
          `${path}: lost block ${section.id}`,
        );
        assert(mdx.includes(section.title ?? ''), `${path}: lost heading`);
      }
      return mdx;
    });
    const intro = readFileSync(
      new URL(`src/content/docs${manual.route}index.mdx`, root),
      'utf8',
    );
    const all = [intro, ...pages].join('\n');
    for (const section of manual.semantic_sections)
      assert.equal(
        [...all.matchAll(new RegExp(`section="${section.id}"`, 'g'))].length,
        1,
        `${manual.id}: duplicated/lost body`,
      );
    for (const page of [intro, ...pages])
      for (const heading of page.matchAll(/^#{1,6} (.+)$/gm))
        assert(!/原資料.*ページ|[（(]\d+ページ[）)]/.test(heading[1]));
  }
});

test('sidebar uses reviewed topics, and old source/semantic anchors resolve to their chapter', () => {
  const manual = inventory.manuals.find(
    (entry) => entry.route === '/manuals/rc8x-quick-reference/',
  );
  const sidebar = manualSidebar(manual);
  assert.deepEqual(
    sidebar.items.map((item) => item.label),
    [
      'はじめに・目次',
      'ご注意',
      '付属品リスト',
      'スペック情報',
      'RC8X 送信機',
      'ボタンとスイッチの表記等の説明',
      'メニュー',
      '電源を入れる',
      'R8FG 受信機',
    ],
  );
  const targets = manualAnchorTargets(manual);
  assert.equal(
    targets['r8fg-受信機'],
    '/manuals/rc8x-quick-reference/chapter-08/#section-008-r8fg-%E5%8F%97%E4%BF%A1%E6%A9%9F',
  );
  assert.equal(
    targets['section-009'],
    '/manuals/rc8x-quick-reference/chapter-08/#section-009',
  );
  assert.equal(
    targets['section-014-topic-1'],
    '/manuals/rc8x-quick-reference/chapter-08/#section-014-topic-1',
  );
  for (const item of sidebar.items)
    assert(!/原資料|ページ|section-\d/.test(item.label));
});

test('catalogue categories separate preview manuals from public manual links', () => {
  const legacy = ['rc4gs-v2', 'rc8x', 'rc8p'].map((slug) => ({
    label: { 'rc4gs-v2': 'RC4GS V2', rc8x: 'RC8X', rc8p: 'RC8P' }[slug],
    items: [{ label: 'はじめに・目次', slug: `manuals/${slug}` }],
  }));
  const input = {
    generated: receiverManuals.manuals,
    existing: inventory.manuals,
    legacy,
  };
  const preview = catalogueManualSidebar({ ...input, includePreview: true });
  const published = catalogueManualSidebar({ ...input, includePreview: false });
  assert.deepEqual(
    preview.map((group) => group.label),
    Object.keys(categoryIds),
  );
  assert.ok(preview.every((group) => group.collapsed));
  const modelOrder = new Intl.Collator('ja', {
    numeric: true,
    sensitivity: 'base',
  });
  for (const groups of [preview, published]) {
    for (const group of groups) {
      const names = group.items.map(({ label }) => label);
      assert.deepEqual(names, names.toSorted(modelOrder.compare), group.label);
      assert.equal(new Set(names).size, names.length, group.label);
    }
    const transmitters = groups.find(({ label }) => label === '送信機').items;
    const names = transmitters.map(({ label }) => label);
    assert.ok(names.includes('AT9S Pro') && names.includes('AT10 II'));
    assert.ok(names.indexOf('AT9S Pro') < names.indexOf('AT10 II'));
    assert.equal(names.indexOf('RC4GS V3'), names.indexOf('RC4GS V2') + 1);
    const current = transmitters.find(({ label }) => label === 'RC4GS V3');
    const manual = inventory.manuals.find(
      ({ route }) => route === '/manuals/rc4gs-v3/',
    );
    assert.deepEqual(current.items, manualSidebar(manual).items);
  }
  const receiver = preview.find((group) => group.label === '受信機');
  assert.ok(receiver.items.some((item) => item.slug === 'manuals/r6f'));
  assert.ok(!receiver.items.some((item) => item.slug === 'manuals/d16pro-200'));
  const links = published.flatMap((group) => group.items);
  for (const entry of initialManualReleaseEntries)
    assert.ok(
      links.some(
        (item) =>
          item.slug === entry.route.slice(1, -1) ||
          item.items?.some((page) => page.slug === entry.route.slice(1, -1)),
      ),
      entry.route,
    );
  assert.ok(
    preview.some((group) =>
      group.items.some((item) => item.slug === 'manuals/t16d'),
    ),
  );
  assert.ok(!links.some((item) => item.slug === 'manuals/t16d'));
  const previewItems = preview.flatMap((group) => group.items);
  for (const items of [links, previewItems]) {
    assert.ok(
      items.every(
        (item) =>
          !/取扱説明書|クイックガイド|リファレンス|現行英語版/.test(item.label),
      ),
    );
    assert.ok(
      items.every(
        (item) => !item.items?.[0]?.slug.endsWith('-quick-reference'),
      ),
    );
    assert.equal(items.filter((item) => item.label === 'RC6GS V3').length, 1);
    assert.ok(items.some((item) => item.label === 'Byme-A V2.0'));
  }
  assert.ok(links.find((item) => item.label === 'RC8P'));
  assert.equal(
    preview
      .flatMap((group) => group.items)
      .filter((item) => item.slug === 'manuals/rtc8').length,
    0,
  );
  assert.equal(
    new Set(
      preview.flatMap((group) =>
        group.items.map((item) => item.slug ?? item.items[0].slug),
      ),
    ).size,
    preview.reduce((count, group) => count + group.items.length, 0),
  );
});

test('approved candidate URLs stay separate from production release', async () => {
  const { default: routes } = await import(
    '../../src/data/manuals/approved-candidate-routes.json',
    { with: { type: 'json' } }
  );
  const { default: generated } =
    await import('../../src/lib/receiver-manuals.mjs');
  const { isInitialManualRelease } =
    await import('../../src/lib/manual-release.mjs');
  assert.equal(
    new Set(routes.approved_routes.map((row) => row.route)).size,
    routes.approved_routes.length,
  );
  for (const row of routes.approved_routes) {
    const manual = generated.manuals.find((entry) => entry.route === row.route);
    assert(manual, row.route);
    assert.equal(manual.inventory_product_id, row.product_id);
    assert.equal(manual.source.sha256, row.source_sha256);
    assert.equal(manual.publication_status, 'UNPUBLISHED');
    assert(!isInitialManualRelease(manual));
  }
});
