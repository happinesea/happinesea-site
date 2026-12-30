import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { docsLoader } from '@astrojs/starlight/loaders';
import receiverManuals from './receiver-manuals.mjs';
import {
  initialManualReleaseEntries,
  isInitialManualRelease,
} from './manual-release.mjs';

export function manualDocsLoader(): ReturnType<typeof docsLoader> {
  const loader = docsLoader();
  const production = process.env.PUBLICATION_MODE === 'production';
  const fidelityPreview = process.env.MANUAL_FIDELITY_PREVIEW === '1';
  if (!production && !fidelityPreview) return loader;
  const known = new Map(
    receiverManuals.manuals.flatMap((entry) => [
      [entry.route, entry] as const,
      ...('release_pages' in entry
        ? (entry.release_pages as Array<{ route: string; mdx_sha256: string }>)
            .slice(1)
            .map((page) => [page.route, { ...entry, ...page }] as const)
        : []),
    ]),
  );
  return {
    ...loader,
    async load(context) {
      await loader.load(context);
      const seen = new Set<string>();
      for (const [id, entry] of context.store.entries()) {
        const route = `/${entry.data.slug}/`;
        if (fidelityPreview && route.startsWith('/manuals/fidelity-preview/')) {
          context.store.set({
            ...entry,
            digest: `${entry.digest}:fidelity-preview-no-search`,
            data: { ...entry.data, pagefind: false },
          });
          continue;
        }
        if (!production) continue;
        const manual = known.get(route);
        if (!manual) continue;
        if (!isInitialManualRelease(manual)) {
          // RTC8 is an existing noindex compatibility URL outside the product catalogue.
          if (
            manual.publication_status !== 'PUBLISHED' &&
            route !== '/manuals/rtc8/'
          )
            context.store.delete(id);
          continue;
        }
        const bytes = await readFile(resolve(entry.filePath ?? ''));
        const hash = createHash('sha256').update(bytes).digest('hex');
        if (hash !== manual.mdx_sha256)
          throw new Error(`Initial release MDX SHA mismatch: ${route}`);
        seen.add(route);
        const head = Array.isArray(entry.data.head) ? entry.data.head : [];
        context.store.set({
          ...entry,
          digest: `${entry.digest}:initial-release`,
          data: {
            ...entry.data,
            status: 'published',
            draft: false,
            head: head.filter(
              (tag) => !(tag.tag === 'meta' && tag.attrs?.name === 'robots'),
            ),
          },
        });
      }
      for (const release of initialManualReleaseEntries) {
        if (!production) break;
        if (!seen.has(release.route))
          throw new Error(
            `Initial release route missing or not bound to manifest: ${release.route}`,
          );
      }
    },
  };
}
