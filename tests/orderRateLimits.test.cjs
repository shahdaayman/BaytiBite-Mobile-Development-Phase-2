const test = require('node:test');
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const path = require('node:path');
const requireBackend = createRequire(path.join(__dirname, '../backend/package.json'));
const express = requireBackend('express');

test('order polling and history do not exhaust the checkout allowance', async t => {
  const {createRateLimitInfrastructure, registerOrderRateLimits} = await import('../backend/src/rateLimits.js');
  const infrastructure = await createRateLimitInfrastructure({NODE_ENV: 'test'});
  const app = express();
  app.use((req, res, next) => {req.userId = req.get('X-Test-User') || 'customer-a'; next();});
  registerOrderRateLimits(app, infrastructure);
  app.get(['/orders', '/orders/:id', '/checkout/quote'], (req, res) => res.json({ok: true}));
  app.post('/orders', (req, res) => res.status(201).json({id: 'order'}));
  const server = await new Promise(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  t.after(async () => {await new Promise(resolve => server.close(resolve)); await infrastructure.close();});
  const base = `http://127.0.0.1:${server.address().port}`;
  // More than the old combined limit, using all three normal read paths.
  for (let i = 0; i < 30; i++) {
    const url = ['/orders?filter=ONGOING', '/orders/tracked-order', '/checkout/quote'][i % 3];
    assert.equal((await fetch(base + url)).status, 200);
  }
  for (let i = 0; i < 10; i++) assert.equal((await fetch(base + '/orders', {method: 'POST'})).status, 201);
  const limited = await fetch(base + '/orders', {method: 'POST'});
  assert.equal(limited.status, 429, 'creating too many orders remains limited');
  assert.ok((await limited.json()).retryAfter > 0);
  assert.equal((await fetch(base + '/orders')).status, 200, 'reads still work after the write allowance is exhausted');
  assert.equal((await fetch(base + '/orders', {method: 'POST', headers: {'X-Test-User': 'customer-b'}})).status, 201, 'limits are per customer');
  for (let i = 31; i < 120; i++) assert.equal((await fetch(base + '/orders')).status, 200);
  assert.equal((await fetch(base + '/orders')).status, 429, 'reads keep a separate bounded allowance');
});
