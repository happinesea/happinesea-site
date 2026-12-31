import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { collectHeadings } from './rc8x-full-review.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');
const figures = (text) => {
  const tags = [...text.matchAll(/<Manual(?:Figure|Icon)\b[^>]*\/>/g)];
  assert.equal(
    [...text.matchAll(/<Manual(?:Figure|Icon)\b/g)].length,
    tags.length,
    'Unsupported figure component form',
  );
  assert.doesNotMatch(
    text,
    /<\/Manual(?:Figure|Icon)\b/,
    'Unsupported closing figure component',
  );
  return tags.map(([tag]) => ({
    tag,
    id: tag.match(/\bfigureId="([^"]+)"/)?.[1],
    path: tag.match(/\bsrc="([^"]+)"/)?.[1],
  }));
};

// This partial projection is for local review only. Completing a few sections
// cannot qualify the entire manual or remove any publication hold.
export function projectRc8xHolds(pages, holdMap, { reviewOnly = false } = {}) {
  assert.ok(
    reviewOnly,
    'RC8X hold projection is review-only until scope closure',
  );
  assert.equal(
    holdMap.scope_complete,
    false,
    'Use a separately accepted release gate for complete scope',
  );
  const rules = new Map(
    holdMap.sections.map((rule) => [rule.section_id, rule]),
  );
  assert.equal(rules.size, holdMap.sections.length, 'Duplicate hold section');
  const applied = new Set();
  const pagePatchesApplied = new Set();
  const removed = [];
  const projected = pages.map((page) => {
    const source = page.mdx.replaceAll('\r\n', '\n');
    const boundaries = [
      ...source.matchAll(/^<span id="section-([\d.]+)"><\/span>$/gm),
    ];
    const headings = collectHeadings(source);
    const hiddenHeadingIds = new Set();
    const retainedHeadings = [];
    const edits = [];
    for (const [index, boundary] of boundaries.entries()) {
      const rule = rules.get(boundary[1]);
      if (!rule) continue;
      if (rule.document)
        assert.equal(rule.document, page.file, 'Hold rule document changed');
      assert.ok(!applied.has(boundary[1]), 'Repeated hold section');
      const start = boundary.index;
      const end = boundaries[index + 1]?.index ?? source.length;
      const original = source.slice(start, end);
      assert.equal(
        sha(original),
        rule.original_block_sha256,
        'Original hold block changed',
      );
      const originalFigures = figures(original);
      assert.ok(
        originalFigures.every((f) => f.id && f.path),
        'Unbound source figure',
      );
      const figureIds = originalFigures.map((f) => f.id);
      const retainedIds = rule.retained_figure_ids ?? [];
      const retained = new Set(retainedIds);
      if (retainedIds.length)
        assert.ok(
          Array.isArray(rule.retained_asset_paths),
          'Retained asset paths required',
        );
      if (rule.document)
        assert.ok(
          Array.isArray(rule.held_asset_paths),
          'Held asset paths required',
        );
      assert.equal(
        retained.size,
        retainedIds.length,
        'Duplicate retained figure',
      );
      assert.equal(
        new Set(figureIds).size,
        figureIds.length,
        'Duplicate source figure',
      );
      assert.deepEqual(
        figureIds.filter((id) => !retained.has(id)),
        rule.held_figure_ids,
        'Held figure inventory changed',
      );
      assert.ok(
        retainedIds.every((id) => figureIds.includes(id)),
        'Unknown retained figure',
      );
      const retainedFigures = figures(rule.replacement_ja);
      assert.deepEqual(
        retainedFigures.map((f) => f.id),
        retainedIds,
        'Retained figure inventory changed',
      );
      for (const f of retainedFigures)
        assert.equal(
          f.tag,
          originalFigures.find((old) => old.id === f.id)?.tag,
          'Retained figure changed',
        );
      for (const [idsForScope, paths, label] of [
        [rule.held_figure_ids, rule.held_asset_paths, 'Held'],
        [retainedIds, rule.retained_asset_paths, 'Retained'],
      ])
        if (paths)
          assert.deepEqual(
            idsForScope.map(
              (id) => originalFigures.find((f) => f.id === id)?.path,
            ),
            paths,
            `${label} asset inventory changed`,
          );
      assert.doesNotMatch(
        rule.replacement_ja,
        /<(?:img|iframe|video|audio|ManualVideo)\b|!\[/,
        'Unbound replacement media',
      );
      const primary = original.match(/^#{2,6} .+$/m);
      assert.ok(primary, 'Held section has no heading');
      // Some reviewed aliases precede the next section's numbered anchor.
      // Keep that trailing group at the boundary, not above this held section.
      const trailing =
        original.match(/\n((?:<span\b[^>]*><\/span>\s*)+)$/)?.[1] ?? '';
      const markerBody = trailing
        ? original.slice(0, -trailing.length)
        : original;
      const markers = [
        ...markerBody.matchAll(/<span\b[^>]*\bid="([^"]+)"[^>]*><\/span>/g),
      ];
      const ids = new Set(markers.map((m) => m[1]));
      const kept = markers.map((m) => m[0]);
      const retainedHeadingIds = new Set(rule.retained_heading_ids ?? []);
      const seenRetainedHeadings = new Set();
      for (const heading of headings.filter(
        (h) => start <= h.offset && h.offset < end,
      )) {
        if (heading.offset === start + primary.index) continue;
        if (retainedHeadingIds.has(heading.id)) {
          assert.ok(
            !ids.has(heading.id),
            'Retained heading collides with explicit alias',
          );
          retainedHeadings.push({
            id: heading.id,
            section: boundary[1],
            line: source.slice(heading.offset).split('\n')[0],
          });
          seenRetainedHeadings.add(heading.id);
          continue;
        }
        hiddenHeadingIds.add(heading.id);
        if (!ids.has(heading.id)) {
          kept.push(`<span id="${heading.id}"></span>`);
          ids.add(heading.id);
        }
      }
      assert.deepEqual(
        [...seenRetainedHeadings].sort(),
        [...retainedHeadingIds].sort(),
        'Unknown retained heading',
      );
      for (const marker of rule.replacement_ja.matchAll(
        /<span\b[^>]*\bid="([^"]+)"/g,
      ))
        assert.ok(
          !ids.has(marker[1]),
          'Replacement duplicates a preserved marker',
        );
      for (const figureId of figureIds) {
        if (!ids.has(figureId)) {
          kept.push(`<span id="${figureId}"></span>`);
          ids.add(figureId);
        }
      }
      edits.push({
        start,
        end,
        replacement:
          kept.join('\n') +
          '\n\n' +
          primary[0] +
          '\n\n:::caution[操作・依存図の公開保留]\nこの節の操作手順と依存する図は掲載していません。適用条件が確認できるまで、設定・接続・通電・試験を実行しないでください。\n:::\n\n' +
          rule.replacement_ja.trim() +
          '\n\n' +
          trailing,
      });
      removed.push(...rule.held_figure_ids);
      applied.add(boundary[1]);
    }
    let mdx = source;
    for (const edit of edits.reverse())
      mdx = mdx.slice(0, edit.start) + edit.replacement + mdx.slice(edit.end);
    for (const patch of (holdMap.page_replacements ?? []).filter(
      (p) => p.document === page.file,
    )) {
      assert.equal(
        sha(page.mdx),
        patch.original_page_sha256,
        'Original page replacement changed',
      );
      assert.equal(
        page.file,
        'back-matter.mdx',
        'Page replacements are restricted to back matter',
      );
      assert.equal(
        boundaries.length,
        0,
        'Page replacements cannot alter numbered sections',
      );
      assert.equal(
        source.split(patch.before).length,
        2,
        'Missing original paragraph boundary',
      );
      const paragraphAt = source.indexOf(patch.before);
      assert.ok(
        paragraphAt === 0 || source.slice(0, paragraphAt).endsWith('\n\n'),
        'Page replacement must start at a paragraph',
      );
      const afterParagraph = source.slice(paragraphAt + patch.before.length);
      assert.ok(
        !afterParagraph || afterParagraph.startsWith('\n\n'),
        'Page replacement must end at a paragraph',
      );
      assert.doesNotMatch(
        patch.before + '\n' + patch.replacement_ja,
        /[<>]|^#{1,6}\s|^:::/m,
        'Page replacement must be plain paragraph text',
      );
      for (const paragraph of [patch.before, patch.replacement_ja]) {
        assert.doesNotMatch(
          paragraph,
          /\n[\t ]*\n/,
          'Page replacement cannot span paragraphs',
        );
        assert.doesNotMatch(
          paragraph,
          /[\r\n]/,
          'Page replacement must be a single line',
        );
      }
      assert.equal(
        mdx.split(patch.before).length,
        2,
        'Missing or repeated page replacement boundary',
      );
      assert.ok(patch.before && patch.replacement_ja, 'Empty page replacement');
      assert.notEqual(
        patch.before,
        patch.replacement_ja,
        'Unchanged page replacement',
      );
      assert.equal(
        figures(patch.replacement_ja).length,
        0,
        'Unbound page replacement figure',
      );
      assert.doesNotMatch(
        patch.replacement_ja,
        /<(?:img|iframe|video|audio|ManualVideo)\b|!\[/,
        'Unbound page replacement media',
      );
      mdx = mdx.replace(patch.before, patch.replacement_ja);
      pagePatchesApplied.add(patch);
    }
    const newHeadingIds = new Set(
      collectHeadings(mdx).map((heading) => heading.id),
    );
    for (const id of hiddenHeadingIds)
      assert.ok(
        !newHeadingIds.has(id),
        `Held heading anchor would shadow another heading: ${id}`,
      );
    for (const old of retainedHeadings) {
      const heading = collectHeadings(mdx).find((h) => h.id === old.id);
      assert.ok(heading, 'Retained heading disappeared');
      assert.equal(
        mdx.slice(heading.offset).split('\n')[0],
        old.line,
        'Retained heading changed',
      );
      const priorSections = [
        ...mdx
          .slice(0, heading.offset)
          .matchAll(/^<span id="section-([\d.]+)"><\/span>$/gm),
      ];
      assert.equal(
        priorSections.at(-1)?.[1],
        old.section,
        'Retained heading moved to another section',
      );
    }
    const explicitIds = [...mdx.matchAll(/\bid=(["'])([^"']+)\1/g)].map(
      (m) => m[2],
    );
    assert.equal(
      new Set(explicitIds).size,
      explicitIds.length,
      'Duplicate projected page marker',
    );
    for (const id of explicitIds)
      assert.ok(
        !newHeadingIds.has(id),
        'Projected marker shadows a natural heading: ' + id,
      );
    return { ...page, mdx };
  });
  assert.equal(applied.size, rules.size, 'Some hold sections were not found');
  assert.equal(
    pagePatchesApplied.size,
    (holdMap.page_replacements ?? []).length,
    'Some page replacements were not found',
  );
  return {
    pages: projected,
    applied_sections: [...applied],
    removed_figure_ids: removed,
    publication_readiness: 'WEB_HOLD',
    scope_complete: false,
    production_eligible: false,
  };
}
