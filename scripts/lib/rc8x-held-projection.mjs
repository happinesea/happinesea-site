import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { collectHeadings } from './rc8x-full-review.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');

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
  const removed = [];
  const projected = pages.map((page) => {
    const source = page.mdx.replaceAll('\r\n', '\n');
    const boundaries = [
      ...source.matchAll(/^<span id="section-([\d.]+)"><\/span>$/gm),
    ];
    const headings = collectHeadings(source);
    const hiddenHeadingIds = new Set();
    const edits = [];
    for (const [index, boundary] of boundaries.entries()) {
      const rule = rules.get(boundary[1]);
      if (!rule) continue;
      assert.ok(!applied.has(boundary[1]), 'Repeated hold section');
      const start = boundary.index;
      const end = boundaries[index + 1]?.index ?? source.length;
      const original = source.slice(start, end);
      assert.equal(
        sha(original),
        rule.original_block_sha256,
        'Original hold block changed',
      );
      const figureIds = [...original.matchAll(/figureId="([^"]+)"/g)].map(
        (m) => m[1],
      );
      assert.deepEqual(
        figureIds,
        rule.held_figure_ids,
        'Held figure inventory changed',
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
      for (const heading of headings.filter(
        (h) => start <= h.offset && h.offset < end,
      )) {
        if (heading.offset === start + primary.index) continue;
        hiddenHeadingIds.add(heading.id);
        if (!ids.has(heading.id)) {
          kept.push(`<span id="${heading.id}"></span>`);
          ids.add(heading.id);
        }
      }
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
      removed.push(...figureIds);
      applied.add(boundary[1]);
    }
    let mdx = source;
    for (const edit of edits.reverse())
      mdx = mdx.slice(0, edit.start) + edit.replacement + mdx.slice(edit.end);
    const newHeadingIds = new Set(
      collectHeadings(mdx).map((heading) => heading.id),
    );
    for (const id of hiddenHeadingIds)
      assert.ok(
        !newHeadingIds.has(id),
        `Held heading anchor would shadow another heading: ${id}`,
      );
    return { ...page, mdx };
  });
  assert.equal(applied.size, rules.size, 'Some hold sections were not found');
  return {
    pages: projected,
    applied_sections: [...applied],
    removed_figure_ids: removed,
    publication_readiness: 'WEB_HOLD',
    scope_complete: false,
    production_eligible: false,
  };
}
