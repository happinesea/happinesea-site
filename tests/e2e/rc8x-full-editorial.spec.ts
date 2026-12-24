import { expect, test } from '@playwright/test';

const full = './manuals/fidelity-preview/rc8x-full';
const quick = './manuals/fidelity-preview/rc8x-quick-reference';

test.skip(
  process.env.MANUAL_FIDELITY_PREVIEW !== '1' ||
    process.env.RC8X_FULL_REVIEW !== '1',
  'Requires both local RC8X review editions',
);

test('Full keeps the review holds with working edition and section links', async ({
  page,
}) => {
  await page.goto(`${quick}/`);
  await page.getByRole('link', { name: 'RC8X Fullへ', exact: true }).click();
  await expect(page).toHaveURL(/\/fidelity-preview\/rc8x-full\/$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
  await expect(page.getByRole('link', { name: 'RC8X Quickへ' })).toBeVisible();
  await expect(page.locator('.pagination-links a')).toHaveCount(1);
  await expect(page.locator('.pagination-links a')).toHaveAttribute(
    'href',
    /rc8x-full\/chapter-01\/$/,
  );

  await page.goto(`${full}/chapter-01/#section-1.2.8.2`);
  await expect(page.locator('main #section-1\\.2\\.8\\.2')).toHaveCount(1);
  await expect(page.locator('main')).toContainText('RSSIの判定は確認待ち');
  await expect(page.locator('main')).toContainText('新品の電池8本');
  await expect(
    page.getByRole('heading', {
      level: 3,
      name: '1.3.1 R8FGの特長',
      exact: true,
    }),
  ).toHaveCount(1);
  await expect(page.locator('main')).not.toContainText(
    'RSSI値が0から-30dBmの範囲であれば正常です',
  );

  await page.goto(`${full}/chapter-02/#section-2.11.2`);
  await expect(page.locator('main #section-2\\.11\\.2')).toHaveCount(1);
  await expect(page.locator('main')).toContainText(
    '更新モードへの入り方と画面の操作手順を保留',
  );
  await expect(page.locator('main')).not.toContainText(
    'DT1とDT2 TRIMボタンを中央位置へ押しながら',
  );
  await expect(page.locator('main')).toContainText('firmware reads fail!');
  await page.goto(`${full}/back-matter/`);
  await expect(page.locator('.pagination-links a')).toHaveCount(1);
  await expect(page.locator('.pagination-links a')).toHaveAttribute(
    'href',
    /rc8x-full\/chapter-02\/$/,
  );
});
