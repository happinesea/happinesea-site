import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFile,
  mkdtemp,
  mkdir,
  writeFile,
  access,
  rm,
} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import {
  cmsArticleSchema,
  renderCmsArticlePages,
  cmsArticlePresentation,
  publishedCmsArticles,
  cmsArticleImages,
  finalizeCmsArticleImages,
} from '../../scripts/lib/pages-articles.mjs';

const sampleImage = parse(
  (
    await readFile(
      'src/content/articles/china-fourth-generation-air-to-air-missiles-technological-advancements-that-transcend-range.md',
      'utf8',
    )
  ).split('---')[1],
).hero.src;
const input = {
  content_origin: 'pages-cms',
  slug: 'sample',
  title: '記事',
  description: '説明',
  topic: 'RC技術',
  content_status: 'published',
  publish_at: '2026-10-20T10:00:00+09:00',
  published_at: '2026-10-20T10:00:00+09:00',
  hero: { src: sampleImage, alt: '画像' },
};

test('CMS fields map to existing article data without dropping unmanaged metadata', () => {
  const data = cmsArticleSchema.parse({
    ...input,
    editor_note: { keep: true },
  });
  assert.equal(data.article_kind, 'article');
  assert.equal(data.updated_at.valueOf(), data.published_at.valueOf());
  assert.deepEqual(data.tags, []);
  assert.deepEqual(data.related_products, []);
  assert.equal(data.hero.image_status, 'verified');
  assert.deepEqual(data.editor_note, { keep: true });
  for (const change of [
    { slug: '../escape' },
    { content_status: 'sample' },
    { published_at: '' },
    { hero: { src: 'https://cms.happinesea.com/image.jpg', alt: 'bad' } },
  ])
    assert.throws(() => cmsArticleSchema.parse({ ...input, ...change }));
});

test('drafts are excluded and a filename/slug change cannot silently move a public URL', () => {
  const published = { id: 'sample', data: cmsArticleSchema.parse(input) };
  const draft = {
    id: 'draft-secret',
    data: { ...published.data, content_status: 'draft' },
  };
  assert.equal(publishedCmsArticles([draft, published])[0].id, published.id);
  assert.throws(
    () => publishedCmsArticles([{ ...published, id: 'other' }]),
    /filename/,
  );
});

test('CMS body image URLs receive the Astro base and reject traversal/external images', () => {
  const plugin = cmsArticleImages('/happinesea-site');
  const ctx = {
    data: { astro: { frontmatter: { content_origin: 'pages-cms' } } },
  };
  const node = {
    tagName: 'img',
    properties: { src: sampleImage, alt: '画像' },
  };
  const output = plugin.element.visit(node, ctx);
  assert.equal(output.properties.src, '/happinesea-site' + sampleImage);
  assert.throws(() =>
    plugin.element.visit(
      { ...node, properties: { src: '/images/articles/../private.png' } },
      ctx,
    ),
  );
  assert.throws(() =>
    plugin.element.visit(
      { ...node, properties: { src: 'https://example.com/image.jpg' } },
      ctx,
    ),
  );
});

test('real Markdown renderer emits base-aware CMS images and rejects unsafe sources', async () => {
  const renderer = await createSatteriMarkdownProcessor({
    hastPlugins: [cmsArticleImages('/happinesea-site')],
  });
  const options = { frontmatter: { content_origin: 'pages-cms' } };
  const result = await renderer.render(`![image](${sampleImage})`, options);
  assert.match(
    result.code,
    new RegExp('src="/happinesea-site' + sampleImage + '"'),
  );
  await assert.rejects(
    renderer.render('![image](https://example.com/image.jpg)', options),
  );
});

test('Pages CMS exposes only the new collection, merges unmanaged fields, and isolates media', async () => {
  const config = parse(await readFile('.pages.yml', 'utf8'));
  assert.equal(config.settings.content.merge, true);
  assert.deepEqual(
    config.content.map((item) => item.name),
    ['articles', 'article_tags'],
  );
  assert.equal(config.content[0].path, 'src/content/articles');
  assert.equal(config.content[0].format, 'yaml-frontmatter');
  assert.equal(config.content[0].operations.rename, false);
  assert.equal(config.media[0].input, 'public/images/articles');
  assert.equal(config.media[0].output, '/images/articles');
  assert.equal(
    config.content[0].fields.find((f) => f.name === 'body').type,
    'rich-text',
  );
  assert.equal(
    config.content[0].fields.find((f) => f.name === 'content_status').default,
    'draft',
  );
});

test('draft-only images are removed only from the artifact, published references survive', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'cms-article-images-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'images/articles'), { recursive: true });
  await writeFile(join(dir, 'images/articles/published.png'), 'public');
  await writeFile(join(dir, 'images/articles/draft.png'), 'draft');
  await writeFile(
    join(dir, 'index.html'),
    '<img src="/happinesea-site/images/articles/published.png" alt="image">',
  );
  // Astro emits legacy *.html directories before the existing alias finalizer.
  await mkdir(join(dir, 'legacy.html'));
  await writeFile(join(dir, 'legacy.html/index.html'), '<p>Legacy page</p>');
  await finalizeCmsArticleImages(dir);
  await access(join(dir, 'images/articles/published.png'));
  await assert.rejects(access(join(dir, 'images/articles/draft.png')));
  await access('public' + sampleImage);
});

test('pagination uses standalone Markdown markers and preserves shared link references', () => {
  const pages = renderCmsArticlePages(
    [
      '<!--nextpage-->',
      '## First',
      '',
      '[Reference][shared]',
      '',
      '```html',
      '<!--nextpage-->',
      '```',
      '',
      '> <!--nextpage-->',
      '> Quoted text',
      '',
      '<!--nextpage-->',
      '',
      '<!--nextpage-->',
      '',
      '## Second',
      '',
      '[shared]: https://example.com/',
      '',
      '<!--nextpage-->',
    ].join('\n'),
  );
  assert.equal(pages.length, 2);
  assert.match(pages[0], /<h2[^>]*>First<\/h2>/);
  assert.match(pages[0], /href="https:\/\/example\.com\/">Reference/);
  assert.match(pages[0], /&lt;!--nextpage--&gt;/);
  assert.match(pages[0], /Quoted text/);
  assert.doesNotMatch(pages[0], /Second/);
  assert.match(pages[1], /<h2[^>]*>Second<\/h2>/);
  assert.deepEqual(renderCmsArticlePages(''), ['']);
});

test('CMS presentation removes only repetitive opening copy', () => {
  const pages = [
    '<h1>記事 &amp; 技術</h1>\n<p>冒頭。</p>\n<p>続き。</p>',
    '<h2>次</h2>',
  ];
  assert.deepEqual(
    cmsArticlePresentation(pages, '記事 & 技術', '冒頭。続き。'),
    {
      pages: ['<p>冒頭。</p>\n<p>続き。</p>', '<h2>次</h2>'],
      lead: '',
    },
  );
  assert.deepEqual(cmsArticlePresentation(pages, '別の題名', '固有の要約。'), {
    pages: [
      '<h2>記事 &amp; 技術</h2>\n<p>冒頭。</p>\n<p>続き。</p>',
      '<h2>次</h2>',
    ],
    lead: '固有の要約。',
  });
  assert.equal(
    cmsArticlePresentation(['<p>本文。</p>'], '題名', '題名').lead,
    '',
  );
  assert.equal(
    cmsArticlePresentation(['<p>APIs are useful.</p>'], '題名', 'API').lead,
    'API',
  );
});

test('a title-only opening page loses its duplicate heading but keeps its page number', () => {
  const pages = renderCmsArticlePages(
    '# 記事　&amp; 技術\n\n<!--nextpage-->\n\n本文。\n\n## 次\n\n### 補足',
  );
  assert.equal(pages.length, 2);
  assert.deepEqual(cmsArticlePresentation(pages, '記事 & 技術', '本文。'), {
    pages: ['', pages[1]],
    lead: '',
  });
});

test('a hand-written lead matching the first body paragraph is hidden without changing the body', () => {
  const pages = renderCmsArticlePages(
    '最初の段落。\n\n## 見出し\n\n次の段落。',
  );
  assert.deepEqual(cmsArticlePresentation(pages, '題名', '最初の段落。'), {
    pages,
    lead: '',
  });
});

test('a generated 160-character SEO description does not become a separate lead', () => {
  const entry = {
    id: input.slug,
    data: cmsArticleSchema.parse({ ...input, description: '' }),
    body: 'あ'.repeat(160) + 'ここは概要の切り出し後も本文に残る。',
  };
  const [published] = publishedCmsArticles([entry]);
  assert.equal(published.data.description, 'あ'.repeat(160));
  assert.equal(entry.data.description, '');
  const pages = renderCmsArticlePages(entry.body);
  const presentation = cmsArticlePresentation(
    pages,
    entry.data.title,
    entry.data.description,
  );
  assert.deepEqual(presentation, { pages, lead: '' });
  assert.equal(presentation.pages.length, 1);
  assert.ok(presentation.pages[0].includes(entry.body));
});
