import { expect, test } from '@playwright/test';

const root = './manuals/fidelity-preview';
const at10 = `${root}/at10-ii`;

test.skip(
  process.env.MANUAL_FIDELITY_PREVIEW !== '1',
  'Requires the locally generated, unpublished W4 packages',
);

test('AT10 II withholds the conflicting wet-weather operation instruction', async ({
  page,
}) => {
  await page.goto(`${at10}/#at10ii-p2-body-wet-weather`);
  await expect(page.locator('main')).toContainText(
    '雨天時の操作や覆い方の案内は保留します',
  );
  await expect(page.locator('main')).not.toContainText(
    '必ずビニール袋または防水布で送信機を覆ってください',
  );
});

test('AT10 II tutorial references retain the source query parameters', async ({
  page,
}) => {
  await page.goto(`${at10}/part-6/`);
  const urls = [
    'https://www.youtube.com/watch?v=rhdB6KgVsMw',
    'https://www.youtube.com/watch?v=uWSxWrYUwAg',
    'https://www.youtube.com/watch?v=SU-AclRNwWY&t=47s',
    'https://www.youtube.com/watch?v=nxU8RnwjTs4&t=372s',
    'https://www.youtube.com/watch?v=3jtOA4m1csA&t=26s',
    'https://www.youtube.com/watch?v=iPna6LhoBZ8&t=19s',
    'https://www.youtube.com/watch?v=S7DdYLgSZ7E&t=12s',
  ];
  for (const url of urls) {
    const link = page.locator('main a').filter({ hasText: url });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', url);
    await expect(link).toHaveText(url);
  }
  await expect(page.locator('main iframe')).toHaveCount(0);
});

test('AT10 II setting screens remain visible outside operation-symbol disclosures', async ({
  page,
}) => {
  await page.goto(`${at10}/part-6/`);
  for (const id of ['at10ii-p87-f1', 'at10ii-p88-f1']) {
    const figure = page.locator(`[data-source-figure="${id}"]`);
    await expect(figure).toHaveAttribute('data-figure-role', 'screen');
    expect(
      await figure.evaluate((element) => element.closest('details')),
    ).toBeNull();
    await expect(figure.locator('img')).toBeVisible();
  }
});

test('HR3 source cells stay distinct in readable scrollable columns', async ({
  page,
}, info) => {
  await page.goto(`${at10}/part-5/#at10ii-p74-body`);
  const table = page.locator('table:has(#at10ii-p74-body)');
  await expect(table).toHaveCount(1);
  const rows = table.locator('tbody tr');
  await expect(table.locator('tr')).toHaveCount(8);
  await expect(rows).toHaveCount(7);
  await expect(rows.nth(0).locator('td').nth(1)).toHaveText('原典空欄');
  await expect(rows.nth(1).locator('td').nth(1)).toContainText('右に傾く');
  await expect(rows.nth(2).locator('td').nth(1)).toHaveText('原典空欄');
  const metrics = await table.evaluate((element) => {
    const cells = [...element.querySelectorAll('th')];
    return {
      client: element.clientWidth,
      scroll: element.scrollWidth,
      widths: cells.map((cell) => cell.getBoundingClientRect().width),
    };
  });
  expect(Math.min(...metrics.widths)).toBeGreaterThanOrEqual(140);
  if (info.project.name === 'mobile')
    expect(metrics.scroll).toBeGreaterThan(metrics.client);
  else expect(metrics.scroll).toBeLessThanOrEqual(metrics.client + 1);
  await table.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  const edge = await table.boundingBox();
  const last = await rows.nth(0).locator('td').last().boundingBox();
  expect(last!.x + last!.width).toBeLessThanOrEqual(edge!.x + edge!.width + 2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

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

test('AT10 II keeps the Program MIX legacy anchor beside its section', async ({
  page,
}) => {
  await page.goto(`${at10}/#331-program-mix`);
  await expect(page).toHaveURL(/\/part-3\/#331-program-mix$/);
  const alias = page.locator('main [id="331-program-mix"]');
  await expect(alias).toHaveCount(1);
  await expect(alias.locator('xpath=following-sibling::*[1]')).toHaveText(
    /3\.3\.1 プログラムミキシング/,
  );
  await expect(page.locator('main')).not.toContainText('<span id=');
});

test('PIXHAWK keeps source diagnostic conditions while holding setting changes', async ({
  page,
}) => {
  await page.goto(`${root}/pixhawk/#pixhawk-p47-body`);
  const main = page.locator('main');
  await expect(main).toContainText('RC3_MINとRC3_MAX');
  await expect(main).toContainText('1100と1900');
  await expect(main).toContainText('4.3 V未満または5.8 V超');
  await expect(main).toContainText('角速度の差が20°/s超');
  await expect(main).toContainText('点検を無効にする操作は案内しません');
  await expect(main).not.toContainText('Arming CheckをDisabled');
});

test('local manual review candidates stay out of the search index', async ({
  page,
}) => {
  await page.goto(`${root}/pixhawk/`);
  await expect(page.locator('[data-pagefind-body]')).toHaveCount(0);
  const urls = await page.evaluate(async () => {
    const searchModule = '/pagefind/pagefind.js';
    const pagefind = await import(searchModule);
    const results = await pagefind.search('PIXHAWK');
    return Promise.all(
      results.results.map(
        async (result: { data: () => Promise<{ url: string }> }) =>
          (await result.data()).url,
      ),
    );
  });
  expect(urls.length).toBeGreaterThan(0);
  expect(
    urls.every((url: string) => !url.includes('/manuals/fidelity-preview/')),
  ).toBe(true);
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
  await expect(
    page.locator('main .starlight-aside').filter({ hasText: '原典について' }),
  ).toHaveCount(4);
});

test('R8FG section remains in view as lazy figures arrive', async ({
  page,
}, info) => {
  let allowImages!: () => void;
  const loadingPaused = new Promise<void>((resolve) => {
    allowImages = resolve;
  });
  await page.route(
    '**/assets/manual-fidelity-preview/r8fg/**',
    async (route) => {
      await loadingPaused;
      await route.continue();
    },
  );
  try {
    await page.goto(`${root}/r8fg/`, { waitUntil: 'domcontentloaded' });
    if (info.project.name === 'mobile') {
      await page.locator('mobile-starlight-toc summary').click();
    }
    await page
      .getByRole('link', { name: '8.3 ジャイロリバース', exact: true })
      .click();
    const heading = page.getByRole('heading', {
      name: '8.3 ジャイロリバース',
      exact: true,
    });
    await expect(heading).toBeInViewport();
    allowImages();
    await page.evaluate(async () => {
      await Promise.all(
        Array.from(
          document.querySelectorAll<HTMLImageElement>('main figure img'),
        ).map((image) => {
          image.loading = 'eager';
          return image.decode();
        }),
      );
    });
    await expect(heading).toBeInViewport();
  } finally {
    allowImages();
  }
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
  await expect(
    page.getByRole('heading', { name: '安全上の注意', level: 2 }),
  ).toBeVisible();
  await expect(
    page.locator('main .starlight-aside').filter({ hasText: '原典確認待ち' }),
  ).toHaveCount(3);
  await expect(page.locator('main figure[data-figure-role]')).toHaveCount(28);
  await expect(
    page.getByRole('link', { name: 'チュートリアル動画' }),
  ).toHaveAttribute('href', 'https://www.radiolink.com/bymedb_video');
  await page.goto(`${root}/pixhawk/`);
  await expect(page.locator('main')).toContainText(
    '2ポジションスイッチでは、0（無効）と2',
  );
  await expect(
    page.locator('main h2', { hasText: 'FCC声明（続き）' }),
  ).toHaveCount(0);
});
