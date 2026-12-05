import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { verifyExistingJapaneseManuals } from '../../scripts/lib/existing-ja-manuals.mjs';
import {
  headingText,
  renderSemanticSection,
  semanticMarkdown,
  pageHeading,
  verifySemanticStructure,
  semanticHeadingPunctuation,
} from '../../scripts/lib/manual-semantic-structure.mjs';
import { createHash } from 'node:crypto';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import { manualChapters } from '../../scripts/lib/manual-navigation.mjs';

const root = new URL('../../', import.meta.url);
const inventory = JSON.parse(
  readFileSync(new URL('src/data/manuals/existing-ja.json', root)),
);

test('source pages are evidence segments, never the semantic section hierarchy', () => {
  const manual = inventory.manuals.find((entry) => entry.product === 'rc8x');
  assert(manual.semantic_sections?.length, 'reviewed semantic outline missing');
  const receiver = manual.semantic_sections.find(
    (section) => section.title === 'R8FG 受信機',
  );
  assert(receiver);
  assert(
    !manual.semantic_sections.some((section) =>
      /原資料|[（(]\d+ページ[）)]/.test(section.title ?? ''),
    ),
  );
  const all = manual.semantic_sections.flatMap((section) => section.blocks);
  assert(all.some((block) => block.source_section === 'section-009'));
  assert(
    manual.sections.find((section) => section.id === 'section-009')
      .source_locator.page === 9,
  );
});

test('heading checks reject physical-page containers but allow page references in prose', () => {
  for (const title of [
    '原資料（9ページ）',
    '原資料 10ページ',
    'RC8X（1ページ）',
    '取扱説明書(12ページ)',
    'ページ 9',
  ])
    assert(pageHeading.test(title));
  assert(!pageHeading.test('設定方法（詳細は9ページを参照）'));
  const html = '<p>詳細は原資料の9ページを参照してください。</p>';
  const manual = {
    id: 'prose',
    sources: [{ path: 'manual.pdf', sha256: 'a'.repeat(64) }],
    sections: [
      {
        id: 'source-1',
        content_html: html,
        source_locator: { file: 'manual.pdf', page: 9 },
      },
    ],
    semantic_sections: [
      {
        id: 'intro',
        title: null,
        blocks: [{ source_section: 'source-1', start: 0, end: html.length }],
      },
    ],
  };
  verifySemanticStructure(manual);
  assert(renderSemanticSection(manual, 'intro').includes(html));
  manual.sections[0].content_html = '<h3>原資料（9ページ）</h3>';
  manual.semantic_sections[0].blocks[0].end =
    manual.sections[0].content_html.length;
  assert.throws(
    () => verifySemanticStructure(manual),
    /Page-derived source heading/,
  );
});

test('publication gate rejects page placeholders and lost source ranges', () => {
  for (const mutation of ['title', 'coverage']) {
    const candidate = globalThis.structuredClone(inventory);
    const manual = candidate.manuals.find((entry) => entry.product === 'rc8x');
    assert(
      manual.semantic_sections?.length,
      'reviewed semantic outline missing',
    );
    if (mutation === 'title')
      manual.semantic_sections[1].title = '原資料（9ページ）';
    if (mutation === 'coverage') manual.semantic_sections.at(-1).blocks.pop();
    assert.throws(
      () => verifyExistingJapaneseManuals(candidate, new URL('public/', root)),
      /semantic|source range/i,
    );
  }
});

test('all six semantic outlines preserve every original reading segment, source locator, table, figure and anchor', () => {
  const baseline = JSON.parse(
    readFileSync(new URL('tests/fixtures/manual-semantic-baseline.json', root)),
  );
  const rc6gsReview = JSON.parse(
    readFileSync(new URL('tests/fixtures/rc6gs-publication-review.json', root)),
  );
  const bymeDOfficialFigures = JSON.parse(
    readFileSync(new URL('tests/fixtures/byme-d-official-figures.json', root)),
  );
  const bymeDReview = JSON.parse(
    readFileSync(new URL('tests/fixtures/byme-d-safety-review.json', root)),
  );
  const bymeAReview = JSON.parse(
    readFileSync(new URL('tests/fixtures/byme-a-safety-review.json', root)),
  );
  for (const manual of inventory.manuals) {
    const previous = baseline.manuals.find((entry) => entry.id === manual.id);
    for (const key of [
      'sections',
      'sources',
      'assets',
      'technical_changes',
      'safety_review',
      'publication_status',
      'knowledge_status',
    ])
      assert.equal(
        createHash('sha256')
          .update(JSON.stringify(manual[key] ?? null))
          .digest('hex'),
        bymeDOfficialFigures[manual.id]?.[key] ??
          bymeAReview[manual.id]?.[key] ??
          bymeDReview[manual.id]?.[key] ??
          rc6gsReview[manual.id]?.[key] ??
          previous.hashes[key],
        `${manual.id} changed ${key}`,
      );
    if (manual.publication_status !== 'publication_copy') continue;
    verifyExistingJapaneseManuals(inventory, new URL('public/', root));
    const original = manual.sections
      .map((source) => source.content_html)
      .join('\n');
    const rendered = manual.semantic_sections
      .map(
        (section) =>
          (section.heading
            ? `<h${section.depth} id="${section.id}">${section.title}</h${section.depth}>`
            : '') + renderSemanticSection(manual, section.id),
      )
      .join('\n');
    for (const id of previous.compatibility_anchors ?? [])
      assert(
        rendered.includes(`id="${id}"`) ||
          semanticMarkdown(manual).includes(`id="${id}"`),
        `${manual.id} lost published heading anchor ${id}`,
      );
    const normalize = (html) =>
      headingText(
        html.replace(
          /<figcaption>(?:図版・配置の原資料（\d+ページ）|図版)<\/figcaption>/g,
          '',
        ),
      ).replace(/\s/g, '');
    assert.equal(
      normalize(rendered),
      normalize(original),
      `${manual.id} content loss/reordering`,
    );
    for (const pattern of [/<table\b/g, /<figure\b/g, /<img\b/g])
      assert.equal(
        [...rendered.matchAll(pattern)].length,
        [...original.matchAll(pattern)].length,
      );
    for (const match of original.matchAll(/id="([^"]+)"/g))
      assert(rendered.includes(`id="${match[1]}"`));
    const intro = readFileSync(
      new URL(`src/content/docs${manual.route}index.mdx`, root),
      'utf8',
    );
    const chapters = manualChapters(manual);
    const pages = [
      {
        mdx: intro,
        sections: manual.semantic_sections.slice(
          0,
          manual.semantic_sections.indexOf(chapters[0].sections[0]),
        ),
      },
      ...chapters.map((chapter) => ({
        mdx: readFileSync(
          new URL(`src/content/docs${chapter.route.slice(0, -1)}.mdx`, root),
          'utf8',
        ),
        sections: chapter.sections,
        firstHeading: false,
      })),
    ];
    for (const { mdx, sections, firstHeading } of pages) {
      assert(
        mdx
          .replace(/\s/g, '')
          .includes(
            semanticMarkdown(manual, sections, firstHeading).replace(/\s/g, ''),
          ),
        'MDX is stale relative to reviewed semantic outline',
      );
      for (const match of mdx.matchAll(/^#{1,6} (.+)$/gm))
        assert(!pageHeading.test(match[1]));
    }
  }
});

test('Byme-A V2.0 displays source-based corrections without superseded snapshots or the legacy PDF link', () => {
  const manual = inventory.manuals.find(
    (entry) => entry.id === 'repo-byme-a-v2-ja-instruction_manual',
  );
  const rendered = manual.semantic_sections
    .map((section) => renderSemanticSection(manual, section.id))
    .join('\n');
  assert.match(rendered, /機体を地面に置いてから電源を入れ/);
  assert.match(rendered, /3秒を超えて保持/);
  assert.match(rendered, /モーターが1回回転/);
  assert.match(rendered, /直線翼を持つ固定翼機/);
  assert.match(rendered, /機体の回転の角速度を制御/);
  assert.match(rendered, /操作量が小さいと、機体は操作した方向に移動/);
  assert.match(rendered, /補正が不足したり、過大になったり/);
  assert.match(rendered, /雨天時の操作手順は確認が取れるまで案内を保留/);
  assert.doesNotMatch(rendered, /モード1.{0,24}読み替えて/);
  assert.doesNotMatch(rendered, /page-(01|04|07|08|11|13|18|19)\.webp/);
  assert.match(rendered, /page-05\.webp/);
  const officialBySection = [
    ['manual-introduction', ['p1-f2']],
    ['section-004-概要', ['p4-f3']],
    ['section-006-フライトモードの設定', ['p7-f2']],
    ['section-007-校正', ['p7-f3', 'p8-f3', 'p8-f4']],
    ['section-011-topic-2', ['p10-f3']],
    ['section-011-topic-4', ['p12-f3']],
    ['section-017-topic-1', ['p17-f2']],
  ];
  for (const [section, ids] of officialBySection) {
    const html = renderSemanticSection(manual, section);
    for (const id of ids)
      assert.ok(
        html.includes(`official-${id}.`),
        `Missing ${id} in ${section}`,
      );
  }
  assert.equal((rendered.match(/official-p\d+-f\d+\./g) ?? []).length, 9);
  for (const count of [1, 2, 4])
    assert.ok(rendered.includes(`位相変更ボタンを${count}回短押し`));
  const index = readFileSync(
    new URL('src/content/docs/manuals/byme-a-v2/index.mdx', root),
    'utf8',
  );
  assert.ok(!index.includes(manual.download));
  assert.match(index, /訂正前の日本語PDFは、このページでの配布を保留/);
});

test('actual Markdown processor retains exact reviewed punctuation and leaves other pages unchanged', async () => {
  const processor = await createSatteriMarkdownProcessor({
    syntaxHighlight: false,
    hastPlugins: [semanticHeadingPunctuation(inventory.manuals)],
  });
  const input = '### 2.1 "LANGUAGE"言語選択';
  const reviewed = await processor.render(input, {
    frontmatter: { slug: 'manuals/rc4gs-v3' },
  });
  assert.equal(reviewed.metadata.headings[0].text, '2.1 "LANGUAGE"言語選択');
  assert(reviewed.code.includes('2.1 "LANGUAGE"言語選択'));
  const other = await processor.render(input, {
    frontmatter: { slug: 'manuals/rc8x' },
  });
  assert.equal(other.metadata.headings[0].text, '2.1 “LANGUAGE”言語選択');
});
