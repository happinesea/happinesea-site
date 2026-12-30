// Validate the registry itself: adapters are not the only way JSON can change.
export function validateGuardedRegistry(originals, guarded) {
  const owners = new Map();
  for (const entry of originals) {
    if (owners.has(entry.route))
      throw new Error(`Duplicate original route: ${entry.route}`);
    owners.set(entry.route, entry.product_id);
  }
  const products = new Set();
  const routes = new Set();
  for (const manual of guarded) {
    const root = `/manuals/${manual.product_id}/`;
    if (
      !/^[a-z0-9-]+$/.test(manual.product_id) ||
      products.has(manual.product_id) ||
      manual.route !== root ||
      !Array.isArray(manual.release_pages) ||
      !manual.release_pages.length ||
      manual.release_pages[0].route !== root ||
      originals.some(
        (old) => old.product_id === manual.product_id && old.route !== root,
      )
    )
      throw new Error('Invalid guarded manual override');
    products.add(manual.product_id);
    for (const page of manual.release_pages) {
      if (
        typeof page.route !== 'string' ||
        !page.route.startsWith(root) ||
        !/^(?:[a-z0-9-]+\/)*$/.test(page.route.slice(root.length)) ||
        routes.has(page.route) ||
        (owners.has(page.route) && owners.get(page.route) !== manual.product_id)
      )
        throw new Error(`Invalid or conflicting guarded page: ${page.route}`);
      routes.add(page.route);
    }
  }
}
