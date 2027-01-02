import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const atHasChapters = JSON.parse(
  readFileSync('src/data/manuals/guarded-manual-releases.json', 'utf8'),
).manuals.some(
  (manual: { product_id: string; release_pages: unknown[] }) =>
    manual.product_id === 'at10-ii' && manual.release_pages.length > 1,
);

test('Byme-DB keeps original marks compact and technical figures readable', async ({
  page,
}, testInfo) => {
  await page.goto('./manuals/byme-db/');
  const logo = page.locator('[data-source-figure="bymedb-p1-f1"] img');
  const photo = page.locator('[data-source-figure="bymedb-p1-f2"] img');
  const ageMark = page.locator('[data-source-figure="bymedb-p1-f3"] img');
  const diagram = page.locator('[data-source-figure="bymedb-p4-f1"] img');
  for (const figure of [logo, photo, ageMark, diagram]) {
    await figure.scrollIntoViewIfNeeded();
    expect(
      await figure.evaluate(async (element) => {
        const image = element as HTMLImageElement;
        image.loading = 'eager';
        await image.decode();
        return image.naturalWidth;
      }),
    ).toBeGreaterThan(0);
  }
  expect((await ageMark.boundingBox())!.width).toBeLessThanOrEqual(56);
  expect((await logo.boundingBox())!.width).toBeLessThanOrEqual(144);
  expect((await photo.boundingBox())!.width).toBeGreaterThan(150);
  expect((await diagram.boundingBox())!.width).toBeGreaterThan(100);
  await expect(ageMark).toHaveAttribute('alt', '14+の表示。');
  await expect(diagram.locator('..')).toHaveAttribute(
    'data-figure-role',
    'wiring-diagram',
  );
  await page.locator('[data-source-figure="bymedb-p1-f3"]').screenshot({
    path: testInfo.outputPath('age-mark.png'),
  });
});

test('single-page products and chapter groups share a sidebar level', async ({
  page,
}, testInfo) => {
  await page.goto('./manuals/at10-ii/');
  if (testInfo.project.name === 'mobile') {
    await page.locator('.sl-menu-button').click();
  }
  const sidebar = page.locator('#starlight__sidebar');
  const active = atHasChapters
    ? sidebar
        .locator('summary')
        .filter({ hasText: /^AT10 II$/ })
        .locator('.large')
    : sidebar.getByRole('link', { name: 'AT10 II', exact: true });
  const group = sidebar.locator('summary').filter({ hasText: /^RC4GS V2$/ });
  if (atHasChapters) {
    await expect(
      sidebar.locator('a[href$="/manuals/at10-ii/"][aria-current="page"]'),
    ).toHaveCount(1);
    await expect(
      sidebar
        .locator('summary')
        .filter({ hasText: /^AT10 II$/ })
        .locator('..'),
    ).toHaveAttribute('open', '');
  } else {
    await expect(active).toHaveAttribute('aria-current', 'page');
  }
  const typography = (element: Element) => {
    const style = getComputedStyle(element);
    return [style.fontSize, style.fontWeight, style.lineHeight];
  };
  expect(await active.evaluate(typography)).toEqual(
    await group.locator('.large').evaluate(typography),
  );
  await group.focus();
  await group.press('Enter');
  await expect(group.locator('..')).toHaveAttribute('open', '');
  const chapter = sidebar.getByRole('link', { name: '第1章 送信機と受信機' });
  await chapter.click();
  await expect(page).toHaveURL(/\/manuals\/rc4gs-v2\/chapter-01\/$/);
});

test('RC8X full and quick editions provide a two-way link', async ({
  page,
}) => {
  await page.goto('./manuals/rc8x/');
  await page.getByRole('link', { name: 'RC8X クイックリファレンス' }).click();
  await expect(page).toHaveURL(/\/manuals\/rc8x-quick-reference\/$/);
  await expect(
    page.locator('#starlight__sidebar a[aria-current="page"]'),
  ).toHaveAttribute('href', /\/manuals\/rc8x-quick-reference\/$/);
  await page.getByRole('link', { name: 'RC8X 日本語マニュアル' }).click();
  await expect(page).toHaveURL(/\/manuals\/rc8x\/$/);
});
