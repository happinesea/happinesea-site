import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeEditorialSidebar } from '../../scripts/lib/manual-editorial-sidebar.mjs';

test('a partial manual regeneration keeps other product navigation and its order', () => {
  const previous = [
    { slug: 'at10-ii' },
    { slug: 'rc8x-full', label: 'old' },
    { slug: 'pixhawk' },
  ];
  const incoming = [{ slug: 'rc8x-full', label: 'reviewed' }];
  assert.deepEqual(mergeEditorialSidebar(previous, incoming), [
    previous[0],
    incoming[0],
    previous[2],
  ]);
  assert.equal(previous[1].label, 'old');
});

test('new review books append once without duplicating an updated book', () => {
  assert.deepEqual(
    mergeEditorialSidebar(
      [{ slug: 'rc8x-full' }],
      [{ slug: 'rc8x-full', label: 'new' }, { slug: 'rc8x-quick' }],
    ),
    [{ slug: 'rc8x-full', label: 'new' }, { slug: 'rc8x-quick' }],
  );
});

test('the first import needs no prior sidebar', () => {
  const incoming = [{ slug: 'r8fg' }];
  assert.deepEqual(mergeEditorialSidebar([], incoming), incoming);
});
