import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import GithubSlugger from 'github-slugger';
import { buildGuardedRelease } from './lib/manual-guarded-release.mjs';

// Reviewed source commit 11d7d6ba6f4c61eaa86b6a95ed18689a65ce25f1.
const tools = {
  'tools/web_edition.py':
    '54927ee8fb597a13c85381bcde60a54b3b7fa43d58dd3a74e772ef9e882299b5',
  'tools/receiver_web_pilot.py':
    '0b0d6723690eac588a16d44c781407399465a6e8abaf1d26d5a84fbd0dbcbcf5',
  'sources/source-inventory.jsonl':
    '018073ddb47b36d539188e80d509277c2bf91c1c0ee9cf0a57446f4cdb283e14',
};
const editions = {
  r6dsm: {
    model: 'R6DSM',
    source: 'fa81d941364cae6f8745964152d825efabba21889b0225e6613434751c0104d1',
    canonical:
      '8606ca5b814e44568d71bc3dff3481135efe6347461ef177f6af482cdb171f3c',
    layout: '0da784ab4593ddc947933db28944a06958db451af0dd665a5ebbe3182fca94ac',
    qa: 'ad5631e491957efedd52ac060f861175021bdb92dcb2264a41b307d01256a609',
    webQa: '63a5fd5ab27c5031634565f6e5cd13cf0eb00e12e29c2d497b014f216402a725',
    packet: 'e4254915b51cf6a96af70f2c8543155632a83e363b687bfbda83c4a9e130774f',
    mdx: '8b944c584796e870bded56e2d3dd4d1bd8f79a640c8bfacc72005b46cfde1273',
    previous:
      'd881b856554cde1a5a063cd46852b2a60f1b922622362a6fa9d93b7c31789c61',
    held: ['r6dsm-w005', 'r6dsm-w013'],
    figures: 2,
  },
  r8fm: {
    model: 'R8FM',
    source: '56a0929d328b676d266afcda3fc3b68c2a8fdb7078cc7ffb9929e6cc08548d46',
    canonical:
      '46edd9bbbf44f589ae43919e337b52997711bd70403352551e4c8c199571f5b2',
    layout: '899cff0a7b15fe069d44b90e4afdfbe6f74c0dcbe78b3117f48c7094c89b5048',
    qa: '42c8a0f3e491ffa83929698926745f7c75213bfdb62ce155d8d6f377c3ed038b',
    webQa: '7554df32cb86081fceb652ed0a50c18503e9b4c6fcbef204cdb25a374296a814',
    packet: '3777456ec807edad91f94e924341b41f82d9ecf95e07114b8bed8996f78eb2df',
    mdx: 'dfdb29b6b3e33d1d794e9ecf06e0636638890d71dd053026ce7415f82a911908',
    previous:
      'dc1cb5211b22bdad0d4213979e64629141a75a94038e5c5db416284520837d50',
    held: ['r8fm-w011', 'r8fm-w012', 'r8fm-w013'],
    figures: 1,
  },
};
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function verified(path, pin) {
  const bytes = await readFile(path);
  if (sha(bytes) !== pin)
    throw new Error(`Receiver release pin mismatch: ${path}`);
  return bytes;
}
const [sourceArg, ...args] = process.argv.slice(2);
if (!sourceArg || args.some((arg) => arg !== '--write'))
  throw new Error(
    'Usage: node scripts/prepare-r6dsm-r8fm-guarded-release.mjs <RadiolinkManual> [--write]',
  );
if (process.env.CI || process.env.PUBLICATION_MODE === 'production')
  throw new Error('Receiver preparation requires a local source checkout');
const source = resolve(sourceArg);
for (const [path, pin] of Object.entries(tools))
  await verified(join(source, path), pin);
for (const [slug, pin] of Object.entries(editions)) {
  const dir = join(source, 'manuals', slug, 'web-ja-v1');
  for (const [file, hash] of [
    ['canonical-reaudit-r1.json', pin.canonical],
    ['web-layout.json', pin.layout],
    ['canonical-reaudit-r1-qa.json', pin.qa],
    ['web-qa-dec30.json', pin.webQa],
  ])
    await verified(join(dir, file), hash);
  await verified(join(source, `sources/en/${slug}_manual.pdf`), pin.source);
}
const packetRoot = resolve('.superpowers/receiver-guarded-packets-dec30');
await mkdir(packetRoot, { recursive: true });
// Use the same WebEdition API as the reviewed preview, including for R8FM.
execFileSync(
  process.env.PYTHON || 'python',
  [
    '-B',
    '-c',
    'from pathlib import Path; from tools.web_edition import build; import sys; ' +
      '[build(p, Path(sys.argv[1]) / p, withhold_operations=True) for p in ("r6dsm", "r8fm")]',
    packetRoot,
  ],
  { cwd: source, env: { ...process.env, PYTHONUTF8: '1' }, stdio: 'inherit' },
);

const base = '79be55eddd02b367509a50e23d1da0d281de6c7e';
const gitShow = (path) =>
  execFileSync('git', ['show', `${base}:${path}`], {
    maxBuffer: 20 * 1024 * 1024,
  });
const registryPath = 'src/data/manuals/guarded-manual-releases.json';
const initialPath = 'src/data/manuals/initial-release.json';
const registry = JSON.parse(await readFile(registryPath, 'utf8'));
let initial = JSON.parse(await readFile(initialPath, 'utf8'));
const historical = JSON.parse(gitShow(initialPath));
const files = new Map();
const proofs = [];
function legacyIds(mdx) {
  const ids = new Set(Array.from(mdx.matchAll(/\bid="([^"]+)"/g), (m) => m[1]));
  const slugger = new GithubSlugger();
  for (const m of mdx
    .replaceAll('\r\n', '\n')
    .matchAll(/^#{1,6}[ \t]+([^\n]+)$/gm))
    ids.add(slugger.slug(m[1].trim()));
  return [...ids];
}
for (const [slug, pin] of Object.entries(editions)) {
  const dir = join(source, 'manuals', slug, 'web-ja-v1');
  const packet = join(packetRoot, slug);
  const receipt = JSON.parse(
    await verified(join(packet, 'receipt.json'), pin.packet),
  );
  const webQa = JSON.parse(
    await readFile(join(dir, 'web-qa-dec30.json'), 'utf8'),
  );
  if (
    receipt.editorial_variant !== 'WITHHELD_OPERATIONS' ||
    receipt.source.sha256 !== pin.source ||
    receipt.source.version !== null ||
    receipt.canonical_sha256 !== pin.canonical ||
    receipt.layout_sha256 !== pin.layout ||
    receipt.translation_qa_sha256 !== pin.qa ||
    receipt.mdx_sha256 !== pin.mdx ||
    receipt.pages.length !== 1 ||
    receipt.figures.length !== pin.figures ||
    receipt.withheld_figure_ids.length ||
    JSON.stringify(receipt.withheld_unit_ids) !== JSON.stringify(pin.held) ||
    webQa.result !==
      'PASS_INDEPENDENT_WEB_REVIEW_FIXED_PREVIEW_WITH_SOURCE_HOLDS' ||
    webQa.canonical_sha256 !== pin.canonical ||
    webQa.layout_sha256 !== pin.layout ||
    webQa.translation_qa_sha256 !== pin.qa ||
    !webQa.independent_of_author_and_generator
  )
    throw new Error(`Unexpected reviewed scope: ${slug}`);
  let mdx = (await verified(join(packet, 'index.mdx'), pin.mdx)).toString(
    'utf8',
  );
  const notice = `適用資料：Radiolink ${pin.model} 公式英語取扱説明書（文書版・発行日不明、2頁）。製品・Firmwareの適用範囲は原典記載によります。`;
  if (mdx.split(notice).length !== 2)
    throw new Error(`Missing edition notice: ${slug}`);
  mdx = mdx.replace(
    notice,
    `適用資料：Radiolink ${pin.model} 公式英語取扱説明書（2頁）。原典に版番号や発行日の記載はありません。製品・Firmwareの適用範囲は原典記載によります。`,
  );
  if (slug === 'r8fm') {
    const heading = '### 2種類の信号動作モード';
    if (mdx.split(heading).length !== 2)
      throw new Error('Missing R8FM heading');
    mdx = mdx.replace(
      heading,
      `<span id="2つの信号動作モード"></span>\n\n${heading}`,
    );
  }
  const path = `src/content/docs/manuals/${slug}/index.mdx`;
  const original = gitShow(path);
  if (sha(original) !== pin.previous)
    throw new Error(`Previous edition pin mismatch: ${slug}`);
  const assets = new Map();
  for (const figure of receipt.figures) {
    const name = figure.path.split('/').at(-1);
    assets.set(name, await verified(join(dir, figure.path), figure.sha256));
  }
  const publicDir = `public/assets/radiolink/${slug}/web-ja-v1`;
  if (
    JSON.stringify((await readdir(publicDir)).sort()) !==
    JSON.stringify([...assets.keys()].sort())
  )
    throw new Error(`Unexpected public image path: ${slug}`);
  const result = buildGuardedRelease({
    slug,
    model: pin.model,
    originalMdx: original.toString('utf8'),
    pages: [{ route: receipt.route, title: receipt.pages[0].title, mdx }],
    assets,
    release: { canonical_sha256: pin.canonical },
  });
  for (const [file, bytes] of result.files) files.set(file, bytes);
  const release = result.releases[0];
  const entry = {
    product_id: slug,
    model: pin.model,
    route: receipt.route,
    product_route: receipt.product_route,
    source: receipt.source,
    canonical_revision: receipt.canonical_revision,
    canonical_sha256: pin.canonical,
    mdx_sha256: release.mdx_sha256,
    translation_qa_sha256: pin.webQa,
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
    ...registry.manuals.filter((m) => m.product_id !== slug),
    entry,
  ];
  const index = initial.findIndex((m) => m.route === receipt.route);
  if (index < 0) throw new Error(`Missing prior release: ${slug}`);
  initial[index] = release;
  proofs.push({
    product_id: slug,
    source_sha256: pin.source,
    canonical_sha256: pin.canonical,
    layout_sha256: pin.layout,
    translation_qa_sha256: pin.qa,
    prior_web_qa_sha256: pin.webQa,
    packet_sha256: pin.packet,
    release_before: historical.find((m) => m.route === receipt.route),
    release_after: release,
    legacy_ids: legacyIds(original.toString('utf8')),
    withheld_unit_ids: pin.held,
    visible_figures: receipt.figures.map((f) => ({
      figure_id: f.figure_id,
      sha256: f.sha256,
    })),
    production_w5: 'PENDING_INDEPENDENT',
    publication_approval: 'NOT_GRANTED',
  });
}
files.set(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
files.set(initialPath, `${JSON.stringify(initial, null, 2)}\n`);
files.set(
  'docs/r6dsm-r8fm-guarded-release-dec30.json',
  `${JSON.stringify(proofs, null, 2)}\n`,
);
if (args.includes('--write'))
  for (const [file, bytes] of files) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
console.log(
  JSON.stringify(
    proofs.map(
      ({ product_id, release_after, legacy_ids, visible_figures }) => ({
        product_id,
        release_after,
        legacy_ids: legacy_ids.length,
        visible_figures: visible_figures.length,
      }),
    ),
    null,
    2,
  ),
);
