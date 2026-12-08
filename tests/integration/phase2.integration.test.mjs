// Phase 2 end-to-end regression suite. Runs the real Express API against a
// disposable PostgreSQL database. It is skipped unless INTEGRATION_DATABASE_URL is
// set, and it refuses to run against a database whose name does not contain "test".
//
//   INTEGRATION_DATABASE_URL=postgresql://.../baytibite_test npm run test:integration
//
// The database must already have every migration applied (npx prisma migrate deploy).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
const skip = !databaseUrl
  ? 'INTEGRATION_DATABASE_URL is not set'
  : !/test/i.test(new URL(databaseUrl).pathname)
    ? 'refusing to run: the database name must contain "test"'
    : false;

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend');
const requireBackend = createRequire(path.join(backendDir, 'package.json'));
const port = 4600 + Math.floor(Math.random() * 300);
const base = `http://127.0.0.1:${port}`;
const run = randomBytes(4).toString('hex');

let db, bcrypt, server;
const tokens = {};

async function api(pathname, { method = 'GET', token, body } = {}) {
  const response = await fetch(base + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await response.json();
  } catch {}
  return { status: response.status, data };
}

async function makeUser(role, label) {
  const password = `Pw-${randomBytes(6).toString('hex')}-A1!`;
  const user = await db.user.create({
    data: {
      email: `${label}-${run}@example.test`,
      name: `${label} ${run}`,
      phone: '+201000000000',
      role,
      emailVerified: true,
      passwordHash: await bcrypt.hash(password, 4),
    },
  });
  const login = await api('/auth/login', { method: 'POST', body: { email: user.email, password } });
  assert.equal(login.status, 200, 'test user can log in');
  return { user, token: login.data.token };
}

async function collect(pathname, token, key = 'items', limit = 20) {
  const seen = [];
  let cursor = null;
  for (let page = 0; page < 50; page++) {
    const separator = pathname.includes('?') ? '&' : '?';
    const url = `${pathname}${separator}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const result = await api(url, { token });
    assert.equal(result.status, 200, `${url} -> ${JSON.stringify(result.data)}`);
    assert.ok(result.data[key].length <= limit, 'page never exceeds the requested size');
    seen.push(...result.data[key]);
    cursor = result.data.nextCursor;
    if (!cursor) return seen;
  }
  throw new Error('pagination did not terminate');
}

test('phase 2 integration', { skip, timeout: 240000 }, async (t) => {
  const { PrismaClient } = requireBackend('@prisma/client');
  bcrypt = requireBackend('bcryptjs');
  db = new PrismaClient({ datasourceUrl: databaseUrl });
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      PORT: String(port),
      NODE_ENV: 'test',
      JWT_SECRET: randomBytes(32).toString('hex'),
      OTP_HMAC_SECRET: randomBytes(32).toString('hex'),
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: '1',
      REDIS_URL: '',
      IMAGE_ALLOWED_HOSTS: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (chunk) => (output += chunk));
  server.stderr.on('data', (chunk) => (output += chunk));
  for (let i = 0; i < 100 && !output.includes('BaytiBite API ready'); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(output.includes('BaytiBite API ready'), `server started: ${output}`);

  t.after(async () => {
    server.kill('SIGTERM');
    await db.$disconnect();
  });

  const admin = await makeUser('ADMIN', 'admin');
  const admin2 = await makeUser('ADMIN', 'admin2');
  const customer = await makeUser('CUSTOMER', 'customer');
  tokens.admin = admin.token;
  const meal = await db.meal.findFirst({ where: { archived: false } });
  assert.ok(meal, 'catalog has at least one meal (run the seed script first)');

  await t.test('existing authentication and authorization still hold', async () => {
    assert.equal((await api('/admin/orders')).status, 401);
    assert.equal((await api('/admin/orders', { token: customer.token })).status, 403);
    assert.equal((await api('/orders', { token: admin.token })).status, 403);
    const temp = await makeUser('CUSTOMER', 'logout');
    assert.equal((await api('/me', { token: temp.token })).status, 200);
    assert.equal((await api('/auth/logout', { method: 'POST', token: temp.token })).status, 200);
    assert.equal((await api('/me', { token: temp.token })).status, 401, 'revoked session is rejected');
  });

  await t.test('pagination limits and invalid inputs are rejected', async () => {
    for (const query of ['limit=0', 'limit=51', 'limit=abc', 'limit=-1', 'limit=10.5', 'cursor=@@@', 'cursor=e30']) {
      const result = await api(`/admin/customers?${query}`, { token: admin.token });
      assert.equal(result.status, 400, query);
      assert.equal(result.data.code, 'INVALID_PAGINATION');
    }
    const forged = Buffer.from(JSON.stringify(['not-a-date', 'x'])).toString('base64url');
    assert.equal((await api(`/admin/customers?cursor=${forged}`, { token: admin.token })).status, 400);
    const defaults = await api('/admin/customers', { token: admin.token });
    assert.ok(defaults.data.items.length <= 20, 'default page size is bounded');
    assert.equal((await api('/admin/orders?status=Bogus', { token: admin.token })).status, 400);
    assert.equal((await api('/admin/payments?status=bogus', { token: admin.token })).status, 400);
  });

  await t.test('deterministic pagination with identical timestamps', async () => {
    const sameInstant = new Date('2020-01-01T00:00:00.000Z');
    await db.user.createMany({
      data: Array.from({ length: 47 }, (_, i) => ({
        email: `bulk-${i}-${run}@example.test`,
        name: `Bulk ${run} ${i}`,
        phone: '+201000000001',
        passwordHash: 'x',
        createdAt: sameInstant,
      })),
    });
    const rows = await collect(`/admin/customers?search=${encodeURIComponent(`Bulk ${run}`)}`, admin.token, 'items', 10);
    assert.equal(rows.length, 47, 'every record appears');
    assert.equal(new Set(rows.map((row) => row.id)).size, 47, 'no record repeats');
    const again = await collect(`/admin/customers?search=${encodeURIComponent(`Bulk ${run}`)}`, admin.token, 'items', 10);
    assert.deepEqual(
      again.map((row) => row.id),
      rows.map((row) => row.id),
      'ordering is stable between runs',
    );
  });

  await t.test('search and filtering apply to the whole dataset, not one page', async () => {
    const orders = [];
    for (let i = 0; i < 45; i++) {
      orders.push(
        await db.order.create({
          data: {
            userId: customer.user.id,
            address: 'Integration address',
            payment: 'Cash on delivery',
            subtotal: meal.price,
            deliveryFee: 20,
            total: meal.price + 20,
            status: i % 9 === 0 ? 'Delivered' : 'Confirmed',
            placedAt: new Date(Date.now() - i * 1000),
            items: { create: [{ mealId: meal.id, quantity: 1, unitPrice: meal.price }] },
            paymentRecord: { create: { method: 'CASH_ON_DELIVERY', amount: meal.price + 20 } },
          },
        }),
      );
    }
    const delivered = await collect('/admin/orders?status=Delivered', admin.token, 'items', 3);
    const expected = await db.order.count({ where: { status: 'Delivered' } });
    assert.equal(delivered.length, expected);
    assert.ok(delivered.every((order) => order.status === 'Delivered'));
    const oldest = orders[orders.length - 1];
    const found = await api(`/admin/orders?search=${oldest.id.slice(0, 8)}&limit=5`, { token: admin.token });
    assert.ok(found.data.items.some((order) => order.id === oldest.id), 'search finds a record outside page one');
    const history = await collect('/orders?filter=DELIVERED', customer.token, 'items', 4);
    assert.equal(history.length, orders.filter((o) => o.status === 'Delivered').length);
    const state = await api('/state', { token: customer.token });
    assert.equal(state.data.orders.length, 20, 'state embeds a bounded number of orders');
    assert.equal(state.data.hasMoreOrders, true);
    const payments = await api('/admin/payments?limit=5', { token: admin.token });
    assert.equal(payments.data.items.length, 5);
    const pendingSum = await db.payment.aggregate({ where: { status: 'PENDING' }, _sum: { amount: true } });
    assert.equal(payments.data.statistics.pendingTotal, pendingSum._sum.amount, 'statistics cover every payment');
  });

  await t.test('catalog aggregates match the original in-memory statistics', async () => {
    const { kitchenStatistics, rankPopularMealIds } = await import(path.join(backendDir, 'src/catalog.js'));
    const { ratingStatistics } = await import(path.join(backendDir, 'src/reviews.js'));
    const deliveredOrder = await db.order.findFirst({ where: { userId: customer.user.id, status: 'Delivered' } });
    await db.review.create({ data: { userId: customer.user.id, mealId: meal.id, orderId: deliveredOrder.id, rating: 4 } });
    const [meals, kitchens, deliveredItems, reviews] = await Promise.all([
      db.meal.findMany({ where: { archived: false } }),
      db.kitchen.findMany(),
      db.orderItem.findMany({
        where: { order: { status: 'Delivered' } },
        select: { orderId: true, mealId: true, quantity: true, meal: { select: { kitchenId: true } } },
      }),
      db.review.findMany({
        where: { moderation: null, deletedAt: null },
        select: { mealId: true, rating: true, meal: { select: { kitchenId: true } } },
      }),
    ]);
    const stats = kitchenStatistics(kitchens, meals, deliveredItems);
    const ratings = ratingStatistics(reviews);
    const catalog = (await api('/catalog')).data;
    assert.deepEqual(catalog.popularMealIds, rankPopularMealIds(meals, deliveredItems));
    for (const kitchen of catalog.kitchens) {
      assert.equal(kitchen.completedOrders, stats.get(kitchen.id).completedOrders);
      assert.equal(kitchen.rating, ratings.kitchens.get(kitchen.id)?.rating ?? null);
    }
    for (const item of catalog.meals) assert.equal(item.reviews, ratings.meals.get(item.id)?.reviewCount ?? 0);
  });

  // Tickets are created directly so the per-customer support rate limit is spent only
  // on the operations under test; one ticket is created through the API below.
  const newTicket = async (subject = `Ticket ${randomUUID().slice(0, 8)}`) =>
    db.supportTicket.create({
      data: {
        customerId: customer.user.id,
        subject,
        category: 'ORDERS',
        messages: { create: { senderId: customer.user.id, message: 'Initial description' } },
      },
    });

  await t.test('support tickets return backend-derived actions', async () => {
    const created = await api('/support/tickets', {
      method: 'POST',
      token: customer.token,
      body: { subject: 'API created ticket', category: 'ORDERS', description: 'Initial description' },
    });
    assert.equal(created.status, 201);
    const ticket = created.data;
    assert.deepEqual(ticket.actions, { canReply: true, canClose: false });
    const adminView = await api(`/admin/support/tickets/${ticket.id}`, { token: admin.token });
    assert.deepEqual(adminView.data.actions.statusTransitions, ['IN_PROGRESS', 'RESOLVED']);
  });

  await t.test('concurrent administrators cannot overwrite each other', async () => {
    for (let round = 0; round < 8; round++) {
      const ticket = await newTicket();
      const [a, b] = await Promise.all([
        api(`/admin/support/tickets/${ticket.id}/status`, {
          method: 'PATCH',
          token: admin.token,
          body: { status: 'RESOLVED', expectedStatus: 'OPEN' },
        }),
        api(`/admin/support/tickets/${ticket.id}/status`, {
          method: 'PATCH',
          token: admin2.token,
          body: { status: 'IN_PROGRESS', expectedStatus: 'OPEN' },
        }),
      ]);
      const statuses = [a.status, b.status].sort();
      assert.deepEqual(statuses, [200, 409], `exactly one change wins (round ${round})`);
      const loser = a.status === 409 ? a : b;
      assert.equal(loser.data.code, 'TICKET_CONFLICT');
      const stored = await db.supportTicket.findUnique({ where: { id: ticket.id } });
      const winner = a.status === 200 ? 'RESOLVED' : 'IN_PROGRESS';
      assert.equal(stored.status, winner);
      assert.equal(stored.resolvedAt !== null, winner === 'RESOLVED');
    }
    const ticket = await newTicket();
    const stale = await api(`/admin/support/tickets/${ticket.id}/status`, {
      method: 'PATCH',
      token: admin.token,
      body: { status: 'RESOLVED', expectedStatus: 'IN_PROGRESS' },
    });
    assert.equal(stale.status, 409, 'a stale view is rejected');
  });

  await t.test('resolution timestamp is preserved when a ticket is closed', async () => {
    const ticket = await newTicket();
    await api(`/admin/support/tickets/${ticket.id}/status`, { method: 'PATCH', token: admin.token, body: { status: 'RESOLVED' } });
    const resolved = await db.supportTicket.findUnique({ where: { id: ticket.id } });
    const closed = await api(`/support/tickets/${ticket.id}/close`, { method: 'POST', token: customer.token });
    assert.equal(closed.status, 200);
    const after = await db.supportTicket.findUnique({ where: { id: ticket.id } });
    assert.equal(after.status, 'CLOSED');
    assert.equal(after.resolvedAt.toISOString(), resolved.resolvedAt.toISOString());
    const again = await api(`/support/tickets/${ticket.id}/close`, { method: 'POST', token: customer.token });
    assert.equal(again.status, 409);
  });

  await t.test('messages cannot reach a ticket that is resolved concurrently', async () => {
    let rejected = 0;
    for (let round = 0; round < 10; round++) {
      const ticket = await newTicket();
      const [, reply] = await Promise.all([
        api(`/admin/support/tickets/${ticket.id}/status`, { method: 'PATCH', token: admin.token, body: { status: 'RESOLVED' } }),
        api(`/support/tickets/${ticket.id}/messages`, {
          method: 'POST',
          token: customer.token,
          body: { message: `Race message ${round}` },
        }),
      ]);
      assert.ok([201, 409].includes(reply.status), `reply status ${reply.status}`);
      if (reply.status === 409) rejected++;
      const stored = await db.supportTicket.findUnique({ where: { id: ticket.id }, include: { messages: true } });
      const late = stored.messages.filter((message) => stored.resolvedAt && message.createdAt > stored.resolvedAt);
      assert.equal(late.length, 0, 'no message was stored after the ticket was resolved');
    }
    const closedTicket = await newTicket();
    await db.supportTicket.update({ where: { id: closedTicket.id }, data: { status: 'CLOSED', resolvedAt: new Date() } });
    const reply = await api(`/support/tickets/${closedTicket.id}/messages`, {
      method: 'POST',
      token: customer.token,
      body: { message: 'Too late' },
    });
    assert.equal(reply.status, 409);
    const adminReply = await api(`/admin/support/tickets/${closedTicket.id}/messages`, {
      method: 'POST',
      token: admin.token,
      body: { message: 'Too late' },
    });
    assert.equal(adminReply.status, 409);
    t.diagnostic(`replies rejected by a concurrent resolution: ${rejected}/10`);
  });

  await t.test('long conversations are paginated', async () => {
    const ticket = await newTicket();
    await db.supportMessage.createMany({
      data: Array.from({ length: 70 }, (_, i) => ({
        ticketId: ticket.id,
        senderId: customer.user.id,
        message: `Bulk message ${i}`,
        createdAt: new Date(Date.now() + i),
      })),
    });
    const detail = (await api(`/support/tickets/${ticket.id}`, { token: customer.token })).data;
    assert.equal(detail.messages.length, 50);
    assert.ok(detail.olderMessagesCursor);
    const older = await api(`/support/tickets/${ticket.id}/messages?cursor=${detail.olderMessagesCursor}`, {
      token: customer.token,
    });
    assert.equal(older.data.items.length, 21);
    const all = [...older.data.items, ...detail.messages];
    assert.equal(new Set(all.map((m) => m.id)).size, 71);
    const other = await makeUser('CUSTOMER', 'other');
    assert.equal((await api(`/support/tickets/${ticket.id}/messages`, { token: other.token })).status, 404);
  });

  await t.test('historical records are preserved', async () => {
    const order = await db.order.findFirst({ where: { userId: customer.user.id, status: 'Delivered' } });
    const review = await db.review.findFirst({ where: { orderId: order.id } });
    await db.reviewModeration.create({ data: { reviewId: review.id, moderatorId: admin.user.id, reason: 'Kept for audit' } });
    const removed = await api(`/reviews/${review.id}`, { method: 'DELETE', token: customer.token });
    assert.equal(removed.status, 200);
    const stored = await db.review.findUnique({ where: { id: review.id }, include: { moderation: true } });
    assert.ok(stored.deletedAt, 'review is soft deleted');
    assert.ok(stored.moderation, 'moderation record is kept');
    const publicList = await api(`/meals/${review.mealId}/reviews`, { token: customer.token });
    assert.ok(!publicList.data.items.some((item) => item.id === review.id));
    assert.equal((await api(`/reviews/${review.id}`, { method: 'PATCH', token: customer.token, body: { rating: 5 } })).status, 404);
    await assert.rejects(db.order.delete({ where: { id: order.id } }), (error) => error.code === 'P2003');
    const ticket = await newTicket();
    await assert.rejects(db.supportTicket.delete({ where: { id: ticket.id } }), (error) => error.code === 'P2003');
    await assert.rejects(db.user.delete({ where: { id: customer.user.id } }), (error) => error.code === 'P2003');
    assert.ok(await db.order.findUnique({ where: { id: order.id } }));
  });

  await t.test('database integrity constraints reject invalid values', async () => {
    const rejectsCheck = (promise) =>
      assert.rejects(promise, (error) => /23514|check constraint/.test(String(error?.message)));
    await rejectsCheck(db.cartItem.create({ data: { userId: customer.user.id, mealId: meal.id, quantity: 0 } }));
    await rejectsCheck(db.meal.update({ where: { id: meal.id }, data: { price: -1 } }));
    await rejectsCheck(
      db.order.create({
        data: { userId: customer.user.id, address: 'x', payment: 'Cash on delivery', subtotal: 10, deliveryFee: 5, total: 99 },
      }),
    );
    await rejectsCheck(
      db.frequentlyAskedQuestion.create({
        data: { question: 'Valid question?', answer: 'Valid answer', category: 'General', displayOrder: -1 },
      }),
    );
    const ticket = await newTicket();
    await rejectsCheck(db.supportTicket.update({ where: { id: ticket.id }, data: { status: 'RESOLVED', resolvedAt: null } }));
    await rejectsCheck(db.supportMessage.create({ data: { ticketId: ticket.id, senderId: customer.user.id, message: ' ' } }));
  });

  await t.test('image URLs are validated on create and update', async () => {
    const kitchen = await db.kitchen.findFirst();
    const body = (image) => ({
      name: `Image meal ${run}`,
      price: 50,
      kitchenId: kitchen.id,
      categoryName: meal.categoryName,
      image,
      description: 'Integration meal',
      ingredients: ['rice'],
    });
    for (const bad of [
      'http://images.example.com/a.jpg',
      'javascript:alert(1)',
      'https://user:pass@images.example.com/a.jpg',
      'https://127.0.0.1/a.jpg',
      'https://10.1.2.3/a.jpg',
      'https://localhost/a.jpg',
      'https://[::1]/a.jpg',
      'not a url',
    ]) {
      const result = await api('/admin/meals', { method: 'POST', token: admin.token, body: body(bad) });
      assert.equal(result.status, 400, bad);
      assert.equal(result.data.code, 'INVALID_IMAGE_URL', bad);
    }
    const created = await api('/admin/meals', {
      method: 'POST',
      token: admin.token,
      body: body('https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=900'),
    });
    assert.equal(created.status, 201);
    const patched = await api(`/admin/meals/${created.data.id}`, {
      method: 'PATCH',
      token: admin.token,
      body: { image: 'https://192.168.1.10/x.png' },
    });
    assert.equal(patched.status, 400);
  });
});
