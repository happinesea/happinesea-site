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
  await expect(
    page.getByRole('link', { name: 'RadioLinkのRC8Xユーザーマニュアル' }),
  ).toHaveAttribute('href', 'https://www.radiolink.com/rc8x_manual');

  await page.goto(`${quick}/chapter-03/`);
  const specs = page.locator('main');
  await expect(specs).toContainText('USBポートを使った充電');
  await expect(specs).toContainText('6S Ni-MHの適用条件は確認中');
  await expect(specs.locator('img[src$="page-03.webp"]')).toHaveCount(0);
  await expect(
    specs
      .locator('tr', { hasText: 'R4FGM 受信機' })
      .locator('xpath=ancestor::table')
      .getByText('3-6V'),
  ).toBeVisible();

  await page.goto(`${quick}/chapter-06/`);
  await expect(
    page.getByRole('heading', { name: 'ホーム画面とメニューアイコン' }),
  ).toBeVisible();
  await expect(page.locator('main img[src$="menu-icons.webp"]')).toHaveCount(1);
  await page.goto(`${quick}/chapter-07/#section-007-topic-2`);
  await expect(
    page.getByRole('heading', { name: '電源投入と設定画面' }),
  ).toBeVisible();
  await expect(page.locator('main')).toContainText('電源ボタンを約1.5秒長押し');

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
  await expect(receiver.locator('img[src$="support-qr.webp"]')).toHaveCount(1);
  await expect(receiver).toContainText('原典本文では6.6 V、画面例では6.0 V');
  await expect(receiver).not.toContainText(
    '送信機電源ＯＮ⇒テレメトリー⇒外部電源電圧',
  );
  const archivedAlarmImage = await page.request.get(
    './assets/manual-fidelity-preview/rc8x-quick-reference/alarm-and-support.webp',
  );
  expect(archivedAlarmImage.status()).toBe(404);
  await expect(
    receiver.locator(
      'img:is([src$="page-11.webp"], [src$="page-12.webp"], [src$="page-13.webp"], [src$="page-14.webp"])',
    ),
  ).toHaveCount(0);
});
