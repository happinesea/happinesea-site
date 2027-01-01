import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchPublication } from '../../scripts/lib/publication-fetch.mjs';

test('temporary 503 responses are drained and retried; successful bytes remain exact', async () => {
  const replies = [
    new Response('temporary', { status: 503 }),
    new Response('temporary again', { status: 503 }),
    new Response('exact artifact bytes'),
  ];
  const waits = [],
    observations = [];
  let calls = 0;
  const response = await fetchPublication(
    'https://example.invalid/image.jpeg',
    {
      fetcher: async () => replies[calls++],
      wait: async (ms) => waits.push(ms),
      onRetry: (event) => observations.push(event),
    },
  );
  assert.equal(calls, 3);
  assert.equal(response, replies[2]);
  assert.equal(await response.text(), 'exact artifact bytes');
  assert(replies[0].bodyUsed && replies[1].bodyUsed);
  assert.deepEqual(waits, [500, 1500]);
  assert.deepEqual(
    observations.map((x) => x.status),
    [503, 503],
  );
});

test('persistent 503 stays a failure after exactly three requests', async () => {
  let calls = 0;
  const response = await fetchPublication(
    'https://example.invalid/image.jpeg',
    {
      fetcher: async () => {
        calls++;
        return new Response('still unavailable', { status: 503 });
      },
      wait: async () => {},
    },
  );
  assert.equal(calls, 3);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'still unavailable');
});

test('permanent errors and successful responses are not retried', async () => {
  for (const status of [200, 403, 404, 500]) {
    let calls = 0;
    const original = new Response('unchanged body', { status });
    const response = await fetchPublication('https://example.invalid/page/', {
      fetcher: async () => {
        calls++;
        return original;
      },
      wait: async () => assert.fail('unexpected retry delay'),
    });
    assert.equal(response, original);
    assert.equal(calls, 1);
    assert.equal(response.status, status);
  }
});

test('network exceptions propagate without being converted into a successful response', async () => {
  const error = new TypeError('network unavailable');
  let calls = 0;
  await assert.rejects(
    fetchPublication('https://example.invalid/page/', {
      fetcher: async () => {
        calls++;
        throw error;
      },
    }),
    (observed) => observed === error,
  );
  assert.equal(calls, 1);
});
