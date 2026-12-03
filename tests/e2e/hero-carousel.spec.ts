import { expect, test, type Locator } from '@playwright/test';

function deferredSources(image: Locator) {
  return image.evaluate((node: HTMLImageElement) =>
    [
      node.dataset.slideSrc,
      ...(node.dataset.slideSrcset ?? '')
        .split(', ')
        .map((entry) => entry.split(' ')[0]),
    ]
      .filter(Boolean)
      .map((src) => new URL(src!, location.href).href),
  );
}

test('hero presents five latest articles with metadata and working controls', async ({
  page,
}) => {
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  await expect(carousel).toBeVisible();
  const slides = carousel.locator('[data-slide]');
  await expect(slides).toHaveCount(5);
  const first = slides.nth(0);
  const secondImage = slides.nth(1).locator('img');
  const playback = carousel.locator('[data-toggle]');
  await expect(playback).toHaveText('');
  await expect(playback.locator('[data-pause-icon]')).toBeVisible();
  await expect(first).toBeVisible();
  const firstImage = first.locator('img');
  await expect(firstImage).toHaveAttribute('fetchpriority', 'high');
  await expect(firstImage).toHaveAttribute('width', /^[1-9]\d*$/);
  await expect(firstImage).toHaveAttribute('height', /^[1-9]\d*$/);
  await expect(secondImage).toHaveAttribute('src', /^data:image\//);
  await expect(secondImage).toHaveAttribute('data-slide-src', /^\//);
  await expect(first.locator('time')).toBeVisible();
  await expect(first.locator('[data-home-category]').first()).toBeVisible();
  await expect(first.getByRole('heading')).toBeVisible();
  const firstHref = await first.getByRole('link').first().getAttribute('href');
  await expect(first.getByRole('link').last()).toHaveAttribute(
    'href',
    firstHref!,
  );
  await carousel.getByRole('button', { name: '次へ', exact: true }).click();
  await expect(playback.locator('[data-play-icon]')).toBeVisible();
  await expect(playback.locator('[data-pause-icon]')).not.toBeVisible();
  await expect(slides.nth(1)).toBeVisible();
  await expect(secondImage).not.toHaveAttribute('src', /^data:image\//);
  await expect
    .poll(() =>
      secondImage.evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(1);
  await expect(first).not.toBeVisible();
  await expect(
    carousel.getByRole('button', { name: '記事2を表示' }),
  ).toHaveAttribute('aria-current', 'true');
  await carousel.getByRole('button', { name: '前へ', exact: true }).click();
  await expect(first).toBeVisible();
  await carousel.getByRole('button', { name: '記事5を表示' }).click();
  await expect(slides.nth(4)).toBeVisible();
  await carousel
    .getByRole('button', { name: '次へ', exact: true })
    .press('Enter');
  await expect(first).toBeVisible();
  await first.getByRole('link').last().click();
  await expect(page).toHaveURL(
    new RegExp(firstHref!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'),
  );
});

test('keeps the current slide visible until a requested image is ready', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  const slides = carousel.locator('[data-slide]');
  const first = slides.nth(0);
  const target = slides.nth(1);
  const image = target.locator('img');
  await first
    .locator('img')
    .evaluate((node: HTMLImageElement) => node.decode());
  const beforeHeight = (await carousel.boundingBox())!.height;
  const urls = await deferredSources(image);
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(
    (url) => urls.includes(url.href),
    async (route) => {
      requested.resolve();
      await release.promise;
      await route.continue();
    },
  );
  try {
    await carousel
      .getByRole('button', { name: '次へ', exact: true })
      .press('Enter');
    await requested.promise;
    await expect(first).toBeVisible({ timeout: 1000 });
    await expect(target).not.toBeVisible({ timeout: 1000 });
    await expect(carousel.locator('[data-counter]')).toHaveText(
      '2 / 5 読み込み中',
    );
    await carousel
      .getByRole('button', { name: '前へ', exact: true })
      .press('Enter');
    await expect(first).toBeVisible();
    await expect(slides.last().locator('img')).toHaveAttribute(
      'data-slide-src',
      /^\//,
    );
    await carousel
      .getByRole('button', { name: '次へ', exact: true })
      .press('Enter');
  } finally {
    release.resolve();
  }
  await expect(target).toBeVisible();
  expect(
    await image.evaluate(
      (node: HTMLImageElement) => node.complete && node.naturalWidth > 1,
    ),
  ).toBe(true);
  expect((await carousel.boundingBox())!.height).toBe(beforeHeight);
});

test('a failed image preserves the slide height and article link', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  const slides = carousel.locator('[data-slide]');
  await slides
    .first()
    .locator('img')
    .evaluate((node: HTMLImageElement) => node.decode());
  const beforeHeight = (await carousel.boundingBox())!.height;
  const target = slides.nth(1);
  const image = target.locator('img');
  const urls = await deferredSources(image);
  const matches = (url: URL) => urls.includes(url.href);
  await page.route(matches, (route) => route.abort());
  await carousel
    .getByRole('button', { name: '次へ', exact: true })
    .press('Enter');
  await expect(target.getByRole('heading').getByRole('link')).toBeVisible();
  await expect(image).toHaveAttribute('src', /^data:image\//);
  await expect(carousel.getByRole('status')).toContainText(
    '画像を読み込めませんでした',
  );
  expect((await carousel.boundingBox())!.height).toBe(beforeHeight);
  await page.unroute(matches);
  await carousel.getByRole('button', { name: '記事2を表示' }).press('Enter');
  await expect(image).toBeVisible();
  await expect(image).not.toHaveAttribute('src', /^data:image\//);
  expect((await carousel.boundingBox())!.height).toBe(beforeHeight);
});

test('autoplay pauses on hover, focus and explicit stop', async ({ page }) => {
  await page.clock.install();
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  const slides = carousel.locator('[data-slide]');
  await page.clock.fastForward(6000);
  await expect(slides.nth(1)).toBeVisible();
  await carousel.hover();
  await page.clock.fastForward(12000);
  await expect(slides.nth(1)).toBeVisible();
  await page.locator('h1').hover();
  await page.clock.fastForward(6000);
  await expect(slides.nth(2)).toBeVisible();
  await slides.nth(2).getByRole('link').first().focus();
  await page.clock.fastForward(12000);
  await expect(slides.nth(2)).toBeVisible();
  await expect(
    carousel.getByRole('button', { name: '自動切替を再開' }),
  ).toBeVisible();
  await carousel.getByRole('button', { name: '自動切替を再開' }).click();
  await page.locator('[data-home-brand] a').first().focus();
  await page.locator('h1').hover();
  await page.clock.fastForward(6000);
  await expect(slides.nth(3)).toBeVisible();
  await carousel.getByRole('button', { name: '自動切替を停止' }).click();
  await page.locator('[data-home-brand] a').first().focus();
  await page.locator('h1').hover();
  await page.clock.fastForward(12000);
  await expect(slides.nth(3)).toBeVisible();
});

test('reduced motion stops autoplay while manual navigation remains available', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  const slides = carousel.locator('[data-slide]');
  await page.clock.fastForward(18000);
  await expect(slides.nth(0)).toBeVisible();
  await carousel.getByRole('button', { name: '次へ', exact: true }).click();
  await expect(slides.nth(1)).toBeVisible();
  await page.clock.fastForward(18000);
  await expect(slides.nth(1)).toBeVisible();
});

test('focusing the stop control keeps autoplay stopped until explicit restart', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  await carousel.locator('[data-toggle]').focus();
  await page.locator('[data-home-brand] a').first().focus();
  await page.clock.fastForward(12000);
  await expect(carousel.locator('[data-slide]').nth(0)).toBeVisible();
});

test('article metadata and controls reflow without overflow at narrow widths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const carousel = page.getByRole('region', { name: '最新記事' });
  for (let index = 0; index < 5; index++) {
    await carousel
      .getByRole('button', { name: `記事${index + 1}を表示` })
      .click();
    const slide = carousel.locator('[data-slide]').nth(index);
    await expect(slide.getByRole('heading')).toBeVisible();
    await expect(slide.locator('time')).toBeVisible();
    for (const category of await slide.locator('[data-home-category]').all())
      await expect(category).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  }
});
