const delays = [500, 1500];

// Retry only the temporary status observed during origin verification. A final
// non-200 response still reaches the caller's unchanged status/hash checks.
export async function fetchPublication(
  url,
  {
    fetcher = fetch,
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    onRetry = () => {},
  } = {},
) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetcher(url);
    if (response.status !== 503 || attempt === delays.length) return response;
    await response.arrayBuffer();
    onRetry({ attempt: attempt + 1, status: 503, delay_ms: delays[attempt] });
    await wait(delays[attempt]);
  }
}
