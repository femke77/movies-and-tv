const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function loadStore() {
  const reads = [];
  const writes = [];
  const source = fs
    .readFileSync(path.join(__dirname, '../src/state/store.ts'), 'utf8')
    .replaceAll('import.meta.env.PROD', 'true');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  const mockRequire = (name) =>
    name === '../utils/clientErrorLogger'
      ? { reportClientError() {} }
      : name === 'idb-keyval'
      ? {
          get: () => {
            const read = deferred();
            reads.push(read);
            return read.promise;
          },
          set: async (_name, value) => { writes.push(value); },
          del: async () => {},
        }
      : require(name);
  new Function('require', 'module', 'exports', compiled)(
    mockRequire,
    module,
    module.exports,
  );
  return { store: module.exports.useStore, reads, writes };
}

test('loading state cannot overwrite saved data before hydration', async () => {
  const { store, reads, writes } = loadStore();
  const loaded = store.getState().initializeStore();
  assert.equal(writes.length, 0);

  const saved = {
    bookmarks: { '42-movie': { id: '42', type: 'movie', dateAdded: 1 } },
    previousSearches: ['movie'],
    continueWatching: [],
  };
  reads.shift().resolve({ state: saved, version: 0 });
  await loaded;
  assert.deepEqual(store.getState().bookmarks, saved.bookmarks);
  assert.deepEqual(store.getState().previousSearches, saved.previousSearches);
  assert.equal(writes.length, 0);

  store.getState().addToPreviousSearches('another');
  assert.deepEqual(writes.at(-1).state.previousSearches, ['movie', 'another']);
});

test('failed hydration blocks writes until a successful retry', async () => {
  const { store, reads, writes } = loadStore();
  reads.shift().reject(new Error('IndexedDB unavailable'));
  await new Promise(setImmediate);
  assert.equal(store.getState().isLoaded, false);
  assert.ok(store.getState().loadError);
  assert.equal(writes.length, 0);

  const retry = store.persist.rehydrate();
  reads.shift().resolve({
    state: { bookmarks: {}, previousSearches: [], continueWatching: [] },
    version: 0,
  });
  await retry;
  assert.equal(store.getState().isLoaded, true);
  assert.equal(store.getState().loadError, null);
  assert.equal(writes.length, 0);
});
