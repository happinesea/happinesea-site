import { expect, test } from '@playwright/test';

const full = './manuals/fidelity-preview/rc8x-full';
const quick = './manuals/fidelity-preview/rc8x-quick-reference';

test.skip(
  process.env.MANUAL_FIDELITY_PREVIEW !== '1' ||
    process.env.RC8X_FULL_REVIEW !== '1',
  'Requires both local RC8X review editions',
);

test('SD folder entries retain all source mappings in two readable columns', async ({
  page,
}) => {
  await page.goto(`${full}/chapter-02/#section-2.8.1`);
  const table = page
    .locator('table')
    .filter({ hasText: 'フォルダー名（原典表記）' });
  await expect(table).toHaveCount(1);
  await expect(table.locator('thead th')).toHaveCount(2);
  await expect(table.locator('tbody tr')).toHaveCount(18);
  for (const name of [
    'Debug Info',
    'Firmware',
    'FONT',
    'SIF',
    'Icon',
    'Signal',
    'setting',
    'receiver',
    'file',
    'ESC',
    'Desktop',
    'Cache file',
    'Battery',
    '4WS',
    'Screenshot',
    'Sounds',
    'SYSTEM',
    'USER',
  ]) {
    await expect(table.getByRole('cell', { name, exact: true })).toHaveCount(1);
  }
  await expect(table.locator('strong')).toContainText(
    'SIFフォルダーを削除するとRC8Xの電源が入らなくなる',
  );
  const width = await table.evaluate((element) => ({
    client: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(width.scroll).toBeLessThanOrEqual(width.client + 1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

test('legacy fixed links show their local hold on first navigation', async ({
  page,
}) => {
  for (const section of ['1.2.6', '1.2.7', '1.3.7']) {
    await page.goto(`${full}/chapter-01/#section-${section}`);
    const target = page.locator(`[id="section-${section}"]`);
    const notice = target.locator('xpath=following-sibling::aside').first();
    await expect(notice).toContainText(/確認待ち/);
    await expect
      .poll(async () => {
        const box = await notice.boundingBox();
        return Boolean(
          box &&
          box.y >= 0 &&
          box.y + box.height <= page.viewportSize()!.height,
        );
      })
      .toBe(true);
  }
});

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
  await expect(page.locator('main')).toContainText(
    '条件確認までUSB接続と通電の手順は案内しません',
  );
  await expect(page.locator('main')).toContainText(
    '実際の通知はAlarm typeの設定と対象FWを確認',
  );
  await expect(
    page.locator('main table figure[data-source-figure^="RC8X-P015-I"]'),
  ).toHaveCount(13);
  for (const id of ['I14', 'I15', 'I18']) {
    await expect(
      page.locator('main figure[data-source-figure="RC8X-P015-' + id + '"]'),
    ).toHaveCount(1);
  }
  await expect(
    page.locator('main figure[data-source-figure="RC8X-P015-I05"] img'),
  ).toHaveAttribute('alt', '基本（Basic menu）');
  for (const image of await page
    .locator('main table figure[data-source-figure^="RC8X-P015-I"] img')
    .all()) {
    const bounds = await image.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeLessThanOrEqual(40);
    expect(bounds!.height).toBeLessThanOrEqual(40);
  }
  await expect(page.locator('main')).toContainText(
    'プロトコル選択、Receiver Listの操作およびバインド手順は案内しません',
  );
  await expect(page.locator('main')).toContainText(
    '一般的な保護の説明を配線の安全保証には使用できません',
  );
  await expect(page.locator('main')).not.toContainText('::: note');
  await expect(page.locator('main')).not.toContainText('::: caution');
  await expect(page.locator('main')).toContainText(
    'ジャイロ切替、リバース、配線変更、感度設定の操作は案内しません',
  );
  await expect(page.locator('main iframe')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: /原典参考動画：RC8X 1.3.7/ }),
  ).toHaveCount(1);

  await page.goto(`${full}/chapter-02/#section-2.11.2`);
  await expect(page.locator('main iframe')).toHaveCount(0);
  await expect(page.locator('main')).toContainText(
    '原典がヘッドトラッキング機能付きFPVゴーグルのDSC接続に挙げるモード',
  );
  const chapterText = await page.locator('main').innerText();
  expect(
    chapterText.indexOf('以下は原典の接続モードと表示例の説明です'),
  ).toBeLessThan(chapterText.indexOf('PPM_IN は'));
  await expect(page.locator('main')).not.toContainText('::: note');
  await expect(page.locator('main')).not.toContainText('::: caution');
  await expect(page.locator('main #section-2\\.11\\.2')).toHaveCount(1);
  await expect(page.locator('main')).toContainText(
    '給電・起動状態と接続順は確認待ちです',
  );
  const modes = page
    .locator('main h4')
    .filter({ hasText: /「(?:Update the latest|Upgrade the specified)」Mode/ });
  await expect(modes).toHaveCount(2);
  const modeIds = await modes.evaluateAll((headings) =>
    headings.map((h) => h.id),
  );
  for (const id of modeIds) {
    await page.goto(`${full}/chapter-02/#${id}`);
    const mode = page.locator(`[id="${id}"]`);
    const warning = mode
      .locator('..')
      .locator('xpath=following-sibling::p')
      .filter({ hasText: 'このモードの更新操作は保留です' })
      .first();
    const steps = mode
      .locator('..')
      .locator('xpath=following-sibling::ol')
      .first();
    await expect(warning).toBeVisible();
    await expect(steps).toContainText('給電・起動状態と接続順は確認待ちです');
    expect(
      await warning.evaluate((notice) => notice.nextElementSibling?.tagName),
    ).toBe('OL');
  }
  await expect(page.locator('main')).toContainText('firmware reads fail!');
  await page.goto(`${full}/back-matter/`);
  await expect(page.locator('.pagination-links a')).toHaveCount(1);
  await expect(page.locator('.pagination-links a')).toHaveAttribute(
    'href',
    /rc8x-full\/chapter-02\/$/,
  );
});
