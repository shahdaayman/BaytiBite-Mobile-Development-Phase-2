const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const errors = require('../.test-build/utils/errors.js');

test('API rate limits have a clear message and preserve OTP-specific handling', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/services/api.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
  const module = {exports: {}};
  const dependencies = {
    'expo-secure-store': {},
    'react-native': {Platform: {OS: 'web'}},
    react: {},
    '../utils/errors': errors,
  };
  new Function('require', 'module', 'exports', 'process', 'fetch', compiled)(name => {
    assert.ok(name in dependencies, `unexpected runtime dependency: ${name}`);
    return dependencies[name];
  }, module, module.exports, {env: {EXPO_PUBLIC_API_URL: 'https://api.example.test'}}, async () => ({
    ok: false, status: 429,
    json: async () => ({error: 'Too many requests.', retryAfter: 900}),
  }));
  for (const [url, code] of [['/orders?filter=ONGOING', 'RATE_LIMIT'], ['/orders/id', 'RATE_LIMIT'], ['/auth/verify-otp', 'OTP_RATE_LIMIT']]) {
    await assert.rejects(module.exports.api(url), error => {
      assert.equal(error.code, code);
      assert.equal(error.retryAfter, 900);
      assert.equal(errors.mapError(error).title, 'Please wait');
      return true;
    });
  }
});
