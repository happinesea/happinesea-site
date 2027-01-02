import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  stat,
  unlink,
} from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { format } from 'prettier';
import { buildGuardedRelease } from './lib/manual-guarded-release.mjs';
import pin from './profiles/bymedb-jan02.json' with { type: 'json' };

const sha = (b) => createHash('sha256').update(b).digest('hex');
const json = (b) => JSON.parse(b.toString('utf8'));
const check = (b, expected, label) => {
  if (sha(b) !== expected) throw new Error('Pin mismatch: ' + label);
  return b;
};
const [source, ...options] = process.argv.slice(2);
if (
  !source ||
  options.some((x) => x !== '--write') ||
  process.env.CI ||
  process.env.PUBLICATION_MODE === 'production'
)
  throw new Error(
    'Local usage: node scripts/prepare-bymedb-guarded-release.mjs <source-repo> [--write]',
  );
const git = (cwd, object) =>
  execFileSync('git', ['show', object], { cwd, maxBuffer: 100 * 1024 * 1024 });
const blob = (path, hash) =>
  check(git(source, pin.source_revision + ':' + path), hash, path);
for (const [path, hash] of Object.entries(pin.tools)) {
  const raw = blob(path, hash);
  const working = await readFile(join(source, path));
  check(
    path.startsWith('tools/') && path.endsWith('.py')
      ? Buffer.from(working.toString('utf8').replaceAll('\r\n', '\n'))
      : working,
    sha(raw),
    path + ' working',
  );
}
// The ledger is immutable at the pinned revision. Other products may change in the checkout.
const ledger = json(
  blob('docs/manual-quality-reaudit-web-qa.json', pin.ledger_sha256),
);
const edition = ledger.continuation_w4.editions[1];
const receipts =
  ledger.merge_preparation_2026_12_30.web_local_verification
    .normal_variant_receipts;
if (
  edition.model !== pin.model ||
  edition.canonical_sha256 !== pin.canonical ||
  edition.layout_sha256 !== pin.layout ||
  edition.translation_qa_sha256 !== pin.qa ||
  edition.independent_w3 !== 'PASS_WITH_SOURCE_HOLDS' ||
  edition.independent_w5.result !== 'PASS_GUARDED_REVIEW_WEB_HOLD' ||
  edition.independent_w5.mdx_sha256 !== pin.fullMdx ||
  edition.independent_w5_withheld_operations.result !==
    'PASS_WITHHELD_SCOPE_WEB_HOLD' ||
  edition.independent_w5_withheld_operations.mdx_sha256 !== pin.mdx ||
  edition.publication_readiness !== 'WEB_HOLD' ||
  edition.publication_status !== 'UNPUBLISHED'
)
  throw new Error('Unexpected ledger edition');
for (const [variant, hash] of [
  ['full', pin.fullPacket],
  ['guarded', pin.packet],
]) {
  const matches = receipts.filter(
    (r) => r.product === pin.source_product && r.variant === variant,
  );
  if (
    matches.length !== 1 ||
    matches[0].receipt_sha256 !== hash ||
    matches[0].translation_qa_sha256 !== pin.qa ||
    matches[0].pages !== 1
  )
    throw new Error('Unexpected normal receipt ledger: ' + variant);
}
const dir = 'manuals/' + pin.source_product + '/web-ja-v1/';
for (const [path, hash] of [
  [pin.source_file, pin.source],
  [dir + pin.canonical_file, pin.canonical],
  [dir + 'web-layout.json', pin.layout],
  [dir + 'canonical-reaudit-r1-qa.json', pin.qa],
  [dir + 'manifest.json', pin.manifest],
]) {
  blob(path, hash);
  check(await readFile(join(source, path)), hash, path + ' working');
}
const primary = json(blob(dir + 'canonical-reaudit-r1-qa.json', pin.qa));
if (
  primary.result !== 'PASS_WITH_SOURCE_HOLDS' ||
  !primary.independent_of_author ||
  primary.p0_count !== 0 ||
  primary.p1_count !== 0 ||
  primary.canonical_sha256 !== pin.canonical ||
  primary.source_sha256 !== pin.source ||
  primary.publication_status !== 'UNPUBLISHED'
)
  throw new Error('Unexpected primary QA');
const packets = resolve('.superpowers/bymedb-packets');
await mkdir(packets, { recursive: true });
for (const [variant, withheld] of [
  ['full', false],
  ['guarded', true],
]) {
  execFileSync(
    process.env.PYTHON || 'python',
    [
      '-B',
      '-c',
      'from pathlib import Path; from tools.web_edition import build; import sys; build(sys.argv[2], Path(sys.argv[1]) / sys.argv[3], withhold_operations=sys.argv[4]=="true")',
      packets,
      pin.source_product,
      variant,
      String(withheld),
    ],
    { cwd: source, env: { ...process.env, PYTHONUTF8: '1' }, stdio: 'inherit' },
  );
}
const full = json(
  check(
    await readFile(join(packets, 'full/receipt.json')),
    pin.fullPacket,
    'full receipt',
  ),
);
const receipt = json(
  check(
    await readFile(join(packets, 'guarded/receipt.json')),
    pin.packet,
    'guarded receipt',
  ),
);
check(await readFile(join(packets, 'full/index.mdx')), pin.fullMdx, 'full MDX');
let mdx = check(
  await readFile(join(packets, 'guarded/index.mdx')),
  pin.mdx,
  'guarded MDX',
).toString('utf8');
if (
  receipt.product_id !== pin.slug ||
  receipt.route !== '/manuals/' + pin.slug + '/' ||
  receipt.source.sha256 !== pin.source ||
  receipt.source.version !== 'V1.0' ||
  receipt.canonical_sha256 !== pin.canonical ||
  receipt.layout_sha256 !== pin.layout ||
  receipt.translation_qa_sha256 !== pin.qa ||
  receipt.canonical_file !== pin.canonical_file ||
  receipt.editorial_variant !== 'WITHHELD_OPERATIONS' ||
  receipt.publication_readiness !== 'WEB_HOLD' ||
  receipt.publication_status !== 'UNPUBLISHED' ||
  receipt.unit_ids.length !== 66 ||
  receipt.figures.length !== 25 ||
  JSON.stringify(receipt.withheld_unit_ids) !== JSON.stringify(pin.held) ||
  JSON.stringify(receipt.withheld_figure_ids) !==
    JSON.stringify(pin.held_figures) ||
  full.mdx_sha256 !== pin.fullMdx ||
  full.canonical_sha256 !== pin.canonical ||
  full.layout_sha256 !== pin.layout ||
  full.translation_qa_sha256 !== pin.qa
)
  throw new Error('Unexpected generated scope');
const registryPath = 'src/data/manuals/guarded-manual-releases.json';
const initialPath = 'src/data/manuals/initial-release.json';
const registry = json(await readFile(registryPath));
const initial = json(await readFile(initialPath));
const historical = json(git(process.cwd(), pin.site_base + ':' + initialPath));
const original = check(
  git(
    process.cwd(),
    pin.site_base + ':src/content/docs/manuals/' + pin.slug + '/index.mdx',
  ),
  pin.previous,
  'previous MDX',
);
const files = new Map(),
  retired = new Set();
const publicDir = 'public/assets/radiolink/' + pin.slug + '/web-ja-v1';
const existing = await readdir(publicDir);
const assets = new Map();
for (const figure of receipt.figures) {
  const name = figure.path.split('/').at(-1);
  assets.set(name, blob(dir + figure.path, figure.sha256));
  check(
    await readFile(join(publicDir, name)),
    figure.sha256,
    'existing ' + name,
  );
}
const manifest = json(blob(dir + 'manifest.json', pin.manifest));
for (const figure of manifest.figures) {
  if (!pin.held_figures.includes(figure.figure_id)) continue;
  const name = figure.path.split('/').at(-1);
  if (!/^[a-z0-9-]+\.(?:jpeg|jpg|png)$/.test(name))
    throw new Error('Invalid held filename');
  if (existing.includes(name)) {
    const path = resolve(publicDir, name);
    check(await readFile(path), figure.sha256, 'retired ' + name);
    retired.add(path);
  }
}
for (const name of existing)
  if (!assets.has(name) && !retired.has(resolve(publicDir, name)))
    throw new Error('Unreviewed asset ' + name);
async function walk(dir) {
  const paths = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) paths.push(...(await walk(path)));
    else if (e.isFile()) paths.push(path);
  }
  return paths;
}
for (const path of await walk('public')) {
  if (retired.has(resolve(path))) continue;
  const size = (await stat(path)).size;
  for (const blocked of pin.blocked_assets)
    if (size === blocked.bytes && sha(await readFile(path)) === blocked.sha256)
      throw new Error('Held asset alias remains public: ' + path);
}
const result = buildGuardedRelease({
  slug: pin.slug,
  model: pin.model,
  originalMdx: original.toString('utf8'),
  pages: [{ route: receipt.route, title: receipt.pages[0].title, mdx }],
  assets,
  release: { canonical_sha256: pin.canonical },
});
for (const [path, bytes] of result.files) files.set(path, bytes);
const release = result.releases[0];
const entry = {
  product_id: pin.slug,
  model: pin.model,
  route: receipt.route,
  product_route: receipt.product_route,
  source: receipt.source,
  canonical_revision: receipt.canonical_revision,
  canonical_sha256: pin.canonical,
  mdx_sha256: release.mdx_sha256,
  translation_qa_sha256: pin.qa,
  source_ledger_sha256: pin.ledger_sha256,
  publication_status: 'UNPUBLISHED',
  publication_readiness: 'WEB_QA_REQUIRED',
  web_qa_status: 'PENDING_INDEPENDENT_PRODUCTION_W5',
  projection: 'WITHHELD_OPERATIONS',
  release_pages: [
    {
      route: release.route,
      title: receipt.pages[0].title,
      mdx_sha256: release.mdx_sha256,
    },
  ],
};
registry.manuals = [
  ...registry.manuals.filter((x) => x.product_id !== pin.slug),
  entry,
];
const index = initial.findIndex((x) => x.route === receipt.route);
if (index < 0) throw new Error('Missing existing release');
initial[index] = release;
const { default: GithubSlugger } = await import('github-slugger');
const slugger = new GithubSlugger();
const legacy = new Set([
  '_top',
  ...Array.from(
    original.toString('utf8').matchAll(/\bid="([^"]+)"/g),
    (m) => m[1],
  ),
]);
for (const m of original
  .toString('utf8')
  .replaceAll('\r\n', '\n')
  .matchAll(/^#{1,6}[ \t]+([^\n]+)$/gm))
  legacy.add(slugger.slug(m[1].trim()));
const proof = [
  {
    product_id: pin.slug,
    source_product: pin.source_product,
    source_sha256: pin.source,
    canonical_sha256: pin.canonical,
    layout_sha256: pin.layout,
    translation_qa_sha256: pin.qa,
    source_ledger_sha256: pin.ledger_sha256,
    full_packet_sha256: pin.fullPacket,
    packet_sha256: pin.packet,
    source_mdx_sha256: pin.mdx,
    previous_mdx_sha256: pin.previous,
    release_before: historical.find((x) => x.route === receipt.route),
    release_after: release,
    legacy_ids: [...legacy],
    withheld_unit_ids: pin.held,
    withheld_figure_ids: pin.held_figures,
    visible_figures: receipt.figures.map(({ figure_id, path, sha256 }) => ({
      figure_id,
      path,
      sha256,
    })),
    production_w5: 'PENDING_INDEPENDENT',
    publication_qualification: 'PENDING_INDEPENDENT_PRODUCTION_W5',
  },
];
files.set(
  registryPath,
  await format(JSON.stringify(registry), { parser: 'json' }),
);
files.set(initialPath, JSON.stringify(initial, null, 2) + '\n');
files.set(
  'docs/bymedb-guarded-release-jan02.json',
  await format(JSON.stringify(proof), { parser: 'json' }),
);
if (options.includes('--write')) {
  for (const [path, bytes] of files) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  for (const path of retired) await unlink(path);
}
console.log(
  JSON.stringify({
    release,
    legacy_ids: legacy.size,
    visible_figures: receipt.figures.length,
    retired: retired.size,
  }),
);
