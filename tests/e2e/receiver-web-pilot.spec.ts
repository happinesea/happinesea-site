import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import data from '../../src/lib/receiver-manuals.mjs';
import { captureManualPage } from './capture-manual-page';

test.use({
  launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE_PATH },
});

for (const manual of data.manuals) {
  // Guarded multi-page editions have their own projection and navigation tests.
  if ('release_pages' in manual) continue;
  test(`${manual.model}: source units, figures, anchors and product navigation`, async ({
    page,
  }, testInfo) => {
    if (manual.figures.length > 300) test.setTimeout(120_000);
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
    expect(sourceMarkers).toHaveLength(manual.unit_ids.length);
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
      for (const img of figures) img.loading = 'eager';
      for (let offset = 0; offset < figures.length; offset += 16)
        await Promise.all(
          figures.slice(offset, offset + 16).map((img) => img.decode()),
        );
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
    const captureSize = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      viewport: innerHeight,
    }));
    if (captureSize.height > 60_000) {
      // The DOM, all images and anchors were checked above. Keep readable samples
      // instead of attempting one enormous screenshot of a validated long manual.
      const end = captureSize.height - captureSize.viewport;
      for (const [name, top] of [
        ['start', 0],
        ['middle', Math.floor(end / 2)],
        ['end', end],
      ] as const) {
        await page.evaluate((y) => window.scrollTo(0, y), top);
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(top);
        await page.screenshot({
          path: screenshot.replace(/\.png$/, `-${name}.png`),
          scale: 'css',
        });
      }
    } else if (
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
