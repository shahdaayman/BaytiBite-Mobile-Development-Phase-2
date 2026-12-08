const geocodingError = (response, body, fail) => {
  const reason = body?.error?.status;
  if (response.status === 429 || reason === 'RESOURCE_EXHAUSTED')
    return fail(503, 'Address lookup quota exceeded');
  if (
    response.status === 401 ||
    response.status === 403 ||
    reason === 'UNAUTHENTICATED' ||
    reason === 'PERMISSION_DENIED'
  )
    return fail(502, 'Address lookup credentials rejected');
  return fail(502, 'Address lookup unavailable');
};

async function reverseGeocode(lat, lng, apiKey, fail) {
  let response;
  try {
    response = await fetch(`https://geocode.googleapis.com/v4/geocode/location/${lat},${lng}`, {
      headers: { 'X-Goog-Api-Key': apiKey },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw fail(502, 'Address lookup unavailable');
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw fail(502, 'Address lookup unavailable');
  }
  if (!response.ok) throw geocodingError(response, body, fail);
  const address = body?.results?.[0]?.formattedAddress;
  if (typeof address !== 'string' || !address.trim()) throw fail(404, 'Address not found');
  return address;
}

import { unavailableCartMealIds } from './catalog.js';
import { ORDERS_NEWEST, enumFilter, paginate } from './pagination.js';

export const STATE_ORDER_LIMIT = 20;
const customerOrderInclude = {
  items: true,
  statusHistory: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  deliveryAssignment: { include: { rider: { select: { name: true, phone: true } } } },
};
export const customerOrderView = (o) => ({
  ...o,
  rider: o.deliveryAssignment?.rider ?? null,
  deliveryAssignment: undefined,
  items: o.items.map(({ mealId, quantity }) => ({ mealId, quantity })),
});
// Customer order-history filter: matches the Ongoing / Delivered tabs, applied in
// the database so every page respects it.
export function customerOrderWhere(userId, filter) {
  const value = enumFilter(filter, ['ONGOING', 'DELIVERED'], 'order');
  if (value === 'ONGOING') return { userId, status: { notIn: ['Delivered', 'Cancelled'] } };
  if (value === 'DELIVERED') return { userId, status: 'Delivered' };
  return { userId };
}
import { gatewayConfigured, paymentMethodFor } from './payments.js';

export function registerFeatures(app, db, auth, fail) {
  const payment = (v) => {
    if (!['Cash on delivery', 'Card'].includes(v)) throw fail(400, 'Invalid payment method');
    return v;
  };
  const str = (v, n = 200) => {
    if (typeof v !== 'string' || !v.trim() || v.length > n) throw fail(400, 'Invalid input');
    return v.trim();
  };
  const state = async (id) => {
    const [u, cart, favorites, orders, prefs] = await Promise.all([
      db.user.findUniqueOrThrow({ where: { id } }),
      db.cartItem.findMany({ where: { userId: id } }),
      db.favorite.findMany({ where: { userId: id } }),
      // Only the most recent orders are embedded in the application state; the full
      // history is served page by page from GET /orders.
      db.order.findMany({
        where: { userId: id },
        include: customerOrderInclude,
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        take: STATE_ORDER_LIMIT + 1,
      }),
      db.userState.findUnique({ where: { userId: id } }),
    ]);
    return {
      userName: u.name,
      cart: cart.map(({ mealId, quantity }) => ({ mealId, quantity })),
      favorites: favorites.map((x) => x.mealId),
      orders: orders.slice(0, STATE_ORDER_LIMIT).map(customerOrderView),
      hasMoreOrders: orders.length > STATE_ORDER_LIMIT,
      address: prefs?.address || '',
      payment: prefs?.payment || 'Cash on delivery',
    };
  };
  app.get('/state', auth, async (req, res) => res.json(await state(req.userId)));
  app.put('/state', auth, async (req, res) => {
    const id = req.userId,
      { cart, favorites, address, payment: method } = req.body;
    if (
      !Array.isArray(cart) ||
      !Array.isArray(favorites) ||
      cart.length > 100 ||
      favorites.length > 100 ||
      cart.some(
        (x) =>
          typeof x.mealId !== 'string' || !Number.isInteger(x.quantity) || x.quantity < 1 || x.quantity > 99,
      ) ||
      favorites.some((x) => typeof x !== 'string')
    )
      throw fail(400, 'Invalid cart or favorites');
    if (typeof address !== 'string' || address.length > 500) throw fail(400, 'Invalid address');
    const cartMeals = await db.meal.findMany({
      where: { id: { in: [...new Set(cart.map((item) => item.mealId))] } },
      select: { id: true, available: true },
    });
    if (unavailableCartMealIds(cart, cartMeals).length) throw fail(400, 'One or more meals are unavailable.');
    const p = payment(method);
    if (address && !(await db.address.findFirst({ where: { userId: id, address } })))
      throw fail(400, 'Select a saved address');
    await db.$transaction(async (t) => {
      await t.cartItem.deleteMany({ where: { userId: id } });
      await t.favorite.deleteMany({ where: { userId: id } });
      await t.cartItem.createMany({
        data: cart.map((x) => ({ userId: id, mealId: x.mealId, quantity: x.quantity })),
      });
      await t.favorite.createMany({
        data: [...new Set(favorites)].map((mealId) => ({ userId: id, mealId })),
      });
      await t.userState.upsert({
        where: { userId: id },
        create: { userId: id, address, payment: p },
        update: { address, payment: p },
      });
    });
    res.json(await state(id));
  });
  app.get('/orders', auth, async (req, res) => {
    res.json(
      await paginate({
        query: req.query,
        order: ORDERS_NEWEST,
        where: customerOrderWhere(req.userId, req.query.filter),
        fetchRows: (args) =>
          db.order.findMany({
            ...args,
            include: {
              ...customerOrderInclude,
              reviews: {
                where: { deletedAt: null },
                select: { id: true, mealId: true, rating: true, comment: true },
              },
            },
          }),
      }).then((page) => ({
        ...page,
        items: page.items.map((order) => ({ ...customerOrderView(order), reviews: order.reviews })),
      })),
    );
  });
  app.post('/orders', auth, async (req, res) => {
    const id = req.userId;
    const order = await db.$transaction(
      async (t) => {
        const pref = await t.userState.findUnique({ where: { userId: id } });
        const cart = await t.cartItem.findMany({ where: { userId: id }, include: { meal: true } });
        if (
          !cart.length ||
          !pref?.address ||
          !(await t.address.findFirst({ where: { userId: id, address: pref.address } }))
        )
          throw fail(400, 'Cart and saved address required');
        if (cart.some((item) => !item.meal.available)) throw fail(400, 'One or more meals are unavailable.');
        if (pref.payment === 'Card' && !gatewayConfigured(process.env))
          throw fail(503, 'Online card payment is not available. Choose Cash on Delivery.');
        const config = await t.deliveryConfig.upsert({
            where: { id: 'default' },
            create: { id: 'default' },
            update: {},
          }),
          subtotal = cart.reduce((s, x) => s + x.quantity * x.meal.price, 0),
          total = subtotal + config.deliveryFee;
        const o = await t.order.create({
          data: {
            userId: id,
            address: pref.address,
            payment: pref.payment,
            subtotal,
            deliveryFee: config.deliveryFee,
            total,
            estimatedMinMinutes: config.minimumMinutes,
            estimatedMaxMinutes: config.maximumMinutes,
            paymentRecord: {
              create: {
                method: paymentMethodFor(pref.payment),
                amount: total,
                currency: 'EGP',
                status: 'PENDING',
              },
            },
            items: {
              create: cart.map((x) => ({ mealId: x.mealId, quantity: x.quantity, unitPrice: x.meal.price })),
            },
          },
          include: { items: true, paymentRecord: true },
        });
        await t.cartItem.deleteMany({ where: { userId: id } });
        return o;
      },
      { isolationLevel: 'Serializable' },
    );
    res.status(201).json(order);
  });
  app.get('/addresses', auth, async (req, res) =>
    res.json(await db.address.findMany({ where: { userId: req.userId } })),
  );
  app.post('/addresses', auth, async (req, res) => {
    const { label, address, phone, latitude, longitude } = req.body;
    const data = {
      label: str(label, 60),
      address: str(address, 500),
      phone: str(phone, 30),
      userId: req.userId,
    };
    if (!/^\+?[\d\s-]{8,18}$/.test(data.phone)) throw fail(400, 'Invalid phone');
    if (latitude != null || longitude != null) {
      if (
        typeof latitude !== 'number' ||
        typeof longitude !== 'number' ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      )
        throw fail(400, 'Invalid coordinates');
      Object.assign(data, { latitude, longitude });
    }
    res.status(201).json(await db.address.create({ data }));
  });
  app.patch('/addresses/:id', auth, async (req, res) => {
    const { label, address, phone, latitude, longitude } = req.body;
    const data = {
      label: str(label, 60),
      address: str(address, 500),
      phone: str(phone, 30),
      latitude: latitude ?? null,
      longitude: longitude ?? null,
    };
    if (!/^\+?[\d\s-]{8,18}$/.test(data.phone)) throw fail(400, 'Invalid phone');
    if (
      (latitude != null || longitude != null) &&
      (typeof latitude !== 'number' ||
        typeof longitude !== 'number' ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180)
    )
      throw fail(400, 'Invalid coordinates');
    const result = await db.address.updateMany({ where: { id: req.params.id, userId: req.userId }, data });
    if (!result.count) throw fail(404, 'Address not found');
    res.json(await db.address.findUnique({ where: { id: req.params.id } }));
  });
  app.delete('/addresses/:id', auth, async (req, res) => {
    await db.address.deleteMany({ where: { id: req.params.id, userId: req.userId } });
    res.json({ ok: true });
  });
  app.get('/geocode', auth, async (req, res) => {
    const { lat: latParam, lng: lngParam } = req.query;
    const lat = Number(latParam),
      lng = Number(lngParam);
    if (
      typeof latParam !== 'string' ||
      typeof lngParam !== 'string' ||
      !latParam.trim() ||
      !lngParam.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      throw fail(400, 'Invalid coordinates');
    const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) throw fail(503, 'Google Maps key not configured');
    res.json({ address: await reverseGeocode(lat, lng, apiKey, fail) });
  });
}
