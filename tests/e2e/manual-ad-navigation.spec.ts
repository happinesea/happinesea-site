import { expect, test } from '@playwright/test';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';

const origin = 'https://happinesea.com';
const dist = path.resolve('dist');
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

// These four desktop/mobile cases failed on the live site after PR99 when
// Auto Ads opened #google_vignette. Use actual generated documents and assets
// at the exact production origin, so the origin guard cannot mask a loader.
// External Google scripts are inert here: real ad delivery remains a live check.
test.describe('manual navigation without document Auto Ads', () => {
  test.skip(
    process.env.PUBLICATION_MODE !== 'production' ||
      process.env.ANALYTICS_ENABLED !== 'true' ||
      process.env.ADSENSE_ENABLED !== 'true',
    'Requires the production artifact with both Google flags enabled',
  );

  let adRequests: string[];

  test.beforeEach(async ({ page }) => {
    adRequests = [];
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) {
        if (/googlesyndication\.com|doubleclick\.net/.test(url.hostname)) {
          adRequests.push(url.href);
        }
        await route.fulfill({
          contentType: 'application/javascript',
          body: '/* External scripts are not executed in this regression. */',
        });
        return;
      }
      let name = decodeURIComponent(url.pathname);
      if (name.endsWith('/')) name += 'index.html';
      const file = path.resolve(dist, '.' + name);
      expect(file.startsWith(dist + path.sep)).toBe(true);
      expect(existsSync(file) && statSync(file).isFile(), name).toBe(true);
      await route.fulfill({
        path: file,
        contentType: types[path.extname(file)] ?? 'application/octet-stream',
      });
    });
  });

  test.afterEach(async ({ page }) => {
    await expect(page.locator('#publication-analytics-loader')).toHaveCount(1);
    await expect(page.locator('#publication-adsense-loader')).toHaveCount(0);
    expect(adRequests).toEqual([]);
    expect(new URL(page.url()).hash).not.toBe('#google_vignette');
  });

  test('left sidebar reaches the RC4GS chapter from AT10 II', async ({
    page,
  }, testInfo) => {
    await page.goto(origin + '/manuals/at10-ii/');
    if (testInfo.project.name === 'mobile') {
      await page.locator('.sl-menu-button').click();
    }
    const sidebar = page.locator('#starlight__sidebar');
    const group = sidebar.locator('summary').filter({ hasText: /^RC4GS V2$/ });
    await group.focus();
    await group.press('Enter');
    await sidebar.getByRole('link', { name: '第1章 送信機と受信機' }).click();
    await expect(page).toHaveURL(origin + '/manuals/rc4gs-v2/chapter-01/');
    await expect(page.locator('h1')).toBeVisible();
  });

  test('RC8X Full and Quick links complete a round trip', async ({ page }) => {
    await page.goto(origin + '/manuals/rc8x/');
    await page.getByRole('link', { name: 'RC8X クイックリファレンス' }).click();
    await expect(page).toHaveURL(origin + '/manuals/rc8x-quick-reference/');
    await expect(
      page.locator('#starlight__sidebar a[aria-current="page"]'),
    ).toHaveAttribute('href', /\/manuals\/rc8x-quick-reference\/$/);
    await expect(page.locator('#publication-analytics-loader')).toHaveCount(1);
    await expect(page.locator('#publication-adsense-loader')).toHaveCount(0);
    await page.getByRole('link', { name: 'RC8X 日本語マニュアル' }).click();
    await expect(page).toHaveURL(origin + '/manuals/rc8x/');
  });
});
