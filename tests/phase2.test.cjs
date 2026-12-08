const test = require('node:test');
const assert = require('node:assert/strict');

const pagination = import('../backend/src/pagination.js');
const images = import('../backend/src/imageUrl.js');
const support = import('../backend/src/support.js');
const catalog = import('../backend/src/catalog.js');
const reviews = import('../backend/src/reviews.js');
const dbErrors = import('../backend/src/dbErrors.js');
const delivery = import('../backend/src/delivery.js');
const features = import('../backend/src/features.js');
const payments = import('../backend/src/payments.js');

const status = (fn) => {
  try {
    fn();
    return 'ok';
  } catch (error) {
    return error.status;
  }
};

test('page size defaults to 20 and is capped at 50', async () => {
  const { parsePageQuery } = await pagination;
  assert.deepEqual(parsePageQuery({}), { limit: 20, cursor: null });
  assert.equal(parsePageQuery({ limit: '50' }).limit, 50);
  for (const limit of ['0', '51', '-1', '1.5', 'abc', '', '99999', ['5']])
    assert.equal(status(() => parsePageQuery({ limit })), 400, String(limit));
  assert.equal(status(() => parsePageQuery({ cursor: ['a'] })), 400);
});

test('cursors round-trip and reject tampering', async () => {
  const { encodeCursor, decodeCursor, ORDERS_NEWEST } = await pagination;
  const token = encodeCursor(['2026-12-01T10:00:00.000Z', 'abc']);
  const [date, id] = decodeCursor(token, ORDERS_NEWEST);
  assert.equal(date.toISOString(), '2026-12-01T10:00:00.000Z');
  assert.equal(id, 'abc');
  for (const bad of ['', '!!!', 'a'.repeat(600), encodeCursor(['x', 'y']), encodeCursor(['2026-01-01']), encodeCursor({})])
    assert.equal(status(() => decodeCursor(bad, ORDERS_NEWEST)), 400);
});

test('keyset condition orders deterministically with an id tie-breaker', async () => {
  const { keysetWhere, ORDERS_NEWEST, NAME_ASC } = await pagination;
  const when = new Date('2026-01-01T00:00:00Z');
  assert.deepEqual(keysetWhere(ORDERS_NEWEST, [when, 'm']), {
    OR: [{ placedAt: { lt: when } }, { placedAt: when, id: { lt: 'm' } }],
  });
  assert.deepEqual(keysetWhere(NAME_ASC, ['Fatta', 'k1']), {
    OR: [{ name: { gt: 'Fatta' } }, { name: 'Fatta', id: { gt: 'k1' } }],
  });
  assert.deepEqual(keysetWhere(NAME_ASC, null), {});
});

test('paginate walks a dataset with duplicate sort values without gaps or repeats', async () => {
  const { paginate, CREATED_NEWEST } = await pagination;
  const same = new Date('2026-01-01T00:00:00Z');
  const rows = Array.from({ length: 23 }, (_, i) => ({ id: `id-${String(i).padStart(2, '0')}`, createdAt: same }));
  // In-memory evaluator for the Prisma where/orderBy subset paginate() produces.
  const matches = (row, where) => {
    if (!where || !Object.keys(where).length) return true;
    if (where.AND) return where.AND.every((part) => matches(row, part));
    if (where.OR) return where.OR.some((part) => matches(row, part));
    return Object.entries(where).every(([key, condition]) => {
      const value = row[key];
      if (condition instanceof Date) return value.getTime() === condition.getTime();
      if (typeof condition === 'object' && condition)
        return 'lt' in condition ? value < condition.lt : value > condition.gt;
      return value === condition;
    });
  };
  const fetchRows = async ({ where, take }) =>
    rows
      .filter((row) => matches(row, where))
      .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1))
      .slice(0, take);
  const seen = [];
  let cursor;
  do {
    const page = await paginate({ query: { limit: '5', ...(cursor ? { cursor } : {}) }, order: CREATED_NEWEST, fetchRows });
    assert.ok(page.items.length <= 5);
    seen.push(...page.items.map((row) => row.id));
    cursor = page.nextCursor;
  } while (cursor);
  assert.equal(seen.length, 23);
  assert.equal(new Set(seen).size, 23);
});

test('search and filter parameters are validated', async () => {
  const { searchTerm, enumFilter } = await pagination;
  assert.equal(searchTerm('  pizza '), 'pizza');
  assert.equal(searchTerm('x'.repeat(300)).length, 100);
  assert.equal(status(() => searchTerm(['a'])), 400);
  assert.equal(enumFilter('ALL', ['A']), undefined);
  assert.equal(enumFilter('A', ['A']), 'A');
  assert.equal(status(() => enumFilter('B', ['A'])), 400);
});

test('administrator and customer order filters cover the whole dataset', async () => {
  const { adminOrderWhere } = await delivery;
  const { customerOrderWhere } = await features;
  assert.deepEqual(adminOrderWhere({}), {});
  assert.deepEqual(adminOrderWhere({ status: 'Delivered' }), { AND: [{ status: 'Delivered' }] });
  assert.equal(status(() => adminOrderWhere({ status: 'Lost' })), 400);
  assert.equal(status(() => adminOrderWhere({ assignment: 'any' })), 400);
  assert.deepEqual(customerOrderWhere('u1', 'DELIVERED'), { userId: 'u1', status: 'Delivered' });
  assert.deepEqual(customerOrderWhere('u1'), { userId: 'u1' });
  assert.equal(status(() => customerOrderWhere('u1', 'OLD')), 400);
});

test('image URLs must be public HTTPS addresses without credentials', async () => {
  const { validateImageUrl } = await images;
  assert.equal(
    validateImageUrl('https://images.unsplash.com/photo-1?w=900', 'image URL', {}),
    'https://images.unsplash.com/photo-1?w=900',
  );
  for (const bad of [
    undefined,
    '',
    'http://images.example.com/a.png',
    'ftp://images.example.com/a.png',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'file:///etc/passwd',
    'https://user:pass@images.example.com/a.png',
    'https://images.example.com:8443/a.png',
    'https://localhost/a.png',
    'https://printer.local/a.png',
    'https://intranet/a.png',
    'https://127.0.0.1/a.png',
    'https://2130706433/a.png',
    'https://0x7f.1/a.png',
    'https://10.0.0.5/a.png',
    'https://172.20.1.1/a.png',
    'https://192.168.1.1/a.png',
    'https://169.254.169.254/latest/meta-data',
    'https://100.64.0.1/a.png',
    'https://[::1]/a.png',
    'https://[fd00::1]/a.png',
    'https://[fe80::1]/a.png',
    'https://[::ffff:127.0.0.1]/a.png',
    'https:// spaced.example.com/a.png',
    `https://images.example.com/${'a'.repeat(1000)}`,
  ])
    assert.equal(status(() => validateImageUrl(bad, 'image URL', {})), 400, String(bad));
});

test('approved image hosts are enforced when configured', async () => {
  const { validateImageUrl } = await images;
  const env = { IMAGE_ALLOWED_HOSTS: 'images.unsplash.com, .cdn.baytibite.example' };
  assert.equal(status(() => validateImageUrl('https://images.unsplash.com/a.jpg', 'image URL', env)), 'ok');
  assert.equal(status(() => validateImageUrl('https://eg.cdn.baytibite.example/a.jpg', 'image URL', env)), 'ok');
  assert.equal(status(() => validateImageUrl('https://evil.example.com/a.jpg', 'image URL', env)), 400);
  assert.equal(status(() => validateImageUrl('https://cdn.baytibite.example.evil.com/a.jpg', 'image URL', env)), 400);
});

test('support actions come from the authoritative backend rules', async () => {
  const { customerTicketActions, adminTicketActions } = await support;
  assert.deepEqual(customerTicketActions('OPEN'), { canReply: true, canClose: false });
  assert.deepEqual(customerTicketActions('RESOLVED'), { canReply: false, canClose: true });
  assert.deepEqual(customerTicketActions('CLOSED'), { canReply: false, canClose: false });
  assert.deepEqual(adminTicketActions('RESOLVED'), { canReply: false, statusTransitions: ['IN_PROGRESS', 'CLOSED'] });
  assert.deepEqual(adminTicketActions('CLOSED'), { canReply: false, statusTransitions: [] });
});

test('resolution timestamps are set, cleared and preserved correctly', async () => {
  const { resolutionTimestamp } = await support;
  const earlier = new Date('2026-01-01'),
    now = new Date('2026-02-01');
  assert.equal(resolutionTimestamp(null, 'RESOLVED', now), now);
  assert.equal(resolutionTimestamp(earlier, 'IN_PROGRESS', now), null);
  assert.equal(resolutionTimestamp(earlier, 'CLOSED', now), earlier);
});

function fakeSupportDb(initial) {
  const ticket = { ...initial };
  const messages = [];
  const db = {
    supportTicket: {
      async updateMany({ where, data }) {
        const allowed = typeof where.status === 'string' ? [where.status] : where.status.in;
        if (where.id !== ticket.id || !allowed.includes(ticket.status)) return { count: 0 };
        Object.assign(ticket, data);
        return { count: 1 };
      },
    },
    supportMessage: {
      async create({ data }) {
        messages.push(data);
        return data;
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
  };
  return { db, ticket, messages };
}

test('a status change is rejected when the ticket changed underneath', async () => {
  const { transitionTicketAtomically } = await support;
  const { db, ticket } = fakeSupportDb({ id: 't1', status: 'OPEN', resolvedAt: null });
  const seen = { ...ticket };
  ticket.status = 'IN_PROGRESS'; // another administrator acted first
  await assert.rejects(transitionTicketAtomically(db, { ticket: seen, to: 'RESOLVED' }), { status: 409 });
  await assert.rejects(
    transitionTicketAtomically(db, { ticket: { ...ticket }, to: 'RESOLVED', expectedStatus: 'OPEN' }),
    { status: 409, code: 'TICKET_CONFLICT' },
  );
  await transitionTicketAtomically(db, { ticket: { ...ticket }, to: 'RESOLVED', expectedStatus: 'IN_PROGRESS' });
  assert.equal(ticket.status, 'RESOLVED');
  assert.ok(ticket.resolvedAt instanceof Date);
  await assert.rejects(transitionTicketAtomically(db, { ticket: { ...ticket }, to: 'OPEN' }), { status: 409 });
});

test('messages are only stored while the ticket is still active', async () => {
  const { appendMessageAtomically } = await support;
  const open = fakeSupportDb({ id: 't1', status: 'OPEN' });
  await appendMessageAtomically(open.db, { ticketId: 't1', senderId: 'a', message: 'Hello', promoteOpen: true });
  assert.equal(open.ticket.status, 'IN_PROGRESS');
  assert.equal(open.messages.length, 1);
  for (const closedStatus of ['RESOLVED', 'CLOSED']) {
    const closed = fakeSupportDb({ id: 't2', status: closedStatus });
    await assert.rejects(
      appendMessageAtomically(closed.db, { ticketId: 't2', senderId: 'c', message: 'Late reply' }),
      { status: 409 },
    );
    assert.equal(closed.messages.length, 0);
  }
});

test('database-side catalog statistics match the in-memory implementation', async () => {
  const { ratingStatisticsFromGroups, kitchenStatistics, kitchenStatisticsFromCounts } = await catalog;
  const { ratingStatistics } = await reviews;
  const rows = [
    { mealId: 'm1', rating: 5, meal: { kitchenId: 'k1' } },
    { mealId: 'm1', rating: 4, meal: { kitchenId: 'k1' } },
    { mealId: 'm2', rating: 2, meal: { kitchenId: 'k1' } },
    { mealId: 'm3', rating: 3, meal: { kitchenId: 'k2' } },
  ];
  const groups = [
    { mealId: 'm1', sum: 9, count: 2 },
    { mealId: 'm2', sum: 2, count: 1 },
    { mealId: 'm3', sum: 3, count: 1 },
  ];
  const kitchenOf = new Map([
    ['m1', 'k1'],
    ['m2', 'k1'],
    ['m3', 'k2'],
  ]);
  assert.deepEqual(ratingStatisticsFromGroups(groups, kitchenOf), ratingStatistics(rows));
  const kitchens = [{ id: 'k1' }, { id: 'k2' }];
  const meals = [
    { id: 'm1', kitchenId: 'k1', available: true },
    { id: 'm2', kitchenId: 'k1', available: false },
    { id: 'm3', kitchenId: 'k2', available: true },
  ];
  const items = [
    { orderId: 'o1', mealId: 'm1', quantity: 1, meal: { kitchenId: 'k1' } },
    { orderId: 'o1', mealId: 'm2', quantity: 1, meal: { kitchenId: 'k1' } },
    { orderId: 'o2', mealId: 'm3', quantity: 2, meal: { kitchenId: 'k2' } },
  ];
  assert.deepEqual(
    kitchenStatisticsFromCounts(kitchens, meals, new Map([['k1', 1], ['k2', 1]])),
    kitchenStatistics(kitchens, meals, items),
  );
});

test('payment statistics come from database aggregates', async () => {
  const { paymentStatisticsFromDatabase } = await payments;
  const db = {
    payment: {
      aggregate: async ({ where }) => ({ _sum: { amount: where.status === 'PAID' ? 300 : 120 } }),
      count: async ({ where }) => (where.status === 'FAILED' ? 2 : 4),
    },
  };
  assert.deepEqual(await paymentStatisticsFromDatabase(db), {
    confirmedTotal: 300,
    pendingTotal: 120,
    pendingCash: 4,
    failed: 2,
  });
});

test('integrity failures become friendly conflicts without echoing row data', async () => {
  const { integrityErrorResponse } = await dbErrors;
  const check = integrityErrorResponse({
    message: 'PostgresError { code: "23514", detail: Some("Failing row contains (secret@example.com)") }',
  });
  assert.equal(check.code, 'INTEGRITY_CONSTRAINT');
  assert.ok(!JSON.stringify(check).includes('secret'));
  assert.equal(integrityErrorResponse({ code: 'P2003' }).code, 'HISTORY_PROTECTED');
  assert.equal(integrityErrorResponse({ code: 'P2002' }), null);
  assert.equal(integrityErrorResponse(new Error('other')), null);
});
