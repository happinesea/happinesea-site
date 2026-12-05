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
const releaseCandidates = process.argv[3] === '--release-candidates';
const explicitCandidates =
  process.argv[3] === '--candidates' ? process.argv.slice(4) : [];
if (process.argv[3] === '--candidates' && explicitCandidates.length === 0)
  throw new Error('Supply one or more candidate receipt paths');
if (!root || process.env.CI || process.env.PUBLICATION_MODE === 'production')
  throw new Error(
    'Usage in local staging: node scripts/import-manual-fidelity-preview.mjs <RadiolinkManual worktree>',
  );

const upstream = resolve(root);
const drafts = join(upstream, 'manuals/web-remaining/full-source-drafts');
const docs = 'src/content/docs/manuals/fidelity-preview';
const assets = 'public/assets/manual-fidelity-preview';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const packageRoot = '.superpowers/manual-release-candidates';
const publicationRoutes = new Set(
  read('src/data/manuals/initial-release.json').map((entry) => entry.route),
);
const legacyRoutes = new Map([
  ['rc4gsv3', '/manuals/rc4gs-v3/'],
  ['rc6gsv3', '/manuals/rc6gs-v3/'],
  ['t8fb_bt', '/manuals/t8fb/'],
  ['rc8p', '/manuals/rc8p/'],
  ['rc8x', '/manuals/rc8x/'],
]);
const finished = releaseCandidates
  ? read(
      join(upstream, 'manuals/web-remaining/fidelity-product-coverage.json'),
    ).products.filter(
      (product) =>
        product.translation === 'COMPLETE_RECORDED_IN_PRODUCTION_LEDGER',
    )
  : [];
const finishedByCandidate = new Map(
  finished
    .filter((product) => product.web_candidate_sha256)
    .map((product) => [product.web_candidate_sha256, product]),
);
const packaged = [];
const verifiedSources = new Map();
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function verify(bytes, expected, label) {
  if (!/^[a-f0-9]{64}$/.test(expected) || sha(bytes) !== expected)
    throw new Error(`SHA mismatch: ${label}`);
  return bytes;
}
const rows = explicitCandidates.length
  ? []
  : ['manifest.json', 'earlier-batches.json'].flatMap(
      (name) => read(join(drafts, name)).drafts,
    );
const t16d = existsSync(join(drafts, 't16d.json'))
  ? read(join(drafts, 't16d.json'))
  : null;
if (t16d && !explicitCandidates.length)
  rows.push({
    ...t16d,
    slug: 't16d',
    units: t16d.unit_ids.length,
    figure_placements: t16d.figures.length,
  });
for (const path of explicitCandidates) {
  const dir = resolve(upstream, path, '..');
  const receipt = read(resolve(upstream, path));
  const manifest = read(join(dir, 'manifest.json'));
  const slug = receipt.route?.match(/^\/manuals\/([a-z0-9-]+)\/$/)?.[1];
  if (
    !slug ||
    receipt.publication_status !== 'UNPUBLISHED' ||
    receipt.canonical_sha256 !== manifest.canonical_sha256 ||
    receipt.source?.sha256 !== manifest.source.sha256
  )
    throw new Error(`Invalid unpublished candidate: ${path}`);
  verify(
    readFileSync(resolve(upstream, manifest.source.repository_path)),
    manifest.source.sha256,
    slug,
  );
  rows.push({
    ...receipt,
    slug,
    units: receipt.unit_ids.length,
    figure_placements: receipt.figures.length,
    explicitScope: { dir, manifest },
  });
}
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
  const product = finishedByCandidate.get(row.mdx_sha256);
  if (releaseCandidates && !product) continue;
  if (!/^[a-z0-9-]+$/.test(slug))
    throw new Error(`Invalid preview slug: ${slug}`);
  const mdx = verify(
    readFileSync(
      row.explicitScope
        ? join(row.explicitScope.dir, 'full-source-candidate.mdx')
        : join(drafts, `${slug}.mdx`),
    ),
    row.mdx_sha256,
    slug,
  ).toString('utf8');
  if (
    !mdx.includes('status: draft\n') ||
    !mdx.includes('content: noindex, nofollow')
  )
    throw new Error(`Missing draft controls: ${slug}`);
  if (row.explicitScope) {
    const units = Array.from(
      mdx.matchAll(/data-translation-unit="([^"]+)"/g),
      (match) => match[1],
    );
    if (
      units.length !== row.unit_ids.length ||
      new Set(units).size !== units.length ||
      units.some((id, index) => id !== row.unit_ids[index])
    )
      throw new Error(`Unit identity mismatch: ${slug}`);
  }
  const scope = row.explicitScope ?? manifests.get(row.canonical_sha256);
  const figures = row.explicitScope
    ? row.figures
    : slug === 't16d'
      ? t16d.figures
      : scope.manifest.figures;
  if (releaseCandidates) {
    const identity = slug === 't16d' ? t16d.source : scope.manifest.source;
    const sourcePath = join(upstream, identity.repository_path);
    if (!verifiedSources.has(sourcePath))
      verifiedSources.set(sourcePath, sha(readFileSync(sourcePath)));
    if (
      verifiedSources.get(sourcePath) !== identity.sha256 ||
      (row.source_sha256 && row.source_sha256 !== identity.sha256)
    )
      throw new Error(`Source SHA mismatch: ${slug}`);
  }
  const sourceRoute = `/manuals/${slug}/`;
  const candidateRoute = legacyRoutes.get(product?.product_id) ?? sourceRoute;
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
    const checked = verify(bytes, figure.sha256, figure.figure_id);
    outputs.set(join(assets, slug, name), checked);
    if (releaseCandidates)
      outputs.set(
        join(packageRoot, 'public/assets/radiolink', slug, 'web-ja-v1', name),
        checked,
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
  if (releaseCandidates) {
    const candidate = mdx.replace(
      /^slug: manuals\/[^\r\n]+/m,
      `slug: ${candidateRoute.slice(1, -1)}`,
    );
    if ((candidate.match(/data-translation-unit=/g) ?? []).length !== row.units)
      throw new Error(`Unit count mismatch: ${slug}`);
    outputs.set(
      join(
        packageRoot,
        'src/content/docs',
        candidateRoute.slice(1),
        'index.mdx',
      ),
      candidate,
    );
    packaged.push({
      product_id: product.product_id,
      model: product.model,
      source_route: sourceRoute,
      route: candidateRoute,
      canonical_sha256: row.canonical_sha256,
      source_sha256: row.source_sha256 ?? t16d.source.sha256,
      candidate_mdx_sha256: sha(candidate),
      units: row.units,
      figures: images.length,
      release_state: legacyRoutes.has(product.product_id)
        ? 'LEGACY_CHAPTER_AND_REVISION_REVIEW'
        : publicationRoutes.has(candidateRoute)
          ? 'EXISTING_ROUTE_REVIEW'
          : 'NEW_ROUTE_APPROVAL_REQUIRED',
    });
  }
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
if (releaseCandidates) {
  for (const product of finished.filter(
    (product) => !product.web_candidate_sha256,
  ))
    packaged.push({
      product_id: product.product_id,
      model: product.model,
      route: legacyRoutes.get(product.product_id),
      release_state: 'FULL_PROJECTION_NOT_AVAILABLE',
    });
  writeFileSync(
    join(packageRoot, 'manifest.json'),
    JSON.stringify(packaged, null, 2) + '\n',
  );
}
console.log(`Imported ${counts.length} local-only manual previews.`);
