import {
  productDetailPath,
  canShowGeneratedManual,
} from '../src/lib/product-materials.mjs';
import receiverManuals from '../src/lib/receiver-manuals.mjs';
import rc8xQualified from '../docs/rc8x-qualified-release-dec31.json' with { type: 'json' };
import legacySafety from '../src/data/legacy-safety-projection-rc8x.json' with { type: 'json' };
import { createHash } from 'node:crypto';
import {
  initialManualReleaseEntries,
  isInitialManualRelease,
} from '../src/lib/manual-release.mjs';
import catalogue from '../src/data/product-catalogue.json' with { type: 'json' };
import continuationBaseline from './fixtures/manual-continuation-headings.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { access, readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { parseSitemap } from 'sitemap';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { parse as parseYaml } from 'yaml';
import {
  canonicalSitemapEntry,
  sitemapHtml,
  verifySitemap,
} from '../scripts/lib/sitemap.mjs';
import { manualCanonical } from '../scripts/lib/rc4gs-v2-manual.mjs';
import {
  assertPublicManualCopy,
  verifyBuiltManualCopy,
} from '../scripts/lib/manual-public-copy.mjs';
import {
  continuationHeading,
  headingText,
  pageHeading,
} from '../scripts/lib/manual-semantic-structure.mjs';
import {
  manualChapters,
  manualSidebar,
} from '../scripts/lib/manual-navigation.mjs';
const rc4gsManual = JSON.parse(
  await readFile(
    new URL('../src/data/manuals/rc4gs-v2.json', import.meta.url),
    'utf8',
  ),
);

const route = (path) =>
  readFile(new URL(`../dist/${path}`, import.meta.url), 'utf8');
const publicationBase =
  process.env.PUBLICATION_MODE === 'production' ? '' : '/happinesea-site';

test('education is discoverable in both publication modes', async () => {
  const path = `${publicationBase}/education/`;
  const origin = publicationBase
    ? 'https://happinesea.github.io'
    : 'https://happinesea.com';
  const url = origin + path;
  const html = await route('education/index.html');
  assert.match(html, /<h1[^>]*>ドローン教育・法人向け支援<\/h1>/);
  assert.match(
    html,
    /原因の調査や技術情報の提供、交換部品の選定、メーカーへの問い合わせ/,
  );
  assert.match(html, /なお、当方での修理作業は行っておりません。/);
  assert.doesNotMatch(html, /<meta name="robots"[^>]*noindex/);
  assert.ok(html.includes(`rel="canonical" href="${url}"`));
  assert.ok(html.includes(`property="og:url" content="${url}"`));
  assert.ok((await route('index.html')).includes(`href="${path}"`));
  assert.ok((await route('sitemap-0.xml')).includes(`<loc>${url}</loc>`));
  assert.ok(!(await route('news-sitemap.xml')).includes(url));
});

const cmsArticleSources = await Promise.all(
  (await readdir(new URL('../src/content/articles/', import.meta.url)))
    .filter((file) => file.endsWith('.md'))
    .map(async (file) => {
      const source = await readFile(
        new URL(`../src/content/articles/${file}`, import.meta.url),
        'utf8',
      );
      return parseYaml(source.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
    }),
);

test(
  'CMS publication state controls production News sitemap inclusion and metadata',
  {
    skip: process.env.PUBLICATION_MODE !== 'production',
  },
  async () => {
    const xml = await route('news-sitemap.xml');
    const entries = await parseSitemap(Readable.from([xml]));
    const urls = entries.map(({ url }) => url);
    assert.equal(new Set(urls).size, urls.length);
    for (const url of urls) {
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://happinesea.com');
      assert.equal(parsed.search + parsed.hash, '');
    }

    const { mtimeMs } = await stat(
      new URL('../dist/news-sitemap.xml', import.meta.url),
    );
    const normal = await route('sitemap-0.xml');
    for (const article of cmsArticleSources) {
      const path = `insights/${article.slug}/`;
      const url = `https://happinesea.com/${path}`;
      const entry = entries.find((item) => item.url === url);
      if (article.content_status !== 'published' || !article.published_at) {
        assert.equal(entry, undefined, url);
        continue;
      }

      const published = new Date(article.published_at);
      const date = published.toISOString();
      const age = mtimeMs - published.getTime();
      const boundary = 48 * 60 * 60 * 1000;
      assert.equal(normal.split(`<loc>${url}</loc>`).length, 2, url);
      const html = await route(path + 'index.html');
      const displayDate = published.toLocaleDateString('ja-JP', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'Asia/Tokyo',
      });
      const displayTime = published.toLocaleTimeString('ja-JP', {
        hour: 'numeric',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Asia/Tokyo',
      });
      const header = html.match(
        /<article\b[^>]*>[\s\S]*?(<header\b[^>]*>[\s\S]*?<\/header>)/,
      )?.[1];
      assert.ok(
        header?.includes(
          `datetime="${date}">${displayDate} ${displayTime}</time>`,
        ),
        url,
      );
      assert.ok(html.includes(`"datePublished":"${date}"`), url);
      // The file write follows generation. The fixed-clock unit test checks the exact cutoff.
      if (age < 0) assert.equal(entry, undefined, url);
      else if (age <= boundary) assert.ok(entry, url);
      if (age > boundary + 1000) assert.equal(entry, undefined, url);
      if (entry) {
        assert.equal(entry.news.publication_date, date, url);
        assert.equal(entry.news.title, article.title, url);
      }
    }
  },
);

test('CMS publication state controls HTML, images, index links and sitemap inclusion', async () => {
  const index = await route('insights/index.html');
  const home = await route('index.html');
  const sitemap = await route('sitemap-0.xml');
  for (const article of cmsArticleSources) {
    const path = `insights/${article.slug}/index.html`;
    if (article.content_status !== 'published' || !article.published_at) {
      await assert.rejects(
        access(new URL('../dist/' + path, import.meta.url)),
        /ENOENT/,
      );
      assert.ok(!index.includes(`/insights/${article.slug}/`));
      assert.ok(!home.includes(`/insights/${article.slug}/`));
      assert.ok(!sitemap.includes(`/insights/${article.slug}/`));
      continue;
    }
    const html = await route(path);
    assert.match(html, /data-article-section="body"/);
    assert.doesNotMatch(html, /name="robots" content="noindex/);
    assert.ok(html.includes(`src="${publicationBase}${article.hero.src}"`));
    assert.ok(index.includes(`/insights/${article.slug}/`));
    assert.ok(sitemap.includes(`/insights/${article.slug}/`));
    await access(new URL('../dist' + article.hero.src, import.meta.url));
    let galleryPosition = -1;
    for (const image of article.gallery ?? []) {
      const position = html.indexOf(`alt="${image.alt}"`, galleryPosition + 1);
      assert.ok(
        position > galleryPosition,
        'gallery keeps CMS ordering and alt text',
      );
      galleryPosition = position;
      assert.ok(html.includes(`src="${publicationBase}${image.src}"`));
      await access(new URL('../dist' + image.src, import.meta.url));
    }
    for (const id of article.related_products ?? []) {
      const catalogue = JSON.parse(
        await readFile(
          new URL('../src/data/product-catalogue.json', import.meta.url),
          'utf8',
        ),
      );
      const product = catalogue.find((item) => item.id === id);
      assert.ok(html.includes(product.name));
      assert.ok(
        html.includes(
          `${publicationBase}${product.detailPath ?? '/radiolink/#products'}`,
        ),
      );
    }
  }
});

test('latest full manuals have complete local figures, tables, videos and resolvable links', async () => {
  const inventory = JSON.parse(
    await readFile(
      new URL('../docs/rc8x-rc8p-publication-inventory.json', import.meta.url),
      'utf8',
    ),
  );
  for (const product of inventory.products) {
    const projection =
      product.dependency_projection ??
      product.public_projection ??
      product.review_projection;
    let figures = 0,
      tables = 0,
      videos = 0;
    for (const page of product.pages) {
      const html = await route(`${page.route.slice(1)}index.html`);
      if (page.route === '/manuals/rc8x/chapter-01/') {
        const text = headingText(html);
        for (const value of [
          'L*W*H',
          '121*163*209mm',
          '92*52*14.5mm',
          '35*24*13.5mm',
          '250mA±10mA@8.4V',
          ...(product.public_projection ? [] : ['3.7V*2=7.4V']),
        ])
          assert(
            text.includes(value),
            `Missing literal specification: ${value}`,
          );
        assert.doesNotMatch(html, /href="mailto:10mA@8\.4V"/);
      }
      if (
        page.route === '/manuals/rc8x/chapter-02/' &&
        !product.public_projection
      )
        for (const value of ['L*1', 'L*4', '3.7V*2S=7.4V', 'HA3.0*12mm'])
          assert(
            headingText(html).includes(value),
            `Missing literal instruction: ${value}`,
          );
      figures += [...html.matchAll(/data-source-figure="([^"]+)"/g)].length;
      tables += (html.match(/<table\b/g) ?? []).length;
      videos += (html.match(/youtube-nocookie\.com\/embed\//g) ?? []).length;
      assert.doesNotMatch(
        html,
        /href="https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//,
      );
      for (const anchor of page.legacy_anchors)
        assert(
          html.includes(`id="${anchor.id}"`),
          `${page.route}#${anchor.id}`,
        );
      const toc =
        html.match(/<starlight-toc[^>]*>([\s\S]*?)<\/starlight-toc>/)?.[1] ??
        '';
      for (const section of product.sections.filter(
        (section) =>
          section.route === page.route &&
          section.section.split('.').length === 4,
      ))
        assert(
          headingText(toc).includes(section.section),
          `${page.route}: missing deep TOC section ${section.section}`,
        );
      for (const [, value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const url = new URL(
          value.replaceAll('&amp;', '&'),
          `https://local.test${publicationBase}${page.route}`,
        );
        if (url.origin !== 'https://local.test') continue;
        let path = decodeURIComponent(
          url.pathname.slice(publicationBase.length),
        ).replace(/^\//, '');
        if (path.endsWith('/')) path += 'index.html';
        await access(new URL(`../dist/${path}`, import.meta.url));
        if (url.hash && path.endsWith('.html')) {
          const target = await route(path);
          const id = decodeURIComponent(url.hash.slice(1));
          assert(
            target.includes(`id="${id}"`),
            `${page.route}: broken ${value}`,
          );
        }
      }
    }
    assert.equal(
      figures,
      projection?.figure_ids.length ?? product.figure_placements,
    );
    assert.equal(tables, projection?.tables ?? product.tables);
    assert.equal(videos, (projection?.videos ?? product.videos).length);
  }
});

test('drawing index includes every approved record and no local review route', async () => {
  const catalog = JSON.parse(
    await readFile(
      new URL('../src/data/drawing-library/production.json', import.meta.url),
      'utf8',
    ),
  );
  const html = await route('drawinglibrary/index.html');
  assert.equal(
    (html.match(/data-drawing-card(?=[\s>])/g) ?? []).length,
    catalog.records.length,
  );
  assert.ok(catalog.records.length > 6);
  assert.doesNotMatch(
    html,
    /REVIEW_REQUIRED|source_path|drawing-library-review|OWNER_APPROVED|名称・機種未確認/,
  );
  await assert.rejects(
    access(new URL('../dist/drawing-library-review/', import.meta.url)),
    /ENOENT/,
  );
});

test('RC6GS Full and Quick expose identical reviewed operating values, not receiver revisions', async () => {
  const pages = await Promise.all([
    route('manuals/rc6gs-v3/index.html'),
    route('manuals/rc6gs-v3-quick-reference/index.html'),
  ]);
  const guides = pages.map((html) => {
    assert(!/R7FG\s+V1\.[24]/.test(html));
    const guide = html.match(
      /<section\b[^>]*data-r7fg-operating-guide[^>]*>([\s\S]*?)<\/section>/,
    )?.[1];
    assert(guide, 'reviewed receiver instructions missing');
    return headingText(guide).replace(/\s/g, '');
  });
  assert.equal(
    guides[0],
    guides[1],
    'Full/Quick operating instructions contradict',
  );
  for (const value of [
    '4.6～10V',
    '3～12V',
    '送信機、受信機の順',
    '受信機、送信機の順',
    'テレメトリーポートから受信機に給電してはいけません',
    'CH6はPPM、CH7はSBUS',
    '1秒以内に2回',
    '1秒より長く押して離',
    'LEDの速い点滅',
    '電波を受信できなくなったとき',
  ])
    assert(guides[0].includes(value), `Missing technical value: ${value}`);
  for (const [index, link] of [
    '/manuals/rc6gs-v3-quick-reference/',
    '/manuals/rc6gs-v3/',
  ].entries())
    assert(pages[index].includes(link), 'mutual manual navigation missing');
});

test('all public manual headings and TOCs are semantic, including V2 and RC8X full chapters', async () => {
  const inventory = JSON.parse(
    await readFile(
      new URL('../src/data/manuals/existing-ja.json', import.meta.url),
      'utf8',
    ),
  );
  const paths = (
    await readdir(new URL('../dist/manuals/', import.meta.url), {
      recursive: true,
    })
  ).filter((path) => path.endsWith('.html'));
  assert(
    paths.some((path) =>
      path.replaceAll('\\', '/').includes('rc4gs-v2/chapter-01/'),
    ),
  );
  assert(
    paths.some((path) =>
      path.replaceAll('\\', '/').includes('rc8x/chapter-02/'),
    ),
  );
  for (const path of paths) {
    const html = await route(`manuals/${path.replaceAll('\\', '/')}`);
    const knownContinuations = new Map();
    const sourcePath = path.replaceAll('\\', '/').replace(/\.html$/, '.mdx');
    for (const label of continuationBaseline[sourcePath] ?? []) {
      const title = headingText(label);
      knownContinuations.set(title, (knownContinuations.get(title) ?? 0) + 1);
    }
    const baselineLabels = new Set(knownContinuations.keys());
    for (const heading of html.matchAll(
      /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g,
    )) {
      const title = headingText(heading[2]);
      assert(!pageHeading.test(title), `${path}: page placeholder heading`);
      if (continuationHeading.test(title)) {
        const remaining = knownContinuations.get(title) ?? 0;
        assert(
          remaining > 0,
          `${path}: new rendered continuation heading "${title}"`,
        );
        knownContinuations.set(title, remaining - 1);
      }
    }
    for (const toc of html.matchAll(
      /<(?:starlight-toc|mobile-starlight-toc)\b[^>]*>([\s\S]*?)<\/(?:starlight-toc|mobile-starlight-toc)>/g,
    ))
      for (const link of toc[1].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
        const title = headingText(link[1]);
        assert(!pageHeading.test(title), `${path}: page placeholder TOC`);
        assert(
          !continuationHeading.test(title) || baselineLabels.has(title),
          `${path}: new continuation in TOC "${title}"`,
        );
      }
    const manual = inventory.manuals.find(
      (manual) =>
        `manuals${manual.route.slice('/manuals'.length)}index.html` ===
        `manuals/${path.replaceAll('\\', '/')}`,
    );
    if (!manual) continue;
    const chapters = manualChapters(manual);
    const chapterPages = await Promise.all(
      chapters.map((chapter) => route(`${chapter.route.slice(1)}index.html`)),
    );
    const pages = [html, ...chapterPages];
    const all = pages.join('\n');
    for (const page of pages) {
      const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(
        (match) => match[1],
      );
      assert.equal(
        new Set(ids).size,
        ids.length,
        `${path}: duplicate anchor ID`,
      );
    }
    for (const item of manualSidebar(manual).items) {
      assert(
        html.includes(`${publicationBase}/${item.slug}/`),
        `${path}: missing sidebar link`,
      );
      await route(`${item.slug}/index.html`);
      assert(!pageHeading.test(item.label));
    }
    const baseline = JSON.parse(
      await readFile(
        new URL('fixtures/manual-semantic-baseline.json', import.meta.url),
        'utf8',
      ),
    );
    for (const id of baseline.manuals.find((entry) => entry.id === manual.id)
      .heading_anchors ?? [])
      assert(
        html.includes(`id="${id}"`),
        `${path}: lost published heading anchor ${id}`,
      );
    for (const semantic of manual.semantic_sections.filter(
      (section) => section.title,
    )) {
      assert(
        all.includes(`id="${semantic.id}"`),
        `${path}: missing stable heading anchor`,
      );
      assert(
        [
          ...all.matchAll(
            new RegExp(`<h[1-6]\\b[^>]*>([\\s\\S]*?)<\\/h[1-6]>`, 'g'),
          ),
        ].some(
          (match) =>
            headingText(match[1]).replace(/#+$/, '').trim() === semantic.title,
        ),
        `${path}: missing real semantic heading ${semantic.title}`,
      );
      const sectionPage = pages.find((page) =>
        page.includes(`data-semantic-section="${semantic.id}"`),
      );
      assert(sectionPage, 'semantic body missing');
      if (chapters.some((chapter) => chapter.sections[0].id === semantic.id)) {
        assert.equal(
          [
            ...sectionPage.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/g),
          ].filter(
            (match) =>
              headingText(match[1]).replace(/#+$/, '').trim() ===
              semantic.title,
          ).length,
          1,
          'chapter title is duplicated',
        );
        continue;
      }
      for (const toc of sectionPage.matchAll(
        /<(?:starlight-toc|mobile-starlight-toc)\b[^>]*>([\s\S]*?)<\/(?:starlight-toc|mobile-starlight-toc)>/g,
      ))
        assert(
          [...toc[1].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].some(
            (link) => headingText(link[1]) === semantic.title,
          ),
          `${path}: semantic TOC entry missing ${semantic.title}`,
        );
    }
    assert.equal(
      [...all.matchAll(/data-manual-figure/g)].length,
      manual.sections.reduce(
        (sum, section) =>
          sum +
          [...section.content_html.matchAll(/data-manual-figure/g)].length,
        0,
      ),
    );
  }
});

test('only evidence-cleared manual routes and corrected assets are generated', async () => {
  const inventory = JSON.parse(
    await readFile(
      new URL('../src/data/manuals/existing-ja.json', import.meta.url),
      'utf8',
    ),
  );
  for (const manual of inventory.manuals) {
    const output = new URL(`../dist${manual.route}index.html`, import.meta.url);
    if (manual.publication_status === 'BLOCKED_SAFETY_REVIEW') {
      await assert.rejects(access(output));
      await assert.rejects(
        access(
          new URL(
            `../dist/assets/radiolink/${manual.product}/manuals/${manual.route.split('/')[2]}/`,
            import.meta.url,
          ),
        ),
      );
    } else {
      await access(output);
    }
  }
  const quick = (
    await Promise.all([
      route('manuals/rc6gs-v3-quick-reference/index.html'),
      ...Array.from({ length: 6 }, (_, index) =>
        route(
          `manuals/rc6gs-v3-quick-reference/chapter-0${index + 1}/index.html`,
        ),
      ),
    ])
  ).join('\n');
  assert.match(quick, /figure-006\.svg/);
  assert.doesNotMatch(
    quick,
    /figure-005\.png|figure-006\.png|2回早打ち→ジャイロON\/OFF/,
  );
  assert.match(quick, /送信機の電源をいったんOFFにし、再びON/);
  assert.match(await route('manuals/rc4gs-v2/index.html'), /RC4GS/);
  assert.match(await route('manuals/rc4gs-v3/index.html'), /RC4GS V3/);
});

test('sitemap lists only self-canonical generated public URLs and excludes deferred/withdrawn articles', async () => {
  const base =
    process.env.PUBLICATION_MODE === 'production'
      ? 'https://happinesea.com/'
      : 'https://happinesea.github.io/happinesea-site/';
  await verifySitemap(
    fileURLToPath(new URL('../dist/', import.meta.url)),
    base,
  );
  const xml = await route('sitemap-0.xml');
  assert.doesNotMatch(
    xml,
    /202107081627\.html|20200511905\.html|cms\.happinesea\.com/,
  );
  if (process.env.PUBLICATION_MODE === 'production') {
    assert.doesNotMatch(xml, /happinesea\.github\.io|\/happinesea-site\//);
    const manifest = JSON.parse(
      await readFile(
        new URL('../src/data/wordpress-insight-manifest.json', import.meta.url),
        'utf8',
      ),
    );
    for (const article of manifest.articles)
      assert(
        xml.includes(
          `<loc>${manualCanonical(article.canonical, rc4gsManual)}</loc>`,
        ),
        article.canonical,
      );
  }
});

test('every public page receives its Google gates, excluding Auto Ads from manual documents', async () => {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const production = process.env.PUBLICATION_MODE === 'production';
  const analytics = production && process.env.ANALYTICS_ENABLED === 'true';
  const adsense = production && process.env.ADSENSE_ENABLED === 'true';
  for (const path of await readdir(dist, { recursive: true })) {
    if (!path.endsWith('.html')) continue;
    const html = await readFile(join(dist, path), 'utf8');
    const manualDocument = /class="[^"]*\bsl-markdown-content\b/.test(html);
    const pageAdsense = adsense && !manualDocument;
    assert.equal(
      html.split('G-R5SC3Z7WHL').length - 1,
      Number(analytics),
      path,
    );
    assert.equal(
      html.split('ca-pub-9916217226323909').length - 1,
      Number(pageAdsense),
      path,
    );
    assert.equal(
      (html.match(/<script\b[^>]*data-google-publication/g) ?? []).length,
      Number(analytics || pageAdsense),
      path,
    );
    assert.doesNotMatch(
      html,
      /<script\b[^>]*src="https:\/\/(?:www\.googletagmanager|pagead2\.googlesyndication)\.com/,
      path,
    );
    if (!analytics && !pageAdsense)
      assert.doesNotMatch(
        html,
        /googletagmanager|pagead2\.googlesyndication/,
        path,
      );
  }
});

test('CMS endpoint is absent from public HTML and browser JavaScript', async () => {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  for (const path of await readdir(dist, { recursive: true })) {
    if (!/\.(?:html|js)$/.test(path)) continue;
    assert.doesNotMatch(
      await readFile(join(dist, path), 'utf8'),
      /cms\.happinesea\.com/i,
      path,
    );
  }
});

test('owner-retired 1627 emits no legacy article or invented redirect', async () => {
  await assert.rejects(route('experience/202107081627.html'), {
    code: 'ENOENT',
  });
  const manifest = JSON.parse(
    await readFile(
      new URL('../src/data/wordpress-insight-manifest.json', import.meta.url),
      'utf8',
    ),
  );
  const withdrawal = manifest.withdrawals.find((x) => x.id === 1627);
  assert.ok(withdrawal);
  assert.equal(
    manifest.articles.some((x) => x.id === 1627),
    false,
  );
  assert.doesNotMatch(await route('sitemap-0.xml'), /202107081627\.html/);
  assert.doesNotMatch(await route('404.html'), /rel="canonical"/);
});

test('localized article body images include the Pages base on all article and linked compatibility routes', async () => {
  const articles = JSON.parse(
    await readFile(
      new URL('../src/data/wordpress-insights.json', import.meta.url),
      'utf8',
    ),
  );
  for (const article of articles) {
    if (!article.body_assets.length) continue;
    const paths = [
      `insights/${decodeURIComponent(article.slug)}/index.html`,
      new URL(article.canonical).pathname.slice(1),
    ];
    if ([1075, 1086].includes(article.contract.id))
      paths.push(`news/20200628${article.contract.id}.html`);
    for (const path of paths) {
      const html = await route(path);
      for (const image of article.body_assets)
        assert.ok(
          html.includes(`src="${publicationBase}${image.src}"`),
          `body image base missing: ${path} ${image.src}`,
        );
      assert.doesNotMatch(
        html,
        publicationBase
          ? /src="\/assets\/insights\/wordpress\//
          : /src="\/happinesea-site\/assets\/insights\/wordpress\//,
      );
    }
  }
});

test('home puts articles and hobby resources before Radiolink', async () => {
  const html = await route('index.html');

  const order = [...html.matchAll(/data-home-section="([^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(order, [
    'latest',
    'news',
    'rc-drone',
    'drawings',
    'glossary',
    'radiolink',
  ]);
  assert.equal((html.match(/data-home-latest/g) ?? []).length, 1);
  assert.match(html, />製品・マニュアル・サポート</);
  assert.match(html, />ニュース・航空知識</);
  assert.match(html, /happinesea hobby/);
  assert.match(html, /夢を現実に！/);
  assert.ok(html.includes(`href="${publicationBase}/drawinglibrary/"`));
  assert.ok(html.includes(`href="${publicationBase}/drone-rc-glossary/"`));
  assert.doesNotMatch(
    html,
    /業界・技術|Products &amp; Support|Industry &amp; Technology|日本代理店/,
  );
  assert.match(html, /data-home-resource="manuals"/);
  assert.match(html, /data-home-resource="support"/);
  assert.match(html, /data-home-resource="updates"/);
  assert.ok(html.includes(`href="${publicationBase}/manuals/"`));
  assert.doesNotMatch(html, /実装済み|公開サンプル|検証用/);
});

test('Radiolink catalogue exposes seven accessible category filters', async () => {
  const html = await route('radiolink/index.html');
  const categories = [
    '送信機',
    '受信機',
    'フライトコントローラー',
    'GPS・RTK・センサー',
    '機体',
    '電源・ESC',
    'モジュール・アクセサリー',
  ];

  for (const category of categories) {
    assert.match(html, new RegExp(`data-category-filter="${category}"`));
  }
  assert.match(html, /aria-live="polite"/);
});

test('Radiolink catalogue renders all inventory products without pending detail links', async () => {
  const html = await route('radiolink/index.html');
  assert.equal((html.match(/data-product-card=/g) ?? []).length, 83);
  assert.equal((html.match(/data-detail-available/g) ?? []).length, 83);
  assert.doesNotMatch(html, /data-detail-preparing/);
  const paths = catalogue.map(productDetailPath);
  assert.equal(new Set(paths).size, 83);
  for (const path of paths) {
    assert.ok(html.includes('href="' + publicationBase + path + '"'));
    await route(path.slice(1) + 'index.html');
  }
  assert.equal((html.match(/data-product-card-image/g) ?? []).length, 83);
  assert.equal((html.match(/loading="lazy"/g) ?? []).length, 83);
  assert.match(html, /83件を表示/);
  assert.match(html, /data-radiolink-hub/);
  assert.doesNotMatch(html, /公式ページで確認した83商品/);
  assert.doesNotMatch(html, /詳細ページがない商品/);
  assert.doesNotMatch(html, /詳細ページ準備中/);
  assert.doesNotMatch(
    html,
    new RegExp(`href="${publicationBase}/radiolink/turbo-pix/"`),
  );
});

test('Radiolink catalogue uses official white-background menu icons', async () => {
  const html = await route('radiolink/index.html');

  for (const slug of [
    'rc8x',
    'rc8p',
    't12d',
    'r16f',
    'r12f',
    'r8fg',
    'r7fg',
    'r6fg',
  ]) {
    assert.match(
      html,
      new RegExp(`/assets/radiolink/catalogue/${slug}\\.webp`),
      slug,
    );
  }
  assert.match(html, /data-product-card-image/);
  assert.match(html, /object-contain/);
  assert.doesNotMatch(html, /公式商品ページの内容を日本向けに整理しています。/);
});

test('RC8X product page follows the official product flow without commercial claims', async () => {
  const html = await route('radiolink/rc8x/index.html');
  const sections = [
    'overview',
    'features',
    'package',
    'specifications',
    'certificates',
    'firmware',
    'videos',
    'faq',
    'updates',
  ];

  assert.match(html, /aria-label="パンくずリスト"/);
  assert.match(html, /Radiolink/);
  assert.match(html, /RC8X/);
  assert.match(html, /href="https:\/\/line\.me\/R\/ti\/p\/@322jbbxg"/);
  for (const section of sections) {
    assert.match(html, new RegExp(`data-product-section="${section}"`));
  }
  assert.match(html, /data-product-nav/);
  assert.ok(html.includes(`href="${publicationBase}/manuals/rc8x/"`));
  assert.match(html, />日本語マニュアル</);
  assert.match(html, />英語マニュアル</);
  assert.match(html, /Radiolink公式・外部サイト/);
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /aria-label="LINEで相談"/);
  assert.doesNotMatch(html, />LINEで相談</);
  assert.doesNotMatch(html, /メーカー確認中/);
  assert.doesNotMatch(html, /メーカー確認用プレビュー/);
  assert.match(html, />RC8X</);
  assert.match(
    html,
    /※出荷時は8チャンネルです。ファームウェアV1\.3\.5以降へ更新すると16チャンネルに拡張できます。/,
  );
  assert.doesNotMatch(html, /PRODUCT OVERVIEW/);
  assert.doesNotMatch(html, /data-product-section="feature-summary"/);
  assert.match(html, /data-official-product-video/);
  assert.match(html, /d5acb416b76a01be7edf080741b0e681\.mp4/);
  assert.doesNotMatch(html, /Radiolink公式 RC8X製品動画/);
  assert.match(html, /\/assets\/radiolink\/rc8x\/architecture\.webp/);
  assert.match(html, /data-feature-layout="tile"/);
  assert.match(html, /data-feature-layout="split"/);
  const cardOrder = [
    'wallpaper',
    'theme-customization',
    'voice-customization',
    'voice-broadcast',
    'channel-customization',
    'switch-customization',
    'languages',
    'latency',
    'model-storage',
    'cruise-control',
    'dual-rate',
    'ergonomics',
    'physical-options',
    'power',
  ];
  let previousCardPosition = -1;
  for (const featureId of cardOrder) {
    const position = html.indexOf(`data-feature-section="${featureId}"`);
    assert.ok(position > previousCardPosition, `${featureId} card order`);
    previousCardPosition = position;
  }
  for (const groupLabel of [
    'カスタマイズ / UI',
    '運用 / 表示 / モデル管理',
    '操作性 / 拡張 / ハードウェア',
  ]) {
    assert.match(html, new RegExp(groupLabel.replaceAll('/', '\\/')));
  }
  assert.match(html, /\/assets\/radiolink\/rc8x\/buzzer-screen\.bmp/);
  assert.match(html, /\/assets\/radiolink\/rc8x\/languages\.gif/);
  assert.match(html, /data-feature-section="fpv-external-functions"/);
  assert.match(html, /data-feature-section="r8fg-receiver-system"/);
  assert.doesNotMatch(
    html,
    /data-feature-section="(?:interfaces|external-functions|fpv-display|gyro|water-resistance|r8fg-stability-protection|receivers)"/,
  );
  assert.match(html, /\/assets\/radiolink\/rc8x\/telemetry\.gif/);
  assert.doesNotMatch(
    html,
    /\/assets\/radiolink\/rc8x\/telemetry\.(?:webp|avif)/,
  );
  assert.match(html, />チュートリアル</);
  assert.match(html, /チュートリアル動画をさらに表示する（24本）/);
  assert.match(
    html,
    /href="https:\/\/www\.radiolink\.com\.cn\/rc8x_certificates"/,
  );
  assert.match(html, /RC8X仕様/);
  assert.match(html, /R8FG仕様/);
  assert.match(html, /V1\.3\.6/);
  assert.match(html, /youtube-nocookie\.com\/embed\//);
  assert.match(html, /<details[^>]*data-product-faq/);
  assert.match(html, /<time[^>]*>[^<]+<\/time>[\s\S]*?<a[^>]+>[^<]+<\/a>/);
  assert.doesNotMatch(html, /data-product-section="manuals"/);
  assert.doesNotMatch(html, /data-product-section="support"/);
  assert.doesNotMatch(html, /data-product-section="(?:source|last-checked)"/);
  assert.doesNotMatch(html, />情報源</);
  assert.doesNotMatch(html, /"@type":"(?:Offer|AggregateRating)"/);
  assert.doesNotMatch(html, /"offers"|"aggregateRating"/);
  assert.doesNotMatch(html, /data-ad-client|data-ad-slot/);
  // Auto Ads may load in the head; manual ad slots remain prohibited.
});

for (const product of [
  {
    slug: 'rc8p',
    model: 'RC8P',
    officialUrl: 'https://www.radiolink.com/en/rc8p',
    asset: 'gyro.gif',
  },
  {
    slug: 't12d',
    model: 'T12D',
    officialUrl: 'https://www.radiolink.com/en/t12d',
    asset: 'language.gif',
  },
  {
    slug: 'r16f',
    model: 'R16F',
    officialUrl: 'https://www.radiolink.com/r16f',
    asset: 'subsidiary.gif',
  },
  {
    slug: 'r12f',
    model: 'R12F',
    officialUrl: 'https://www.radiolink.com/r12f',
    asset: 'subsidiary.gif',
  },
  {
    slug: 'r8fg',
    model: 'R8FG',
    officialUrl: 'https://www.radiolink.com/r8fg',
    asset: 'gyro.gif',
  },
  {
    slug: 'r7fg',
    model: 'R7FG',
    officialUrl: 'https://www.radiolink.com/r7fg',
    asset: 'gyro.gif',
  },
  {
    slug: 'r6fg',
    model: 'R6FG',
    officialUrl: 'https://www.radiolink.com/r6fg',
    asset: 'gyro.gif',
  },
]) {
  test(`${product.model} product page keeps official flow and public-review boundaries`, async () => {
    const html = await route(`radiolink/${product.slug}/index.html`);

    assert.match(html, new RegExp(`>${product.model}<`));
    assert.match(html, /data-standard-product-page/);
    assert.match(html, /data-product-section="features"/);
    assert.match(html, /data-product-section="specifications"/);
    assert.match(html, /data-product-section="package"/);
    assert.match(html, /data-product-section="videos"/);
    assert.match(html, /data-product-section="faq"/);
    if (['r16f', 'r12f', 'r8fg', 'r7fg', 'r6fg'].includes(product.slug)) {
      assert.match(html, />対応するRadiolink送信機</);
      assert.doesNotMatch(html, /data-product-section="certificates"/);
    }
    assert.match(html, new RegExp(product.officialUrl.replaceAll('/', '\\/')));
    assert.match(
      html,
      new RegExp(`/assets/radiolink/${product.slug}/${product.asset}`),
    );
    if (product.slug === 't12d') {
      assert.match(html, />地上距離</);
      assert.match(html, />空中距離</);
      assert.doesNotMatch(html, />標準モード</);
      assert.doesNotMatch(html, />長距離モード</);
    }
    if (
      ['rc8p', 'r12f', 'r7fg', 'r16f', 'r8fg', 'r6fg'].includes(product.slug) ||
      (product.slug === 't12d' &&
        receiverManuals.manuals.some(
          (entry) =>
            entry.product_id === 't12d' && canShowGeneratedManual(entry),
        ))
    )
      assert.ok(
        html.includes(`href="${publicationBase}/manuals/${product.slug}/"`),
      );
    else assert.doesNotMatch(html, new RegExp(`/manuals/${product.slug}/`));
    assert.doesNotMatch(html, />情報源</);
    assert.doesNotMatch(html, /メーカー確認中/);
    assert.doesNotMatch(html, /公式公開情報を基に作成しています/);
    assert.doesNotMatch(html, /"@type":"(?:Offer|AggregateRating)"/);
  });
}

test('support and product update routes are distinct public targets', async () => {
  const support = await route('support/index.html');
  const updates = await route('radiolink/updates/index.html');

  assert.match(support, /RC8X サポート/);
  assert.match(support, /href="https:\/\/line\.me\/R\/ti\/p\/@322jbbxg"/);
  assert.ok(support.includes(`href="${publicationBase}/radiolink/rc8x/"`));
  assert.ok(support.includes(`href="${publicationBase}/manuals/rc8x/"`));
  assert.doesNotMatch(support, /構成サンプル|公開中のFAQはありません/);
  assert.match(updates, /Radiolink更新情報/);
  assert.match(updates, /data-content-kind="product_update"/);
});

test('manuals category provides a public entry point without review language', async () => {
  const category = await route('manuals/index.html');
  const manual = await route('manuals/rc8x/index.html');
  const chapterOne = await route('manuals/rc8x/chapter-01/index.html');
  const chapterTwo = await route('manuals/rc8x/chapter-02/index.html');

  assert.match(category, /data-manual-index/);
  assert.ok(category.includes(`href="${publicationBase}/manuals/rc8x/"`));
  assert.match(category, /機種と製品世代に合った取扱説明書を選べます。/);
  for (const html of [category, manual, chapterOne, chapterTwo]) {
    assert.doesNotMatch(
      html,
      /メーカー確認|公開前レビュー|確認中の主な項目|公開status/,
    );
  }
});

test('insights index exposes all editorial topics', async () => {
  const html = await route('insights/index.html');
  const topics = [
    '航空・ドローン',
    'RC技術',
    '法規・制度',
    '業界動向',
    '技術解説',
    '導入事例',
  ];

  assert.match(html, /data-editorial-index/);
  for (const topic of topics) {
    assert.match(html, new RegExp(`data-topic-label="${topic}"`));
  }
  const cmsPublished = cmsArticleSources.filter(
    (data) => data.content_status === 'published' && data.published_at,
  ).length;
  assert.equal(
    (html.match(/<article class=/g) ?? []).length,
    90 + cmsPublished,
  );
  assert.match(
    html,
    /how-to-change-radiolink-t8fb-stick-mode-joystick-calibration/,
  );
  assert.match(html, /how-to-set-t16d-t12d-to-control-a560/);
  assert.doesNotMatch(
    html,
    /data-insights-empty|公開サンプル|検証用|航空機のエンジンが停止/,
  );
});

test('WordPress insight batch emits sanitized static routes with local images and legacy canonicals', async () => {
  const contentImageReviews = (
    await Promise.all(
      [
        'wordpress-phase6-review-batch3',
        'wordpress-phase6-review-batch4',
        'wordpress-phase6-completion-review',
      ].map(
        async (batch) =>
          JSON.parse(
            await readFile(
              new URL(`./fixtures/${batch}.json`, import.meta.url),
              'utf8',
            ),
          ).articles,
      ),
    )
  ).flat();
  const articles = JSON.parse(
    await readFile(
      new URL('../src/data/wordpress-insights.json', import.meta.url),
      'utf8',
    ),
  );

  for (const article of articles) {
    const html = await route(
      `insights/${decodeURIComponent(article.slug)}/index.html`,
    );
    const legacyHtml = await route(
      new URL(article.canonical).pathname.slice(1),
    );
    assert.equal(
      legacyHtml,
      html,
      `exact legacy alias for ${article.contract.id}`,
    );
    assert.match(
      html,
      new RegExp(
        `<link rel="canonical" href="${manualCanonical(article.canonical, rc4gsManual)}"`,
      ),
    );
    if (!article.hero) {
      assert.equal(article.hero, null);
      if (article.body_assets.length === 0) assert.doesNotMatch(html, /<img\b/);
    } else {
      assert.ok(html.includes(`src="${publicationBase}${article.hero.src}"`));
      const reviewed = contentImageReviews.find(
        (item) => item.id === article.contract.id,
      );
      if (reviewed?.featured_image_review)
        assert.ok(
          html.includes(
            `alt="${reviewed.source_record._embedded['wp:featuredmedia'][0]?.alt_text || reviewed.featured_image_review.alt}"`,
          ),
        );
      else
        assert.match(
          html,
          article.contract.id === 1
            ? /<img[^>]+alt="Radiolinkロゴ"/
            : /<img[^>]+alt(?:="")?(?:\s|>)/,
        );
    }
    if (!article.content_html.includes('<iframe'))
      assert.doesNotMatch(html, /<iframe\b/);
    else assert.match(html, /https:\/\/www\.youtube\.com\/embed\//);
    assert.doesNotMatch(html, /happinesea\.com\/wp-(?:json|content)/);
    assert.doesNotMatch(
      // The reviewed first-party Google head bootstrap is not CMS article markup.
      html.replace(/<head>[\s\S]*?<\/head>/, (head) =>
        head.replace(
          /<script[^>]*data-google-publication[^>]*>[\s\S]*?<\/script>/g,
          '',
        ),
      ),
      /<script[^>]*>[^<]*(?:alert|adsbygoogle)|<object|<embed|javascript:/i,
    );
    assert.doesNotMatch(html, /記事内広告掲載候補/);
  }
});

test('WordPress publication validation report records the approved batch scope', async () => {
  const report = JSON.parse(
    await readFile(
      new URL(
        '../src/data/wordpress-publication-validation.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );

  const manifest = JSON.parse(
    await readFile(
      new URL('../src/data/wordpress-insight-manifest.json', import.meta.url),
      'utf8',
    ),
  );
  assert.equal(report.expected_count, manifest.expected_count);
  assert.equal(report.received_count, manifest.expected_count);
  assert.deepEqual(
    report.article_ids,
    manifest.articles.map(({ id }) => id),
  );
  assert.equal(report.validation.status, 'passed');
  assert.equal(report.validation.remote_runtime_dependency, false);
});

test('non-published insight route stays available without internal copy', async () => {
  const html = await route('insights/aircraft-engine-stop/index.html');

  assert.match(html, /この記事は現在お読みいただけません。/);
  assert.ok(html.includes(`href="${publicationBase}/insights/"`));
  assert.doesNotMatch(html, /公開サンプル|検証用|構成サンプル|記事画像準備中/);
  assert.doesNotMatch(html, /"@type":"TechArticle"/);
});

test('Starlight manual retains navigation features under the project base', async () => {
  const index = await route('manuals/rc8x/index.html');
  const next = await route('manuals/rc8x/chapter-01/index.html');

  assert.match(index, /<html lang="ja"/);
  assert.match(index, /data-has-sidebar/);
  assert.match(index, /data-has-toc/);
  assert.match(index, /<main/);
  assert.match(index, /<site-search/);
  assert.match(index, /class="sidebar /);
  assert.match(index, /right-sidebar/);
  assert.match(index, /pagination-links/);
  assert.match(index, /sl-menu-button/);
  assert.match(index, /happinesea/);
  assert.ok(index.includes(`href="${publicationBase}/"`));
  assert.ok(
    index.includes(`href="${publicationBase}/manuals/rc8x/chapter-01/"`),
  );
  assert.ok(next.includes(`href="${publicationBase}/manuals/rc8x/"`));
  const productHref = index.match(/href="([^"]+)">RC8X商品ページへ戻る/)?.[1];
  assert.equal(
    new URL(
      productHref,
      `https://happinesea.com${publicationBase}/manuals/rc8x/`,
    ).pathname,
    `${publicationBase}/radiolink/rc8x/`,
  );
});

test('RC8X public chapters retain safe original figures and withhold operation videos', async () => {
  for (const path of [
    'manuals/rc8x/chapter-01/index.html',
    'manuals/rc8x/chapter-02/index.html',
  ]) {
    const html = await route(path);
    assert.match(html, /data-source-figure=/);
    assert.match(html, /data-manual-figure(?:=|\s|>)/);
    assert.ok(
      html.includes(`${publicationBase}/assets/radiolink/rc8x/full-manual/`),
    );
    assert.doesNotMatch(html, /data-manual-video(?:=|\s|>)/);
    assert.doesNotMatch(html, /youtube-nocookie\.com\/embed\//);
  }
});

test('all public routes emit project-base canonical and Open Graph URLs', async () => {
  const routes = [
    'index.html',
    'radiolink/index.html',
    'drawinglibrary/index.html',
    'radiolink/rc8x/index.html',
    'radiolink/r16f/index.html',
    'radiolink/r12f/index.html',
    'radiolink/r8fg/index.html',
    'radiolink/r7fg/index.html',
    'radiolink/r6fg/index.html',
    'radiolink/updates/index.html',
    'support/index.html',
    'insights/index.html',
    'insights/aircraft-engine-stop/index.html',
    'manuals/index.html',
    'manuals/rc8x/index.html',
    'manuals/rc8x/chapter-01/index.html',
    'manuals/rc8x/chapter-02/index.html',
  ];

  for (const path of routes) {
    const html = await route(path);
    assert.match(html, /<title>[^<]*happinesea hobby[^<]*<\/title>/, path);
    const origin = publicationBase
      ? 'https://happinesea.github.io/happinesea-site/'
      : 'https://happinesea.com/';
    const canonical = origin + path.replace(/index\.html$/, '');
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`), path);
    assert.ok(
      html.includes(`<meta property="og:url" content="${canonical}"`),
      path,
    );
    for (const [, value] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      if (value.startsWith('/')) {
        assert.ok(
          publicationBase
            ? value.startsWith(publicationBase + '/')
            : !value.startsWith('/happinesea-site/'),
          `${path}: ${value}`,
        );
      }
    }
  }
});

test('robots and sitemap use the selected publication origin', async () => {
  const robots = await route('robots.txt');
  const sitemap = await route('sitemap-index.xml');

  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  const base =
    process.env.PUBLICATION_MODE === 'production'
      ? 'https://happinesea.com/'
      : 'https://happinesea.github.io/happinesea-site/';
  assert.equal(
    robots,
    `User-agent: *\nAllow: /\nSitemap: ${base}sitemap-index.xml\nSitemap: ${base}news-sitemap.xml\n`,
  );
  assert(sitemap.includes(`<loc>${base}sitemap-0.xml</loc>`));
  await assert.rejects(access(new URL('../CNAME', import.meta.url)));
});

test(
  'production sitemap covers public manifests without promoting review-only pages',
  {
    skip: process.env.PUBLICATION_MODE !== 'production',
  },
  async () => {
    const dir = fileURLToPath(new URL('../dist/', import.meta.url));
    const base = 'https://happinesea.com/';
    await verifySitemap(dir, base);
    const load = async (name) =>
      JSON.parse(
        await readFile(
          new URL(`../src/data/${name}.json`, import.meta.url),
          'utf8',
        ),
      );
    const check = async (path, indexable = true) => {
      const html = await sitemapHtml(dir, new URL(path, base).href, base);
      assert.equal(!!canonicalSitemapEntry(html, base), indexable, path);
    };
    for (const path of [
      '/radiolink/',
      '/manuals/',
      '/drawinglibrary/',
      '/downloads/',
      '/support/',
      '/insights/',
      '/',
    ])
      await check(path);
    const productStates = new Map(
      (await load('products')).map((p) => [p.slug, p.content_status]),
    );
    for (const product of (await load('product-catalogue')).filter(
      (p) => p.detailPath,
    ))
      await check(
        product.detailPath,
        productStates.get(product.slug) === 'published' ||
          (productStates.get(product.slug) !== 'manufacturer_review' &&
            receiverManuals.manuals.some(
              (entry) =>
                entry.product_route === product.detailPath &&
                isInitialManualRelease(entry),
            )),
      );
    for (const record of (await load('drawing-library/production')).records)
      await check(record.route);
    for (const manual of (await load('manuals/existing-ja')).manuals.filter(
      (m) => m.publication_status === 'publication_copy',
    )) {
      await check(manual.route);
      for (const chapter of manualChapters(manual)) await check(chapter.route);
    }
    for (const section of rc4gsManual.sections)
      await check(section.target.split('#')[0]);
    const fullManuals = JSON.parse(
      await readFile(
        new URL(
          '../docs/rc8x-rc8p-publication-inventory.json',
          import.meta.url,
        ),
        'utf8',
      ),
    );
    for (const product of fullManuals.products)
      for (const page of product.pages)
        await check(
          page.route,
          initialManualReleaseEntries.some((r) => r.route === page.route) ||
            fullManuals.publication_status === 'published',
        );
    for (const page of (await load('legacy-compatibility')).pages.filter((p) =>
      ['glossary', 'faq', 'download_endpoint', 'firmware_download'].includes(
        p.type,
      ),
    ))
      await check(page.target_route);
    for (const article of (await load('wordpress-insight-manifest')).articles)
      await check(
        new URL(manualCanonical(article.canonical, rc4gsManual)).pathname,
      );
    await check('/insights/aircraft-engine-stop/', false);
  },
);

test('structured data contains only backed product and article types', async () => {
  const product = await route('radiolink/rc8x/index.html');
  const unpublishedArticle = await route(
    'insights/aircraft-engine-stop/index.html',
  );

  assert.match(product, /"@type":"Product"/);
  assert.match(product, /"@type":"BreadcrumbList"/);
  assert.doesNotMatch(unpublishedArticle, /"@type":"TechArticle"/);
  assert.match(unpublishedArticle, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(product, /"offers"|"aggregateRating"|"review"/);
});

test('existing drawing packages move tags below title and keep one button download', async () => {
  const snapshot = JSON.parse(
    await readFile(
      new URL('../src/data/legacy-compatibility.json', import.meta.url),
      'utf8',
    ),
  );
  const downloads = JSON.parse(
    await readFile(
      new URL('../src/data/static-downloads.json', import.meta.url),
      'utf8',
    ),
  );
  const files = downloads.files.filter(
    (f) =>
      f.status === 'REPLACE' &&
      f.target_route.startsWith('/downloads/drawings/'),
  );
  const packages = snapshot.pages.filter(
    (p) =>
      p.type === 'download_endpoint' &&
      files.some((f) => f.legacy_routes.includes(p.download_target)),
  );
  assert.equal(packages.length, 7);
  for (const p of packages) {
    const html = await route(
      decodeURIComponent(p.target_route).replace(/^\//, '') + '/index.html',
    );
    const published = JSON.parse(
      await readFile(
        new URL('../src/data/drawing-library/production.json', import.meta.url),
        'utf8',
      ),
    );
    const record = published.records.find(
      (r) =>
        r.existing &&
        r.legacy.wordpress_ids.includes(String(p.download_id ?? p.id)),
    );
    assert.equal(
      (html.match(/data-drawing-download/g) ?? []).length,
      record.downloads.length,
    );
    assert.match(html, /設計図・資料をダウンロード/);
    assert.match(html, /data-download-sha256/);
    if (p.content_html.includes('/download/document-tag/')) {
      assert.ok(html.indexOf('</h1>') < html.indexOf('data-drawing-tags'));
      assert.match(html, /data-drawing-detail/);
    }
  }
});

test('approved drawing assets and details publish, excluded records stay absent', async () => {
  const catalog = JSON.parse(
    await readFile(
      new URL('../src/data/drawing-library/production.json', import.meta.url),
      'utf8',
    ),
  );
  for (const r of catalog.records.filter((r) => !r.existing)) {
    const html = await route(r.route.slice(1) + 'index.html');
    assert.match(html, /data-drawing-detail/);
    assert.doesNotMatch(
      html,
      /noindex|REVIEW_REQUIRED|source_path|再配布権は確認待ち|公開準備用プレビュー/,
    );
  }
  for (const d of catalog.downloads) {
    assert.ok(!d.target_url.endsWith('.rar'));
    await access(new URL('../dist' + d.target_url, import.meta.url));
  }
  for (const slug of [
    'f4u',
    'p51',
    'paper-aircraft',
    'model-beginner-materials',
  ])
    await assert.rejects(
      access(new URL('../dist/drawinglibrary/' + slug + '/', import.meta.url)),
      /ENOENT/,
    );
});

test(
  'legacy manual guides preserve old canonicals and link to public Web manuals',
  {
    skip: process.env.PUBLICATION_MODE !== 'production',
  },
  async () => {
    const { manual_guides: guides } = JSON.parse(
      await readFile(
        new URL('../src/data/cutover-compatibility.json', import.meta.url),
        'utf8',
      ),
    );
    assert.equal(Object.keys(guides).length, 5);
    const sitemap = await route('sitemap-0.xml');
    for (const [oldPath, guide] of Object.entries(guides)) {
      const old = await route(oldPath.slice(1) + '/index.html');
      assert.ok(
        old.includes(`rel="canonical" href="https://happinesea.com${oldPath}"`),
      );
      assert.ok(old.includes(`href="${guide.route}"`));
      assert.ok(old.includes(guide.label));
      assert.ok(old.includes(guide.note));
      const target = await route(guide.route.slice(1) + 'index.html');
      assert.doesNotMatch(
        target,
        /<meta[^>]*name="robots"[^>]*content="[^"]*noindex/i,
      );
      assert.ok(
        sitemap.includes(`<loc>https://happinesea.com${guide.route}</loc>`),
      );
    }
  },
);

test('manual rendering omits editorial states and preserves source safety warnings', async () => {
  await verifyBuiltManualCopy(
    fileURLToPath(new URL('../dist/', import.meta.url)),
  );

  const r6f = await route('manuals/r6f/index.html');
  assert.match(r6f, /Radiolink公式原典<\/a>/);
  assert.match(
    r6f,
    /アンテナは金属やカーボンなどの導電性材料から少なくとも0.5インチ離し/,
  );
  const r6fEntry = receiverManuals.manuals.find(
    (entry) => entry.product_id === 'r6f',
  );
  assert.match(r6f, /data-source-figure="r6f-p1-f3"/);
  assert.match(r6f, /写真の表示はRadioLink、R6F V2/);
  for (const id of r6fEntry.withheld_figure_ids)
    assert(!r6f.includes(`data-source-figure="${id}"`));
  const byme = await route('manuals/byme-db/index.html');
  assert.match(byme, /V1\.0、13頁/);

  const rc8p = await route('manuals/rc8p/chapter-02/index.html');
  assert.match(rc8p, /制御不能に前進または後退/);
  assert.match(rc8p, /設定範囲は-120～\+120/);
  assert.doesNotMatch(rc8p, /スロットル出力を停止/);
  assert.match(rc8p, /FHSS V1受信機/);
  const power = await route('manuals/rc8p/chapter-03/index.html');
  assert.match(power, /USB接続を外したり、RC8Pの電源を切ったりしない/);

  // Draft routes may be excluded in production. Their authored warnings must
  // still appear as reader-facing safety notices in the staging build.
  if (publicationBase) {
    const d16 = await route('manuals/d16pro-200/index.html');
    assert.match(
      d16,
      /バッテリーを取り外す時点は、お使いの機器に対応するメーカーの説明書を参照/,
    );
    assert.match(d16, /noindex, nofollow/);
  }
});

test('Pagefind indexes reader-facing manual text', async () => {
  const directory = new URL('../dist/pagefind/fragment/', import.meta.url);
  const files = await readdir(directory);
  let checked = 0;
  let foundSafetyNotice = false;
  for (const file of files.filter((entry) => entry.endsWith('.pf_fragment'))) {
    const bytes = await readFile(new URL(file, directory));
    const fragment = JSON.parse(
      gunzipSync(bytes)
        .toString('utf8')
        .replace(/^pagefind_dcd/, ''),
    );
    if (!fragment.url.includes('/manuals/')) continue;
    checked++;
    const text = fragment.content.replaceAll('\u200b', '');
    assertPublicManualCopy(text, fragment.url);
    if (text.includes('安全上の注意')) foundSafetyNotice = true;
  }
  assert.ok(checked > 0);
  assert.ok(foundSafetyNotice);
});

test(
  'initial release production routes match the approved source-bound scope',
  {
    skip: process.env.PUBLICATION_MODE !== 'production',
  },
  async () => {
    const sitemap = await route('sitemap-0.xml');
    const news = await route('news-sitemap.xml');
    const approved = new Set(
      initialManualReleaseEntries.map((entry) => entry.route),
    );
    assert.equal(approved.size, initialManualReleaseEntries.length);
    assert.ok(approved.size > 0);
    for (const entry of receiverManuals.manuals) {
      const page = `${entry.route.slice(1)}index.html`;
      if (approved.has(entry.route)) {
        assert.ok(isInitialManualRelease(entry), entry.route);
        const html = await route(page);
        assert.doesNotMatch(
          html,
          /<meta[^>]*name="robots"[^>]*content="[^"]*noindex/i,
          page,
        );
        assert.ok(
          headingText(html).includes(entry.edition_label ?? '日本語Web版 初版'),
          page,
        );
        if (entry.operational_scope_hold) {
          assert.match(
            html,
            /本書を根拠とした機器の設定・操作は保留しています/,
          );
        } else if (
          entry.projection === 'WITHHELD_OPERATIONS' ||
          entry.withheld_unit_ids?.length > 0
        ) {
          assert.match(html, /この日本語Web版は原典の一部を掲載しています/);
        }
        const canonical = `https://happinesea.com${entry.route}`;
        const location = `<loc>${canonical}</loc>`;
        assert.equal(sitemap.split(location).length, 2, page);
        assert.ok(!news.includes(location), page);
        assert.ok(
          html.includes(`<link rel="canonical" href="${canonical}"`),
          page,
        );
        assert.ok(
          html.includes(`<meta property="og:url" content="${canonical}"`),
          page,
        );
        assert.match(html, /<title>[^<]+<\/title>/, page);
        assert.match(html, /<meta name="description" content="[^"]+"/, page);
        if (!entry.release_pages)
          assert.ok(Array.isArray(entry.figures), entry.route);
        for (const figure of entry.figures ?? [])
          await access(
            new URL(
              `../dist/assets/radiolink/${entry.product_id}/web-ja-v1/${figure.path.split('/').at(-1)}`,
              import.meta.url,
            ),
          );
      } else if (entry.route === '/manuals/rtc8/') {
        assert.match(await route(page), /noindex, nofollow/);
      } else if (entry.publication_status !== 'PUBLISHED') {
        await assert.rejects(route(page), { code: 'ENOENT' });
      }
    }
  },
);

test('RC8X accepted projection keeps exactly safe assets and blocks denied direct URLs and aliases', async () => {
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  for (const asset of rc8xQualified.retained_assets)
    assert.equal(
      sha(await readFile(new URL('../dist' + asset.path, import.meta.url))),
      asset.sha256,
    );
  for (const asset of rc8xQualified.denied_assets)
    await assert.rejects(
      access(new URL('../dist' + asset.path, import.meta.url)),
      { code: 'ENOENT' },
    );
  const sizes = new Set(rc8xQualified.denied_assets.map((a) => a.bytes));
  const denied = new Set(rc8xQualified.denied_assets.map((a) => a.sha256));
  async function walk(directory) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, item.name);
      if (item.isDirectory()) await walk(path);
      else if (item.isFile() && sizes.has((await stat(path)).size))
        assert(!denied.has(sha(await readFile(path))), path);
    }
  }
  await walk(fileURLToPath(new URL('../dist/', import.meta.url)));
  for (const page of rc8xQualified.pages) {
    const html = await route(page.route.slice(1) + 'index.html');
    for (const asset of rc8xQualified.denied_assets)
      assert(!html.includes(asset.path), page.route + ':' + asset.path);
    for (const id of page.legacy_ids)
      assert(html.includes(`id="${id}"`), page.route + '#' + id);
    assert.doesNotMatch(html, /data-manual-video|youtube-nocookie\.com/);
    if (page.file === 'chapter-02.mdx')
      assert(headingText(html).includes('L*1が最短、L*4が最長'));
  }
  for (const repair of rc8xQualified.dependent_rc8p_repairs) {
    const routePath = repair.file
      .replace('src/content/docs/', '')
      .replace('.mdx', '/index.html');
    const html = await route(routePath);
    for (const figure of repair.figures) {
      assert(html.includes(`id="${figure.figure_id}"`));
      assert(!html.includes(figure.path));
    }
    assert(
      headingText(html).includes(
        '省略された図を根拠に取り付け・配線・通電・ファイル操作を実行しないでください。',
      ),
    );
  }
});

test('legacy RC8X firmware guide preserves its URL and SEO while holding dependent instructions and poster URLs', async () => {
  const html = await route('rc8x_firmewar_upgarde/index.html');
  assert(
    html.includes(
      `<link rel="canonical" href="${legacySafety.page.canonical}"`,
    ),
  );
  assert(headingText(html).includes(legacySafety.page.title));
  assert.doesNotMatch(
    html,
    /<meta[^>]*name="robots"[^>]*content="[^"]*noindex/i,
  );
  const body = html.match(
    /<div[^>]*data-legacy-body[^>]*>([\s\S]*?)<\/div>/,
  )?.[1];
  assert(body);
  assert(body.includes(`data-legacy-safety-hold="${legacySafety.id}"`));
  assert(
    headingText(body).includes(
      '旧手順図は、更新によりカスタマイズ音声等がリセットされる場合があると注意しています。',
    ),
  );
  assert.doesNotMatch(body, /<img|RC8Xupdate|Step\s*1|PS3|DL1|手順は以下/);
  assert(
    body.includes(
      `href="${publicationBase}/manuals/rc8x/chapter-02/#section-2.8.2"`,
    ),
  );
  for (const path of legacySafety.blocked_paths)
    await assert.rejects(access(new URL('../dist' + path, import.meta.url)), {
      code: 'ENOENT',
    });
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  async function walk(directory) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, item.name);
      if (item.isDirectory()) await walk(path);
      else if (item.isFile()) {
        if ((await stat(path)).size === legacySafety.original_asset.bytes)
          assert.notEqual(
            sha(await readFile(path)),
            legacySafety.original_asset.sha256,
            path,
          );
        if (path.endsWith('.html')) {
          const page = await readFile(path, 'utf8');
          for (const denied of legacySafety.blocked_paths)
            assert(!page.includes(denied), path + ':' + denied);
        }
      }
    }
  }
  await walk(fileURLToPath(new URL('../dist/', import.meta.url)));
});
