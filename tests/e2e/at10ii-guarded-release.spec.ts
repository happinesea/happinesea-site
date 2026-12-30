import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const root = '/manuals/at10-ii/';
const pages = [
  root,
  ...Array.from({ length: 6 }, (_, i) => `${root}part-${i + 1}/`),
];
const source = readFileSync(
  'src/content/docs/manuals/at10-ii/index.mdx',
  'utf8',
);
const targets: Record<string, string> = JSON.parse(
  source.match(/<ManualAnchorCompatibility targets=\{(.+)\} \/>/)![1],
);

test('AT10 II guarded pages retain source images and all legacy destinations', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const origin = new URL(baseURL!).origin;
  const errors: string[] = [];
  await page.route('**/*', async (route) => {
    if (new URL(route.request().url()).origin === origin)
      await route.continue();
    else await route.fulfill({ status: 204 });
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const ids = new Map<string, Set<string>>();
  let figures = 0;
  for (const route of pages) {
    expect((await page.goto(new URL(route, baseURL!).href))?.status()).toBe(
      200,
    );
    await expect(page.locator('main h1')).toHaveCount(1);
    if (route === root)
      await expect(page.locator('main')).toContainText(
        '原典に版番号や発行日の記載はありません。',
      );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://happinesea.com${route}`,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    const navigation = page.locator('nav[aria-label="メイン"]');
    for (const destination of pages)
      await expect(navigation.locator(`a[href="${destination}"]`)).toHaveCount(
        1,
      );
    await expect(
      navigation.locator(`a[href="${route}"][aria-current="page"]`),
    ).toHaveCount(1);
    await expect(page.locator('starlight-toc a').first()).toHaveCount(1);
    ids.set(
      route,
      new Set(
        await page
          .locator('[id]')
          .evaluateAll((nodes) => nodes.map((node) => node.id)),
      ),
    );
    const images = page.locator('[data-manual-figure] img');
    figures += await images.count();
    await images.evaluateAll(async (nodes) => {
      await Promise.all(
        nodes.map(async (node) => {
          const image = node as HTMLImageElement;
          image.loading = 'eager';
          await image.decode();
          if (!image.naturalWidth) throw new Error('Image decode failed');
        }),
      );
    });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
  expect(figures).toBe(3);
  expect(Object.keys(targets)).toHaveLength(1496);
  for (const href of Object.values(targets)) {
    const [route, fragment] = href.split('#');
    expect(ids.get(route)?.has(decodeURIComponent(fragment)), href).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('AT10 II legacy hashes resolve to their chapter', async ({
  page,
  baseURL,
}) => {
  const examples = pages
    .slice(1)
    .map((route) =>
      Object.entries(targets).find(([, href]) => href.startsWith(`${route}#`))!,
    );
  for (const [old, destination] of examples) {
    await page.goto(
      new URL(`${root}#${encodeURIComponent(old)}`, baseURL!).href,
    );
    const [route, fragment] = destination.split('#');
    await expect.poll(() => new URL(page.url()).pathname).toBe(route);
    await expect
      .poll(() => decodeURIComponent(new URL(page.url()).hash.slice(1)))
      .toBe(decodeURIComponent(fragment));
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('chapter links remain usable', async ({ page, baseURL }) => {
    await page.goto(new URL(root, baseURL!).href);
    const link = page
      .locator('main')
      .getByRole('link', { name: '第1部 AT10 IIシステムの概要', exact: true });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new RegExp('/manuals/at10-ii/part-1/$'));
    await expect(page.locator('main h1')).toContainText('第1部');
  });
});
