const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const ts = require('typescript');

const emptyState = () => ({cart: [], favorites: [], orders: [], userName: '', address: '', payment: 'Cash on delivery'});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};

// Render the real provider once to exercise its asynchronous persistence methods
// with React refs, without requiring a native device or a database.
function repository(api) {
  const source = fs.readFileSync(path.join(__dirname, '../src/repositories/AppStateRepository.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true,
  }}).outputText;
  const module = {exports: {}};
  const dependencies = {
    react: React,
    'react-native': {Alert: {alert() {}}},
    '../services/api': {api},
    '../utils/catalog': require('../.test-build/utils/catalog.js'),
    '../utils/errors': {logError() {}, mapError() {return {title: 'Save failed', message: 'Try again'};}},
  };
  new Function('require', 'module', 'exports', compiled)(name => {
    assert.ok(name in dependencies, `unexpected runtime dependency: ${name}`);
    return dependencies[name];
  }, module, module.exports);
  let repo;
  function Probe() {repo = module.exports.useAppStateRepository(); return null;}
  renderToStaticMarkup(React.createElement(module.exports.AppStateRepositoryProvider, null, React.createElement(Probe)));
  return repo;
}

test('a late state refresh preserves a newly selected delivery address', async () => {
  const read = deferred(), started = deferred();
  const repo = repository(async (url, method) => {
    if (method === 'PUT') return {};
    started.resolve();
    return read.promise;
  });
  const refreshing = repo.refresh();
  await started.promise;
  assert.equal(await repo.setState(state => ({...state, address: 'Saved home address'})), true);
  read.resolve(emptyState());
  await refreshing;
  let selected;
  await repo.setState(state => {selected = state.address; return {...state, payment: 'Card'};});
  assert.equal(selected, 'Saved home address');
});

test('address persistence resolves only after the server acknowledges the write', async () => {
  const write = deferred(), started = deferred();
  const repo = repository(async () => {started.resolve(); return write.promise;});
  let completed = false;
  const saved = repo.setState(state => ({...state, address: 'Home'})).then(result => {completed = true; return result;});
  await started.promise;
  assert.equal(completed, false);
  write.resolve({});
  assert.equal(await saved, true);
});

test('refresh waits for a pending address write before reading server state', async () => {
  const write = deferred(), started = deferred();
  let reads = 0;
  const repo = repository(async (url, method) => {
    if (method === 'PUT') {started.resolve(); return write.promise;}
    reads++;
    return {...emptyState(), address: 'Home'};
  });
  const saved = repo.setState(state => ({...state, address: 'Home'}));
  await started.promise;
  const refreshing = repo.refresh();
  await Promise.resolve();
  assert.equal(reads, 0);
  write.resolve({});
  await Promise.all([saved, refreshing]);
  assert.equal(reads, 1);
});

test('recovery from an earlier failed save cannot erase a newer address selection', async () => {
  const recovery = deferred(), recovering = deferred();
  let writes = 0;
  const repo = repository(async (url, method) => {
    if (method === 'PUT') {
      if (++writes === 1) throw new Error('Connection lost');
      return {};
    }
    recovering.resolve();
    return recovery.promise;
  });
  const failed = repo.setState(state => ({...state, address: 'Old address'}));
  await recovering.promise;
  const saved = repo.setState(state => ({...state, address: 'New address'}));
  recovery.resolve(emptyState());
  assert.equal(await failed, false);
  assert.equal(await saved, true);
  let selected;
  await repo.setState(state => {selected = state.address; return {...state};});
  assert.equal(selected, 'New address');
});
