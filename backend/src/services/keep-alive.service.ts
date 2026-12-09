const KEEP_ALIVE_INTERVAL_MS = 10 * 60 * 1000;
const KEEP_ALIVE_TIMEOUT_MS = 20 * 1000;

export function startKeepAlive(baseUrl: string) {
  const healthUrl = new URL('/api/health', baseUrl);
  const timer = setInterval(() => {
    void fetch(healthUrl, { signal: AbortSignal.timeout(KEEP_ALIVE_TIMEOUT_MS) })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Health endpoint returned HTTP ${response.status}.`);
        }
        console.info('Keep-alive health check succeeded.');
      })
      .catch((error: unknown) => {
        console.error('Keep-alive health check failed.', error);
      });
  }, KEEP_ALIVE_INTERVAL_MS);
  timer.unref();
}
