import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { basename, join, resolve } from 'node:path';

const root = process.argv[2];
if (!root || process.env.CI || process.env.PUBLICATION_MODE === 'production')
  throw new Error(
    'Usage in local staging: node scripts/import-manual-fidelity-preview.mjs <RadiolinkManual worktree>',
  );

const upstream = resolve(root);
const drafts = join(upstream, 'manuals/web-remaining/full-source-drafts');
const docs = 'src/content/docs/manuals/fidelity-preview';
const assets = 'public/assets/manual-fidelity-preview';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function verify(bytes, expected, label) {
  if (!/^[a-f0-9]{64}$/.test(expected) || sha(bytes) !== expected)
    throw new Error(`SHA mismatch: ${label}`);
  return bytes;
}
const rows = ['manifest.json', 'earlier-batches.json'].flatMap(
  (name) => read(join(drafts, name)).drafts,
);
const t16d = existsSync(join(drafts, 't16d.json'))
  ? read(join(drafts, 't16d.json'))
  : null;
if (t16d)
  rows.push({
    ...t16d,
    slug: 't16d',
    units: t16d.unit_ids.length,
    figure_placements: t16d.figures.length,
  });
if (new Set(rows.map((row) => row.slug)).size !== rows.length)
  throw new Error('Duplicate preview slug');

const manifests = new Map();
for (const entry of readdirSync(join(upstream, 'manuals'), {
  withFileTypes: true,
})) {
  if (!entry.isDirectory()) continue;
  const dir = join(upstream, 'manuals', entry.name, 'web-ja-v1');
  if (!existsSync(join(dir, 'manifest.json'))) continue;
  const manifest = read(join(dir, 'manifest.json'));
  manifests.set(manifest.canonical_sha256, { dir, manifest });
}

const outputs = new Map();
const counts = [];
for (const row of rows) {
  const { slug } = row;
  if (!/^[a-z0-9-]+$/.test(slug))
    throw new Error(`Invalid preview slug: ${slug}`);
  const mdx = verify(
    readFileSync(join(drafts, `${slug}.mdx`)),
    row.mdx_sha256,
    slug,
  ).toString('utf8');
  if (
    !mdx.includes('status: draft\n') ||
    !mdx.includes('content: noindex, nofollow')
  )
    throw new Error(`Missing draft controls: ${slug}`);
  const scope = manifests.get(row.canonical_sha256);
  const figures = slug === 't16d' ? t16d.figures : scope.manifest.figures;
  let embedded;
  if (slug === 't16d') {
    const dir = join(upstream, 'manuals/t16d');
    const receipt = read(join(dir, 'release-review-receipt-r4.json'));
    verify(
      readFileSync(join(dir, 'canonical-manifest-r6.json')),
      row.canonical_sha256,
      slug,
    );
    const html = verify(
      readFileSync(join(dir, 'manual-source-layout-r4.html')),
      receipt.sha256['manual-source-layout-r4.html'],
      slug,
    ).toString('utf8');
    embedded = new Map(
      Array.from(html.matchAll(/<img [^>]+>/g), ([tag]) => [
        /(?:id|alt)="(t16d-figure-[\d-]+)"/.exec(tag)?.[1],
        /data:image\/png;base64,([A-Za-z0-9+/=]+)/.exec(tag)?.[1],
      ]),
    );
  } else {
    verify(
      readFileSync(join(scope.dir, 'canonical.json')),
      row.canonical_sha256,
      slug,
    );
  }
  const paths = new Map(
    figures.map((figure) => [basename(figure.path), figure]),
  );
  const images = Array.from(
    mdx.matchAll(
      /<ManualFigure src="\/assets\/radiolink\/[^/]+\/web-ja-v1\/([^"/]+)"/g,
    ),
    (match) => match[1],
  );
  if (images.length !== row.figure_placements)
    throw new Error(`Figure count mismatch: ${slug}`);
  for (const name of images) {
    const figure = paths.get(name);
    const bytes = embedded
      ? Buffer.from(embedded.get(figure.figure_id), 'base64')
      : readFileSync(join(scope.dir, figure.path));
    outputs.set(
      join(assets, slug, name),
      verify(bytes, figure.sha256, figure.figure_id),
    );
  }
  const page = mdx
    .replace(
      /^slug: manuals\/[^\r\n]+/m,
      `slug: manuals/fidelity-preview/${slug}`,
    )
    .replaceAll('../../../../components/', '../../../../../components/')
    .replaceAll('../../../../lib/', '../../../../../lib/')
    .replace(
      /\/assets\/radiolink\/[^/]+\/web-ja-v1\//g,
      `/assets/manual-fidelity-preview/${slug}/`,
    );
  outputs.set(join(docs, slug, 'index.mdx'), page);
  counts.push({ slug, units: row.units, figurePlacements: images.length });
}
for (const [path, content] of outputs) {
  mkdirSync(resolve(path, '..'), { recursive: true });
  writeFileSync(path, content);
}
mkdirSync('.superpowers', { recursive: true });
writeFileSync(
  '.superpowers/manual-fidelity-preview.json',
  JSON.stringify(counts, null, 2),
);
console.log(`Imported ${counts.length} local-only manual previews.`);
