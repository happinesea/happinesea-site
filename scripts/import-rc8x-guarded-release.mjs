import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { buildGuardedRelease } from './lib/manual-guarded-release.mjs';
import { prepareRc8xGuardedPublication } from './lib/rc8x-guarded-publication.mjs';

assert.ok(process.argv[2], 'Expected RadiolinkManual upstream path');
const prepared = await prepareRc8xGuardedPublication(process.argv[2]);
const candidate = buildGuardedRelease({
  ...prepared,
  pages: prepared.pages.map((page) => ({
    ...page,
    mdx: prepared.transformPage(page.mdx),
  })),
});
// RC8X already uses flat chapter files. Replace those exact files rather than
// creating a second document with the same slug under chapter/index.mdx.
for (const chapter of ['chapter-01', 'chapter-02', 'back-matter']) {
  const nested = `src/content/docs/manuals/rc8x/${chapter}/index.mdx`;
  const flat = `src/content/docs/manuals/rc8x/${chapter}.mdx`;
  const mdx = candidate.files.get(nested);
  assert.equal(typeof mdx, 'string', 'Missing generated RC8X chapter');
  const normalized = mdx
    .replace(
      /(?:\.\.\/)+components\/manuals\//g,
      '../../../../components/manuals/',
    )
    .replace(/(?:\.\.\/)+lib\/urls/g, '../../../../lib/urls');
  candidate.files.delete(nested);
  candidate.files.set(flat, normalized);
  candidate.releases.find(
    (entry) => entry.route === `/manuals/rc8x/${chapter}/`,
  ).mdx_sha256 = (await import('node:crypto'))
    .createHash('sha256')
    .update(normalized)
    .digest('hex');
}
const registryPath = 'src/data/manuals/guarded-manual-releases.json';
const registry = JSON.parse(await readFile(registryPath, 'utf8'));
const registration = {
  ...prepared.release,
  product_id: 'rc8x',
  route: '/manuals/rc8x/',
  product_route: '/radiolink/rc8x/',
  model: 'RC8X',
  title: prepared.pages[0].title,
  mdx_sha256: candidate.releases[0].mdx_sha256,
  release_pages: candidate.releases.map((entry, i) => ({
    ...entry,
    title: prepared.pages[i].title,
  })),
};
registry.manuals = registry.manuals.filter(
  (entry) => entry.product_id !== 'rc8x',
);
registry.manuals.push(registration);
const initialPath = 'src/data/manuals/initial-release.json';
const initial = JSON.parse(await readFile(initialPath, 'utf8'));
const routes = new Set(candidate.releases.map((entry) => entry.route));
const updated = [
  ...initial.filter((entry) => !routes.has(entry.route)),
  ...candidate.releases,
];
assert.equal(new Set(updated.map((entry) => entry.route)).size, updated.length);
candidate.files.set(registryPath, JSON.stringify(registry, null, 2) + '\n');
candidate.files.set(initialPath, JSON.stringify(updated, null, 2) + '\n');
const artifactRoot = '.superpowers/rc8x-publication-candidate';
candidate.files.set(
  join(artifactRoot, 'canonical-snapshot.md'),
  prepared.canonicalSnapshot,
);
candidate.files.set(
  join(artifactRoot, 'provenance.json'),
  JSON.stringify({ ...prepared.provenance, release: registration }, null, 2) +
    '\n',
);
// Source, QA, route and legacy-anchor checks complete before any write.
for (const [file, bytes] of candidate.files) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
}
console.log(
  JSON.stringify({ routes: [...routes], release: prepared.release }, null, 2),
);
