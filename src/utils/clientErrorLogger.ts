type ErrorKind = 'route' | 'window' | 'promise' | 'preload' | 'api' | 'storage';

const recentReports = new Map<string, number>();
const sending = new Set<string>();
const reportsKey = 'bingebox-error-reports';

interface ClientReport {
  id: string;
  kind: ErrorKind;
  message: string;
  path: string;
  delivered?: boolean;
}

function savedReports(): ClientReport[] {
  const saved: unknown = JSON.parse(localStorage.getItem(reportsKey) ?? '[]');
  return Array.isArray(saved)
    ? saved.filter(
        (report): report is ClientReport =>
          report &&
          typeof report === 'object' &&
          typeof report.id === 'string' &&
          typeof report.kind === 'string' &&
          typeof report.message === 'string' &&
          typeof report.path === 'string',
      )
    : [];
}

async function sendReport(report: ClientReport): Promise<void> {
  if (report.delivered || sending.has(report.id)) return;
  sending.add(report.id);
  try {
    const response = await fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // A login redirect must count as a failed report, even if it returns HTML.
      redirect: 'error',
      body: JSON.stringify({
        ...report,
        kind:
          report.kind === 'api' || report.kind === 'storage'
            ? 'window'
            : report.kind,
        message:
          report.kind === 'api' || report.kind === 'storage'
            ? `[${report.kind}] ${report.message}`.slice(0, 1000)
            : report.message,
      }),
      keepalive: true,
    });
    if (response.status !== 204)
      throw new Error(`Report upload returned ${response.status}`);
    try {
      localStorage.setItem(
        reportsKey,
        JSON.stringify(
          savedReports().map((saved) =>
            saved.id === report.id ? { ...saved, delivered: true } : saved,
          ),
        ),
      );
    } catch {
      // A successful server report does not depend on local storage.
    }
  } catch (error: unknown) {
    console.warn('[client-error-report-failed]', {
      message:
        error instanceof Error ? clean(error.message, 300) : 'Unknown error',
    });
  } finally {
    sending.delete(report.id);
  }
}

export function retrySavedErrorReports(): void {
  try {
    for (const report of savedReports()) void sendReport(report);
  } catch {
    // Reading saved reports must never stop the app from opening.
  }
}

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
      globalThis.crypto?.randomUUID?.() ??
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
    const saved = savedReports();
    localStorage.setItem(
      reportsKey,
      JSON.stringify([
        ...(Array.isArray(saved) ? saved.slice(-9) : []),
        report,
      ]),
    );
  } catch {
    // Storage may be unavailable; the server report can still succeed.
  }

  void sendReport(report);
}

export function installClientErrorLogging(): void {
  retrySavedErrorReports();
  window.addEventListener('online', retrySavedErrorReports);
  window.addEventListener('focus', retrySavedErrorReports);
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
