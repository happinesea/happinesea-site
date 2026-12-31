import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const earlierProofs: Array<{
  product_id: string;
  legacy_ids: string[];
  withheld_unit_ids: string[];
  visible_figures: Array<{ figure_id: string }>;
}> = JSON.parse(
  readFileSync('docs/r6dsm-r8fm-guarded-release-dec30.json', 'utf8'),
);

const batch2Proofs = JSON.parse(
  readFileSync('docs/receiver-batch2-guarded-release-dec31.json', 'utf8'),
) as typeof earlierProofs;
const proofs = [...earlierProofs, ...batch2Proofs];
for (const proof of proofs) {
  test(`${proof.product_id} guarded publication preserves source scope and direct links`, async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    const errors: string[] = [];
    await page.route('**/*', async (route) => {
      if (new URL(route.request().url()).origin === origin)
        await route.continue();
      else await route.fulfill({ status: 204 });
    });
    page.on('pageerror', (error) => errors.push(error.message));
    const path = `/manuals/${proof.product_id}/`;
    expect((await page.goto(new URL(path, baseURL!).href))?.status()).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://happinesea.com${path}`,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('main')).toContainText(
      '原典に版番号や発行日の記載はありません。',
    );
    await expect(page.locator('main')).toContainText('保留');
    const nav = page.locator('nav[aria-label="メイン"]');
    await expect(
      nav.locator(`a[href="${path}"][aria-current="page"]`),
    ).toHaveCount(1);
    const table = page.locator('main table');
    await expect(table).toHaveCount(1);
    await expect(table.locator('tbody tr')).toHaveCount(
      (
        { r6dsm: 8, r8fm: 7, r6ds: 8, r9ds: 8, r8sm: 12 } as Record<
          string,
          number
        >
      )[proof.product_id],
    );
    const ids = new Set(
      await page
        .locator('[id]')
        .evaluateAll((nodes) => nodes.map((node) => node.id)),
    );
    for (const id of proof.legacy_ids) expect(ids.has(id), id).toBe(true);
    for (const id of proof.withheld_unit_ids)
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    const figures = page.locator('[data-manual-figure]');
    await expect(figures).toHaveCount(proof.visible_figures.length);
    await figures.locator('img').evaluateAll(async (nodes) => {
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
    const anchor = proof.legacy_ids.find((id) => !id.includes('-w'))!;
    await page.goto(
      new URL(`${path}#${encodeURIComponent(anchor)}`, baseURL!).href,
    );
    await expect
      .poll(() =>
        page.evaluate(
          (id) =>
            document.getElementById(id)?.getBoundingClientRect().top ?? -999,
          anchor,
        ),
      )
      .toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
