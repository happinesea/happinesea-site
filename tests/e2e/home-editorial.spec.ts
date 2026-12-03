import { expect, test } from '@playwright/test';
const base =
  process.env.PUBLICATION_MODE === 'production' ? '' : '/happinesea-site';

test('home grids and support hub retain real resource links', async ({
  page,
  request,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('./');
  if (isMobile) await page.locator('header summary').click();
  const nav = page.getByRole('navigation', { name: 'メインナビゲーション' });
  await expect(
    nav.getByRole('link', { name: 'サポート情報', exact: true }),
  ).toHaveAttribute('href', `${base}/support/`);
  if (isMobile) await page.locator('header summary').click();
  const manual = page
    .locator('[data-home-brand]')
    .getByRole('link', { name: 'Radiolink製品マニュアル', exact: true });
  expect(
    await manual.evaluate((node) => getComputedStyle(node).borderRadius),
  ).not.toBe('0px');
  for (const section of ['news', 'drawings']) {
    const grid = page.locator(`[data-home-section="${section}"] .grid`);
    const columns = await grid.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
    );
    expect(columns).toBe(isMobile ? 1 : 3);
  }
  await expect(
    page.locator('[data-home-section="drawings"] article'),
  ).toHaveCount(3);
  for (const path of ['202201171891', '202110211742', '202110191734']) {
    await expect(
      page.locator(
        `[data-home-section="drawings"] a[href="${base}/engineering-drawing/${path}.html"]`,
      ),
    ).toBeVisible();
  }
  for (const image of await page.locator('main img').all()) {
    await image.evaluate((node: HTMLImageElement) => {
      node.loading = 'eager';
      return node.decode();
    });
  }
  await page.screenshot({
    path: `test-results/home-resources-${isMobile ? 'mobile' : 'desktop'}.png`,
    fullPage: true,
  });
  await page.goto('./support/');
  await expect(
    page.getByRole('heading', { name: 'サポート情報', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator('main')
      .getByRole('link', { name: 'Radiolink製品マニュアル', exact: true }),
  ).toHaveAttribute('href', `${base}/manuals/`);
  for (const link of await page.locator('main a[href]').all()) {
    const href = (await link.getAttribute('href'))!;
    if (href.startsWith('/'))
      expect((await request.get(href)).status()).toBe(200);
  }
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: `test-results/support-${isMobile ? 'mobile' : 'desktop'}.png`,
    fullPage: true,
  });
});

test('home prioritizes the latest article and real hobby resources', async ({
  page,
  request,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('./');
  await page.getByRole('button', { name: '自動切替を停止' }).click();
  const featured = page.locator('[data-home-latest]');
  await expect(featured).toHaveCount(1);
  const articleHref = await featured
    .getByRole('heading')
    .getByRole('link')
    .getAttribute('href');
  expect(articleHref).toMatch(/^\/(?:happinesea-site\/)?insights\/.+\/$/);
  await expect(featured.getByRole('link').first()).toHaveAttribute(
    'href',
    articleHref!,
  );
  await expect(featured.locator('time')).toHaveAttribute(
    'datetime',
    /^\d{4}-\d{2}-\d{2}T/,
  );
  await expect(featured.locator('img')).toHaveAttribute('alt', /.*/);
  await expect(
    featured.locator('[data-home-category]').first(),
  ).not.toBeEmpty();
  const sections = page.locator('[data-home-section]');
  expect(
    await sections.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-home-section')),
    ),
  ).toEqual([
    'latest',
    'news',
    'rc-drone',
    'drawings',
    'glossary',
    'radiolink',
  ]);
  const hero = page.locator('[data-home-brand]');
  await expect(
    hero.getByRole('link', { name: '最新記事を読む', exact: true }),
  ).toHaveCount(0);
  const cards = hero
    .getByRole('navigation', { name: '設計図・マニュアル・導入支援' })
    .getByRole('link');
  const expected = [
    ['設計図を見る', '/drawinglibrary/', '飛行中のF4Dスカイレイ'],
    ['Radiolink製品マニュアル', '/manuals/', 'Radiolink T16D送信機'],
    [
      'ドローン教育・法人向け支援',
      '/education/',
      '工作室でドローンを組み立てる生徒たち',
    ],
  ];
  await expect(cards).toHaveCount(expected.length);
  await cards.first().focus();
  let previousTop = -Infinity;
  for (const [index, [label, href, alt]] of expected.entries()) {
    const card = cards.nth(index);
    await expect(card).toHaveAccessibleName(label);
    await expect(card).toHaveAttribute('href', base + href);
    await expect(card).toBeFocused();
    const top = await card.evaluate(
      (node) => node.getBoundingClientRect().top + window.scrollY,
    );
    expect(top).toBeGreaterThan(previousTop);
    previousTop = top;
    const picture = card.getByRole('img', { name: alt });
    await expect(picture).toHaveAttribute('width', '288');
    await expect(picture).toHaveAttribute('height', '192');
    if (index < expected.length - 1) await page.keyboard.press('Tab');
  }
  const imageBox = await featured.locator('img').boundingBox();
  const textBox = await featured
    .locator('[data-home-article-text]')
    .boundingBox();
  expect(imageBox).not.toBeNull();
  expect(textBox).not.toBeNull();
  if (isMobile)
    expect(imageBox!.y + imageBox!.height).toBeLessThanOrEqual(textBox!.y);
  else {
    expect(imageBox!.y + imageBox!.height).toBeLessThanOrEqual(textBox!.y);
    const brandBox = await page.locator('[data-home-brand]').boundingBox();
    const carouselBox = await page
      .locator('[data-hero-carousel]')
      .boundingBox();
    expect(brandBox!.x + brandBox!.width).toBeLessThanOrEqual(carouselBox!.x);
    await expect(
      page.getByRole('navigation', { name: 'メインナビゲーション' }),
    ).toBeVisible();
  }
  for (const image of await page.locator('main img').all()) {
    const src = (await image.getAttribute('src'))!;
    if (!src.startsWith('data:'))
      expect((await request.get(src)).status()).toBe(200);
    await image.evaluate((node: HTMLImageElement) => {
      node.loading = 'eager';
      return node.decode();
    });
  }
  const links = await page
    .locator('a[href]')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLAnchorElement).href),
    );
  for (const url of new Set(links)) {
    if (new URL(url).origin === new URL(page.url()).origin)
      expect((await request.get(url)).status(), url).toBe(200);
  }
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
  expect(errors).toEqual([]);
  await page.goto('./');
  await page.getByRole('button', { name: '自動切替を停止' }).click();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({
    path: `test-results/hero-${isMobile ? 'mobile' : 'desktop'}.png`,
    fullPage: false,
    scale: 'css',
  });
  const heroHeight = await page
    .locator('[data-home-section="latest"]')
    .evaluate((node) => node.getBoundingClientRect().height);
  const width = page.viewportSize()!.width;
  await page.setViewportSize({ width, height: Math.ceil(heroHeight + 80) });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({
    path: `test-results/hero-${isMobile ? 'mobile' : 'desktop'}-complete.png`,
    scale: 'css',
  });
});
