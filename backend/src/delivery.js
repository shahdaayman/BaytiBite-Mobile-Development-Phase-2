export const ORDER_STATUSES = ['Confirmed', 'Preparing', 'Out for delivery', 'Delivered'];
export const isAdministrator = (role) => role === 'ADMIN';
export const isCustomer = (role) => role === 'CUSTOMER';
export function nextOrderStatus(status) {
  const index = ORDER_STATUSES.indexOf(status);
  return index >= 0 && index < ORDER_STATUSES.length - 1 ? ORDER_STATUSES[index + 1] : null;
}
export function validTransition(from, to) {
  return nextOrderStatus(from) === to;
}
export function deliveryQuote(cart, config) {
  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.meal.price, 0);
  return {
    subtotal,
    deliveryFee: config.deliveryFee,
    total: subtotal + config.deliveryFee,
    estimatedMinMinutes: config.minimumMinutes,
    estimatedMaxMinutes: config.maximumMinutes,
  };
}
// Actions an administrator may take on an order, from the backend workflow rules.
export function adminOrderActions(order) {
  const fulfillmentAllowed = paymentAllowsFulfillment(order.paymentRecord);
  return {
    nextStatus: fulfillmentAllowed ? nextOrderStatus(order.status) : null,
    canAssignRider: !order.deliveryAssignment && order.status !== 'Delivered',
    awaitingPayment: !fulfillmentAllowed,
  };
}
export function canAccessOrder(order, userId, role) {
  return !!order && (role === 'ADMIN' || order.userId === userId);
}
export function riderAssignable(rider) {
  return !!rider && rider.available && !rider.assignments?.some((item) => item.completedAt == null);
}
export function statusHistoryRecord(orderId, previousStatus, newStatus, updatedById) {
  return { orderId, previousStatus, newStatus, updatedById };
}

import { paymentAllowsFulfillment } from './payments.js';
import { ORDERS_NEWEST, enumFilter, paginate, searchTerm } from './pagination.js';

// Server-side filters for the administrator order list, so search and status
// filtering cover every order rather than only the page already loaded.
export function adminOrderWhere(query = {}) {
  const status = enumFilter(query.status, ORDER_STATUSES, 'status');
  const search = searchTerm(query.search);
  const unassigned = query.assignment === 'unassigned';
  if (query.assignment !== undefined && !unassigned)
    throw Object.assign(new Error('The assignment filter is invalid.'), {
      status: 400,
      code: 'INVALID_PAGINATION',
    });
  const conditions = [];
  if (status) conditions.push({ status });
  if (unassigned) conditions.push({ deliveryAssignment: { is: null }, status: { not: 'Delivered' } });
  if (search)
    conditions.push({
      OR: [
        { id: { startsWith: search.toLowerCase() } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
      ],
    });
  return conditions.length ? { AND: conditions } : {};
}
export function registerDelivery(app, db, auth, admin, fail, emailService) {
  const config = () =>
    db.deliveryConfig.upsert({ where: { id: 'default' }, create: { id: 'default' }, update: {} });
  const cartAndQuote = async (userId) => {
    const cart = await db.cartItem.findMany({ where: { userId }, include: { meal: true } });
    if (!cart.length) throw fail(400, 'Your cart is empty.');
    if (cart.some((item) => !item.meal.available)) throw fail(400, 'One or more meals are unavailable.');
    return { cart, quote: deliveryQuote(cart, await config()) };
  };
  app.get('/checkout/quote', auth, async (req, res) => {
    const { quote } = await cartAndQuote(req.userId);
    res.json(quote);
  });
  app.get('/orders/:id', auth, async (req, res) => {
    const order = await db.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: true,
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          select: { previousStatus: true, newStatus: true, createdAt: true },
        },
        deliveryAssignment: { include: { rider: { select: { name: true, phone: true } } } },
      },
    });
    const user = await db.user.findUnique({ where: { id: req.userId }, select: { role: true } });
    if (!canAccessOrder(order, req.userId, user?.role)) throw fail(404, 'Order not found.');
    res.json({ ...order, rider: order.deliveryAssignment?.rider ?? null, deliveryAssignment: undefined });
  });
  app.get('/admin/orders', auth, admin, async (req, res) => {
    res.json(
      await paginate({
        query: req.query,
        order: ORDERS_NEWEST,
        where: adminOrderWhere(req.query),
        fetchRows: (args) =>
          db.order.findMany({
            ...args,
            include: {
              paymentRecord: true,
              items: { include: { meal: { select: { name: true } } } },
              statusHistory: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
              user: { select: { id: true, name: true } },
              deliveryAssignment: { include: { rider: true } },
            },
          }),
      }).then((page) => ({
        ...page,
        items: page.items.map((order) => ({ ...order, actions: adminOrderActions(order) })),
      })),
    );
  });
  app.patch('/admin/orders/:id/status', auth, admin, async (req, res) => {
    const to = req.body?.status;
    if (!ORDER_STATUSES.includes(to)) throw fail(400, 'Choose a valid order status.');
    const result = await db.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: req.params.id },
          include: { paymentRecord: true, user: { select: { email: true, preference: true } } },
        });
        if (!order) throw fail(404, 'Order not found.');
        if (!paymentAllowsFulfillment(order.paymentRecord))
          throw fail(409, 'Online payment must be confirmed before fulfillment can begin.');
        if (!validTransition(order.status, to))
          throw fail(409, `The next valid status is ${nextOrderStatus(order.status) ?? 'none'}.`);
        const updated = await tx.order.update({ where: { id: order.id }, data: { status: to } });
        await tx.orderStatusHistory.create({
          data: { orderId: order.id, previousStatus: order.status, newStatus: to, updatedById: req.userId },
        });
        if (to === 'Delivered') {
          const assignment = await tx.deliveryAssignment.findUnique({ where: { orderId: order.id } });
          if (assignment) {
            await tx.deliveryAssignment.update({
              where: { id: assignment.id },
              data: { completedAt: new Date() },
            });
            await tx.rider.update({ where: { id: assignment.riderId }, data: { available: true } });
          }
        }
        return {
          ...updated,
          notificationEmail: order.user.preference?.orderUpdateEmails !== false ? order.user.email : null,
        };
      },
      { isolationLevel: 'Serializable' },
    );
    if (result.notificationEmail)
      emailService
        .sendOrderUpdate(result.notificationEmail, result.id, result.status)
        .catch(() => console.error('Order-update email failed.'));
    const { notificationEmail, ...publicResult } = result;
    res.json(publicResult);
  });
  app.get('/admin/riders', auth, admin, async (req, res) =>
    res.json(
      await db.rider.findMany({
        include: { assignments: { where: { completedAt: null } } },
        orderBy: { name: 'asc' },
      }),
    ),
  );
  app.post('/admin/riders', auth, admin, async (req, res) => {
    const { name, phone } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 100 ||
      typeof phone !== 'string' ||
      !/^[+\d][\d\s-]{7,17}$/.test(phone)
    )
      throw fail(400, 'Enter a valid rider name and phone number.');
    res.status(201).json(await db.rider.create({ data: { name: name.trim(), phone: phone.trim() } }));
  });
  app.patch('/admin/riders/:id', auth, admin, async (req, res) => {
    const { name, phone, available } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 100 ||
      typeof phone !== 'string' ||
      !/^[+\d][\d\s-]{7,17}$/.test(phone) ||
      typeof available !== 'boolean'
    )
      throw fail(400, 'Enter valid rider details.');
    if (
      available &&
      (await db.deliveryAssignment.findFirst({ where: { riderId: req.params.id, completedAt: null } }))
    )
      throw fail(409, 'An assigned rider cannot be marked available.');
    res.json(
      await db.rider.update({
        where: { id: req.params.id },
        data: { name: name.trim(), phone: phone.trim(), available },
      }),
    );
  });
  app.post('/admin/orders/:id/assign-rider', auth, admin, async (req, res) => {
    const riderId = req.body?.riderId;
    if (typeof riderId !== 'string') throw fail(400, 'Select a rider.');
    const assignment = await db.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: req.params.id },
          include: { deliveryAssignment: true, paymentRecord: true },
        });
        if (!order) throw fail(404, 'Order not found.');
        if (!paymentAllowsFulfillment(order.paymentRecord))
          throw fail(409, 'Online payment must be confirmed before assigning a rider.');
        if (order.status === 'Delivered') throw fail(400, 'Delivered orders cannot be reassigned.');
        if (order.deliveryAssignment) throw fail(409, 'This order already has a rider.');
        const rider = await tx.rider.findUnique({
          where: { id: riderId },
          include: { assignments: { where: { completedAt: null } } },
        });
        if (!riderAssignable(rider)) throw fail(409, 'This rider is not available.');
        await tx.rider.update({ where: { id: riderId }, data: { available: false } });
        return tx.deliveryAssignment.create({
          data: { orderId: order.id, riderId },
          include: { rider: true },
        });
      },
      { isolationLevel: 'Serializable' },
    );
    res.status(201).json(assignment);
  });
  app.get('/admin/delivery-config', auth, admin, async (req, res) => res.json(await config()));
  app.put('/admin/delivery-config', auth, admin, async (req, res) => {
    const { deliveryFee, minimumMinutes, maximumMinutes } = req.body ?? {};
    if (
      !Number.isInteger(deliveryFee) ||
      deliveryFee < 0 ||
      !Number.isInteger(minimumMinutes) ||
      minimumMinutes < 1 ||
      !Number.isInteger(maximumMinutes) ||
      maximumMinutes < minimumMinutes
    )
      throw fail(400, 'Enter a valid fee and delivery-time range.');
    res.json(
      await db.deliveryConfig.upsert({
        where: { id: 'default' },
        create: { id: 'default', deliveryFee, minimumMinutes, maximumMinutes },
        update: { deliveryFee, minimumMinutes, maximumMinutes },
      }),
    );
  });
  return { cartAndQuote };
}
