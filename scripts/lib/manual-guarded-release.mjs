import { createHash } from 'node:crypto';
import GithubSlugger from 'github-slugger';

const sha = (value) => createHash('sha256').update(value).digest('hex');
const matches = (text, pattern) =>
  Array.from(text.matchAll(pattern), (m) => m[1]);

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

export function guardedAnchorTargets(originalMdx, pages) {
  const exact = new Map();
  const byLabel = new Map();
  const rootIds = new Set();
  for (const page of pages) {
    const localIds = new Set();
    for (const id of matches(page.mdx, /\bid="([^"]+)"/g)) {
      if (exact.has(id)) throw new Error(`Duplicate explicit manual id: ${id}`);
      exact.set(id, { route: page.route, id });
      localIds.add(id);
    }
    for (const heading of headings(page.mdx)) {
      if (localIds.has(heading.id))
        throw new Error(`Ambiguous heading/manual id: ${heading.id}`);
      localIds.add(heading.id);
      if (!byLabel.has(heading.label)) byLabel.set(heading.label, []);
      byLabel.get(heading.label).push({ route: page.route, id: heading.id });
    }
    if (page === pages[0]) for (const id of localIds) rootIds.add(id);
  }
  const targets = Object.create(null);
  function attach(id, target) {
    if (!target)
      throw new Error(`Missing destination for old manual anchor: ${id}`);
    if (target.route !== pages[0].route || target.id !== id) {
      if (rootIds.has(id))
        throw new Error(`Compatibility anchor collides with root id: ${id}`);
      targets[id] = `${target.route}#${encodeURIComponent(target.id)}`;
    }
  }
  for (const id of new Set(matches(originalMdx, /\bid="([^"]+)"/g)))
    attach(id, exact.get(id));
  const positions = new Map();
  const oldHeadings = headings(originalMdx.replaceAll('\r\n', '\n'));
  const oldCounts = new Map();
  for (const heading of oldHeadings)
    oldCounts.set(heading.label, (oldCounts.get(heading.label) ?? 0) + 1);
  for (const old of oldHeadings) {
    const n = positions.get(old.label) ?? 0;
    positions.set(old.label, n + 1);
    const explicit = exact.get(old.id);
    const candidates = byLabel.get(old.label) ?? [];
    const natural = candidates[n];
    if (
      (!explicit && candidates.length !== oldCounts.get(old.label)) ||
      (explicit && natural && explicit.route !== natural.route)
    )
      throw new Error(`Ambiguous destination for old heading: ${old.label}`);
    attach(old.id, explicit ?? natural);
  }
  return targets;
}

// Product adapters verify source, QA and asset pins before calling this helper.
// Existing asset URLs are preserved. Only explicitly supplied bytes are copied.
export function buildGuardedRelease({
  slug,
  model,
  pages,
  originalMdx,
  assets = new Map(),
  assetNamespace = slug,
  release,
}) {
  if (
    !/^[a-z0-9-]+$/.test(slug) ||
    !/^[a-z0-9-]+$/.test(assetNamespace) ||
    !/^[a-f0-9]{64}$/.test(release?.canonical_sha256 ?? '') ||
    !pages.length
  )
    throw new Error('Invalid guarded release');
  const root = `/manuals/${slug}/`;
  if (
    pages[0].route !== root ||
    new Set(pages.map((p) => p.route)).size !== pages.length
  )
    throw new Error('Invalid guarded routes');
  const normalized = pages.map((page) => {
    if (
      !page.route.startsWith(root) ||
      !/^(?:[a-z0-9-]+\/)*$/.test(page.route.slice(root.length))
    )
      throw new Error(`Invalid guarded route: ${page.route}`);
    const depth = page.route
      .slice(root.length)
      .split('/')
      .filter(Boolean).length;
    const up = '../'.repeat(4 + depth);
    let mdx = page.mdx
      .replaceAll('\r\n', '\n')
      .replace(/^slug: [^\n]+/m, `slug: ${page.route.slice(1, -1)}`)
      .replace(/(?:\.\.\/)+components\/manuals\//g, `${up}components/manuals/`)
      .replace(/(?:\.\.\/)+lib\/urls/g, `${up}lib/urls`);
    if (
      !/^slug: /m.test(mdx) ||
      /\/manuals\/fidelity-preview\/|\/assets\/manual-fidelity-preview\//.test(
        mdx,
      )
    )
      throw new Error(`Preview route or missing slug: ${page.route}`);
    return { ...page, mdx };
  });
  const targets = guardedAnchorTargets(originalMdx, normalized);
  if (Object.keys(targets).length) {
    const first = normalized[0];
    if (!/^import /m.test(first.mdx)) throw new Error('Missing manual import');
    first.mdx =
      first.mdx.replace(
        /^import /m,
        `import ManualAnchorCompatibility from '../../../../components/manuals/ManualAnchorCompatibility.astro';\nimport `,
      ) +
      `\n<ManualAnchorCompatibility targets={${JSON.stringify(targets)}} />\n`;
  }
  const files = new Map();
  const releases = [];
  for (const page of normalized) {
    const folder = `src/content/docs${page.route.slice(0, -1)}`;
    files.set(`${folder}/index.mdx`, page.mdx);
    releases.push({
      route: page.route,
      canonical_sha256: release.canonical_sha256,
      mdx_sha256: sha(page.mdx),
    });
  }
  for (const [filename, bytes] of assets) {
    if (!/^[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|svg)$/i.test(filename))
      throw new Error(`Invalid manual asset: ${filename}`);
    files.set(
      `public/assets/radiolink/${assetNamespace}/web-ja-v1/${filename}`,
      bytes,
    );
  }
  return {
    files,
    releases,
    sidebar: {
      slug,
      label: model,
      items: normalized.map((p, i) => ({
        label: i ? p.title : 'はじめに・章一覧',
        slug: p.route.slice(1, -1),
      })),
    },
  };
}
