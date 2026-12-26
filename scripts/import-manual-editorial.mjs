import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import GithubSlugger from 'github-slugger';
import inventory from '../src/data/manuals/existing-ja.json' with { type: 'json' };
import { mergeEditorialSidebar } from './lib/manual-editorial-sidebar.mjs';
import { buildRc8xFullReview, fullSlug } from './lib/rc8x-full-review.mjs';
import { buildRc8xQuickReview, quickSlug } from './lib/rc8x-quick-review.mjs';

const [upstreamArg, ...requested] = process.argv.slice(2);
const includeQuick = requested.includes('--rc8x-quick');
const includeFull = requested.includes('--rc8x-full');
const includeFullMechanics = requested.includes('--rc8x-full-mechanics');
const receiptFiles = requested.filter(
  (file) =>
    !['--rc8x-quick', '--rc8x-full', '--rc8x-full-mechanics'].includes(file),
);
if (
  !upstreamArg ||
  (!receiptFiles.length &&
    !includeQuick &&
    !includeFull &&
    !includeFullMechanics) ||
  process.env.CI ||
  process.env.PUBLICATION_MODE === 'production'
)
  throw new Error(
    'Usage in local staging: node scripts/import-manual-editorial.mjs <RadiolinkManual> [<receipt.json> ...] [--rc8x-quick] [--rc8x-full] [--rc8x-full-mechanics]',
  );

const upstream = resolve(upstreamArg);
const previewRoot = 'src/content/docs/manuals/fidelity-preview';
const previewAssets = 'public/assets/manual-fidelity-preview';
const outputSidebar = '.superpowers/manual-editorial-sidebar.json';
const catalog = JSON.parse(
  await readFile('src/data/manuals/initial-release.json', 'utf8'),
);
const outputs = new Map();
const sidebar = [];
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));

function underRoot(root, path) {
  const full = resolve(root, path);
  if (!full.startsWith(root + sep))
    throw new Error(`Path outside package: ${path}`);
  return full;
}

async function verified(path, digest) {
  const bytes = await readFile(path);
  if (sha(bytes) !== digest)
    throw new Error(`Editorial input hash mismatch: ${path}`);
  return bytes;
}

function matches(text, pattern) {
  return Array.from(text.matchAll(pattern), (match) => match[1]);
}

function headings(text) {
  const slugger = new GithubSlugger();
  return matches(text, /^#{1,6}[ \t]+([^\n]+)$/gm).map((heading) => {
    const label = heading
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*`]/g, '')
      .replaceAll('&amp;', '&')
      .replaceAll('&#123;', '{')
      .replaceAll('&#125;', '}')
      .trim();
    return { label, id: slugger.slug(label) };
  });
}

const previewRoute = (route) =>
  route.replace(/^\/manuals\//, '/manuals/fidelity-preview/');

function redirects(original, pages) {
  const destinations = Object.create(null);
  const byLabel = new Map();
  const headingPositions = new Map();
  const exact = new Map();
  for (const page of pages) {
    for (const id of matches(page.mdx, /\bid="([^"]+)"/g)) {
      if (exact.has(id))
        throw new Error(`Duplicate explicit editorial id: ${id}`);
      exact.set(id, { route: page.route, id });
    }
    for (const heading of headings(page.mdx)) {
      if (!byLabel.has(heading.label)) byLabel.set(heading.label, []);
      byLabel.get(heading.label).push({ route: page.route, id: heading.id });
    }
  }
  function attach(oldId, target) {
    if (!target)
      throw new Error(`Missing destination for old manual anchor: ${oldId}`);
    if (target.route !== pages[0].route || target.id !== oldId)
      destinations[oldId] =
        `${previewRoute(target.route)}#${encodeURIComponent(target.id)}`;
  }
  for (const id of new Set(matches(original, /\bid="([^"]+)"/g)))
    attach(id, exact.get(id));
  for (const old of headings(original)) {
    const index = headingPositions.get(old.label) ?? 0;
    headingPositions.set(old.label, index + 1);
    attach(old.id, exact.get(old.id) ?? byLabel.get(old.label)?.[index]);
  }
  return destinations;
}

for (const receiptFile of receiptFiles) {
  const receipt = await read(receiptFile);
  const slug = receipt.route?.match(/^\/manuals\/([a-z0-9-]+)\/$/)?.[1];
  const base = dirname(resolve(receiptFile));
  if (
    !slug ||
    sidebar.some((entry) => entry.slug === slug) ||
    receipt.projection !== 'W4_EDITORIAL_REVIEW' ||
    receipt.publication_status !== 'UNPUBLISHED'
  )
    throw new Error(`Invalid editorial edition: ${receiptFile}`);
  const directory = underRoot(upstream, receipt.source_directory);
  await verified(
    underRoot(upstream, receipt.source.repository_path),
    receipt.source.sha256,
  );
  const layout = JSON.parse(
    await verified(join(directory, 'web-layout.json'), receipt.layout_sha256),
  );
  if (
    !/^canonical(?:-reaudit-r[1-9][0-9]*)?\.json$/.test(
      receipt.canonical_file,
    ) ||
    receipt.canonical_file !== (layout.canonical_file ?? 'canonical.json')
  )
    throw new Error(`Unexpected canonical filename: ${slug}`);
  const canonical = JSON.parse(
    await verified(
      join(directory, receipt.canonical_file),
      receipt.canonical_sha256,
    ),
  );
  if (
    canonical.source.sha256 !== receipt.source.sha256 ||
    canonical.revision !== receipt.canonical_revision
  )
    throw new Error(`Edition source metadata differs from canonical: ${slug}`);

  const pages = [];
  const renderedUnits = [];
  const renderedFigures = [];
  const figureById = new Map(
    receipt.figures.map((figure) => [figure.figure_id, figure]),
  );
  for (const [index, page] of receipt.pages.entries()) {
    const part = index === 0 ? '' : `part-${index}`;
    const route = part ? `${receipt.route}${part}/` : receipt.route;
    const file = part ? `${part}.mdx` : 'index.mdx';
    if (page.route !== route || page.file !== file)
      throw new Error(`Unexpected route or filename in edition: ${page.route}`);
    const mdx = (await verified(join(base, file), page.sha256)).toString(
      'utf8',
    );
    if (
      !mdx.includes('status: draft\n') ||
      !mdx.includes('content: noindex, nofollow')
    )
      throw new Error(`Missing draft controls: ${route}`);
    const ids = matches(mdx, /data-translation-unit="([^"]+)"/g);
    const figures = Array.from(
      mdx.matchAll(
        /<ManualFigure src="\/assets\/radiolink\/[^/]+\/web-ja-v1\/([^"/]+)"[^\n]*figureId="([^"]+)"/g,
      ),
    );
    if (
      JSON.stringify(ids) !== JSON.stringify(page.unit_ids) ||
      JSON.stringify(figures.map((match) => match[2])) !==
        JSON.stringify(page.figure_ids)
    )
      throw new Error(`Page lineage mismatch: ${route}`);
    renderedUnits.push(...ids);
    for (const [, filename, figureId] of figures) {
      const figure = figureById.get(figureId);
      if (!figure || basename(figure.path) !== filename)
        throw new Error(`Unbound figure: ${figureId}`);
      let figureRoot = directory;
      if (figure.source_asset || figure.source_render) {
        const render = figure.source_render;
        const original = figure.source_asset;
        const expected = layout.figure_renders?.[figureId];
        if (
          !original ||
          !render ||
          !expected ||
          render.pdf_path !== receipt.source.repository_path ||
          render.pdf_sha256 !== receipt.source.sha256 ||
          render.source_xref !== expected.source_xref ||
          render.smask_xref !== expected.smask_xref ||
          figure.source_xref !== expected.source_xref
        )
          throw new Error(`Unbound PDF figure render: ${figureId}`);
        await verified(underRoot(directory, original.path), original.sha256);
        figureRoot = base;
      } else if (layout.figure_renders?.[figureId]) {
        throw new Error(`Missing PDF figure render: ${figureId}`);
      }
      renderedFigures.push(figureId);
      outputs.set(
        join(previewAssets, slug, filename),
        await verified(underRoot(figureRoot, figure.path), figure.sha256),
      );
    }
    pages.push({ ...page, mdx });
  }
  const expectedUnits = canonical.units.map((unit) => unit.unit_id);
  if (
    !pages.length ||
    new Set(renderedUnits).size !== renderedUnits.length ||
    JSON.stringify(renderedUnits.toSorted()) !==
      JSON.stringify(expectedUnits.toSorted()) ||
    new Set(renderedFigures).size !== receipt.figures.length ||
    renderedFigures.length !== receipt.figures.length
  )
    throw new Error(`Edition lineage differs from canonical: ${slug}`);

  let targets = {};
  if (pages.length > 1) {
    const released = catalog.find((entry) => entry.route === receipt.route);
    if (!released)
      throw new Error(
        `Missing released edition for legacy anchor checks: ${slug}`,
      );
    const original = await verified(
      join('src/content/docs/manuals', slug, 'index.mdx'),
      released.mdx_sha256,
    );
    targets = redirects(
      original.toString('utf8').replaceAll('\r\n', '\n'),
      pages,
    );
  }
  for (const [index, page] of pages.entries()) {
    const body = page.mdx
      .replace(
        /^slug: manuals\/[^\r\n]+/m,
        `slug: ${previewRoute(page.route).slice(1, -1)}`,
      )
      .replace(/^(import.*?from ['"])(\.\.\/)/gm, '$1../$2')
      .replaceAll(
        `withBase("/manuals/${slug}/`,
        `withBase("/manuals/fidelity-preview/${slug}/`,
      )
      .replace(
        /\/assets\/radiolink\/[^/]+\/web-ja-v1\//g,
        `/assets/manual-fidelity-preview/${slug}/`,
      );
    const content =
      index === 0 && Object.keys(targets).length
        ? body.replace(
            /^import /m,
            "import ManualAnchorCompatibility from '../../../../../components/manuals/ManualAnchorCompatibility.astro';\nimport ",
          ) +
          `\n<ManualAnchorCompatibility targets={${JSON.stringify(targets)}} />\n`
        : body;
    const folder =
      index === 0
        ? join(previewRoot, slug)
        : join(previewRoot, slug, `part-${index}`);
    outputs.set(join(folder, 'index.mdx'), content);
  }
  sidebar.push({
    slug,
    label: receipt.model,
    items: pages.map((page, index) => ({
      label: index === 0 ? 'はじめに・章一覧' : page.title,
      slug: previewRoute(page.route).slice(1, -1),
    })),
  });
  console.log(
    `${slug}: ${pages.length} pages, ${renderedUnits.length} units, ${Object.keys(targets).length} moved anchors`,
  );
}
if (includeQuick) {
  if (sidebar.some(({ slug }) => slug === quickSlug))
    throw new Error(`Duplicate editorial edition: ${quickSlug}`);
  const manual = inventory.manuals.find(
    ({ route }) => route === `/manuals/${quickSlug}/`,
  );
  const quick = await buildRc8xQuickReview(upstream, manual, {
    fullPreview: includeFull,
  });
  for (const [path, bytes] of quick.files) outputs.set(path, bytes);
  sidebar.push(quick.sidebar);
  console.log(`${quickSlug}: ${quick.sidebar.items.length} guarded pages`);
}
if (includeFull) {
  const full = await buildRc8xFullReview(upstream, includeQuick);
  for (const [path, bytes] of full.files) outputs.set(path, bytes);
  sidebar.push(full.sidebar);
  console.log(`${fullSlug}: ${full.sidebar.items.length} guarded pages`);
}
if (includeFullMechanics) {
  const slug = 'rc8x-full-mechanics';
  const route = `manuals/fidelity-preview/${slug}`;
  const sourceSha =
    'b72b03b2975f30e4b0e421ed8aefbe4913a5cacab289ececca4cfd066b306368';
  const canonicalSha =
    'bb0aa2082e15ab324570f11249e7d126f96aca90098cbcbceac48b74d2f48d6d';
  await verified(
    underRoot(upstream, 'sources/en/RC8X+User+Manual2024.5.17.pdf'),
    sourceSha,
  );
  const canonical = (
    await readFile(
      underRoot(upstream, 'manuals/rc8x/ja/full-mechanics-reaudit-r1.md'),
      'utf8',
    )
  ).replaceAll('\r\n', '\n');
  if (sha(canonical) !== canonicalSha)
    throw new Error('RC8X Full mechanics review manuscript hash mismatch');
  const mdx = `---
title: RC8X Full ホイールとトリガーの調整
description: RC8X Fullの機械的な調整4項目のレビュー版です。
product: rc8x
slug: ${route}
status: draft
source:
  kind: publication_contract
head:
  - tag: meta
    attrs:
      name: robots
      content: noindex, nofollow
---

:::caution[レビュー用]
このレビュー版を根拠に機器を調整しないでください。
:::

${canonical}`;
  outputs.set(join(previewRoot, slug, 'index.mdx'), mdx);
  sidebar.push({
    slug,
    label: 'RC8X Full 機械的な調整',
    items: [{ label: '2.10 機械的な調整', slug: route }],
  });
  console.log(`${slug}: ${sha(mdx)} guarded chapter extract`);
}
let previousSidebar = [];
try {
  previousSidebar = await read(outputSidebar);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
outputs.set(
  outputSidebar,
  JSON.stringify(mergeEditorialSidebar(previousSidebar, sidebar), null, 2) +
    '\n',
);
for (const [path, bytes] of outputs) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
}
if (includeQuick) {
  const quickAssetDirectory = join(previewAssets, quickSlug);
  for (const entry of await readdir(quickAssetDirectory, {
    withFileTypes: true,
  })) {
    const path = join(quickAssetDirectory, entry.name);
    if (entry.isFile() && !outputs.has(path)) await unlink(path);
  }
}
