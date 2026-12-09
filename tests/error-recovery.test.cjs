const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function load(name, overrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src/utils', name), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = {
    exports: {}, console: { error() {}, warn() {} },
    __APP_VERSION__: 'test',
    window: { location: { pathname: '/explore/movies' }, addEventListener() {} },
    ...overrides,
  };
  vm.runInNewContext(compiled, context);
  return context.exports;
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('Safari script denial triggers chunk recovery without treating all TypeErrors as chunk errors', () => {
  const { isChunkLoadError } = load('isChunkLoadError.ts');
  assert.equal(isChunkLoadError('Cross-origin script load denied by Cross-Origin Resource Sharing policy.'), true);
  assert.equal(isChunkLoadError('Failed to fetch dynamically imported module: /assets/page.js'), true);
  assert.equal(isChunkLoadError('Cannot read properties of undefined'), false);
  assert.equal(isChunkLoadError('Network Error'), false);
});

test('failed reports survive reload and retry with their original time and path', async () => {
  const storage = new Map();
  const localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const failing = load('clientErrorLogger.ts', {
    localStorage, fetch: async () => { throw new Error('Login redirect blocked'); },
  });
  failing.reportClientError('route', new Error('Cross-origin script load denied'));
  await settle();
  const original = JSON.parse(storage.get('bingebox-error-reports'))[0];
  assert.equal(original.path, '/explore/movies');
  assert.equal(original.delivered, undefined);
  const requests = [];
  const reopened = load('clientErrorLogger.ts', {
    localStorage, fetch: async (url, options) => { requests.push({ url, options }); return { status: 204 }; },
  });
  reopened.retrySavedErrorReports();
  reopened.retrySavedErrorReports();
  await settle();
  assert.equal(requests.length, 1);
  const body = JSON.parse(requests[0].options.body);
  assert.equal(body.time, original.time);
  assert.equal(body.id, original.id);
  assert.equal(body.path, original.path);
  assert.equal(requests[0].options.redirect, 'error');
  assert.equal(JSON.parse(storage.get('bingebox-error-reports'))[0].delivered, true);
  reopened.retrySavedErrorReports();
  await settle();
  assert.equal(requests.length, 1);
});

test('HTML success and HTTP failures never mark a report delivered', async () => {
  for (const status of [200, 403, 429, 500]) {
    let saved = JSON.stringify([{ id: 'saved', kind: 'route', path: '/explore/movies', message: 'script denied' }]);
    const logger = load('clientErrorLogger.ts', {
      localStorage: { getItem: () => saved, setItem: (_key, value) => { saved = value; } },
      fetch: async () => ({ status }),
    });
    logger.retrySavedErrorReports();
    await settle();
    assert.equal(JSON.parse(saved)[0].delivered, undefined);
  }
});

test('unavailable storage does not prevent immediate server reporting', async () => {
  let requests = 0;
  const logger = load('clientErrorLogger.ts', {
    localStorage: { getItem() { throw new Error('Storage unavailable'); }, setItem() { throw new Error('Storage unavailable'); } },
    fetch: async () => { requests++; return { status: 204 }; },
  });
  logger.retrySavedErrorReports();
  logger.reportClientError('route', new Error('script denied'));
  await settle();
  assert.equal(requests, 1);
});
