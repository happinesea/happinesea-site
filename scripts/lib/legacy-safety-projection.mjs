import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, readdir, stat, unlink } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import projection from '../../src/data/legacy-safety-projection-rc8x.json' with { type: 'json' };
import qualified from '../../docs/rc8x-qualified-release-dec31.json' with { type: 'json' };

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function assertBasis() {
  assert.equal(qualified.source_revision, projection.basis.source_revision);
  assert.equal(qualified.hold_map_sha256, projection.basis.hold_map_sha256);
  assert.equal(qualified.source_sha256, projection.basis.source_sha256);
  assert.ok(
    projection.basis.sections.every((id) =>
      qualified.applied_sections.includes(id),
    ),
  );
}

export function projectLegacySafetyHtml(page, rewriteRoute = (route) => route) {
  if (
    page.id !== projection.page.id &&
    page.target_route !== projection.page.route
  )
    return page.content_html;
  assertBasis();
  assert.equal(page.id, projection.page.id);
  assert.equal(page.target_route, projection.page.route);
  assert.equal(page.canonical, projection.page.canonical);
  assert.equal(page.title, projection.page.title);
  assert.equal(page.source_body_sha256, projection.page.source_body_sha256);
  assert.equal(
    sha(page.content_html),
    projection.page.content_html_sha256,
    'Legacy safety source body changed',
  );
  assert.ok(!page.hero, 'Unexpected separate legacy guide image');
  const link = rewriteRoute('/manuals/rc8x/chapter-02/');
  return `<aside data-legacy-safety-hold="${projection.id}" aria-label="${projection.notice_title}"><h2>${projection.notice_title}</h2>${projection.notice_paragraphs.map((p) => `<p>${p}</p>`).join('')}<p><a href="${link}#section-2.8.2">RC8X日本語取扱説明書の掲載範囲と注意事項</a></p></aside>`;
}

// Preserve the original snapshot; add publication metadata only to its build view.
export function legacySafetySnapshot(snapshot) {
  assert.equal(
    snapshot.pages.filter((p) => p.id === projection.page.id).length,
    1,
  );
  projectLegacySafetyHtml(
    snapshot.pages.find((p) => p.id === projection.page.id),
  );
  const assets = snapshot.assets.map((asset) => {
    if (asset.target_route !== projection.original_asset.route) return asset;
    assert.equal(asset.sha256, projection.original_asset.sha256);
    return {
      ...asset,
      publication_status: 'BLOCKED_SAFETY_REVIEW',
      safety_projection: projection.id,
    };
  });
  assert.equal(
    assets.filter((a) => a.safety_projection === projection.id).length,
    1,
  );
  return { ...snapshot, assets };
}

function containedFile(directory, route) {
  assert.ok(
    route.startsWith('/') &&
      !route.includes('\\') &&
      !route.split('/').includes('..'),
  );
  const path = resolve(directory, '.' + route);
  assert.ok(
    path.startsWith(resolve(directory) + sep),
    'Legacy safety path escaped output',
  );
  return path;
}

// Astro copies public/ before this finalization gate. Raw source bytes remain in
// Git/public for traceability, but all proven poster URLs and exact-byte aliases
// are removed from the deployable output after source identity is checked.
export async function withholdLegacySafetyAssets(dist, publicDirectory) {
  assertBasis();
  const raw = await readFile(
    containedFile(publicDirectory, projection.original_asset.route),
  );
  assert.equal(raw.length, projection.original_asset.bytes);
  assert.equal(
    sha(raw),
    projection.original_asset.sha256,
    'Legacy safety source asset changed',
  );
  for (const ambiguous of projection.ambiguous_observed_paths) {
    try {
      await access(containedFile(dist, ambiguous.route));
      throw new Error(
        `Unreviewed legacy image variant present: ${ambiguous.route}`,
      );
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const removals = new Set();
  for (const route of projection.blocked_paths) {
    const path = containedFile(dist, route);
    try {
      const bytes = await readFile(path);
      if (route === projection.original_asset.route)
        assert.equal(
          sha(bytes),
          projection.original_asset.sha256,
          'Legacy safety copied asset changed',
        );
      removals.add(path);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  async function scan(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) await scan(path);
      else if (
        entry.isFile() &&
        (await stat(path)).size === raw.length &&
        sha(await readFile(path)) === projection.original_asset.sha256
      )
        removals.add(path);
    }
  }
  await scan(dist);
  for (const path of removals) {
    assert.ok(path.startsWith(resolve(dist) + sep));
    await unlink(path);
  }
  for (const route of projection.blocked_paths)
    await assert.rejects(access(containedFile(dist, route)), {
      code: 'ENOENT',
    });
  return [...removals];
}
