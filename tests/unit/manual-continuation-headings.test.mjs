import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import debt from '../fixtures/manual-continuation-headings.json' with { type: 'json' };
import { continuationHeading } from '../../scripts/lib/manual-semantic-structure.mjs';

test('new or imported manual copy does not add source-page continuation headings', async () => {
  const root = fileURLToPath(
    new URL('../../src/content/docs/manuals/', import.meta.url),
  );
  const files = (await readdir(root, { recursive: true }))
    .filter((file) => /\.mdx?$/.test(file))
    .map((file) => file.replaceAll('\\', '/'));
  for (const path of Object.keys(debt)) {
    assert(files.includes(path), `${path}: remove the stale manual baseline`);
  }
  for (const path of files) {
    const allowed = new Map();
    for (const title of debt[path] ?? [])
      allowed.set(title, (allowed.get(title) ?? 0) + 1);

    const copy = await readFile(join(root, path), 'utf8');
    for (const line of copy.split(/\r?\n/)) {
      const title = /^#{1,6}[ \t]+(.+)$/.exec(line)?.[1];
      if (!title || !continuationHeading.test(title)) continue;
      const remaining = allowed.get(title) ?? 0;
      assert(remaining > 0, `${path}: new continuation heading "${title}"`);
      allowed.set(title, remaining - 1);
    }
    for (const [title, remaining] of allowed)
      assert.equal(
        remaining,
        0,
        `${path}: remove the resolved continuation heading "${title}" from the baseline`,
      );
  }
});
