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
const editorDraftPath = 'manuals/rc8x/ja/quick-reference-web-edit-r1.json';
const editorDraftSha =
  '334e3cb85c6be593f12a4c7427273d07f777b045d7097ee50ffe2a1fbfcc4876';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const pageRaster = (page) =>
  `/assets/radiolink/rc8x/manuals/${quickSlug}/page-${String(page).padStart(2, '0')}.webp`;

// Bind the edition and affected semantic source ranges to the reviewed page copy.
const sourcePageHashes = {
  1: 'ab0a57e90eb2efe587ae43681e8b8ebd75d09089300da83f6a35c6d4c978d7bb',
  2: '92ed496e572b02760c4b9ca685d3d7e36ae34870cbcf66298c6092adaba2af5f',
  3: 'cad4a1f80180c01e5dea5f7d061a40492fb726de5299d7d3f720f91247cf4568',
  4: 'ddaf5e6072c0f790c1f1fbdb1967e708bc5aea2f480420da5ed3a652fed1c10f',
  5: '242b47b13173cda2af6d854932de22b41e715199fb17a2b27b22aa54ada0524d',
  6: '22b82c14dd9a3844c0bd902ff4434a2ba8773d272c0a8faeb981898cf2821560',
  7: '4787d3b1bdc1289dfb03e7006057545cce941fb66606d6f3966aa6e89a3c69fc',
  8: 'fba2419da791e303e16c207a9b15f6633d98662e91d502ef0c90e7442a188600',
  9: '6b82101bdb631f3344090d9a170515e11dc4bd1d13b07196c22aebdce320f937',
  10: 'c0ed5c4e124197d138f64ea4ca5aed8868a84c3e62a082d49e9d89c6d22acd0d',
  11: '32b8ecee677839254b6172299bfb545fe17063aa945128f60b7936846ab434f6',
  12: 'e2607343e12016a43ab5a646965a88a7724760311a6d4552cb75627c20189321',
  13: 'c229a9dda87779a3da872caff95ec434ff11d3c77849f056e4ea08e4b01bbb22',
  14: '33161d6119de9320a82d39ea274d9e0773f22f78bc03a57d185c902b9bd70050',
};
const originalCrops = [
  {
    page: 1,
    file: 'cover-transmitter.webp',
    sha: 'a00165552b8ff061d669e95ba6da9f1d61d06c2be4df4d2fbc664b343c12eb3f',
    area: { left: 200, top: 376, width: 348, height: 453 },
    label: '原資料のRC8X送信機',
    role: 'cover-photo',
  },
  {
    page: 1,
    file: 'cover-markings.webp',
    sha: 'a00165552b8ff061d669e95ba6da9f1d61d06c2be4df4d2fbc664b343c12eb3f',
    area: { left: 355, top: 828, width: 298, height: 52 },
    label: '原資料の表紙に記載されたマーク',
    role: 'certification-mark',
  },
  {
    page: 2,
    file: 'included-accessories.webp',
    sha: '3a28f07276b156aa30ca660eeeec094103497d3851ebead2aff26545ed1f9af9',
    area: { left: 0, top: 550, width: 715, height: 454 },
    label: '原資料の付属品一覧',
  },
  {
    page: 5,
    file: 'transmitter-front.webp',
    sha: '33edf57313d5ce517288c1a85f21e99de58f30c2f0e86ba78e4082fa98a6c1e0',
    area: { left: 60, top: 490, width: 578, height: 460 },
    label: 'RC8X送信機の操作部と端子',
    role: 'parts-diagram',
  },
  {
    page: 6,
    file: 'transmitter-side.webp',
    sha: 'dced79dfbe6bdbf953bcaa8afaf358b20d9b42baf50e940789bf8340b3a6d171',
    area: { left: 60, top: 73, width: 585, height: 320 },
    label: '原資料の送信機側面と操作部の名称',
    role: 'parts-diagram',
  },
  {
    page: 7,
    file: 'menu-icons.webp',
    sha: 'a436279f51c4c543fb250c7655044a1dc01c28072d4f15a2a6429b89767d14d9',
    area: { left: 45, top: 463, width: 615, height: 524 },
    label: '原資料のホーム画面、システムメニューとメニューアイコン',
    role: 'screen',
  },
  {
    page: 8,
    file: 'transmitter-alarm.webp',
    sha: '57cec5fc12e84b366ebba26237d32e69687b75a69dfba3d322ee898bc177feaa',
    area: { left: 488, top: 64, width: 161, height: 198 },
    label: '原資料の送信機の電圧アラーム画面',
    role: 'screen',
  },
  {
    page: 8,
    file: 'r8fg-diagram.webp',
    sha: '57cec5fc12e84b366ebba26237d32e69687b75a69dfba3d322ee898bc177feaa',
    area: { left: 120, top: 546, width: 495, height: 394 },
    label: '原資料のR8FG V2.1の端子、ID SET、アンテナ',
    role: 'parts-diagram',
  },
  {
    page: 9,
    file: 'binding-status.webp',
    sha: 'cb631fc6d51c2e03abfb4c8e1245416226c6953f9834f54be54ee2d9cc3f0b63',
    area: { left: 469, top: 94, width: 200, height: 171 },
    label: 'バインド後の信号マークの表示例',
    role: 'screen',
  },
  {
    page: 9,
    file: 'receiver-protocol.webp',
    sha: 'cb631fc6d51c2e03abfb4c8e1245416226c6953f9834f54be54ee2d9cc3f0b63',
    area: { left: 460, top: 716, width: 193, height: 206 },
    label: '原資料の受信機プロトコル選択画面',
    role: 'screen',
  },
  {
    page: 14,
    file: 'support-qr.webp',
    sha: 'cdedd7e8f564b213b98a1b92957cfe2269ab37d1b9d645792697b52b3e493815',
    area: { left: 74, top: 679, width: 572, height: 163 },
    label:
      '原資料のRC8Xマニュアル、LINE公式アカウント、日本語サポートXのQRコード',
  },
];

function replaceOnce(text, pattern, replacement) {
  const flags = pattern.global ? pattern.flags : `${pattern.flags}g`;
  const matches = text.match(new RegExp(pattern.source, flags));
  assert.equal(matches?.length, 1, `Unexpected Quick boundary: ${pattern}`);
  return text.replace(pattern, replacement);
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function notice(body) {
  return `<aside aria-label="原典確認待ち"><strong>原典確認待ち</strong><p>${body}</p></aside>`;
}

function paragraph(text) {
  return text.startsWith('**原典確認待ち。** ')
    ? notice(escapeHtml(text.slice('**原典確認待ち。** '.length)))
    : `<p>${escapeHtml(text)}</p>`;
}

function cropFigure(file) {
  const { area, label, role } = originalCrops.find(
    (crop) => crop.file === file,
  );
  return `<figure data-manual-figure${role ? ` data-figure-role="${role}"` : ''}><img src="${assetPath}/${file}" width="${area.width}" height="${area.height}" alt="${label}" loading="lazy"/><figcaption>${label}</figcaption></figure>`;
}

const paragraphs = (lines) => lines.map(paragraph).join('');
const orderedList = (steps) =>
  `<ol>${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>`;
const link = (url, label) =>
  `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`;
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

function editRemainingSections(get, changed, replaceSection, editorial) {
  const links = editorial.manufacturer_links;
  const officialManual = link(
    links.manual,
    'RadioLinkのRC8Xユーザーマニュアル',
  );
  const officialFirmware = link(links.firmware, 'RC8Xのファームウェア情報');
  const intro = get('manual-introduction').replace(
    /<p id="(section-001-(?:rc8x|クイックリファレンス))">[^<]+<\/p>\n?/g,
    '<span id="$1"></span>',
  );
  changed.set(
    'manual-introduction',
    replacePageRaster(
      replaceOnce(
        intro,
        /<p>（FHSS, 8-Channel[\s\S]*?(?=<figure)/,
        paragraph(
          'FHSS方式の8チャンネルRCシステムです。カー、ボート、ロボットに使用できます。',
        ) +
          `<p>詳しい操作や設定は${officialManual}、ファームウェアの入手と更新方法は${officialFirmware}を参照してください。</p>`,
      ),
      1,
      cropFigure('cover-transmitter.webp') + cropFigure('cover-markings.webp'),
    ),
  );
  replaceSection(
    'section-005-rc8x-送信機',
    notice(escapeHtml(editorial.switch_labels_hold)) +
      cropFigure('transmitter-front.webp') +
      cropFigure('transmitter-side.webp'),
  );
  const nomenclature = 'section-006-ボタンとスイッチの表記等の説明';
  changed.set(
    nomenclature,
    notice(escapeHtml(editorial.switch_labels_hold)) + get(nomenclature),
  );
  replaceSection(
    'section-006-topic-2',
    paragraph(editorial.three_position_switch.intro) +
      orderedList(editorial.three_position_switch.steps),
  );
  replaceSection(
    'section-007-メニュー',
    cropFigure('menu-icons.webp') +
      paragraph(
        'ホーム画面から設定メニューを開くと、システムメニュー、基本メニュー、テレメトリー設定、レーシングカーブ、ミキシングメニュー、ツール、モデル選択、SDカードファイル管理に移動できます。各画面の操作に「戻る」と数値調整の［＋］［−］を使用します。',
      ),
  );
  replaceSection(
    'section-007-topic-2',
    paragraph(editorial.power_on) +
      `<p>${link(`${previewPath}/chapter-06/#section-007-メニュー`, 'メニュー画面とアイコン')}</p>`,
  );
  replaceSection(
    'section-008-topic-1',
    paragraphs(editorial.transmitter_alarm) +
      cropFigure('transmitter-alarm.webp'),
  );
  replaceSection(
    'section-008-r8fg-受信機',
    paragraphs(editorial.receiver_intro) + cropFigure('r8fg-diagram.webp'),
  );
  replaceSection(
    'section-009-topic-1',
    paragraphs(editorial.binding_intro) + cropFigure('binding-status.webp'),
  );
  replaceSection('section-009-topic-2', orderedList(editorial.binding_steps));
  replaceSection(
    'section-009-topic-4',
    paragraphs(editorial.protocol) + cropFigure('receiver-protocol.webp'),
  );
  replaceSection(
    'section-010-topic-1',
    editorial.servo_speed
      .map(
        ([label, body]) =>
          `<p><strong>${escapeHtml(label)}</strong>：${escapeHtml(body)}</p>`,
      )
      .join('') +
      '<aside aria-label="注意"><strong>対応する受信機とプロトコル</strong>' +
      paragraphs(editorial.protocol_conditions) +
      '</aside>' +
      `<p>${link(links.official, 'RadioLink公式サイト')}</p>`,
  );
  replaceSection(
    'section-014-topic-1',
    paragraph(editorial.external_alarm.intro) +
      notice(escapeHtml(editorial.external_alarm.hold)) +
      `<h4>サポート</h4><p>詳しい設定は${officialManual}を参照してください。原資料のLINEと日本語サポートのXは、下のQRコードから開けます。</p>` +
      `<ul><li>${link(links.official, 'RadioLink公式サイト')}</li><li>${link(links.japanese_support, 'happinesea hobbyの日本語サポート')}</li></ul>` +
      cropFigure('support-qr.webp'),
  );
}

export function projectQuickSections(manual, draft, editorial) {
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
  changed.set(
    'section-002-付属品リスト',
    replacePageRaster(
      get('section-002-付属品リスト'),
      2,
      cropFigure('included-accessories.webp'),
    ),
  );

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
  specs = replaceOnce(
    replacePageRaster(specs, 4),
    /<p>RC8X\/RC6GS V3\/RC4GS V3\/RC6GS V2\/RC4GS V2\/RC6GS \(3<br\/>ポジションスイッチバージョン\)\/RC4GS \(バージョン180101 以降\)<br\/>\/T8FB\(BT\)\/T8FB\(OTG\)\/T8S\(BT\)\/T8S\(OTG\)<\/p>/,
    '',
  );
  specs = replaceOnce(
    specs,
    /<\/tbody><\/table><\/div>\s*(<span id="section-005"><\/span><span id="rc8x-送信機5ページ"><\/span>)<div class="manual-table"><table><tbody><tr><th scope="col">チャネル数<\/th><th scope="col">4 チャンネル<\/th><\/tr>/,
    (_, aliases) =>
      `<tr><th scope="row">${aliases}チャンネル数</th><td>4 チャンネル</td></tr>`,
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
  editRemainingSections(get, changed, replaceSection, editorial);
  return changed;
}

export async function buildRc8xQuickReview(
  upstream,
  manual,
  { fullPreview = false } = {},
) {
  const pdf = await readFile(join(upstream, sourcePath));
  assert.equal(sha(pdf), sourceSha, 'Quick original hash changed');
  const draft = await readFile(join(upstream, draftPath), 'utf8');
  const editorDraft = (
    await readFile(join(upstream, editorDraftPath), 'utf8')
  ).replaceAll('\r\n', '\n');
  assert.equal(
    sha(editorDraft),
    editorDraftSha,
    'Quick reflow draft hash changed',
  );
  const editorial = JSON.parse(editorDraft);
  assert.equal(editorial.original_sha256, sourceSha);
  const changed = projectQuickSections(manual, draft, editorial);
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
  const headings = {
    'section-003-スペック情報': '送信機と受信機の仕様',
    'section-005-rc8x-送信機': '操作部と端子',
    'section-007-メニュー': 'ホーム画面とメニューアイコン',
    'section-007-topic-2': '電源投入と設定画面',
  };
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
          const component = `<LegacyJapaneseBody manual="${id}" section="${section}" reviewHtml={${JSON.stringify(changed.get(section))}} />`;
          return headings[section]
            ? `## ${headings[section]}\n\n${component}`
            : component;
        },
      );
    if (file === 'index') {
      const cover =
        /^<LegacyJapaneseBody [^\n]+section="manual-introduction"[^\n]+ \/>$/m;
      const introduction = mdx.match(cover)?.[0];
      mdx = replaceOnce(
        replaceOnce(mdx, cover, ''),
        /^## 目次$/m,
        () => `${introduction}\n\n## 目次`,
      );
      const targets = Object.fromEntries(
        Object.entries(manualAnchorTargets(manual)).map(([id, target]) => [
          id,
          target.replace(`/manuals/${quickSlug}`, previewPath),
        ]),
      );
      mdx = replaceOnce(
        mdx,
        /<a\s+href=\{withBase\(\s*'[^']+\.pdf',\s*\)\}\s*>\s*日本語PDFをダウンロード\s*<\/a>/,
        '**レビュー用・公開保留。** 充電、受信機の接続・モード設定、外部電源のアラーム電圧などは、原典と機器への適用を確認中です。',
      );
      mdx = replaceOnce(
        mdx,
        /<ManualAnchorCompatibility manual="[^"]+" \/>/,
        `<ManualAnchorCompatibility targets={${JSON.stringify(targets)}} />`,
      );
      if (fullPreview) {
        mdx = replaceOnce(
          mdx,
          /^## 目次$/m,
          '[RC8X Fullへ](/manuals/fidelity-preview/rc8x-full/)\n\n## 目次',
        );
        mdx = mdx.replace(
          "withBase('/manuals/rc8x/')",
          "withBase('/manuals/fidelity-preview/rc8x-full/')",
        );
      }
    }
    assert.ok(mdx.includes('status: draft\n'));
    assert.ok(!mdx.includes('.pdf'));
    assert.ok(
      !Object.keys(sourcePageHashes).some((page) =>
        mdx.includes(pageRaster(page)),
      ),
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
    editorial_canonical: {
      repository_path: editorDraftPath,
      sha256: editorDraftSha,
      physical_pages: editorial.physical_pages,
    },
    technical_hold: 'MQ-11',
    affected_section_ids: [...applied],
    withheld_original_raster_pages: [2, 3, 11, 12, 13, 14],
    reflowed_original_raster_pages: [1, 4, 5, 6, 7, 8, 9, 10],
    cropped_assets: assets,
    pages,
  };
  files.set(
    '.superpowers/rc8x-quick-withheld-receipt.json',
    JSON.stringify(receipt, null, 2) + '\n',
  );
  return { files, sidebar: { slug: quickSlug, label: 'RC8X Quick', items } };
}
