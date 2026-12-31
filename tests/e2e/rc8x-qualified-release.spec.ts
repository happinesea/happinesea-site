import { expect, test } from '@playwright/test';
import proof from '../../docs/rc8x-qualified-release-dec31.json' with { type: 'json' };

test.skip(
  process.env.PUBLICATION_MODE !== 'production',
  'Requires the production candidate build',
);

for (const entry of proof.pages) {
  test(`${entry.route} accepted public projection preserves holds and destinations`, async ({
    page,
    baseURL,
  }, testInfo) => {
    const origin = new URL(baseURL!).origin;
    const errors: string[] = [];
    const broken: string[] = [];
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.fulfill({ status: 204 }),
    );
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.url().includes('/assets/') && r.status() >= 400)
        broken.push(r.url());
    });
    expect(
      (await page.goto(new URL('.' + entry.route, baseURL!).href))?.status(),
    ).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    if (process.env.PUBLICATION_MODE === 'production')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://happinesea.com${entry.route}`,
    );
    await expect(page.locator('main')).toContainText('保留');
    await expect(page.locator('[data-manual-video]')).toHaveCount(0);
    const ids = new Set(
      await page.locator('[id]').evaluateAll((nodes) => nodes.map((n) => n.id)),
    );
    for (const id of entry.legacy_ids) expect(ids.has(id), id).toBe(true);
    await page
      .locator('[data-source-figure] img')
      .evaluateAll(async (nodes) => {
        for (const node of nodes) {
          const img = node as HTMLImageElement;
          img.loading = 'eager';
          await img.decode();
          if (!img.naturalWidth) throw new Error('Missing source figure');
        }
      });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    if (entry.file === 'index.mdx') {
      await expect(
        page.getByRole('link', { name: 'RC8X Quickへ', exact: true }),
      ).toHaveAttribute('href', '../rc8x-quick-reference/');
      expect(
        (
          await page.request.get(
            new URL('../rc8x-quick-reference/', page.url()).href,
          )
        ).status(),
      ).toBe(200);
    }
    if (entry.file === 'chapter-02.mdx') {
      await expect(page.locator('main')).toContainText('L*1が最短、L*4が最長');
      for (const id of [
        'RC8X-P023-I02',
        'RC8X-P023-I01',
        'RC8X-P026-I03',
        'RC8X-P066-I01',
        'RC8X-P067-I03',
      ])
        await expect(
          page.locator(`[data-source-figure="${id}"]`),
        ).toHaveAttribute('data-figure-role', 'screen');
      await page.goto(
        new URL('.' + entry.route + '#section-2.4.11', baseURL!).href,
      );
      await expect(page.locator('main')).toContainText('右のボタンがON');
      await expect(page.locator('main')).toContainText('StatusがReady');
    }
    await page.screenshot({
      path: testInfo.outputPath('public-candidate.png'),
    });
    expect(broken).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('all denied RC8X original URLs return 404', async ({
  request,
  baseURL,
}) => {
  for (const asset of proof.denied_assets) {
    const response = await request.get(
      new URL('.' + asset.path, baseURL!).href,
    );
    expect(response.status(), asset.path).toBe(404);
  }
});

for (const repair of proof.dependent_rc8p_repairs) {
  const route = repair.file
    .replace('src/content/docs', '')
    .replace('.mdx', '/');
  test(`${route} preserves three dependent figure destinations and explicit notices`, async ({
    page,
    baseURL,
  }) => {
    const broken: string[] = [];
    const origin = new URL(baseURL!).origin;
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.fulfill({ status: 204 }),
    );
    page.on('response', (r) => {
      if (r.url().includes('/assets/') && r.status() >= 400)
        broken.push(r.url());
    });
    expect(
      (await page.goto(new URL('.' + route, baseURL!).href))?.status(),
    ).toBe(200);
    for (const figure of repair.figures) {
      await expect(page.locator(`[id="${figure.figure_id}"]`)).toHaveCount(1);
      await expect(
        page.locator(`[data-source-figure="${figure.figure_id}"]`),
      ).toHaveCount(0);
    }
    await expect(page.locator('main')).toContainText(
      '省略された図を根拠に取り付け・配線・通電・ファイル操作を実行しないでください。',
    );
    await page
      .locator('[data-source-figure] img')
      .evaluateAll(async (nodes) => {
        for (const node of nodes) {
          const img = node as HTMLImageElement;
          img.loading = 'eager';
          await img.decode();
        }
      });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    expect(broken).toEqual([]);
  });
}
