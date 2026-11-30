type ErrorKind = 'route' | 'window' | 'promise' | 'preload' | 'api' | 'storage';

const recentReports = new Map<string, number>();

function clean(value: string, limit: number): string {
  return value
    .replace(/https?:\/\/[^\s)]+/g, (url) => {
      try {
        const parsed = new URL(url);
        return `${parsed.origin}${parsed.pathname}`;
      } catch {
        return '[url]';
      }
    })
    .slice(0, limit);
}

export function reportClientError(
  kind: ErrorKind,
  error: unknown,
  context?: Record<string, string | number | null>,
): void {
  const raw = error instanceof Error ? error : new Error(String(error));
  const message = clean(raw.message, 1000);
  const report = {
    id:
      crypto.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    time: new Date().toISOString(),
    kind,
    version: __APP_VERSION__,
    path: window.location.pathname,
    name: clean(raw.name, 80),
    message,
    stack: clean(raw.stack ?? '', 3000),
    context,
  };

  const fingerprint = `${kind}:${report.path}:${message}`;
  const now = Date.now();
  if (now - (recentReports.get(fingerprint) ?? 0) < 5000) return;
  recentReports.set(fingerprint, now);
  if (recentReports.size > 50) recentReports.clear();

  // eslint-disable-next-line no-console
  console.error('Client error report', report);
  try {
    const saved = JSON.parse(
      localStorage.getItem('bingebox-error-reports') ?? '[]',
    );
    localStorage.setItem(
      'bingebox-error-reports',
      JSON.stringify([
        ...(Array.isArray(saved) ? saved.slice(-9) : []),
        report,
      ]),
    );
  } catch {
    // Storage may be unavailable; the server report can still succeed.
  }

  void fetch('/api/client-errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // The deployed API may still validate against the original four kinds.
    // Keep new local categories visible in the message while sending a kind it
    // already accepts, so reports continue to reach PM2 before the API updates.
    body: JSON.stringify({
      ...report,
      kind: kind === 'api' || kind === 'storage' ? 'window' : kind,
      message:
        kind === 'api' || kind === 'storage'
          ? `[${kind}] ${message}`
          : message,
    }),
    keepalive: true,
  }).catch((error: unknown) => {
    // Avoid recursively reporting a failed report request.
    console.warn('[client-error-report-failed]', {
      message: error instanceof Error ? clean(error.message, 300) : 'Unknown error',
    });
  });
}

export function installClientErrorLogging(): void {
  window.addEventListener('error', (event) => {
    if (event instanceof ErrorEvent && event.error) {
      reportClientError('window', event.error);
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError('promise', event.reason);
  });
  window.addEventListener('vite:preloadError', (event) => {
    reportClientError(
      'preload',
      (event as Event & { payload?: unknown }).payload,
    );
  });
}
