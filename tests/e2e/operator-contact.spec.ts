import { expect, test } from '@playwright/test';

test('operator, contact and privacy links resolve from the footer', async ({
  page,
}) => {
  await page.goto('./');
  const footer = page.locator('footer').last();
  const officialLine = 'https://line.me/R/ti/p/@322jbbxg';
  await expect(
    footer.getByRole('link', { name: 'LINE公式アカウント' }),
  ).toHaveAttribute('href', officialLine);
  await footer.getByRole('link', { name: '運営者情報' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '運営者情報',
  );
  await expect(page.locator('main')).toContainText('個人事業主');
  await page.getByRole('link', { name: 'お問い合わせ窓口を見る' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'お問い合わせ',
  );
  await expect(
    page.getByRole('link', { name: 'info@happinesea.com' }),
  ).toHaveAttribute('href', 'mailto:info@happinesea.com');
  const qr = page.getByRole('img', { name: /友だち追加用QRコード/ });
  await qr.scrollIntoViewIfNeeded();
  await expect(qr.locator('..')).toHaveAttribute('href', officialLine);
  await expect
    .poll(() => qr.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(240);
  await expect(page.getByRole('link', { name: 'LINEを開く' })).toHaveAttribute(
    'href',
    officialLine,
  );
  await page.getByRole('link', { name: 'お問い合わせ情報の取り扱い' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'プライバシーポリシー',
  );
});
