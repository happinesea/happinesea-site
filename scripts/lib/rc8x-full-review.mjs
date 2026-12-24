import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
const manuscripts = {
  'full-electrical-holds-reaudit-r1.md':
    'd6cfa0e3dbdadd82d021905763a17665fac481fca621a4615387cb8f2e067c15',
  'full-controls-holds-reaudit-r1.md':
    '56bd5bda45b30304dca1b7a95bd44dd00d63d561438d8c5eaaa07acfd96b5a47',
  'full-installation-firmware-reaudit-r1.md':
    '40c0263c53f5e21b6011f63664ded7675cbaf84051a02ca60933ab5187846d21',
  'full-mechanics-reaudit-r1.md':
    'bb0aa2082e15ab324570f11249e7d126f96aca90098cbcbceac48b74d2f48d6d',
};

const revisedSections = new Set([
  '1.2.8.1',
  '1.2.8.2',
  '1.3.1',
  '1.3.4',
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
]);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const normalize = (text) => text.replaceAll('\r\n', '\n');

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
    if (!revisedSections.has(id)) continue;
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

function collectHeadings(source) {
  const slugger = new GithubSlugger();
  return Array.from(source.matchAll(/^#{1,6} (.+)$/gm), (match) => ({
    id: slugger.slug(match[1].replace(/[*`]/g, '').trim()),
    offset: match.index,
  }));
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

export async function buildRc8xFullReview(upstream, includeQuick) {
  const source = await readFile(join(upstream, originalPdf));
  assert.equal(sha(source), originalSha, 'RC8X Full original PDF changed');
  const review = JSON.parse(
    await fixedText(join(upstream, previousReview), previousReviewSha, true),
  );
  for (const [file, hash] of Object.entries(review.canonical_files)) {
    await fixedText(join(upstream, file), hash, true);
  }
  const replacements = new Map();
  const editorSources = [];
  for (const [name, hash] of Object.entries(manuscripts)) {
    const file = `manuals/rc8x/ja/${name}`;
    applyDraftSections(
      replacements,
      await fixedText(join(upstream, file), hash),
    );
    editorSources.push({ file, sha256: hash });
  }
  assert.deepEqual(new Set(replacements.keys()), revisedSections);
  const files = new Map();
  const items = [];
  const pages = [];
  const applied = new Set();
  for (const [file, digest] of Object.entries(review.site_files)) {
    const name = basename(file);
    const chapter =
      name === 'index.mdx' ? '' : `/${name.replace(/\.mdx$/, '')}`;
    let mdx = moveHeldSections(
      await fixedText(file, digest),
      replacements,
      applied,
    )
      .replace(/^slug: manuals\/rc8x.*$/m, `slug: ${route}${chapter}`)
      .replace(/^status: manufacturer_review$/m, 'status: draft')
      .replace(/^(import [^\n]+ from ['"])(\.\.\/)/gm, '$1../$2')
      .replace('(../../radiolink/rc8x/)', '(/radiolink/rc8x/)')
      .replace(
        /^((?:import [^\n]+\n)+)\n/m,
        '$1\n:::caution[レビュー用・操作案内の公開保留]\n版と条件が未確認のため、この候補を根拠に送信機や受信機を設定・操作しないでください。\n:::\n\n',
      )
      .replaceAll(
        /RSSI値が0から-30dBmの範囲であれば正常です。値が0に近いほど信号は強くなります(?:（下図参照）)?。/g,
        rssiCrossReference,
      );
    if (name === 'index.mdx') {
      mdx = mdx
        .replace(/^status: draft$/m, 'status: draft\nprev: false')
        .replace(/^title: .+$/m, 'title: RC8X 日本語取扱説明書（Full）')
        .replace(
          /\[[^\n\]]+\](\(\.\/chapter-0[12]\/#section-([\d.]+)\))/g,
          (entry, href, id) =>
            replacements.has(id)
              ? `[${replacements.get(id).title}]${href}`
              : entry,
        );
      if (includeQuick)
        mdx = mdx.replace(
          /^## /m,
          '[RC8X Quickへ](../rc8x-quick-reference/)\n\n## ',
        );
    } else if (name === 'back-matter.mdx') {
      mdx = mdx.replace(/^status: draft$/m, 'status: draft\nnext: false');
    } else if (name === 'chapter-02.mdx') {
      mdx = mdx.replace(
        /「Throttle Setting \(Trigger\)」メニューでRatioをForward 100: Brake 0に設定している場合、ブレーキ側は動作しません。/,
        'Forward 100: Brake 0の制動条件は、この節と2.4.9の記載が一致していないため保留します。',
      );
    }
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
