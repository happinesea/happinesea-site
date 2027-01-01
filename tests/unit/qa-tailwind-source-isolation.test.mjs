import assert from 'node:assert/strict';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

test('raw QA evidence cannot add application utilities while real application classes still compile', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const stylesheet = resolve(root, 'src/styles/global.css');
  const input = await readFile(stylesheet, 'utf8');
  const control = `src/qa-source-isolation-${process.pid}.html`;
  const evidence = `docs/qa-evidence/qa-source-isolation-${process.pid}.html`;
  const created = [];
  async function build(css) {
    const compiler = await compile(css, {
      base: dirname(stylesheet),
      onDependency() {},
    });
    const automatic =
      compiler.root === 'none'
        ? []
        : compiler.root === null
          ? [{ base: root, pattern: '**/*', negated: false }]
          : [{ ...compiler.root, negated: false }];
    const scanner = new Scanner({
      sources: [...automatic, ...compiler.sources],
    });
    return compiler.build(scanner.scan());
  }
  try {
    await writeFile(
      resolve(root, control),
      '<div class="' + ['z-', '[', 2147483218, ']'].join('') + '"></div>',
      { flag: 'wx' },
    );
    created.push(control);
    await writeFile(
      resolve(root, evidence),
      '<div class="' + ['z-', '[', 2147483217, ']'].join('') + '"></div>',
      { flag: 'wx' },
    );
    created.push(evidence);
    const isolated = await build(input);
    assert.match(isolated, /z-index:\s*2147483218/);
    assert.equal(
      /z-index:\s*2147483217/.test(isolated),
      false,
      'QA snapshot candidate leaked',
    );
    assert.match(isolated, /\.print\\:hidden/);
    const withoutExclusion = input.replace(
      /@source not ['"]\.\.\/\.\.\/docs\/qa-evidence['"];\s*/,
      '',
    );
    const exposed = await build(withoutExclusion);
    assert.match(exposed, /z-index:\s*2147483217/);
    assert.match(exposed, /z-index:\s*2147483218/);
  } finally {
    for (const file of created) await unlink(resolve(root, file));
  }
});
