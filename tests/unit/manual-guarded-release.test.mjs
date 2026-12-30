import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGuardedRelease,
  guardedAnchorTargets,
} from '../../scripts/lib/manual-guarded-release.mjs';
import {
  catalogueManualSidebar,
  manualSidebar,
} from '../../scripts/lib/manual-navigation.mjs';
import { validateGuardedRegistry } from '../../src/lib/guarded-release-registry.mjs';

const root = '/manuals/test-radio/';
const header =
  '---\nslug: manuals/fidelity-preview/test-radio\n---\nimport ManualFigure from "../../components/manuals/ManualFigure.astro";\n';
const pages = [
  {
    route: root,
    file: 'index.mdx',
    title: '入口',
    mdx: header + '<span id="intro"></span>\n',
  },
  {
    route: root + 'chapter-01/',
    file: 'chapter-01.mdx',
    title: '第1章',
    mdx: header + '## 操作\n<span id="old-unit"></span>\n',
  },
];
const originalMdx =
  '<span id="intro"></span>\n## 操作\n<span id="old-unit"></span>\n';
const release = { canonical_sha256: 'a'.repeat(64) };

test('single-page guarded editions use a direct sidebar link', () => {
  const manual = {
    model: 'Test',
    route: root,
    release_pages: [{ route: root, title: '入口' }],
  };
  assert.deepEqual(manualSidebar(manual), {
    label: 'Test',
    slug: 'manuals/test-radio',
  });
  assert.equal(
    manualSidebar({
      ...manual,
      release_pages: [
        ...manual.release_pages,
        { route: `${root}part-1/`, title: '第1章' },
      ],
    }).items.length,
    2,
  );
});

test('registry rejects duplicate, external and conflicting child routes', () => {
  const entry = {
    product_id: 'test-radio',
    route: root,
    release_pages: [{ route: root }, { route: root + 'part-1/' }],
  };
  assert.doesNotThrow(() => validateGuardedRegistry([], [entry]));
  assert.doesNotThrow(() =>
    validateGuardedRegistry(
      [{ product_id: 'test-radio', route: root }],
      [entry],
    ),
  );
  for (const invalid of [
    [...entry.release_pages, entry.release_pages[1]],
    [{ route: root }, { route: '/manuals/r8fg/' }],
    [{ route: root }, { route: root + '../r8fg/' }],
  ])
    assert.throws(
      () => validateGuardedRegistry([], [{ ...entry, release_pages: invalid }]),
      /guarded page/,
    );
  assert.throws(
    () =>
      validateGuardedRegistry(
        [{ product_id: 'other', route: root + 'part-1/' }],
        [entry],
      ),
    /conflicting/,
  );
  assert.throws(() => validateGuardedRegistry([], [entry, entry]), /override/);
});

test('root heading cannot shadow a legacy redirect to a child explicit id', () => {
  assert.throws(
    () =>
      guardedAnchorTargets('## One\n', [
        { route: root, mdx: '## One\n' },
        { route: root + 'part-1/', mdx: '<span id="one"></span>\n' },
      ]),
    /collides with root|Ambiguous destination/,
  );
  assert.throws(
    () =>
      guardedAnchorTargets('## One\n', [
        { route: root, mdx: '## One\n<span id="one"></span>\n' },
      ]),
    /Ambiguous/,
  );
  assert.throws(
    () =>
      guardedAnchorTargets('## One\n', [
        { route: root, mdx: '## One\n' },
        { route: root + 'part-1/', mdx: '## One\n' },
      ]),
    /Ambiguous destination/,
  );
  assert.throws(
    () =>
      guardedAnchorTargets('## One\n', [
        { route: root, mdx: '' },
        { route: root + 'part-1/', mdx: '<span id="one"></span>' },
        { route: root + 'part-2/', mdx: '## One\n' },
      ]),
    /Ambiguous destination/,
  );
});

test('duplicate source owners cannot hide an earlier conflicting route', () => {
  assert.throws(
    () =>
      validateGuardedRegistry(
        [
          { product_id: 'other', route: root },
          { product_id: 'test-radio', route: root },
        ],
        [
          {
            product_id: 'test-radio',
            route: root,
            release_pages: [{ route: root }],
          },
        ],
      ),
    /Duplicate original route/,
  );
});

test('guarded pages preserve old anchors and explicit assets', () => {
  const result = buildGuardedRelease({
    slug: 'test-radio',
    model: 'Test',
    pages,
    originalMdx,
    release,
    assets: new Map([['figure-1.jpeg', Buffer.from('image')]]),
  });
  assert.equal(result.releases.length, 2);
  assert.equal(result.sidebar.items[1].slug, 'manuals/test-radio/chapter-01');
  const index = result.files.get(
    'src/content/docs/manuals/test-radio/index.mdx',
  );
  assert.match(index, /ManualAnchorCompatibility/);
  assert.match(index, /chapter-01\/#old-unit/);
  assert.doesNotMatch(index, /fidelity-preview/);
  const chapter = result.files.get(
    'src/content/docs/manuals/test-radio/chapter-01/index.mdx',
  );
  assert.match(chapter, /\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/components\/manuals/);
  assert.equal(
    result.files
      .get('public/assets/radiolink/test-radio/web-ja-v1/figure-1.jpeg')
      .toString(),
    'image',
  );
});
test('missing anchors and unsafe paths fail closed', () => {
  assert.throws(
    () => guardedAnchorTargets('<span id="lost"></span>', pages),
    /Missing destination/,
  );
  assert.throws(
    () =>
      buildGuardedRelease({
        slug: 'test-radio',
        model: 'Test',
        pages,
        originalMdx,
        release,
        assets: new Map([['../bad.jpeg', Buffer.alloc(0)]]),
      }),
    /Invalid manual asset/,
  );
  assert.throws(
    () =>
      buildGuardedRelease({
        slug: 'test-radio',
        model: 'Test',
        pages: [pages[0], { ...pages[1], route: '/manuals/other/' }],
        originalMdx,
        release,
      }),
    /Invalid guarded route/,
  );
});
test('legacy chapter navigation uses guarded pages once', () => {
  const generated = [
    {
      product_id: 'rc8x',
      model: 'RC8X',
      route: '/manuals/rc8x/',
      product_route: '/radiolink/rc8x/',
      release_pages: [
        { route: '/manuals/rc8x/', title: '入口' },
        { route: '/manuals/rc8x/chapter-01/', title: '第1章' },
      ],
    },
  ];
  const sidebar = catalogueManualSidebar({
    generated,
    existing: [],
    includePreview: false,
    legacy: [{ label: 'RC8X', items: [{ label: '旧', slug: 'manuals/rc8x' }] }],
  });
  const item = sidebar
    .flatMap((group) => group.items)
    .find((x) => x.label === 'RC8X');
  assert.deepEqual(
    item.items.map((x) => x.slug),
    ['manuals/rc8x', 'manuals/rc8x/chapter-01'],
  );
});
