import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const proofs = JSON.parse(
  readFileSync('docs/r8xm-guarded-release-jan02.json', 'utf8'),
) as Array<{
  product_id: string;
  legacy_ids: string[];
  withheld_unit_ids: string[];
  withheld_figure_ids: string[];
  visible_figures: Array<{ figure_id: string }>;
}>;

test.use({
  launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE_PATH },
});

for (const proof of proofs) {
  test(`${proof.product_id} guarded scope preserves navigation, specifications and holds`, async ({
    page,
    baseURL,
    request,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const path = `/manuals/${proof.product_id}/`;
    const url = new URL('.' + path, baseURL!).href;
    for (const id of proof.withheld_figure_ids) {
      const asset = new URL(
        `./assets/radiolink/${proof.product_id}/web-ja-v1/${id}.jpeg`,
        baseURL!,
      );
      expect((await request.get(asset.href)).status(), id).toBe(404);
    }
    const widths = testInfo.project.name === 'mobile' ? [390, 320] : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      expect((await page.goto(url))?.status()).toBe(200);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${process.env.PUBLICATION_MODE === 'production' ? 'https://happinesea.com' : 'https://happinesea.github.io/happinesea-site'}${path}`,
      );
      if (process.env.PUBLICATION_MODE === 'production')
        await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      else
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          'content',
          'noindex, nofollow',
        );
      await expect(page.locator('main')).toContainText(
        '原典に版番号や発行日の記載はありません。',
      );
      await expect(page.locator('main')).toContainText('保留');
      await expect(page.locator('main table tbody tr')).toHaveCount(15);
      await expect(page.locator('[data-manual-figure]')).toHaveCount(2);
      for (const figure of proof.visible_figures)
        await expect(
          page.locator(`[data-source-figure="${figure.figure_id}"]`),
        ).toHaveCount(1);
      for (const id of proof.withheld_unit_ids)
        await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
      const ids = new Set(
        await page
          .locator('[id]')
          .evaluateAll((nodes) => nodes.map((node) => node.id)),
      );
      for (const id of proof.legacy_ids) expect(ids.has(id), id).toBe(true);
      await expect(page.locator('main')).toContainText(
        'アンテナ取り付け上の注意',
      );
      await expect(page.locator('main')).toContainText('2S～6S');
      await expect(page.locator('main')).toContainText('3～6 V');
      await expect(page.locator('main')).toContainText('一連の操作案内は保留');
      await page
        .locator('[data-manual-figure] img')
        .evaluateAll(async (nodes) => {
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
      const direct = `${proof.product_id}-w001`;
      expect(ids.has(direct)).toBe(true);
      await page.goto(url + '#' + encodeURIComponent(direct!));
      await expect
        .poll(() =>
          page.evaluate(
            (id) =>
              document.getElementById(id)?.getBoundingClientRect().top ?? -999,
            direct!,
          ),
        )
        .toBeGreaterThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
}
