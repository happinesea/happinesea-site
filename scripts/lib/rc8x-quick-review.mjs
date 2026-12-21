import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { manualAnchorTargets } from './manual-navigation.mjs';
import { renderSemanticSection } from './manual-semantic-structure.mjs';

export const quickSlug = 'rc8x-quick-reference';
const manualId = 'repo-rc8x-quick-reference-ja-quick_reference';
const previewPath = `/manuals/fidelity-preview/${quickSlug}`;
const assetPath = `/assets/manual-fidelity-preview/${quickSlug}`;
const sourcePath =
  'references/radiolink-existing-ja/pdf/RC8Xクイックリファレンス_20231201.pdf';
const sourceSha =
  'dc4aae4897c8308d66732218a9b00c607067c342446ff8f147fcec06e5dd2fdd';
const draftPath = 'manuals/rc8x/ja/quick-reference-reaudit-r1.md';
const draftSha =
  '620a70b2a068cc01c0613d217fe02cead051426c89f0e1c44a8ffb4f20663971';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const pageRaster = (page) =>
  `/assets/radiolink/rc8x/manuals/${quickSlug}/page-${String(page).padStart(2, '0')}.webp`;

// Bind the edition and affected semantic source ranges to the reviewed page copy.
const sourcePageHashes = {
  2: '92ed496e572b02760c4b9ca685d3d7e36ae34870cbcf66298c6092adaba2af5f',
  3: 'cad4a1f80180c01e5dea5f7d061a40492fb726de5299d7d3f720f91247cf4568',
  11: '32b8ecee677839254b6172299bfb545fe17063aa945128f60b7936846ab434f6',
  12: 'e2607343e12016a43ab5a646965a88a7724760311a6d4552cb75627c20189321',
  13: 'c229a9dda87779a3da872caff95ec434ff11d3c77849f056e4ea08e4b01bbb22',
  14: '33161d6119de9320a82d39ea274d9e0773f22f78bc03a57d185c902b9bd70050',
};
const originalCrops = [
  {
    page: 2,
    file: 'included-accessories.webp',
    sha: '3a28f07276b156aa30ca660eeeec094103497d3851ebead2aff26545ed1f9af9',
    area: { left: 0, top: 550, width: 715, height: 454 },
    label: '原資料の付属品一覧',
  },
  {
    page: 14,
    file: 'alarm-and-support.webp',
    sha: 'cdedd7e8f564b213b98a1b92957cfe2269ab37d1b9d645792697b52b3e493815',
    area: { left: 0, top: 175, width: 715, height: 720 },
    label: '原資料の外部電源アラーム画面とサポート案内',
  },
];

function replaceOnce(text, pattern, replacement) {
  const matches = text.match(new RegExp(pattern.source, 'g'));
  assert.equal(matches?.length, 1, `Unexpected Quick boundary: ${pattern}`);
  return text.replace(pattern, replacement);
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function notice(body) {
  return `<aside aria-label="原典確認待ち"><strong>原典確認待ち</strong><p>${body}</p></aside>`;
}

function paragraph(text) {
  return text.startsWith('**原典確認待ち。** ')
    ? notice(escapeHtml(text.slice('**原典確認待ち。** '.length)))
    : `<p>${escapeHtml(text)}</p>`;
}

const sectionAliases = (html) =>
  (html.match(/<span id="[^"]+"><\/span>/g) ?? []).join('');

function replacePageRaster(html, page, replacement = '') {
  return replaceOnce(
    html,
    new RegExp(
      `<figure[^>]*><img src="${pageRaster(page).replaceAll('.', '\\.')}"[^>]*><figcaption>[^<]*</figcaption></figure>`,
    ),
    replacement,
  );
}

export function projectQuickSections(manual, draft) {
  assert.equal(sha(draft), draftSha, 'Quick draft hash changed');
  assert.equal(manual.id, manualId);
  assert.equal(manual.page_count, 14);
  for (const [page, digest] of Object.entries(sourcePageHashes)) {
    const section = manual.sections.find(
      ({ source_locator }) => source_locator.page === Number(page),
    );
    assert.equal(section.sha256, digest);
    assert.equal(sha(section.content_html), digest);
  }

  const [, safety, typeC, connectors, receiverModes] = draft
    .replaceAll('\r\n', '\n')
    .split(/^## [^\n]+\n+/m)
    .map((section) => section.trim());
  const [, usbNotice, outputPort] = typeC.split('\n\n');
  const [polarityNote, , telemetryNote] = connectors.split('\n\n');
  const [, modeNotice, signalNote] = receiverModes.split('\n\n');
  const get = (id) => renderSemanticSection(manual, id);
  const changed = new Map();
  const replaceSection = (id, content) =>
    changed.set(id, sectionAliases(get(id)) + content);

  const [safetyItems, safetyOutro] = safety.split('\n\n');
  const safetyList = safetyItems.split('\n').map((line) => {
    assert.ok(line.startsWith('- '));
    return `<li>${escapeHtml(line.slice(2)).replace('以下の注記', `<a href="${previewPath}/chapter-03/#section-003-スペック情報">仕様表の注記</a>`)}</li>`;
  });
  replaceSection(
    'section-002-ご注意',
    `<ul>${safetyList.join('')}</ul>${paragraph(safetyOutro)}`,
  );
  for (const [index, id] of [
    'section-002-付属品リスト',
    'section-014-topic-1',
  ].entries()) {
    const { page, file, area, label } = originalCrops[index];
    changed.set(
      id,
      replacePageRaster(
        get(id),
        page,
        `<figure data-manual-figure><img src="${assetPath}/${file}" width="${area.width}" height="${area.height}" alt="${label}" loading="lazy"/><figcaption>${label}</figcaption></figure>`,
      ),
    );
  }

  let specs = replacePageRaster(get('section-003-スペック情報'), 3);
  specs = replaceOnce(
    specs,
    /<td>7～17V DC \(単4 電池×8 個\/2S-4S LiPo 電池\/6S Ni-MH 電池\)<\/td>/,
    '<td>7.0〜17 V DC（単4電池8本または2S〜4SのLiPoバッテリー）。6S Ni-MHの適用条件は確認中です。</td>',
  );
  specs = replaceOnce(
    specs,
    /(<th scope="row">Type-C ポート<\/th>)<td>[^<]*(?:<br\/>[^<]*)*<\/td>/,
    (_, heading) =>
      `${heading}<td>出力電圧：5 V<br/>最大出力電流：500 mA<br/>入力電圧：4.6〜5.0 V<br/>最大入力電流：1 A${paragraph(usbNotice)}</td>`,
  );
  specs = replaceOnce(
    specs,
    /(<th scope="row">出力ポート<\/th>)<td>[^<]+<br\/>[^<]+<\/td>/,
    (_, heading) => `${heading}<td>${paragraph(outputPort)}</td>`,
  );
  changed.set('section-003-スペック情報', specs);

  replaceSection('section-011-topic-1', paragraph(polarityNote));
  replaceSection(
    'section-011-topic-2',
    notice('R8FGとR4FGMの接続図は、該当する版と端子配列を確認中です。'),
  );
  const telemetry = replacePageRaster(get('section-011-topic-3'), 11);
  assert.ok(
    telemetry.includes('<p>外部バッテリーのテレメトリー'),
    'Quick telemetry connection boundary changed',
  );
  replaceSection(
    'section-011-topic-3',
    paragraph(
      'R8FGは受信機の電圧に加え、車体に電力を供給する外部バッテリーの電圧をテレメトリーで確認できます。原典の表記は最大8S、33.6 Vです。必要に応じて低電圧警告を設定できます。',
    ) +
      notice(
        '外部バッテリーと受信機の接続は、使用する版の端子配列を確認するまで保留します。',
      ) +
      paragraph(telemetryNote),
  );

  const modeTable = replaceOnce(
    get('section-012-topic-1'),
    /<tr><td>3～7<\/td>(<td>PWM<\/td>){4}<td>拡張用<\/td><\/tr>/,
    '<tr><td>3〜6</td><td>PWM</td><td>PWM</td><td>PWM</td><td>PWM</td><td>拡張用</td></tr><tr><td>7</td><td>PWM</td><td>確認中</td><td>PWM</td><td>確認中</td><td>拡張用</td></tr>',
  );
  changed.set('section-012-topic-1', modeTable + paragraph(signalNote));
  replaceSection('section-012-topic-2', paragraph(modeNotice));
  const led = replacePageRaster(get('section-012-topic-3'), 12);
  const ledWithoutColors = replaceOnce(
    led,
    /<th scope="row">指示灯颜色<\/th><td>緑<\/td><td>赤<\/td><td>青<\/td><td>赤\+青<\/td>/,
    '<th scope="row">LEDの色</th><td>緑</td>' + '<td>確認中</td>'.repeat(3),
  );
  changed.set(
    'section-012-topic-3',
    ledWithoutColors.replace('工作模式', '動作モード') +
      notice(
        '原典ではノーマル時の緑表示が一致します。その他のモードに対応するLEDの色は、対象の受信機で確認中です。',
      ),
  );
  replaceSection(
    'section-013-topic-2',
    '<p><strong>注意：</strong>ジャイロが有効な場合、受信機を動かすとサーボが動くことがあります。</p>' +
      notice('受信機の版に対応するジャイロの設定と接続案内を確認中です。'),
  );
  replaceSection(
    'section-013-topic-3',
    notice('受信機の版に対応するジャイロの方向設定を確認中です。'),
  );
  replaceSection(
    'section-013-topic-4',
    notice('受信機の版に対応するジャイロのゲイン調整手順を確認中です。'),
  );
  return changed;
}

export async function buildRc8xQuickReview(upstream, manual) {
  const pdf = await readFile(join(upstream, sourcePath));
  assert.equal(sha(pdf), sourceSha, 'Quick original hash changed');
  const draft = await readFile(join(upstream, draftPath), 'utf8');
  const changed = projectQuickSections(manual, draft);
  const files = new Map();
  const assets = [];
  for (const { page, file, sha: imageSha, area } of originalCrops) {
    const original = await readFile(join('public', pageRaster(page)));
    assert.equal(
      sha(original),
      imageSha,
      `Quick original image changed: ${page}`,
    );
    const crop = await sharp(original)
      .extract(area)
      .webp({ lossless: true })
      .toBuffer();
    files.set(join('public', assetPath, file), crop);
    assets.push({
      page,
      file,
      area,
      source_sha256: imageSha,
      sha256: sha(crop),
    });
  }

  const chapterFiles = [
    'index',
    ...Array.from({ length: 8 }, (_, i) => `chapter-0${i + 1}`),
  ];
  const items = [];
  const pages = [];
  const applied = new Set();
  for (const file of chapterFiles) {
    const path = join('src/content/docs/manuals', quickSlug, `${file}.mdx`);
    const source = (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
    let mdx = source
      .replace(/^status: published$/m, 'status: draft')
      .replace(
        /^source:/m,
        'head:\n  - tag: meta\n    attrs:\n      name: robots\n      content: noindex, nofollow\nsource:',
      )
      .replaceAll(`/manuals/${quickSlug}`, previewPath)
      .replace(/^slug: manuals\//m, 'slug: manuals/fidelity-preview/')
      .replace(
        /^(import .*? from ['"])(\.\.\/)/gm,
        file === 'index' ? '$1../$2' : '$1../../$2',
      )
      .replace(
        /<LegacyJapaneseBody\s+manual="([^"]+)"\s+section="([^"]+)"\s*\/>/g,
        (element, id, section) => {
          assert.equal(id, manualId);
          if (!changed.has(section)) return element;
          assert.ok(
            !applied.has(section),
            `Duplicate Quick section: ${section}`,
          );
          applied.add(section);
          return `<LegacyJapaneseBody manual="${id}" section="${section}" reviewHtml={${JSON.stringify(changed.get(section))}} />`;
        },
      );
    if (file === 'index') {
      const targets = Object.fromEntries(
        Object.entries(manualAnchorTargets(manual)).map(([id, target]) => [
          id,
          target.replace(`/manuals/${quickSlug}`, previewPath),
        ]),
      );
      mdx = replaceOnce(
        mdx,
        /<a\s+href=\{withBase\(\s*'[^']+\.pdf',\s*\)\}\s*>\s*日本語PDFをダウンロード\s*<\/a>/,
        '**レビュー用・公開保留。** 充電・受信機の接続・モード設定の一部は、原典の記載を確認中です。',
      );
      mdx = replaceOnce(
        mdx,
        /<ManualAnchorCompatibility manual="[^"]+" \/>/,
        `<ManualAnchorCompatibility targets={${JSON.stringify(targets)}} />`,
      );
    }
    assert.ok(mdx.includes('status: draft\n'));
    assert.ok(!mdx.includes('.pdf'));
    assert.ok(
      ![2, 3, 11, 12, 13, 14].some((page) => mdx.includes(pageRaster(page))),
    );
    const slug = mdx.match(/^slug: (.+)$/m)[1];
    const label = mdx.match(/^title: (.+)$/m)[1].replace(/^'|'$/g, '');
    const folder = file === 'index' ? '' : file;
    const output = join('src/content/docs', slug, 'index.mdx');
    files.set(output, mdx);
    items.push({ slug, label });
    pages.push({
      route: `${previewPath}/${folder ? folder + '/' : ''}`,
      source_mdx_sha256: sha(source),
      mdx_sha256: sha(mdx),
    });
  }
  assert.deepEqual([...applied].sort(), [...changed.keys()].sort());
  const receipt = {
    projection: 'W4_EDITORIAL_REVIEW',
    editorial_variant: 'WITHHELD_OPERATIONS',
    publication_status: 'UNPUBLISHED',
    publication_readiness: 'WEB_HOLD',
    model: 'RC8X Quick',
    source: {
      repository_path: sourcePath,
      sha256: sourceSha,
      physical_pages: 14,
    },
    canonical: {
      repository_path: draftPath,
      sha256: draftSha,
      physical_pages: [2, 3, 11, 12, 13],
    },
    technical_hold: 'MQ-11',
    affected_section_ids: [...applied],
    withheld_original_raster_pages: [2, 3, 11, 12, 13, 14],
    cropped_assets: assets,
    pages,
  };
  files.set(
    '.superpowers/rc8x-quick-withheld-receipt.json',
    JSON.stringify(receipt, null, 2) + '\n',
  );
  return { files, sidebar: { slug: quickSlug, label: 'RC8X Quick', items } };
}
