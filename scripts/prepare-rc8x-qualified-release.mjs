import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { format } from 'prettier';
import { buildGuardedRelease } from './lib/manual-guarded-release.mjs';
import { collectHeadings } from './lib/rc8x-full-review.mjs';
import { prepareRc8xGuardedPublication } from './lib/rc8x-guarded-publication.mjs';
import { projectAcceptedRc8xRelease } from './lib/rc8x-qualified-release.mjs';
import { serializeRc8xPublicPage } from './lib/rc8x-public-serialization.mjs';
import profile from './profiles/rc8x-qualified-release-dec31.json' with { type: 'json' };

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const [sourceArg, ...args] = process.argv.slice(2);
assert.ok(
  sourceArg && args.every((a) => a === '--write'),
  'Expected <source-repo> [--write]',
);
assert.ok(
  !process.env.CI && process.env.PUBLICATION_MODE !== 'production',
  'Local preparation only',
);
assert.match(
  profile.source_revision,
  /^[a-f0-9]{40}$/,
  'Final accepted source commit required',
);
const source = resolve(sourceArg);
const git = (cwd, ref, path) =>
  execFileSync('git', ['show', `${ref}:${path}`], {
    cwd,
    maxBuffer: 50 * 1024 * 1024,
  });
const sourceInputs = new Map();
for (const [path, pin] of Object.entries(profile.source_files)) {
  const bytes = await readFile(join(source, path));
  assert.equal(sha(bytes), pin, path);
  assert.equal(
    sha(git(source, profile.source_revision, path)),
    pin,
    `Committed ${path}`,
  );
  sourceInputs.set(path.split('/').at(-1), bytes);
}
const prepared = await prepareRc8xGuardedPublication(source);
const projected = await projectAcceptedRc8xRelease({
  pages: prepared.pages,
  mapBytes: sourceInputs.get('full-publication-hold-map-final.json'),
  qaBytes: sourceInputs.get('full-publication-hold-map-final-qa.json'),
  inventoryBytes: sourceInputs.get(
    'full-publication-hold-map-r5-author-inventory.json',
  ),
  reviewedReceiptSha256: prepared.release.reviewed_receipt_sha256,
});
assert.equal(projected.public_candidate, true);
const candidate = buildGuardedRelease({
  ...prepared,
  pages: projected.pages.map((page) => ({
    ...page,
    mdx: prepared.transformPage(serializeRc8xPublicPage(page)),
  })),
});
const oldPages = [];
for (const page of projected.pages) {
  const suffix =
    page.file === 'index.mdx' ? '' : page.file.replace('.mdx', '/');
  const nested = `src/content/docs/manuals/rc8x/${suffix}index.mdx`;
  const flat = `src/content/docs/manuals/rc8x/${page.file}`;
  let mdx = candidate.files
    .get(nested)
    .replace(
      /(?:\.\.\/)+components\/manuals\//g,
      '../../../../components/manuals/',
    )
    .replace(/(?:\.\.\/)+lib\/urls/g, '../../../../lib/urls');
  if (page.file === 'index.mdx')
    mdx = await format(mdx, { parser: 'mdx', singleQuote: true });
  candidate.files.delete(nested);
  candidate.files.set(flat, mdx);
  candidate.releases.find((r) => r.route === page.route).mdx_sha256 = sha(mdx);
  assert.doesNotMatch(mdx, /fidelity-preview|manual-fidelity-preview/);
  assert.doesNotMatch(
    mdx,
    /\]\(\/(?!\/)|\bhref=["']\/(?!\/)/,
    'Unbased internal RC8X link',
  );
  const original = git(process.cwd(), profile.site_base, flat)
    .toString('utf8')
    .replaceAll('\r\n', '\n');
  const ids = (text) => [
    ...new Set(
      [...text.matchAll(/\bid="([^"]+)"/g)]
        .map((m) => m[1])
        .concat(collectHeadings(text).map((h) => h.id)),
    ),
  ];
  const afterIds = new Set(ids(mdx));
  const legacy = ids(original);
  for (const id of legacy)
    assert.ok(afterIds.has(id), `Missing old destination: ${flat}#${id}`);
  oldPages.push({
    file: page.file,
    route: page.route,
    previous_mdx_sha256: sha(original),
    legacy_ids: legacy,
  });
}

// Three pre-existing RC8P placements share newly denied RC8X image bytes.
// Replace only those figure tags; retain every other byte and record the delta.
const dependentPages = [];
for (const [file, repairs] of Object.entries(profile.dependent_rc8p_figures)) {
  const before = git(process.cwd(), profile.site_base, file)
    .toString('utf8')
    .replaceAll('\r\n', '\n');
  assert.equal(
    sha(before),
    repairs.before_sha256,
    `RC8P original changed: ${file}`,
  );
  let after = before;
  for (const figure of repairs.figures) {
    const tags = [...after.matchAll(/<ManualFigure\b[^>]*\/>/g)].filter(
      ([tag]) => tag.includes(`figureId="${figure.figure_id}"`),
    );
    assert.equal(
      tags.length,
      1,
      `Expected one dependent RC8P figure: ${figure.figure_id}`,
    );
    assert.ok(tags[0][0].includes(`src="${figure.path}"`));
    assert.ok(projected.denied.some(([path]) => path === figure.path));
    after = after.replace(
      tags[0][0],
      `<span id="${figure.figure_id}" data-withheld-source-figure="${figure.figure_id}"></span>\n\n:::caution[図の掲載保留]\nこの図は掲載していません。省略された図を根拠に取り付け・配線・通電・ファイル操作を実行しないでください。対象機器と適用条件の確認が必要です。\n:::`,
    );
  }
  candidate.files.set(file, after);
  dependentPages.push({
    file,
    before_sha256: sha(before),
    after_sha256: sha(after),
    figures: repairs.figures,
  });
}

const deniedByHash = new Map();
for (const [path, asset] of projected.denied) {
  const original = git(process.cwd(), profile.site_base, 'public' + path);
  assert.equal(sha(original), asset.sha256, `Original denied asset: ${path}`);
  deniedByHash.set(asset.sha256, { bytes: original.length, path });
}
for (const [path, asset] of projected.retained)
  assert.equal(
    sha(await readFile('public' + path)),
    asset.sha256,
    `Retained asset: ${path}`,
  );
const possibleSizes = new Set([...deniedByHash.values()].map((a) => a.bytes));
const removals = [];
async function scanPublic(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) await scanPublic(path);
    else if (item.isFile()) {
      const bytes = await readFile(path);
      if (possibleSizes.has(bytes.length) && deniedByHash.has(sha(bytes)))
        removals.push(path.replaceAll('\\', '/'));
    }
  }
}
await scanPublic('public');
for (const [path, asset] of projected.denied) {
  try {
    assert.equal(
      sha(await readFile('public' + path)),
      asset.sha256,
      `Denied asset changed: ${path}`,
    );
    assert.ok(removals.includes('public' + path));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
for (const [file, bytes] of candidate.files)
  if (file.endsWith('.mdx'))
    for (const path of removals)
      assert.ok(
        !bytes.includes(path.slice('public'.length)),
        `Reference to denied asset: ${file}`,
      );

const registryPath = 'src/data/manuals/guarded-manual-releases.json';
const initialPath = 'src/data/manuals/initial-release.json';
const registry = JSON.parse(await readFile(registryPath, 'utf8'));
const initial = JSON.parse(await readFile(initialPath, 'utf8'));
const sourceRelease = { ...prepared.release };
delete sourceRelease.publication_authorization;
const registration = {
  ...sourceRelease,
  product_id: 'rc8x',
  model: 'RC8X',
  route: '/manuals/rc8x/',
  product_route: '/radiolink/rc8x/',
  title: prepared.pages[0].title,
  mdx_sha256: candidate.releases[0].mdx_sha256,
  release_pages: candidate.releases.map((release, i) => ({
    ...release,
    title: prepared.pages[i].title,
  })),
  projection: 'WITHHELD_OPERATIONS',
  withheld_unit_ids: projected.applied_sections.map((s) => 'section-' + s),
  source_scope_complete: true,
  source_full_readiness: 'WEB_HOLD',
  source_revision: profile.source_revision,
  hold_map_sha256: projected.hold_map_sha256,
  translation_qa_sha256: projected.source_qa_sha256,
  source_asset_inventory_sha256: projected.inventory_sha256,
  publication_readiness: 'WEB_QA_REQUIRED',
  publication_qualification: 'PENDING_INDEPENDENT_PRODUCTION_W5',
  web_qa_status: 'PENDING_INDEPENDENT_PRODUCTION_W5',
};
const registryIndex = registry.manuals.findIndex(
  (m) => m.product_id === 'rc8x',
);
if (registryIndex < 0) registry.manuals.push(registration);
else registry.manuals[registryIndex] = registration;
for (const release of candidate.releases) {
  const index = initial.findIndex((r) => r.route === release.route);
  if (index < 0) initial.push(release);
  else initial[index] = release;
}
assert.equal(new Set(initial.map((r) => r.route)).size, initial.length);
candidate.files.set(
  registryPath,
  await format(JSON.stringify(registry), { parser: 'json' }),
);
candidate.files.set(initialPath, JSON.stringify(initial, null, 2) + '\n');

const inventoryPath = 'docs/rc8x-rc8p-publication-inventory.json';
const inventory = JSON.parse(await readFile(inventoryPath, 'utf8'));
const product = inventory.products.find((p) => p.product === 'rc8x');
const publicPages = Object.fromEntries(
  [...candidate.files]
    .filter(
      ([p]) =>
        p.startsWith('src/content/docs/manuals/rc8x/') && p.endsWith('.mdx'),
    )
    .map(([p, mdx]) => [
      p,
      {
        sha256: sha(mdx),
        headings: collectHeadings(mdx).length,
        table_count: (mdx.match(/^\|\s*[-:]+\s*\|/gm) ?? []).length,
      },
    ]),
);
const text = [...candidate.files]
  .filter(
    ([p]) =>
      p.startsWith('src/content/docs/manuals/rc8x/') && p.endsWith('.mdx'),
  )
  .map(([, mdx]) => mdx)
  .join('\n');
product.public_projection = {
  status: 'SOURCE_ACCEPTED_PENDING_INDEPENDENT_PRODUCTION_W5',
  hold_map_sha256: projected.hold_map_sha256,
  source_qa_sha256: projected.source_qa_sha256,
  pages: publicPages,
  figure_ids: [...text.matchAll(/figureId="([^"]+)"/g)].map((m) => m[1]),
  retained_assets: projected.retained.map(([path, a]) => ({
    path,
    sha256: a.sha256,
  })),
  denied_assets: projected.denied.map(([path, a]) => ({
    path,
    sha256: a.sha256,
    bytes: deniedByHash.get(a.sha256).bytes,
  })),
  videos: [],
  tables: Object.values(publicPages).reduce((n, p) => n + p.table_count, 0),
};
const dependentProduct = inventory.products.find((p) => p.product === 'rc8p');
const deniedDependentPaths = new Set(
  dependentPages.flatMap((p) => p.figures.map((f) => f.path)),
);
const heldDependentIds = new Set(
  dependentPages.flatMap((p) => p.figures.map((f) => f.figure_id)),
);
dependentProduct.dependency_projection = {
  ...(dependentProduct.review_projection ?? {}),
  status: 'THREE_SHARED_FIGURE_WITHHOLDS_ONLY_NOT_WHOLE_PRODUCT_QA',
  pages: {
    ...(dependentProduct.review_projection?.pages ?? {}),
    ...Object.fromEntries(
      dependentPages.map((p) => [
        p.file,
        {
          sha256: p.after_sha256,
          headings: collectHeadings(candidate.files.get(p.file)).length,
        },
      ]),
    ),
  },
  figure_ids: (
    dependentProduct.review_projection?.figure_ids ??
    dependentProduct.assets.map((a) => a.figure_id)
  ).filter((id) => !heldDependentIds.has(id)),
  retained_assets: dependentProduct.assets
    .filter((a) => !deniedDependentPaths.has(a.src))
    .map((a) => ({ path: a.src, sha256: a.sha256 })),
  denied_assets: dependentProduct.assets
    .filter((a) => deniedDependentPaths.has(a.src))
    .map((a) => ({ path: a.src, sha256: a.sha256 })),
  videos: dependentProduct.review_projection?.videos ?? dependentProduct.videos,
  tables: dependentProduct.review_projection?.tables ?? dependentProduct.tables,
};
candidate.files.set(
  inventoryPath,
  await format(JSON.stringify(inventory), { parser: 'json' }),
);
const proof = {
  source_revision: profile.source_revision,
  source_sha256: profile.source_sha256,
  original_receipt_sha256: profile.original_receipt_sha256,
  hold_map_sha256: projected.hold_map_sha256,
  source_qa_sha256: projected.source_qa_sha256,
  source_asset_inventory_sha256: projected.inventory_sha256,
  source_scope_complete: true,
  source_full_readiness: 'WEB_HOLD',
  dependent_rc8p_repairs: dependentPages,
  dependent_rc8p_scope:
    'Three shared figure placements only; no whole RC8P QA or readiness claim',
  initial_release_before: JSON.parse(
    git(process.cwd(), profile.site_base, initialPath),
  ).filter((r) => r.route.startsWith('/manuals/rc8x/')),
  initial_release_after: candidate.releases,
  applied_sections: projected.applied_sections,
  unchanged_numbered_blocks: projected.unchanged_numbered_blocks,
  pages: oldPages.map((p) => ({
    ...p,
    mdx_sha256: candidate.releases.find((r) => r.route === p.route).mdx_sha256,
  })),
  removed_figure_ids: projected.removed_figure_ids,
  retained_assets: product.public_projection.retained_assets,
  denied_assets: product.public_projection.denied_assets,
  public_same_byte_alias_removals: removals.filter(
    (p) => !projected.denied.some(([path]) => p === 'public' + path),
  ),
  production_w5: 'PENDING_INDEPENDENT',
  publication_qualification: 'PENDING_INDEPENDENT_PRODUCTION_W5',
};
candidate.files.set(
  'docs/rc8x-qualified-release-dec31.json',
  await format(JSON.stringify(proof), { parser: 'json' }),
);
// Complete all checks before mutation. Deletion only uses exact denied hashes
// and verified absolute paths inside public/; source/review files stay intact.
if (args.includes('--write')) {
  for (const path of removals)
    assert.ok(resolve(path).startsWith(resolve('public') + sep));
  for (const [file, bytes] of candidate.files) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  for (const path of removals) await unlink(path);
}
console.log(
  JSON.stringify(
    {
      pages: candidate.releases,
      retained_assets: projected.retained.length,
      denied_assets: projected.denied.length,
      same_byte_aliases: proof.public_same_byte_alias_removals,
      production_w5: proof.production_w5,
    },
    null,
    2,
  ),
);
