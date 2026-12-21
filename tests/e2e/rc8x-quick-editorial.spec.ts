import { expect, test } from '@playwright/test';

const quick = './manuals/fidelity-preview/rc8x-quick-reference';

test.skip(
  process.env.MANUAL_FIDELITY_PREVIEW !== '1' ||
    process.env.RC8X_QUICK_REVIEW !== '1',
  'Requires the local RC8X Quick review edition',
);

test('Quick holds unsafe operations and retains unrelated sections', async ({
  page,
}) => {
  await page.goto(`${quick}/`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  );
  await expect(page.locator('main a[href$=".pdf"]')).toHaveCount(0);

  await page.goto(`${quick}/chapter-03/`);
  const specs = page.locator('main');
  await expect(specs).toContainText('USBポートを使った充電');
  await expect(specs).toContainText('6S Ni-MHの適用条件は確認中');
  await expect(specs.locator('img[src$="page-03.webp"]')).toHaveCount(0);

  await page.goto(`${quick}/chapter-08/`);
  const receiver = page.locator('main');
  await expect(receiver).toContainText(
    'ケーブルの色だけで端子の極性を判断せず',
  );
  await expect(receiver).toContainText('LEDの色');
  await expect(receiver).toContainText('ノーマル時の緑表示が一致');
  await expect(receiver).toContainText('受信機への電源供給には使用できません');
  await expect(receiver).toContainText('受信機を動かすとサーボが動く');
  await expect(receiver).toContainText('外部電源');
  await expect(
    receiver.locator('img[src$="alarm-and-support.webp"]'),
  ).toHaveCount(1);
  await expect(
    receiver.locator(
      'img:is([src$="page-11.webp"], [src$="page-12.webp"], [src$="page-13.webp"], [src$="page-14.webp"])',
    ),
  ).toHaveCount(0);
});
