import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { manualCanonical } from './lib/rc4gs-v2-manual.mjs';
import {
  finalizeLegacyOutputs,
  copyVerifiedAliases,
} from './lib/legacy-compatibility.mjs';
import {
  legacySafetySnapshot,
  withholdLegacySafetyAssets,
} from './lib/legacy-safety-projection.mjs';

const snapshot = legacySafetySnapshot(
  JSON.parse(
    await readFile(
      new URL('../src/data/legacy-compatibility.json', import.meta.url),
      'utf8',
    ),
  ),
);
const manual = JSON.parse(
  await readFile(
    new URL('../src/data/manuals/rc4gs-v2.json', import.meta.url),
    'utf8',
  ),
);
const publicationBase =
  process.env.PUBLICATION_MODE === 'production'
    ? 'https://happinesea.com/'
    : 'https://happinesea.github.io/happinesea-site/';
snapshot.pages = snapshot.pages.map((page) => ({
  ...page,
  canonical:
    page.type === 'drawing_library'
      ? new URL('drawinglibrary/', publicationBase).href
      : manualCanonical(page.canonical, manual),
}));
await withholdLegacySafetyAssets(
  fileURLToPath(new URL('../dist/', import.meta.url)),
  fileURLToPath(new URL('../public/', import.meta.url)),
);
await finalizeLegacyOutputs(
  snapshot,
  fileURLToPath(new URL('../dist/', import.meta.url)),
);
const cutover = JSON.parse(
  await readFile(
    new URL('../src/data/cutover-compatibility.json', import.meta.url),
    'utf8',
  ),
);
await copyVerifiedAliases(
  cutover.aliases.map((alias) => ({
    ...alias,
    canonical: manualCanonical(alias.canonical, manual),
  })),
  fileURLToPath(new URL('../dist/', import.meta.url)),
);
console.log(
  `Verified ${snapshot.pages.length} legacy pages; ${snapshot.assets.filter((a) => a.publication_status !== 'BLOCKED_SAFETY_REVIEW').length} byte-preserved assets and ${snapshot.assets.filter((a) => a.publication_status === 'BLOCKED_SAFETY_REVIEW').length} withheld assets.`,
);
