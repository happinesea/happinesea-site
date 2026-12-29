import { expect, test } from '@playwright/test';

test('R8FG initial section fragment stays visible while source images load', async ({
  page,
}) => {
  let releaseImages!: () => void;
  let requests = 0;
  const imageGate = new Promise<void>((resolve) => {
    releaseImages = resolve;
  });
  await page.route('**/assets/radiolink/r8fg/web-ja-v1/*', async (route) => {
    requests += 1;
    await imageGate;
    await route.continue();
  });
  const visibleTarget = () =>
    page.locator('[id="83-ジャイロリバース"]').evaluate((heading) => {
      const rect = heading.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom < window.innerHeight;
    });
  try {
    await page.goto('./manuals/r8fg/#83-ジャイロリバース', {
      waitUntil: 'domcontentloaded',
    });
    await page.locator('[data-manual-figure] img').evaluateAll((images) => {
      for (const image of images) (image as HTMLImageElement).loading = 'eager';
    });
    await expect.poll(() => requests).toBe(18);
    await expect.poll(visibleTarget).toBe(true);
  } finally {
    releaseImages();
  }
  await page.locator('[data-manual-figure] img').evaluateAll(async (images) => {
    await Promise.all(
      images.map((image) => (image as HTMLImageElement).decode()),
    );
  });
  await expect.poll(visibleTarget).toBe(true);
});

test('R8FG protocol and gyro tables keep safety notes readable on narrow screens', async ({
  page,
}) => {
  await page.goto('./manuals/r8fg/');
  const tables = page.locator('.sl-markdown-content table');
  await expect(tables).toHaveCount(3);
  for (const table of await tables.all()) {
    const widths = await table
      .locator('th, td')
      .evaluateAll((cells) =>
        cells.map((cell) => cell.getBoundingClientRect().width),
      );
    expect(Math.min(...widths)).toBeGreaterThan(100);
    await table.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    const last = table.locator('tr').first().locator('th, td').last();
    const bounds = await last.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
      page.viewportSize()!.width + 1,
    );
  }
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
