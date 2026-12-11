import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import data from '../../src/lib/receiver-manuals.mjs';
import { captureManualPage } from './capture-manual-page';

test.use({
  launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE_PATH },
});

for (const manual of data.manuals) {
  test(`${manual.model}: source units, figures, anchors and product navigation`, async ({
    page,
  }, testInfo) => {
    const source = readFileSync(
      `src/content/docs${manual.route}index.mdx`,
      'utf8',
    );
    const { title, head = [] } = parse(
      source.match(/^---\r?\n([\s\S]*?)\r?\n---/)![1],
    );
    const sourceMarkers = [
      ...source.matchAll(/data-translation-unit="([^"]+)"/g),
    ].map((match) => match[1]);
    const batchHasPreviewProduct =
      'batch_id' in manual && /^receiver-web-batch[3-8]$/.test(manual.batch_id);
    const base = testInfo.project.use.baseURL!;
    const manualUrl = new URL('.' + manual.route, base).href;
    const productUrl = new URL('.' + manual.product_route, base).href;
    expect((await page.goto(manualUrl))?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(title);
    const robots = head.find(
      (entry: { attrs?: { name?: string } }) => entry.attrs?.name === 'robots',
    );
    if (robots)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        robots.attrs.content,
      );
    const actualMarkers = await page
      .locator('[data-translation-unit]')
      .evaluateAll((elements) =>
        elements.map((element) =>
          element.getAttribute('data-translation-unit'),
        ),
      );
    expect(actualMarkers).toEqual(sourceMarkers);
    expect(new Set(actualMarkers).size).toBe(actualMarkers.length);
    expect(sourceMarkers.every((id) => manual.unit_ids.includes(id))).toBe(
      true,
    );
    // T16D's projection groups source units under shared section anchors.
    expect(sourceMarkers).toHaveLength(
      manual.product_id === 't16d' ? 66 : manual.unit_ids.length,
    );
    if (batchHasPreviewProduct)
      for (const cell of await page
        .locator('table :is(th, td):first-child')
        .all())
        expect(
          await cell.evaluate(
            (element) => element.getBoundingClientRect().width,
          ),
        ).toBeGreaterThanOrEqual(120);
    await page.locator('footer').last().scrollIntoViewIfNeeded();
    const result = await page.evaluate(async () => {
      const figures = [
        ...document.querySelectorAll<HTMLImageElement>(
          '[data-manual-figure] img',
        ),
      ];
      for (const img of figures) {
        img.loading = 'eager';
        await img.decode();
      }
      const ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
      return {
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        duplicates: ids.filter((id, i) => ids.indexOf(id) !== i),
        deadAnchors: [
          ...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'),
        ]
          .filter(
            (a) =>
              a.hash &&
              !document.getElementById(decodeURIComponent(a.hash.slice(1))),
          )
          .map((a) => a.hash),
        distorted: figures
          .filter(
            (img) =>
              Math.abs(
                img.getBoundingClientRect().height -
                  (img.getBoundingClientRect().width * img.naturalHeight) /
                    img.naturalWidth,
              ) > 1,
          )
          .map((img) => img.src),
      };
    });
    expect(result).toEqual({
      overflow: false,
      duplicates: [],
      deadAnchors: [],
      distorted: [],
    });
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    const screenshot = `.superpowers/receiver-web-qa/${manual.product_id}-${testInfo.project.name}.png`;
    if (
      'batch_id' in manual &&
      (manual.batch_id === 'receiver-web-batch3' ||
        manual.batch_id === 'receiver-web-batch4' ||
        manual.batch_id === 'receiver-web-batch5' ||
        manual.batch_id === 'receiver-web-batch6' ||
        manual.batch_id === 'receiver-web-batch7' ||
        manual.batch_id === 'receiver-web-batch8' ||
        manual.batch_id.startsWith('manual-continuation-'))
    )
      await captureManualPage(page, screenshot);
    else
      await page.screenshot({ path: screenshot, fullPage: true, scale: 'css' });
    await page.getByRole('link', { name: '製品ページへ戻る' }).click();
    await expect(page).toHaveURL(productUrl);
    if (batchHasPreviewProduct)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        /noindex/,
      );
    await page.locator(`main a[href="${new URL(manualUrl).pathname}"]`).click();
    await expect(page).toHaveURL(manualUrl);
  });
}
