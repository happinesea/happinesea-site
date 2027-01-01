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
import GithubSlugger from 'github-slugger';
import { format } from 'prettier';
import { buildGuardedRelease } from './lib/manual-guarded-release.mjs';
import profile from './profiles/r8xm-jan02.json' with { type: 'json' };

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = (bytes) => JSON.parse(bytes.toString('utf8'));
const check = (bytes, pin, label) => {
  if (sha(bytes) !== pin)
    throw new Error('Receiver batch pin mismatch: ' + label);
  return bytes;
};
const [sourceArg, ...options] = process.argv.slice(2);
if (!sourceArg || options.some((arg) => arg !== '--write'))
  throw new Error(
    'Usage: node scripts/prepare-r8xm-guarded-release.mjs <source-repo> [--write]',
  );
if (process.env.CI || process.env.PUBLICATION_MODE === 'production')
  throw new Error('Source preparation requires a local checkout');
let source;
let revision;
const git = (cwd, object) =>
  execFileSync('git', ['show', object], {
    cwd,
    maxBuffer: 100 * 1024 * 1024,
  });
async function sourceFile(path, pin, blobPin = pin) {
  const blob = check(
    git(source, revision + ':' + path),
    blobPin,
    'pinned revision ' + path,
  );
  const bytes = await readFile(join(source, path));
  // Windows may check out Python tools with CRLF. Verify the exact Git bytes
  // after this one permitted line-ending conversion.
  if (path.startsWith('tools/') && path.endsWith('.py')) {
    const normalized = Buffer.from(
      bytes.toString('utf8').replaceAll('\r\n', '\n'),
    );
    return check(normalized, pin, path);
  }
  check(bytes, pin, path);
  return blob;
}
const packetRoot = resolve('.superpowers/r8xm-packets');
await mkdir(packetRoot, { recursive: true });

const registryPath = 'src/data/manuals/guarded-manual-releases.json';
const initialPath = 'src/data/manuals/initial-release.json';
const registry = json(await readFile(registryPath));
const initial = json(await readFile(initialPath));
const historical = json(
  git(process.cwd(), profile.site_base + ':' + initialPath),
);
const files = new Map();
const proofs = [];
const retired = new Set();
function legacyIds(mdx) {
  const ids = new Set(Array.from(mdx.matchAll(/\bid="([^"]+)"/g), (m) => m[1]));
  // Starlight supplies the page-title anchor outside the MDX body.
  ids.add('_top');
  const slugger = new GithubSlugger();
  for (const m of mdx
    .replaceAll('\r\n', '\n')
    .matchAll(/^#{1,6}[ \t]+([^\n]+)$/gm))
    ids.add(slugger.slug(m[1].trim()));
  return [...ids];
}
async function walk(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await walk(path)));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}
for (const [slug, pin] of Object.entries(profile.products)) {
  source = join(resolve(sourceArg), 'rm-' + slug + '-acceptance-jan01');
  revision = pin.source_revision;
  for (const [path, hash] of Object.entries(pin.tools))
    await sourceFile(path, hash);
  execFileSync(
    process.env.PYTHON || 'python',
    [
      '-B',
      '-c',
      'from pathlib import Path; from tools.web_edition import build; import sys; build(sys.argv[2], Path(sys.argv[1]) / sys.argv[2], withhold_operations=True)',
      packetRoot,
      slug,
    ],
    { cwd: source, env: { ...process.env, PYTHONUTF8: '1' }, stdio: 'inherit' },
  );
  execFileSync(
    process.env.PYTHON || 'python',
    [
      '-B',
      '-c',
      'from pathlib import Path; from tools.web_edition import build; import sys; build(sys.argv[2], Path(sys.argv[1]) / "full" / sys.argv[2], withhold_operations=False)',
      packetRoot,
      slug,
    ],
    { cwd: source, env: { ...process.env, PYTHONUTF8: '1' }, stdio: 'inherit' },
  );
  check(
    await readFile(join(packetRoot, 'full', slug, 'receipt.json')),
    pin.fullPacket,
    slug + ' full receipt',
  );
  check(
    await readFile(join(packetRoot, 'full', slug, 'index.mdx')),
    pin.fullMdx,
    slug + ' full MDX',
  );
  const dir = 'manuals/' + slug + '/web-ja-v1/';
  await sourceFile(pin.source_file, pin.source);
  await sourceFile(dir + pin.canonical_file, pin.canonical);
  await sourceFile(dir + 'web-layout.json', pin.layout);
  const manifest = json(await sourceFile(dir + 'manifest.json', pin.manifest));
  const primaryQa = json(
    await sourceFile(dir + 'canonical-reaudit-r1-qa.json', pin.qa),
  );
  const codeQa = json(
    await sourceFile(dir + 'code-review-return-jan01.json', pin.codeQa),
  );
  const webQa = json(
    await sourceFile(dir + 'web-qa-return-jan01.json', pin.webQa),
  );
  if (webQa.initial_no_go?.file !== 'web-qa-jan01.json')
    throw new Error('Missing historical no-go binding: ' + slug);
  const priorNoGo = json(
    await sourceFile(dir + 'web-qa-jan01.json', webQa.initial_no_go.sha256),
  );
  if (
    priorNoGo.qa_status !== 'NO_GO_W5_PRIVATE_EDITORIAL_REVIEW' ||
    priorNoGo.web_gate !== 'WEB_HOLD' ||
    priorNoGo.public_release_approved !== false
  )
    throw new Error('Unexpected historical no-go: ' + slug);
  for (const variant of ['full', 'guarded']) {
    await sourceFile(
      dir + 'qa-evidence-return-jan01/' + variant + '-http.html',
      pin.privateHtml[variant],
    );
    if (
      webQa.variants?.[variant]?.private_html_sha256 !==
      pin.privateHtml[variant]
    )
      throw new Error('Private review HTML binding mismatch: ' + variant);
  }
  const fullReceipt = json(
    await sourceFile(dir + 'full-review-receipt-jan01.json', pin.fullPacket),
  );
  await sourceFile(dir + 'withheld-review-receipt-jan01.json', pin.packet);
  const receipt = json(
    check(
      await readFile(join(packetRoot, slug, 'receipt.json')),
      pin.packet,
      slug + ' receipt',
    ),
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
    receipt.unit_ids.length !== pin.unit_count ||
    receipt.figures.length !== pin.figure_count ||
    JSON.stringify(receipt.withheld_unit_ids) !== JSON.stringify(pin.held) ||
    JSON.stringify(receipt.withheld_figure_ids) !==
      JSON.stringify(pin.held_figures) ||
    receipt.canonical_file !== pin.canonical_file ||
    webQa.code_review?.file !== 'code-review-return-jan01.json' ||
    webQa.code_review?.sha256 !== pin.codeQa ||
    codeQa.result !== 'PASS_LIMITED_CODE_AND_W3_EDITORIAL_DELTA' ||
    codeQa.p0_count !== 0 ||
    codeQa.p1_count !== 0 ||
    codeQa.source_sha256 !== pin.source ||
    codeQa.canonical_sha256 !== pin.canonical ||
    codeQa.layout_sha256 !== pin.layout ||
    primaryQa.result !== 'WEB_TRANSLATION_QA_PASSED_WITH_SOURCE_HOLDS' ||
    primaryQa.independent_of_author !== true ||
    primaryQa.source_sha256 !== pin.source ||
    primaryQa.canonical_sha256 !== pin.canonical ||
    primaryQa.p0_count !== 0 ||
    primaryQa.p1_count !== 0 ||
    primaryQa.publication_status !== 'UNPUBLISHED' ||
    webQa.product_id !== slug ||
    webQa.qa_status !== 'PASS_W5_PRIVATE_EDITORIAL_REVIEW' ||
    webQa.web_gate !== 'WEB_HOLD' ||
    webQa.public_release_approved !== false ||
    webQa.unresolved_p0 !== 0 ||
    webQa.unresolved_p1 !== 0 ||
    primaryQa.layout_sha256 !== pin.layout ||
    fullReceipt.mdx_sha256 !== pin.fullMdx ||
    fullReceipt.canonical_sha256 !== pin.canonical ||
    fullReceipt.layout_sha256 !== pin.layout ||
    fullReceipt.translation_qa_sha256 !== pin.qa ||
    !['full', 'guarded'].every((variant) => {
      const review = webQa.variants?.[variant];
      const expectedPacket = variant === 'full' ? pin.fullPacket : pin.packet;
      const expectedMdx = variant === 'full' ? pin.fullMdx : pin.mdx;
      return (
        review?.status === 'PASS_W5_PRIVATE_EDITORIAL_REVIEW' &&
        review.receipt_sha256 === expectedPacket &&
        review.original_mdx_sha256 === expectedMdx &&
        review.source_sha256 === pin.source &&
        review.canonical_sha256 === pin.canonical &&
        review.layout_sha256 === pin.layout &&
        review.translation_qa_sha256 === pin.qa
      );
    })
  )
    throw new Error('Unexpected reviewed scope: ' + slug);
  let mdx = check(
    await readFile(join(packetRoot, slug, receipt.pages[0].file)),
    pin.mdx,
    slug + ' MDX',
  ).toString('utf8');
  const notice =
    '適用資料：Radiolink ' +
    pin.model +
    ' 公式英語取扱説明書（文書版・発行日不明、' +
    receipt.source.page_count +
    '頁）。製品・Firmwareの適用範囲は原典記載によります。';
  if (mdx.split(notice).length !== 2)
    throw new Error('Missing edition notice: ' + slug);
  mdx = mdx.replace(
    notice,
    '適用資料：Radiolink ' +
      pin.model +
      ' 公式英語取扱説明書（' +
      receipt.source.page_count +
      '頁）。原典に版番号や発行日の記載はありません。製品・Firmwareの適用範囲は原典記載によります。',
  );
  const path = 'src/content/docs/manuals/' + slug + '/index.mdx';
  for (const [before, after] of Object.entries(pin.public_notices ?? {})) {
    if (mdx.split(before).length !== 2)
      throw new Error('Missing pinned public notice: ' + slug);
    mdx = mdx.replace(before, after);
  }
  const original = check(
    git(process.cwd(), profile.site_base + ':' + path),
    pin.previous,
    path,
  );
  for (const [oldId, targetId] of Object.entries(pin.heading_aliases ?? {})) {
    const target = `<span id="${targetId}"></span>`;
    if (mdx.split(target).length !== 2 || mdx.includes(`id="${oldId}"`))
      throw new Error('Invalid historical heading alias: ' + oldId);
    mdx = mdx.replace(target, `<span id="${oldId}"></span>\n${target}`);
  }
  for (const [oldId, unit] of Object.entries(pin.anchor_units ?? {})) {
    const marker = `<span id="${unit}" data-translation-unit="${unit}"></span>`;
    if (mdx.split(marker).length !== 2 || mdx.includes(`id="${oldId}"`))
      throw new Error('Invalid historical unit alias: ' + oldId);
    mdx = mdx.replace(marker, `${marker}\n<span id="${oldId}"></span>`);
  }
  const assets = new Map();
  for (const figure of receipt.figures) {
    const name = figure.path.split('/').at(-1);
    assets.set(name, await sourceFile(dir + figure.path, figure.sha256));
  }
  const publicDir = 'public/assets/radiolink/' + slug + '/web-ja-v1';
  const existing = await readdir(publicDir);
  for (const figure of receipt.figures)
    check(
      await readFile(join(publicDir, figure.path.split('/').at(-1))),
      figure.sha256,
      'existing figure ' + figure.figure_id,
    );
  const retiring = new Set();
  for (const figure of manifest.figures) {
    if (!pin.held_figures.includes(figure.figure_id)) continue;
    const name = figure.path.split('/').at(-1);
    if (!name || !/^[a-z0-9-]+\.(?:png|jpeg|jpg)$/.test(name))
      throw new Error('Invalid retired figure name: ' + slug);
    if (!existing.includes(name)) continue;
    const path = resolve(publicDir, name);
    check(await readFile(path), figure.sha256, 'retired figure ' + name);
    retiring.add(path);
    retired.add(path);
  }
  for (const name of existing)
    if (
      !assets.has(name) &&
      !pin.decorative_legacy.includes(name) &&
      !retiring.has(resolve(publicDir, name))
    )
      throw new Error('Unreviewed legacy figure: ' + name);
  for (const blocked of pin.blocked_assets ?? [])
    for (const path of await walk('public'))
      if (
        !retiring.has(resolve(path)) &&
        (await stat(path)).size === blocked.bytes &&
        sha(await readFile(path)) === blocked.sha256
      )
        throw new Error('Held figure remains publicly accessible: ' + path);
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
    translation_qa_sha256: pin.qa,
    source_web_qa_sha256: pin.webQa,
    source_code_qa_sha256: pin.codeQa,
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
  if (index < 0) throw new Error('Missing prior release: ' + slug);
  initial[index] = release;
  proofs.push({
    product_id: slug,
    source_sha256: pin.source,
    canonical_sha256: pin.canonical,
    layout_sha256: pin.layout,
    translation_qa_sha256: pin.qa,
    source_web_qa_sha256: pin.webQa,
    source_code_qa_sha256: pin.codeQa,
    full_packet_sha256: pin.fullPacket,
    private_review_html_sha256: pin.privateHtml,
    packet_sha256: pin.packet,
    source_mdx_sha256: pin.mdx,
    previous_mdx_sha256: pin.previous,
    release_before: historical.find((m) => m.route === receipt.route),
    release_after: release,
    legacy_ids: legacyIds(original.toString('utf8')),
    withheld_unit_ids: pin.held,
    withheld_figure_ids: pin.held_figures,
    visible_figures: receipt.figures.map((f) => ({
      figure_id: f.figure_id,
      path: f.path,
      sha256: f.sha256,
    })),
    production_w5: 'PENDING_INDEPENDENT',
    publication_qualification: 'PENDING_INDEPENDENT_PRODUCTION_W5',
  });
}
files.set(
  registryPath,
  await format(JSON.stringify(registry), { parser: 'json' }),
);
files.set(initialPath, JSON.stringify(initial, null, 2) + '\n');
files.set(
  'docs/r8xm-guarded-release-jan02.json',
  await format(JSON.stringify(proofs), { parser: 'json' }),
);
if (options.includes('--write')) {
  for (const [file, bytes] of files) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  for (const path of retired) await unlink(path);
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
