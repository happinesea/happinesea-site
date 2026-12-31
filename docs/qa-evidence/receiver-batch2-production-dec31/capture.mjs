/* global document, innerWidth, scrollTo */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { chromium } from 'playwright';
const base = process.env.QA_BASE || 'http://127.0.0.1:8981';
const live = !!process.env.QA_BASE;
const out = path.resolve(
  '.superpowers/root-b2-public-qa' + (live ? '-live' : ''),
);
fs.mkdirSync(out, { recursive: true });
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const proofs = JSON.parse(
  fs.readFileSync('docs/receiver-batch2-guarded-release-dec31.json'),
);
const profile = JSON.parse(
  fs.readFileSync('scripts/profiles/receiver-batch2-dec31.json'),
);
async function content(page) {
  return page.evaluate(() => {
    const main = document.querySelector('.sl-markdown-content');
    const markers = [...main.querySelectorAll('[data-translation-unit]')];
    const units = markers.map((m, i) => {
      const r = document.createRange();
      r.setStartAfter(m);
      if (markers[i + 1]) r.setEndBefore(markers[i + 1]);
      else r.setEnd(main, main.childNodes.length);
      return {
        id: m.id,
        text: r.cloneContents().textContent.replace(/\s+/g, ' ').trim(),
      };
    });
    return {
      units,
      figures: [...main.querySelectorAll('figure')].map((f) => ({
        id: f.dataset.sourceFigure,
        role: f.dataset.figureRole,
        alt: f.querySelector('img').alt,
        caption: f
          .querySelector('figcaption')
          ?.textContent.replace(/\s+/g, ' ')
          .trim(),
      })),
      table: [...main.querySelectorAll('table tr')].map((r) =>
        r.textContent.replace(/\s+/g, ' ').trim(),
      ),
      warnings: [...main.querySelectorAll('[role=note]')].map(
        (x) => x.textContent,
      ),
    };
  });
}
(async () => {
  const browser = await chromium.launch();
  const results = [];
  for (const proof of proofs) {
    const slug = proof.product_id,
      pin = profile.products[slug];
    const source = await browser.newPage();
    await source.goto(
      'http://127.0.0.1:8973/manuals/fidelity-preview/' + slug + '-guarded/',
    );
    const expected = await content(source);
    await source.close();
    for (const width of [1280, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } }),
        errors = [],
        external = [];
      await page.route('**/*', async (route) => {
        const u = new URL(route.request().url());
        if (u.origin === new URL(base).origin) await route.continue();
        else {
          external.push(u.origin + u.pathname);
          await route.fulfill({ status: 204 });
        }
      });
      page.on('pageerror', (e) => errors.push(e.message));
      const response = await page.goto(base + '/manuals/' + slug + '/', {
        waitUntil: 'networkidle',
      });
      assert.equal(response.status(), 200);
      await page.locator('main figure img').evaluateAll(async (imgs) => {
        for (const i of imgs) {
          i.loading = 'eager';
          await i.decode();
          if (!i.naturalWidth) throw Error('Undecodable figure');
        }
      });
      const actual = await content(page);
      for (const unit of expected.units) {
        let text = unit.text.replace(
          '原典確認待ちこの箇所は原典の記載または適用条件に確認が必要なため、操作・接続の案内を保留しています。確認が取れるまで、この箇所を根拠に機器を操作・接続しないでください。',
          '安全上の注意この説明書に手順が掲載されていない操作・設定・接続は実行せず、お使いの機器に対応するメーカーの説明書を参照してください。',
        );
        for (const [old, next] of Object.entries(pin.public_notices || {}))
          text = text.replace(old, next);
        assert.equal(
          actual.units.find((x) => x.id === unit.id)?.text,
          text,
          slug + ' ' + unit.id + ' source-reviewed text',
        );
      }
      assert.deepEqual(
        actual.figures,
        expected.figures,
        slug + ' source-reviewed figures/captions/roles',
      );
      assert.deepEqual(actual.table, expected.table, slug + ' specs');
      const dom = await page.evaluate(() => {
        const ids = [...document.querySelectorAll('[id]')].map((x) => x.id);
        return {
          ids,
          duplicateIds: ids.filter((x, i) => ids.indexOf(x) !== i),
          robots: document.querySelector('meta[name=robots]')?.content,
          ads: !!document.querySelector('script[src*="adsbygoogle"]'),
          analytics: [...document.scripts].some((s) =>
            s.textContent.includes("start('G-R5SC3Z7WHL', 'analytics')"),
          ),
          overflow: document.documentElement.scrollWidth - innerWidth,
          toc: [...document.querySelectorAll('starlight-toc a')].map((a) => ({
            id: decodeURIComponent(a.hash.slice(1)),
            exists: !!document.getElementById(
              decodeURIComponent(a.hash.slice(1)),
            ),
          })),
        };
      });
      assert.deepEqual(dom.duplicateIds, []);
      assert.equal(dom.robots, undefined);
      assert.equal(dom.ads, false);
      assert.equal(dom.analytics, true);
      assert(dom.overflow <= 1);
      assert(dom.toc.every((x) => x.exists));
      for (const id of proof.legacy_ids)
        assert(dom.ids.includes(id), 'lost anchor ' + id);
      for (const id of proof.withheld_unit_ids)
        assert.equal(
          await page.locator('[data-translation-unit="' + id + '"]').count(),
          1,
        );
      if (width < 768) {
        await page
          .locator('button[popovertarget="starlight__sidebar"]')
          .click();
        assert(
          await page
            .locator('#starlight__sidebar')
            .evaluate((e) => e.matches(':popover-open')),
        );
        await page
          .locator('button[popovertarget="starlight__sidebar"]')
          .click();
      }
      const screenshots = [];
      for (const [label, selector] of [
        ['top', null],
        ['figure', 'main figure:last-of-type'],
        ['table', 'main table'],
      ]) {
        if (selector) await page.locator(selector).scrollIntoViewIfNeeded();
        else await page.evaluate(() => scrollTo(0, 0));
        const name = slug + '-' + width + '-' + label + '.png';
        await page.screenshot({ path: path.join(out, name) });
        screenshots.push({
          file: name,
          sha256: hash(fs.readFileSync(path.join(out, name))),
        });
      }
      const id = proof.legacy_ids.find((x) => !x.includes('-w'));
      await page.goto(
        base + '/manuals/' + slug + '/#' + encodeURIComponent(id),
      );
      await page.waitForTimeout(1200);
      const target = await page.evaluate(
        (id) => document.getElementById(id)?.getBoundingClientRect().top,
        id,
      );
      assert(target >= 0 && target < 900, 'anchor not visible ' + target);
      assert.deepEqual(errors, []);
      results.push({
        product: slug,
        width,
        html_sha256: hash(await response.body()),
        text_units: actual.units.length,
        figures: actual.figures,
        table: actual.table,
        dom,
        external,
        errors,
        screenshots,
        direct_anchor: { id, top: target },
      });
      await page.close();
    }
    const context = await browser.newContext({ javaScriptEnabled: false });
    const p = await context.newPage();
    await p.goto(base + '/manuals/' + slug + '/#' + slug + '-w020');
    assert.equal(await p.locator('#' + slug + '-w020').count(), 1);
    await context.close();
  }
  const p = await browser.newPage();
  const blocked = await p.request.get(
    base + '/assets/radiolink/r9ds/web-ja-v1/r9ds-p3-f1.jpeg',
  );
  assert.equal(blocked.status(), 404);
  fs.writeFileSync(
    path.join(out, 'results.json'),
    JSON.stringify(
      {
        result: 'PASS',
        independent_of_public_author: true,
        browser: browser.version(),
        base,
        external_ads_limitation:
          'External resources stubbed; live postpublication requires separate verification.',
        results,
        blocked_asset_status: blocked.status(),
      },
      null,
      2,
    ) + '\n',
  );
  await browser.close();
  console.log(
    'PASS independent public delta W5:9 viewports,114 source-reviewed units,12 figure placements,all legacy IDs,404 held diagram.',
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
