import { expect, test } from '@playwright/test';
import projection from '../../src/data/legacy-safety-projection-rc8x.json' with { type: 'json' };

test('legacy firmware URL retains identity and a safe readable projection with no poster requests', async ({
  page,
  baseURL,
}, testInfo) => {
  const origin = new URL(baseURL!).origin;
  const posterRequests: string[] = [];
  const errors: string[] = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes('RC8Xupdate')) posterRequests.push(url.pathname);
    return url.origin === origin
      ? route.continue()
      : route.fulfill({ status: 204 });
  });
  page.on('pageerror', (e) => errors.push(e.message));
  expect(
    (
      await page.goto(new URL('.' + projection.page.route + '/', baseURL!).href)
    )?.status(),
  ).toBe(200);
  await expect(page.locator('h1')).toHaveText(projection.page.title);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    projection.page.canonical,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  const body = page.locator('[data-legacy-body]');
  await expect(body.locator('[data-legacy-safety-hold]')).toHaveCount(1);
  await expect(body).toContainText(
    '旧手順図は、更新によりカスタマイズ音声等がリセットされる場合があると注意しています。',
  );
  await expect(body).toContainText('接続・通電・更新を実行しないでください。');
  await expect(body.locator('img')).toHaveCount(0);
  await expect(body).not.toContainText(/Step\s*1|PS3|DL1|手順は以下/);
  const link = body.getByRole('link', {
    name: 'RC8X日本語取扱説明書の掲載範囲と注意事項',
  });
  await expect(link).toHaveAttribute(
    'href',
    new URL('manuals/rc8x/chapter-02/#section-2.8.2', baseURL!).pathname +
      '#section-2.8.2',
  );
  expect(
    (
      await page.request.get(
        new URL((await link.getAttribute('href'))!, baseURL!).href,
      )
    ).status(),
  ).toBe(200);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: testInfo.outputPath('legacy-guide-hold.png'),
    fullPage: true,
  });
  expect(posterRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('captured poster and all proven srcset URLs are unavailable', async ({
  request,
  baseURL,
}) => {
  for (const path of projection.blocked_paths)
    expect(
      (await request.get(new URL('.' + path, baseURL!).href)).status(),
      path,
    ).toBe(404);
  for (const path of projection.ambiguous_observed_paths)
    expect(
      (await request.get(new URL('.' + path.route, baseURL!).href)).status(),
      path.route,
    ).toBe(404);
});
