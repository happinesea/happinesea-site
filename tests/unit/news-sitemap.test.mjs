import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Readable } from 'node:stream';
import { parseSitemap } from 'sitemap';
import { stringify } from 'yaml';
import { publishedCmsArticles } from '../../scripts/lib/pages-articles.mjs';

const generator = new URL(
  '../../scripts/generate-news-sitemap.mjs',
  import.meta.url,
);
const origin = 'https://happinesea.com';
const now = Date.parse('2026-12-01T00:00:00Z');
const cutoff = now - 48 * 60 * 60 * 1000;

test('production News sitemap lists only current published canonical routes', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'happinesea-news-test-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const title = `速報 & <更新> "引用" '注記'`;
  const fixtures = [
    ['current', now, 'published', '', title],
    ['boundary', cutoff, 'published', ''],
    ['old', cutoff - 1, 'published', ''],
    ['draft', now, 'draft', ''],
    ['future', now + 1, 'published', ''],
    ['noindex', now, 'published', '<meta name="robots" content="noindex">'],
    ['query', now, 'published', '', undefined, '?page=2'],
    ['missing', now, 'published', null],
  ];
  for (const [
    slug,
    date,
    content_status,
    head,
    heading = slug,
    query = '',
  ] of fixtures) {
    const directory = join(cwd, 'src/content/articles');
    await mkdir(directory, { recursive: true });
    const metadata = stringify({
      slug,
      title: heading,
      content_status,
      published_at: new Date(date).toISOString(),
    });
    await writeFile(join(directory, slug + '.md'), `---\n${metadata}---\n`);
    if (head !== null) {
      const route = join(cwd, 'dist/insights', slug);
      await mkdir(route, { recursive: true });
      await writeFile(
        join(route, 'index.html'),
        `<head><link rel="canonical" href="${origin}/insights/${slug}/${query}">${head}</head>`,
      );
    }
  }
  const insights = join(cwd, 'src/content/insights');
  await mkdir(insights, { recursive: true });
  await writeFile(
    join(insights, 'duplicate.md'),
    await readFile(join(cwd, 'src/content/articles/current.md')),
  );

  // The future article has indexable HTML in the fixture, but News must still exclude it.
  assert.match(
    await readFile(join(cwd, 'dist/insights/future/index.html'), 'utf8'),
    /rel="canonical"/,
  );
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `Date.now = () => ${now}; await import(${JSON.stringify(generator.href)});`,
    ],
    { cwd, env: { ...process.env, PUBLICATION_MODE: 'production' } },
  );
  const xml = await readFile(join(cwd, 'dist/news-sitemap.xml'), 'utf8');
  assert.ok(!xml.includes('/insights/future/'));
  const entries = await parseSitemap(Readable.from([xml]));
  assert.deepEqual(
    entries.map(({ url }) => url),
    [`${origin}/insights/current/`, `${origin}/insights/boundary/`],
  );
  assert.equal(entries[0].news.title, title);
  assert.equal(entries[0].news.publication_date, new Date(now).toISOString());
  assert.deepEqual(entries[0].news.publication, {
    name: 'happinesea hobby',
    language: 'ja',
  });
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(
    xml,
    /xmlns:news="http:\/\/www\.google\.com\/schemas\/sitemap-news\/0\.9"/,
  );
});

test('future published CMS article fails production validation before HTML can be emitted', (t) => {
  const previousMode = process.env.PUBLICATION_MODE;
  process.env.PUBLICATION_MODE = 'production';
  t.after(() => {
    if (previousMode === undefined) delete process.env.PUBLICATION_MODE;
    else process.env.PUBLICATION_MODE = previousMode;
  });
  t.mock.method(Date, 'now', () => now);
  const article = {
    id: 'future',
    data: {
      slug: 'future',
      content_status: 'published',
      published_at: new Date(now + 1),
      hero: { src: '/images/articles/mvgp8zk7-l666b1so.jpeg' },
    },
  };
  assert.deepEqual(
    publishedCmsArticles([
      { ...article, data: { ...article.data, content_status: 'draft' } },
    ]),
    [],
  );
  assert.throws(() => publishedCmsArticles([article]), /future.*published_at/);
});
