import { expect, test } from '@playwright/test';

const root = './manuals/fidelity-preview';
const at10 = `${root}/at10-ii`;

test.skip(
  process.env.MANUAL_FIDELITY_PREVIEW !== '1',
  'Requires the locally generated, unpublished W4 packages',
);

test('AT10 II preserves an old source anchor and the current chapter', async ({
  page,
}, info) => {
  await page.goto(`${at10}/#at10ii-p85-body`);
  await expect(page).toHaveURL(/\/part-5\/#at10ii-p85-body$/);
  await expect(page.locator('#at10ii-p85-body')).toHaveCount(1);
  if (info.project.name === 'mobile') {
    await page.locator('.sl-menu-button').click();
  }
  const sidebar = page.locator('#starlight__sidebar');
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveText(
    '第5部 ヘリコプターの機能',
  );
  await sidebar.getByRole('link', { name: '第6部 マルチローター機能' }).click();
  await expect(page).toHaveURL(/\/part-6\/$/);
  await expect(page.locator('main h1')).toHaveText('第6部 マルチローター機能');
  await expect(
    page.locator('main h2', { hasText: '第6部 マルチローター機能' }),
  ).toHaveCount(0);
  await expect(page.locator('main h2', { hasText: '6.1' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
});

test('AT10 II chapter links work with JavaScript disabled', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
  });
  try {
    const page = await context.newPage();
    await page.goto(`${at10}/`);
    await page
      .locator('main')
      .getByRole('link', { name: '第1部 AT10 IIシステムの概要', exact: true })
      .click();
    await expect(page).toHaveURL(/\/part-1\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '第1部 AT10 IIシステムの概要',
    );
  } finally {
    await context.close();
  }
});

test('R8FG print contents are expandable and shortest navigation stays single-page', async ({
  page,
}) => {
  await page.goto(`${root}/r8fg/`);
  const contents = page
    .locator('main details')
    .filter({ hasText: '原典の印刷目次' });
  await expect(contents.locator('summary')).toBeVisible();
  await expect(contents).not.toHaveAttribute('open', '');
  await contents.locator('summary').press('Enter');
  await expect(contents).toHaveAttribute('open', '');
  await expect(
    page.locator('main h2', {
      hasText: /^(?:R8FG V2\.1|（FHSS）|取扱説明書|目次)$/,
    }),
  ).toHaveCount(0);
  await expect(page.locator('main figure')).toHaveCount(18);
});

test('Byme-DB and PIXHAWK retain their reviewed edition and section placement', async ({
  page,
}) => {
  await page.goto(`${root}/byme-db/`);
  await expect(page.locator('main')).toContainText(
    '公式英語取扱説明書（V1.0、13頁）',
  );
  const marker = page.locator('[data-source-figure="bymedb-p1-f3"] img');
  await marker.scrollIntoViewIfNeeded();
  await expect(marker).toBeVisible();
  expect((await marker.boundingBox())!.width).toBeLessThanOrEqual(56);
  await expect(
    page.locator('main details').filter({ hasText: '原典の印刷目次' }),
  ).toHaveCount(1);
  await page.goto(`${root}/pixhawk/`);
  await expect(page.locator('main')).toContainText(
    '2ポジションスイッチでは、0（無効）と2',
  );
  await expect(
    page.locator('main h2', { hasText: 'FCC声明（続き）' }),
  ).toHaveCount(0);
});
