import pilot from '../data/manuals/receiver-web-pilot.json' with { type: 'json' };
import batch2 from '../data/manuals/receiver-web-batch2.json' with { type: 'json' };

import batch3 from '../data/manuals/receiver-web-batch3.json' with { type: 'json' };

import batch4 from '../data/manuals/receiver-web-batch4.json' with { type: 'json' };

import batch5 from '../data/manuals/receiver-web-batch5.json' with { type: 'json' };

import batch6 from '../data/manuals/receiver-web-batch6.json' with { type: 'json' };

import bymedb from '../data/manuals/bymedb-web.json' with { type: 'json' };

import remaining from '../data/manuals/remaining-web.json' with { type: 'json' };

import guarded from '../data/manuals/guarded-manual-releases.json' with { type: 'json' };
import continuation from '../data/manuals/continuation-web.json' with { type: 'json' };
import { validateGuardedRegistry } from './guarded-release-registry.mjs';

const originals = [
  ...pilot.manuals,
  ...batch2.manuals,
  ...batch3.manuals,
  ...batch4.manuals,
  ...batch5.manuals,
  ...batch6.manuals,
  ...bymedb.manuals,
  ...remaining.manuals,
  ...continuation.manuals,
];
const overrides = new Map(guarded.manuals.map((m) => [m.product_id, m]));
validateGuardedRegistry(originals, guarded.manuals);
if (
  overrides.size !== guarded.manuals.length ||
  guarded.manuals.some(
    (m) =>
      m.route !== `/manuals/${m.product_id}/` ||
      !Array.isArray(m.release_pages) ||
      originals.some(
        (o) => o.product_id === m.product_id && o.route !== m.route,
      ),
  )
)
  throw new Error('Invalid guarded manual override');
const manuals = [
  ...originals.map((m) => overrides.get(m.product_id) ?? m),
  ...guarded.manuals.filter(
    (m) => !originals.some((o) => o.product_id === m.product_id),
  ),
];
if (new Set(manuals.map((m) => m.product_id)).size !== manuals.length)
  throw new Error('Duplicate receiver manual scope');
export default { manuals };
