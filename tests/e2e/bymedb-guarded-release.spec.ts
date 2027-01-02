import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
const [proof] = JSON.parse(
  readFileSync('docs/bymedb-guarded-release-jan02.json', 'utf8'),
) as Array<{
  legacy_ids: string[];
  withheld_unit_ids: string[];
  withheld_figure_ids: string[];
  visible_figures: Array<{ figure_id: string }>;
}>;
test.use({
  launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE_PATH },
});
test('Byme-DB guarded navigation, figures and held URLs', async ({
  page,
  baseURL,
  request,
}, info) => {
  const url = new URL('./manuals/byme-db/', baseURL!).href;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const id of proof!.withheld_figure_ids) {
    const asset = new URL(
      './assets/radiolink/byme-db/web-ja-v1/' + id + '.jpeg',
      baseURL!,
    );
    expect((await request.get(asset.href)).status(), id).toBe(404);
  }
  for (const width of info.project.name === 'mobile' ? [390, 320] : [1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect((await page.goto(url))?.status()).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      (process.env.PUBLICATION_MODE === 'production'
        ? 'https://happinesea.com'
        : 'https://happinesea.github.io/happinesea-site') + '/manuals/byme-db/',
    );
    if (process.env.PUBLICATION_MODE === 'production')
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    else
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'noindex, nofollow',
      );
    await expect(page.locator('main')).toContainText('14+');
    await expect(page.locator('main')).toContainText(
      'ブレードの回転による負傷',
    );
    await expect(page.locator('main')).toContainText(
      'この説明書に手順が掲載されていない操作・設定・接続は実行せず',
    );
    const diagnostic = page.locator('.sl-markdown-content table').filter({
      has: page.getByRole('columnheader', { name: '点検結果', exact: true }),
    });
    await expect(diagnostic).toHaveCount(1);
    const columns = await diagnostic
      .locator('tr')
      .first()
      .locator('th')
      .evaluateAll((cells) =>
        cells.map((cell) => ({
          width: cell.getBoundingClientRect().width,
          font: Number.parseFloat(getComputedStyle(cell).fontSize),
        })),
      );
    expect(columns).toHaveLength(4);
    for (const column of columns)
      expect(column.width).toBeGreaterThanOrEqual(column.font * 8 - 1);
    if (width <= 390) {
      const scroll = await diagnostic.evaluate((table) => {
        table.scrollLeft = table.scrollWidth;
        const last = table.querySelector('thead th:last-child')!;
        return {
          left: table.scrollLeft,
          overflow: table.scrollWidth - table.clientWidth,
          lastRight: last.getBoundingClientRect().right,
          tableRight: table.getBoundingClientRect().right,
        };
      });
      expect(scroll.overflow).toBeGreaterThan(0);
      expect(scroll.left).toBeGreaterThan(0);
      expect(scroll.lastRight).toBeLessThanOrEqual(scroll.tableRight + 1);
    }
    await expect(page.locator('[data-manual-figure]')).toHaveCount(25);
    for (const f of proof!.visible_figures)
      await expect(
        page.locator('[data-source-figure="' + f.figure_id + '"]'),
      ).toHaveCount(1);
    for (const id of proof!.withheld_unit_ids)
      await expect(page.locator('[id="' + id + '"]')).toHaveCount(1);
    const ids = new Set(
      await page.locator('[id]').evaluateAll((nodes) => nodes.map((n) => n.id)),
    );
    for (const id of proof!.legacy_ids) expect(ids.has(id), id).toBe(true);
    await page
      .locator('[data-manual-figure] img')
      .evaluateAll(async (nodes) => {
        await Promise.all(
          nodes.map(async (n) => {
            const img = n as HTMLImageElement;
            img.loading = 'eager';
            await img.decode();
            if (!img.naturalWidth) throw new Error('Image decode failed');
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
  expect(errors).toEqual([]);
});
