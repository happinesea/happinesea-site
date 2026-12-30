import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import GithubSlugger from 'github-slugger';

export const fullSlug = 'rc8x-full';
const route = `manuals/fidelity-preview/${fullSlug}`;
const originalPdf = 'sources/en/RC8X+User+Manual2024.5.17.pdf';
const originalSha =
  'b72b03b2975f30e4b0e421ed8aefbe4913a5cacab289ececca4cfd066b306368';
const previousReview =
  'manuals/rc8x/working/independent-rendered-content-reconciliation-dec11.json';
const previousReviewSha =
  '0b6e5886e0e9c6bbe78423b0e82bff02b3ced591a2a3f8c783a04903eb9abb3a';
const systemSettingsFile =
  'manuals/rc8x/ja/full-system-settings-reaudit-r1.json';
const systemSettingsSha =
  '8ad7d9db5fd56fc79e32e8f392fcd2e0c96310e546d73d67d1e17aae180e429b';
const chapter2Editions = [
  { file: systemSettingsFile, sha256: systemSettingsSha },
  {
    file: 'manuals/rc8x/ja/full-basic-menu-reaudit-r1.json',
    sha256: '78b5108ee14e5dd412b5fa1af2bf8aae34b2130d601f06062958c9203c96d80f',
  },
  {
    file: 'manuals/rc8x/ja/full-failsafe-receiver-reaudit-r1.json',
    sha256: '43e0d94641829fb5d927979390e55c8a836ab054d189c40f9e9cecd70f6d0371',
  },
  {
    file: 'manuals/rc8x/ja/full-telemetry-curves-reaudit-r1.json',
    sha256: '08b92d4ac5737c50e7472ed1e6b20955e8e3f642e89e8166fe0fd2e2c41c8e67',
  },
  {
    file: 'manuals/rc8x/ja/full-curve-speed-reaudit-r1.json',
    sha256: '7438481337e0b1949eb875ea7ecf8d2c3e6b5ceb866fc7744b8d231437c31550',
  },
  {
    file: 'manuals/rc8x/ja/full-mixing-reaudit-r1.json',
    sha256: '60dd0342ba7fdd9bb3ed33c267631c8005ecb195614037752ae7fced2a336bb4',
  },
  {
    file: 'manuals/rc8x/ja/full-mixing-timers-reaudit-r1.json',
    sha256: 'ac7e4354a13a699bc02f2269094287c2d46fb3e6f54a1a4931d88533ecd39ad0',
  },
  {
    file: 'manuals/rc8x/ja/full-programmable-mixing-reaudit-r1.json',
    sha256: '977b693813f2822ab1b4cef9ff5cf99090b8628ebf0cb9651528b94ee8a2233d',
  },
  {
    file: 'manuals/rc8x/ja/full-auxiliary-tools-reaudit-r1.json',
    sha256: '483c7b7906de9815bab712edd55cb0e0f4d35fc07d2df89dfb4146cf8afbc84b',
  },
  {
    file: 'manuals/rc8x/ja/full-models-reaudit-r1.json',
    sha256: '38b3e2b1f370272ad83d78600175cf7bcfa154ad0a9c337786266d20b28e86ef',
  },
  {
    file: 'manuals/rc8x/ja/full-sd-card-reaudit-r1.json',
    sha256: '5acbf94111c9984bdbd4d6a4c629439ebe57417abc4fd13412f0e9b33e6de36f',
  },
  {
    file: 'manuals/rc8x/ja/full-left-hand-reaudit-r1.json',
    sha256: '1ff73819e2f75b1f6b27a67df70878fd799d6b52110093ed85f90b1384995363',
  },
  {
    file: 'manuals/rc8x/ja/full-mechanical-fulltext-reaudit-r1.json',
    sha256: 'e80d4285a28bc902dad6ed8aea89b84b1df2c1ddd9f9f2b0edfcf3d954476f2e',
  },
  {
    file: 'manuals/rc8x/ja/full-firmware-reaudit-r1.json',
    sha256: '34a88d38ed52f26080bedbd6f83f2def014662d16d80c8320017ddc0cb1c631c',
  },
  {
    file: 'manuals/rc8x/ja/full-voice-reaudit-r1.json',
    sha256: '1d495f18cc111b82cf54f1b947fd766aadc8a580397c95d7fb72dba3160a89b2',
  },
];
const chapter1Editions = [
  {
    file: 'manuals/rc8x/ja/full-intro-controls-reaudit-r1.json',
    sha256: '3578f05fcf6451e559a8309c2334dc318880765c35aa5913a33343d2be8bd517',
  },
  {
    file: 'manuals/rc8x/ja/full-receiver-guide-reaudit-r1.json',
    sha256: 'e62c1120b267b701ba82bce338ab83a7945266ea2527e852489ac79d2d8e483f',
  },
  {
    file: 'manuals/rc8x/ja/full-receiver-detail-reaudit-r1.json',
    sha256: '790eaa99dd29786c5e536f9b3fd5ada6f56eb214498e261392126a1c414cd7de',
  },
  {
    file: 'manuals/rc8x/ja/full-controls-detail-reaudit-r1.json',
    sha256: '1de6099fe3c1b902d1952051ca5b67b275e17f3bf0e3e5bdb72523cd665e88e3',
  },
];
const frontEditions = [
  {
    file: 'manuals/rc8x/ja/full-front-reaudit-r1.json',
    sha256: 'da70771fac54f3db9d2d214c0e150430889700c607b53183d4d9011e091d2a97',
  },
];
const restoredSectionIds = [
  '2.4.6',
  '2.4.9',
  '2.5.2',
  '2.5.3',
  '2.9.4',
  '2.10.1',
  '2.10.2',
  '2.10.3',
  '2.10.4',
  '2.11.2',
];
const manuscripts = {
  'full-electrical-holds-reaudit-r1.md':
    '71cbcf83385d99a695fe5ca7e308f47cc993ab597f894cc20c78760aa57053a3',
  'full-controls-holds-reaudit-r1.md':
    '56bd5bda45b30304dca1b7a95bd44dd00d63d561438d8c5eaaa07acfd96b5a47',
  'full-installation-firmware-reaudit-r1.md':
    '40c0263c53f5e21b6011f63664ded7675cbaf84051a02ca60933ab5187846d21',
  'full-mechanics-reaudit-r1.md':
    'bb0aa2082e15ab324570f11249e7d126f96aca90098cbcbceac48b74d2f48d6d',
};

const revisedSections = new Set([
  '1.2.4',
  '1.2.8.1',
  '1.2.8.2',
  '1.2.8.3',
  '1.2.9',
  '1.2.10',
  '1.3.1',
  '1.3.2',
  '1.3.3.1',
  '1.3.3.2',
  '1.3.3.3',
  '1.3.4',
  '1.3.5',
]);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const normalize = (text) => text.replaceAll('\r\n', '\n');

export function referenceVideos(source) {
  const result = source
    .replace(
      /<ManualVideo youtubeId="([^"]+)" title="([^"]+)" \/>/g,
      (_, videoId, title) =>
        '[原典参考動画：' +
        title +
        '](https://www.youtube.com/watch?v=' +
        videoId +
        ')（内容未確認。操作や正常判定には使用しないでください。）',
    )
    .replace(/^import ManualVideo[^\n]+\n/m, '');
  assert.ok(
    !/<ManualVideo\b/.test(result),
    'Unsupported RC8X review video markup',
  );
  return result;
}

export function normalizeReviewedFigures(source) {
  return source.replace(
    /^<ManualFigure\n([\s\S]*?)^\/>$/gm,
    (_, attributes) => {
      const props = attributes
        .trim()
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const allowed =
        /^(src|alt|caption|figureId)="[^"\r\n]*"$|^(width|height)=\{\d+\}$/;
      assert.ok(
        props.every((prop) => allowed.test(prop)),
        'Unsupported reviewed figure properties',
      );
      assert.deepEqual(
        props.map((prop) => prop.split('=')[0]).sort(),
        ['alt', 'caption', 'figureId', 'height', 'src', 'width'],
        'Missing or duplicate reviewed figure properties',
      );
      return `<ManualFigure ${props.join(' ')} />`;
    },
  );
}

async function fixedText(path, digest, reviewedCrLf = false) {
  const text = normalize(await readFile(path, 'utf8'));
  const reviewedBytes = reviewedCrLf ? text.replaceAll('\n', '\r\n') : text;
  assert.equal(
    sha(reviewedBytes),
    digest,
    `RC8X Full review input changed: ${path}`,
  );
  return text;
}

function applyDraftSections(sections, text) {
  const body = text
    .split(/^## 原図の参照$/m, 1)[0]
    .replace(/^<span id="section-[\d.]+"><\/span>\n*/gm, '');
  const headings = Array.from(body.matchAll(/^#{2,6} (\d+(?:\.\d+)+) (.+)$/gm));
  for (const [index, match] of headings.entries()) {
    const [, id, label] = match;
    if (!revisedSections.has(id) && !restoredSectionIds.includes(id)) continue;
    assert.ok(
      !sections.has(id),
      `Duplicate RC8X Full manuscript section: ${id}`,
    );
    const end = headings[index + 1]?.index ?? body.length;
    sections.set(id, {
      title: `${id} ${label}`,
      body: body.slice(match.index, end).trim(),
    });
  }
}

export function collectHeadings(source) {
  const slugger = new GithubSlugger();
  return Array.from(source.matchAll(/^#{1,6} (.+)$/gm), (match) => ({
    id: slugger.slug(match[1].replace(/[*`]/g, '').trim()),
    offset: match.index,
  }));
}

function labelFigure(figure, label) {
  assert.equal(
    (figure.match(/\salt="[^"]*"/g) ?? []).length,
    1,
    'Missing or ambiguous RC8X figure alt',
  );
  assert.equal(
    (figure.match(/\scaption="[^"]*"/g) ?? []).length,
    1,
    'Missing or ambiguous RC8X figure caption',
  );
  return figure
    .replace(/(\s)alt="[^"]*"/, (_, space) => space + 'alt="' + label + '"')
    .replace(
      /(\s)caption="[^"]*"/,
      (_, space) => space + 'caption="' + label + '"',
    );
}

function replaceUnique(source, before, after) {
  assert.ok(
    typeof before === 'string' && before.length,
    'Empty RC8X edit boundary',
  );
  assert.equal(
    source.split(before).length,
    2,
    'Missing or ambiguous RC8X edit boundary: ' + before.slice(0, 60),
  );
  return source.replace(before, () => after);
}

function blockSpan(source, text, headingLabel = false) {
  assert.ok(typeof text === 'string' && text.length, 'Empty RC8X block');
  assert.equal(source.split(text).length, 2, 'Missing or ambiguous RC8X block');
  const position = source.indexOf(text);
  const start = source.lastIndexOf('\n', position - 1) + 1;
  const prefix = source.slice(start, position);
  assert.ok(
    prefix === '' || (headingLabel && /^#{1,6} $/.test(prefix)),
    'RC8X target must start a block',
  );
  const end = position + text.length;
  const listItem = /^(?:[-*+] |\d+\. )/.test(source.slice(start));
  const previousLine =
    source
      .slice(0, Math.max(0, start - 1))
      .split('\n')
      .at(-1) ?? '';
  assert.ok(
    start === 0 ||
      source.slice(Math.max(0, start - 2), start) === '\n\n' ||
      /^:::\S/.test(previousLine) ||
      (listItem && source[start - 1] === '\n'),
    'RC8X target must start a standalone block',
  );
  const nextLine = source.slice(end + 1).split('\n')[0];
  assert.ok(
    end === source.length ||
      source.slice(end) === '\n' ||
      (source[end] === '\n' &&
        (source[end + 1] === '\n' ||
          /^:::(?:\s*$|\S)/.test(nextLine) ||
          /^#{1,6} /.test(nextLine) ||
          (listItem && /^(?:[-*+] |\d+\. )/.test(nextLine)))),
    'RC8X target must end a block',
  );
  return { start, end };
}

function afterEnclosingNote(source, position) {
  let depth = 0;
  const fences = Array.from(source.matchAll(/^:::([^\n]*)$/gm));
  for (const fence of fences) {
    if (fence.index >= position) break;
    depth += fence[1].trim() ? 1 : -1;
    assert.ok(depth >= 0, 'Unmatched RC8X note closing');
  }
  if (!depth) return position;
  for (const fence of fences) {
    if (fence.index < position) continue;
    depth += fence[1].trim() ? 1 : -1;
    if (!depth) return fence.index + fence[0].length;
  }
  assert.fail('Unclosed RC8X note around figure target');
}

function moveReviewedText(source, moves = []) {
  assert.ok(Array.isArray(moves), 'Invalid RC8X text moves');
  for (const move of moves) {
    assert.ok(
      typeof move.text === 'string' && move.text.length,
      'Empty RC8X text move',
    );
    assert.ok(
      typeof move.before_text === 'string' && move.before_text.length,
      'Empty RC8X text target',
    );
    blockSpan(source, move.text);
    source = replaceUnique(source, move.text, '');
    const { start } = blockSpan(source, move.before_text, true);
    source = source.slice(0, start) + move.text + '\n\n' + source.slice(start);
  }
  return source;
}

export function applySystemSettingsReview(source, patch) {
  const originalIds = Array.from(
    source.matchAll(/\bid="([^"]+)"/g),
    ([, id]) => id,
  ).sort();
  const figurePattern = /^<ManualFigure[^\n]+figureId="([^"]+)"[^\n]*\/>$/gm;
  const originalFigures = Array.from(
    source.matchAll(figurePattern),
    ([, id]) => id,
  ).sort();
  assert.equal(
    new Set(originalFigures).size,
    originalFigures.length,
    'Duplicate RC8X figure ID',
  );
  source = moveReviewedText(source, patch.text_moves);
  for (const edit of patch.text_edits) {
    assert.ok(
      typeof edit.after === 'string' && edit.after.length,
      'Empty RC8X revised text',
    );
    const before = Object.hasOwn(edit, 'web_before')
      ? edit.web_before
      : edit.before;
    const after = Object.hasOwn(edit, 'web_after')
      ? edit.web_after
      : edit.after;
    assert.ok(
      !Object.hasOwn(edit, 'web_after') ||
        (Object.hasOwn(edit, 'web_before') &&
          typeof after === 'string' &&
          after.length),
      'Web projection requires explicit nonempty before and after text',
    );
    source = replaceUnique(source, before, after);
  }
  const figures = new Map(
    Array.from(source.matchAll(figurePattern), ([block, id]) => [id, block]),
  );
  const pendingMoves = [];
  const moved = new Set();
  for (const move of patch.figure_moves) {
    assert.ok(
      figures.has(move.figure_id) && !moved.has(move.figure_id),
      'Unknown or duplicate RC8X figure move: ' + move.figure_id,
    );
    assert.ok(
      typeof move.after_text === 'string' && move.after_text.length,
      'Empty RC8X figure target',
    );
    assert.ok(
      typeof move.caption === 'string' && !/["<>\r\n]/.test(move.caption),
      'Invalid RC8X figure caption',
    );
    const block = figures.get(move.figure_id);
    source = replaceUnique(source, block, '');
    let target = move.after_text;
    for (const edit of patch.text_edits)
      if (target === edit.before)
        target = Object.hasOwn(edit, 'web_after') ? edit.web_after : edit.after;
    pendingMoves.push({ target, block: labelFigure(block, move.caption) });
    moved.add(move.figure_id);
  }
  const insertions = new Map();
  for (const { target, block } of pendingMoves) {
    const end = afterEnclosingNote(source, blockSpan(source, target).end);
    insertions.set(end, [...(insertions.get(end) ?? []), block]);
  }
  for (const [end, blocks] of [...insertions].sort(([a], [b]) => b - a)) {
    source =
      source.slice(0, end) +
      '\n\n' +
      blocks.join('\n\n') +
      '\n' +
      source.slice(end);
  }
  for (const [id, caption] of Object.entries(patch.figure_captions)) {
    assert.ok(
      !moved.has(id) && figures.has(id),
      'Unknown or duplicate RC8X figure caption: ' + id,
    );
    assert.ok(
      typeof caption === 'string' && !/["<>\r\n]/.test(caption),
      'Invalid RC8X figure caption',
    );
    source = replaceUnique(
      source,
      figures.get(id),
      labelFigure(figures.get(id), caption),
    );
  }
  assert.deepEqual(
    Array.from(source.matchAll(/\bid="([^"]+)"/g), ([, id]) => id).sort(),
    originalIds,
    'RC8X source IDs changed',
  );
  assert.deepEqual(
    Array.from(source.matchAll(figurePattern), ([, id]) => id).sort(),
    originalFigures,
    'RC8X source figures changed',
  );
  return source;
}

function reviewIconTable(original, body) {
  const labels = [
    '設定メニューへ入る',
    'モデル選択（Model select）',
    'システム（System menu）',
    'SDカードフォルダー（SD Card Folder）',
    '基本（Basic menu）',
    '前のメニューへ戻る',
    'テレメトリー設定（Telemetry setting）',
    '値を増やす',
    'レーシング（Racing menu）',
    '値を減らす',
    'ミキシング（Mixing setting）',
    '値をリセット',
    'ツール（Tools menu）',
    '設定メニューへ入る',
    '基本（Basic menu）',
    '前のメニューへ戻る',
  ];
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 18, 14, 15];
  const figures = new Map(
    Array.from(original.matchAll(/^<ManualFigure[^\n]+\/>$/gm), ([figure]) => [
      figure.match(/figureId="([^"]+)"/)?.[1],
      figure,
    ]),
  );
  assert.equal(figures.size, ids.length, 'RC8X icon figure count changed');
  const icons = ids.map((id, index) => {
    const key = 'RC8X-P015-I' + String(id).padStart(2, '0');
    assert.ok(figures.has(key), 'Missing RC8X icon: ' + key);
    return labelFigure(figures.get(key), labels[index]).replace(
      '<ManualFigure ',
      '<ManualIcon ',
    );
  });
  const table = [
    '| アイコン | 機能 |',
    '| --- | --- |',
    ...icons
      .slice(0, 13)
      .map((icon, index) => '| ' + icon + ' | ' + labels[index] + ' |'),
  ].join('\n');
  assert.ok(body.includes('<!-- RC8X_ICON_TABLE -->'));
  return body.replace(
    '<!-- RC8X_ICON_TABLE -->',
    table +
      '\n\n原典の例に登場するアイコン\n\n' +
      icons
        .slice(13)
        .map((icon, index) => labels[index + 13] + '\n\n' + icon)
        .join('\n\n'),
  );
}

function normalizeLegacyAdmonitions(source) {
  // The old label-only blocks introduce the following paragraphs.
  const ranges = [
    ['注：モデルを操作する前に', '1. RSSI試験', '<span id="section-1.3.3.2">'],
    ['注意：', '1. R8FGの8チャンネル', '<span id="section-1.3.3.3">'],
    [
      '注：',
      '1. RC8XのType-Cポート',
      '<ManualFigure src="/assets/radiolink/rc8x/full-manual/image-082.webp"',
    ],
    ['注意：', '1. RC8XにはR8FG受信機', '<span id="section-2.2.12">'],
    ['注意：', '1. 設定が完了していても', '<span id="section-2.3.2">'],
    ['注意：', '1. この機能はステアリングサーボ', '<span id="section-2.4.6">'],
    [
      '注意：',
      '<ManualFigure src="/assets/radiolink/rc8x/full-manual/image-137.webp"',
      '<span id="section-2.4.7">',
    ],
    [
      '注意：',
      '<ManualFigure src="/assets/radiolink/rc8x/full-manual/image-147.webp"',
      '- Mode switch:',
    ],
    ['注意：', 'a. スクリーンショット撮影中', '<span id="section-2.6.2">'],
  ];
  const blocks = /^::: (note|caution)\n([^\n]+)\n:::\n\n/gm;
  let match;
  while ((match = blocks.exec(source))) {
    const label = match[2];
    if (
      label !== '注：' &&
      label !== '注意：' &&
      !label.startsWith('注：モデルを操作する前に')
    )
      continue;
    const after = match.index + match[0].length;
    const range = ranges.find(
      ([intro, start]) =>
        label.startsWith(intro) && source.startsWith(start, after),
    );
    assert.ok(range, 'Unknown RC8X label-only admonition: ' + label);
    const end = source.indexOf(range[2], after);
    assert.ok(end > after, 'Missing RC8X admonition boundary: ' + range[2]);
    const content = source.slice(after, end).trimEnd();
    const replacement =
      ':::' + match[1] + '\n' + label + '\n\n' + content + '\n:::\n\n';
    source = source.slice(0, match.index) + replacement + source.slice(end);
    blocks.lastIndex = match.index + replacement.length;
  }
  return source
    .replace(/^::: (note|caution)$/gm, ':::$1')
    .replace(
      'R8FGの8チャンネルすべてに逆極性保護回路が設計されており、重要部品を逆極性接続から保護します。',
      '原典はR8FGの8チャンネルすべてに逆極性保護回路があり、重要部品を保護すると説明しています。対象端子の保護範囲は確認待ちで、この説明は逆接続の安全を保証しません。',
    );
}

function moveHeldSections(source, replacements, applied) {
  const originalHeadings = collectHeadings(source);
  const anchors = Array.from(
    source.matchAll(/^<span id="section-([\d.]+)"><\/span>$/gm),
  );
  const changes = [];
  let result = source.slice(0, anchors[0]?.index ?? source.length);
  for (const [index, match] of anchors.entries()) {
    const id = match[1];
    const start = match.index;
    const end = anchors[index + 1]?.index ?? source.length;
    const original = source.slice(start, end);
    const replacement = replacements.get(id);
    if (!replacement) {
      result += original;
      continue;
    }
    assert.ok(!applied.has(id), `Duplicate RC8X Full site section: ${id}`);
    applied.add(id);
    if (id === '1.3.3.1') {
      const prefix = 'RadioLink受信機はすべて';
      const pattern = new RegExp(
        '^::: note\\n注：' + prefix + '[^\\n]+\\n:::',
        'm',
      );
      assert.match(original, pattern, 'Missing RC8X source note: ' + id);
      const text = replacement.body
        .slice(replacement.body.indexOf('\n'))
        .trim();
      result += original.replace(pattern, ':::note\n' + text + '\n:::');
      continue;
    }
    changes.push({
      id,
      oldIds: originalHeadings
        .filter(({ offset }) => start <= offset && offset < end)
        .map(({ id }) => id),
    });
    const heading = match[0];
    const level = original.match(/^(#{2,6}) \d/m)?.[1];
    assert.ok(level, `RC8X Full section heading missing: ${id}`);
    let body = replacement.body.replace(/^#{2,6} /, `${level} `);
    if (id === '1.2.9') body = reviewIconTable(original, body);
    if (id === '1.3.3.2') {
      const figure = original.match(
        /^<ManualFigure[^\n]+figureId="RC8X-P018-I01"[^\n]+\/>$/m,
      )?.[0];
      assert.ok(figure, 'Missing RC8X telemetry wiring figure');
      body +=
        '\n\n' +
        labelFigure(
          figure,
          '原典参考図：R8FGの電圧検出線と受信機給電線（接続操作には使用しない）',
        );
    }
    if (
      ['1.2.4', '1.2.8.3', '1.2.10', '1.3.2', '1.3.3.3', '1.3.5'].includes(id)
    ) {
      const figures = Array.from(
        original.matchAll(/^<ManualFigure[^\n]+\/>$/gm),
        ([figure]) => {
          const alarmLabels = {
            'RC8X-P015-I16': 'System menu',
            'RC8X-P015-I17': 'Information menu',
            'RC8X-P015-I19': '送信機電圧・アラーム設定画面',
          };
          const figureId = figure.match(/figureId="([^"]+)"/)?.[1];
          const label = id === '1.2.10' ? alarmLabels[figureId] : undefined;
          return labelFigure(
            figure,
            '原典参考図 ' + (label ?? id) + '（操作判断には使用しない）',
          );
        },
      );
      if (figures.length) body += '\n\n' + figures.join('\n\n');
    }
    if (id === '1.3.2' || id === '1.3.4') {
      const video = original.match(/^<ManualVideo[^\n]+\/>$/m)?.[0];
      if (video) body += '\n\n' + video;
    }
    if (id === '1.2.8.2') {
      const home = original.match(
        /^<ManualFigure[^\n]+figureId="RC8X-P014-I04"[^\n]+>$/m,
      )?.[0];
      assert.ok(home, 'Missing RC8X home screen figure');
      body +=
        '\n\n' +
        home.replaceAll(
          'RC8X 1.2.8.2',
          '原典のホーム画面。番号は本文の表示項目に対応',
        );
    }
    result += `${heading}\n\n${body}\n\n`;
  }
  const currentIds = new Set(collectHeadings(result).map(({ id }) => id));
  for (const { id, oldIds } of changes) {
    const aliases = oldIds.filter((old) => old && !currentIds.has(old));
    if (id === '2.11.2') {
      for (const [oldId, label] of [
        ['1-update-the-latestmode', 'Update the latest'],
        ['2-upgrade-the-specifiedmode', 'Upgrade the specified'],
      ]) {
        assert.ok(
          aliases.includes(oldId),
          `Missing firmware mode alias: ${oldId}`,
        );
        const cell = `| ${label} |`;
        assert.ok(result.includes(cell), `Missing firmware mode row: ${label}`);
        result = result.replace(
          cell,
          `| <span id="${oldId}"></span>${label} |`,
        );
        aliases.splice(aliases.indexOf(oldId), 1);
        currentIds.add(oldId);
      }
    }
    const anchor = `<span id="section-${id}"></span>`;
    result = result.replace(
      anchor,
      [anchor, ...aliases.map((old) => `<span id="${old}"></span>`)].join('\n'),
    );
    for (const old of aliases) currentIds.add(old);
  }
  return result;
}

const rssiCrossReference =
  '原典のこの試験は0〜−30 dBmを挙げています。ホーム画面の説明にある0〜30 dBmと符号が一致しないため、この値による正常判定は保留します。';

async function loadEditorialEditions(upstream, editions, canonicalFile) {
  const patches = [];
  const editorSources = [];
  let editedCanonical = null;
  let baseCanonical = null;
  for (const edition of editions) {
    const patch = JSON.parse(
      await fixedText(join(upstream, edition.file), edition.sha256),
    );
    assert.equal(
      patch.source_sha256,
      originalSha,
      'RC8X editorial source changed',
    );
    assert.equal(patch.base_canonical_file, canonicalFile);
    const original = await fixedText(
      join(upstream, patch.base_canonical_file),
      patch.base_canonical_sha256,
      true,
    );
    if (baseCanonical === null) {
      baseCanonical = original;
      editedCanonical = original;
    } else assert.equal(original, baseCanonical, 'RC8X editorial bases differ');
    editedCanonical = moveReviewedText(editedCanonical, patch.text_moves);
    for (const edit of patch.text_edits)
      editedCanonical = replaceUnique(editedCanonical, edit.before, edit.after);
    patches.push(patch);
    editorSources.push({
      ...edition,
      edited_canonical_lf_sha256: sha(editedCanonical),
    });
  }
  return { patches, editorSources, editedCanonical };
}

export async function buildRc8xFullReview(
  upstream,
  includeQuick,
  { siteRevision } = {},
) {
  if (siteRevision) assert.match(siteRevision, /^[a-f0-9]{40}$/);
  const source = await readFile(join(upstream, originalPdf));
  assert.equal(sha(source), originalSha, 'RC8X Full original PDF changed');
  const review = JSON.parse(
    await fixedText(join(upstream, previousReview), previousReviewSha, true),
  );
  for (const [file, hash] of Object.entries(review.canonical_files)) {
    await fixedText(join(upstream, file), hash, true);
  }
  const patchesByDocument = new Map();
  const editorSources = [];
  const editorialOutputs = [];
  const groups = [
    {
      name: 'chapter-02.mdx',
      canonicalFile: 'manuals/rc8x/ja/chapter-02.md',
      editions: chapter2Editions,
      output: '.superpowers/rc8x-full-chapter-02-edited.md',
    },
    {
      name: 'chapter-01.mdx',
      canonicalFile: 'manuals/rc8x/ja/chapter-01.md',
      editions: chapter1Editions,
      output: '.superpowers/rc8x-full-chapter-01-edited.md',
    },
    {
      name: 'index.mdx',
      canonicalFile: 'manuals/rc8x/ja/front-matter.md',
      editions: frontEditions,
      output: '.superpowers/rc8x-full-front-matter-edited.md',
    },
  ];
  for (const group of groups) {
    if (!group.editions.length) continue;
    const loaded = await loadEditorialEditions(
      upstream,
      group.editions,
      group.canonicalFile,
    );
    patchesByDocument.set(group.name, loaded.patches);
    editorSources.push(...loaded.editorSources);
    editorialOutputs.push([group.output, loaded.editedCanonical]);
  }
  const replacements = new Map();
  for (const [name, hash] of Object.entries(manuscripts)) {
    const file = `manuals/rc8x/ja/${name}`;
    applyDraftSections(
      replacements,
      await fixedText(join(upstream, file), hash),
    );
    editorSources.push({ file, sha256: hash });
  }
  // These legacy summaries are superseded by the pinned full-text editions.
  // Keep their historical manuscripts and require every expected section.
  const restoredSections = new Map();
  for (const id of restoredSectionIds) {
    restoredSections.set(id, replacements.get(id));
    assert.ok(replacements.delete(id), 'Missing legacy RC8X hold: ' + id);
  }
  assert.deepEqual(new Set(replacements.keys()), revisedSections);
  const files = new Map(editorialOutputs);
  const items = [];
  const pages = [];
  const applied = new Set();
  for (const [file, digest] of Object.entries(review.site_files)) {
    const name = basename(file);
    const chapter =
      name === 'index.mdx' ? '' : `/${name.replace(/\.mdx$/, '')}`;
    const originalSiteText = siteRevision
      ? normalize(
          execFileSync(
            'git',
            ['show', `${siteRevision}:${file.replaceAll('\\', '/')}`],
            { encoding: 'utf8' },
          ),
        )
      : await fixedText(file, digest);
    assert.equal(
      sha(originalSiteText),
      digest,
      'RC8X original site snapshot changed',
    );
    let mdx = normalizeLegacyAdmonitions(
      moveHeldSections(originalSiteText, replacements, applied),
    )
      .replace(/^slug: manuals\/rc8x.*$/m, `slug: ${route}${chapter}`)
      .replace(/^status: manufacturer_review$/m, 'status: draft')
      .replace(/^(import [^\n]+ from ['"])(\.\.\/)/gm, '$1../$2')
      .replace('(../../radiolink/rc8x/)', '(/radiolink/rc8x/)')
      .replace(
        /^((?:import [^\n]+\n)+)\n/m,
        '$1\n:::caution[レビュー用・操作案内の公開保留]\n版と条件が未確認のため、この候補を根拠に送信機や受信機を設定・操作しないでください。\n:::\n\n',
      );
    const documentPatches = patchesByDocument.get(name) ?? [];
    if (documentPatches.length) mdx = normalizeReviewedFigures(mdx);
    for (const patch of documentPatches)
      mdx = applySystemSettingsReview(mdx, patch);
    if (name === 'index.mdx') {
      mdx = mdx
        .replace(/^status: draft$/m, 'status: draft\nprev: false')
        .replace(/^title: .+$/m, 'title: RC8X 日本語取扱説明書（Full）')
        .replace(
          /\[[^\n\]]+\](\(\.\/chapter-0[12]\/#section-([\d.]+)\))/g,
          (entry, href, id) => {
            const section = replacements.get(id) ?? restoredSections.get(id);
            return section ? `[${section.title}]${href}` : entry;
          },
        );
      if (includeQuick)
        mdx = mdx.replace(
          /^## /m,
          '[RC8X Quickへ](../rc8x-quick-reference/)\n\n## ',
        );
    } else if (name === 'chapter-01.mdx') {
      mdx = referenceVideos(
        mdx.replace(
          /^(import ManualFigure[^\n]+\n)/m,
          "$1import ManualIcon from '../../../../../components/manuals/ManualIcon.astro';\n",
        ),
      );
    } else if (name === 'back-matter.mdx') {
      mdx = mdx
        .replace(/^status: draft$/m, 'status: draft\nnext: false')
        .replace(
          /^description: .+$/m,
          'description: RC8X Fullの謝辞、注意事項、サポート連絡先。',
        );
    } else if (name === 'chapter-02.mdx') {
      for (const [id, section] of restoredSections) {
        const alias = new GithubSlugger().slug(section.title);
        const anchor = `<span id="section-${id}"></span>`;
        mdx = replaceUnique(
          mdx,
          anchor,
          `<span id="${alias}"></span>\n${anchor}`,
        );
      }
      mdx = referenceVideos(mdx);
      mdx = mdx.replace(
        /「Throttle Setting \(Trigger\)」メニューでRatioをForward 100: Brake 0に設定している場合、ブレーキ側は動作しません。/,
        'Forward 100: Brake 0の制動条件は、この節と2.4.9の記載が一致していないため保留します。',
      );
    }
    mdx = mdx.replaceAll(
      /RSSI値が0から-30dBmの範囲であれば正常です。値が0に近いほど信号は強くなります(?:（下図参照）)?。/g,
      rssiCrossReference,
    );
    assert.ok(
      mdx.includes('status: draft\n') &&
        mdx.includes('content: noindex, nofollow'),
    );
    const title = mdx.match(/^title: (.+)$/m)[1];
    const target = chapter ? `${route}/${name}` : `${route}/index.mdx`;
    files.set(join('src/content/docs', target), mdx);
    items.push({ slug: `${route}${chapter}`, label: title });
    pages.push({
      route: `/${route}${chapter}/`,
      source_mdx_sha256: digest,
      mdx_sha256: sha(mdx),
    });
  }
  assert.deepEqual(applied, revisedSections);
  const receipt = {
    model: 'RC8X Full',
    publication_readiness: 'WEB_HOLD',
    publication_status: 'UNPUBLISHED',
    source: { file: originalPdf, sha256: originalSha, physical_pages: 82 },
    reused_review: {
      file: previousReview,
      sha256: previousReviewSha,
      line_endings: 'CRLF',
    },
    editor_sources: editorSources,
    revised_sections: [...applied],
    pages,
  };
  files.set(
    '.superpowers/rc8x-full-withheld-receipt.json',
    JSON.stringify(receipt, null, 2) + '\n',
  );
  return { files, sidebar: { slug: fullSlug, label: 'RC8X Full', items } };
}
