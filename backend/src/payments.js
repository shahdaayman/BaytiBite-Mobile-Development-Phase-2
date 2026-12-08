import { CREATED_NEWEST, enumFilter, paginate, searchTerm } from './pagination.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const paymentMethodFor = (value) => (value === 'Card' ? 'ONLINE_CARD' : 'CASH_ON_DELIVERY');
export const paymentRecordFor = (value, amount) => ({
  method: paymentMethodFor(value),
  amount,
  currency: 'EGP',
  status: 'PENDING',
});
export const canAccessPayment = (payment, userId) => payment?.order?.userId === userId;
export const canConfirmCash = (payment, role) =>
  role === 'ADMIN' && payment?.method === 'CASH_ON_DELIVERY' && payment?.status === 'PENDING';
export const paymentAllowsFulfillment = (payment) =>
  payment?.method !== 'ONLINE_CARD' || payment.status === 'PAID';
export const gatewayConfigured = (env) =>
  !!(
    env.PAYMOB_SECRET_KEY?.trim() &&
    env.PAYMOB_PUBLIC_KEY?.trim() &&
    env.PAYMOB_CARD_INTEGRATION_ID?.trim() &&
    env.PAYMOB_HMAC_SECRET?.trim() &&
    env.PAYMOB_WEBHOOK_URL?.trim() &&
    env.PAYMOB_REDIRECT_URL?.trim()
  );
export function supportedPaymentMethods(env) {
  return [
    {
      id: 'CASH_ON_DELIVERY',
      label: 'Cash on Delivery',
      enabled: true,
      message: 'Pay when your order arrives.',
    },
    {
      id: 'ONLINE_CARD',
      label: 'Online Card Payment',
      enabled: gatewayConfigured(env),
      message: gatewayConfigured(env)
        ? 'Pay securely through Paymob hosted checkout.'
        : 'Online card payment is not available right now.',
    },
  ];
}
export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'CANCELLED'];
// Same figures as paymentStats(), computed with database aggregates instead of
// loading every payment row into memory.
export async function paymentStatisticsFromDatabase(db) {
  const [paid, pending, pendingCash, failed] = await Promise.all([
    db.payment.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { status: 'PENDING' }, _sum: { amount: true } }),
    db.payment.count({ where: { status: 'PENDING', method: 'CASH_ON_DELIVERY' } }),
    db.payment.count({ where: { status: 'FAILED' } }),
  ]);
  return {
    confirmedTotal: paid._sum.amount ?? 0,
    pendingTotal: pending._sum.amount ?? 0,
    pendingCash,
    failed,
  };
}
export function paymentStats(payments) {
  return {
    confirmedTotal: payments.filter((x) => x.status === 'PAID').reduce((s, x) => s + x.amount, 0),
    pendingTotal: payments.filter((x) => x.status === 'PENDING').reduce((s, x) => s + x.amount, 0),
    pendingCash: payments.filter((x) => x.method === 'CASH_ON_DELIVERY' && x.status === 'PENDING').length,
    failed: payments.filter((x) => x.status === 'FAILED').length,
  };
}
export const paymobHmacPayload = (obj) =>
  [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    obj.order?.id,
    obj.owner,
    obj.pending,
    obj.source_data?.pan,
    obj.source_data?.sub_type,
    obj.source_data?.type,
    obj.success,
  ]
    .map((x) => String(x ?? ''))
    .join('');
export function verifyPaymobHmac(obj, signature, secret) {
  if (typeof signature !== 'string' || !secret) return false;
  const expected = createHmac('sha512', secret).update(paymobHmacPayload(obj)).digest('hex');
  const supplied = signature.toLowerCase();
  try {
    return (
      expected.length === supplied.length && timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
    );
  } catch {
    return false;
  }
}
export function callbackStatus(obj) {
  if (obj.is_voided || obj.is_refunded || obj.order?.is_cancel || obj.order?.is_canceled) return 'CANCELLED';
  if (obj.pending) return 'PENDING';
  return obj.success ? 'PAID' : 'FAILED';
}
export function nextCallbackStatus(current, incoming) {
  if (incoming === 'CANCELLED') return 'CANCELLED';
  if (current === 'PAID' || current === 'CANCELLED') return current;
  return incoming;
}
export const initiationCanStart = (payment) =>
  payment?.initiationState === 'IDLE' && !payment.providerReference && payment.status !== 'PAID';
export function createPaymobProvider(env = process.env, fetcher = fetch) {
  return {
    configured: gatewayConfigured(env),
    async createIntention({ order, user }) {
      if (!gatewayConfigured(env))
        throw Object.assign(new Error('Online card payment is not configured.'), {
          status: 503,
          ambiguous: false,
        });
      let response;
      try {
        response = await fetcher(`${env.PAYMOB_API_BASE_URL || 'https://accept.paymob.com'}/v1/intention/`, {
          method: 'POST',
          headers: { Authorization: `Token ${env.PAYMOB_SECRET_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: order.total * 100,
            currency: 'EGP',
            payment_methods: [Number(env.PAYMOB_CARD_INTEGRATION_ID)],
            special_reference: order.id,
            notification_url: env.PAYMOB_WEBHOOK_URL,
            redirection_url: env.PAYMOB_REDIRECT_URL,
            billing_data: {
              first_name: user.name,
              last_name: 'Customer',
              email: user.email,
              phone_number: user.phone,
              country: 'EG',
              city: 'Cairo',
              street: order.address,
              building: 'NA',
              floor: 'NA',
              apartment: 'NA',
            },
            items: [
              ...order.items.map((item) => ({
                name: item.meal.name,
                amount: item.unitPrice * 100,
                quantity: item.quantity,
                description: item.meal.name,
              })),
              ...(order.deliveryFee > 0
                ? [
                    {
                      name: 'Delivery fee',
                      amount: order.deliveryFee * 100,
                      quantity: 1,
                      description: 'Delivery fee',
                    },
                  ]
                : []),
            ],
          }),
        });
      } catch {
        throw Object.assign(new Error('Payment provider result is unknown. Reconciliation is required.'), {
          status: 503,
          ambiguous: true,
        });
      }
      if (!response.ok)
        throw Object.assign(new Error('Payment provider rejected the request.'), {
          status: 502,
          ambiguous: false,
        });
      let data;
      try {
        data = await response.json();
      } catch {
        throw Object.assign(new Error('Payment provider result is unknown. Reconciliation is required.'), {
          status: 503,
          ambiguous: true,
        });
      }
      if (!data.client_secret || !data.id)
        throw Object.assign(new Error('Payment provider returned an invalid response.'), {
          status: 502,
          ambiguous: false,
        });
      return {
        providerReference: String(data.id),
        checkoutUrl: `${env.PAYMOB_CHECKOUT_BASE_URL || 'https://accept.paymob.com/unifiedcheckout/'}?publicKey=${encodeURIComponent(env.PAYMOB_PUBLIC_KEY)}&clientSecret=${encodeURIComponent(data.client_secret)}`,
      };
    },
  };
}
export function registerPayments(app, db, auth, admin, customer, fail) {
  const provider = createPaymobProvider();
  app.get('/payment-methods', auth, customer, (req, res) => res.json(supportedPaymentMethods(process.env)));
  app.get('/payments/history', auth, customer, async (req, res) =>
    res.json(
      await paginate({
        query: req.query,
        order: CREATED_NEWEST,
        where: { order: { userId: req.userId } },
        fetchRows: (args) =>
          db.payment.findMany({ ...args, include: { order: { select: { id: true, placedAt: true } } } }),
      }),
    ),
  );
  app.get('/payments/:id', auth, customer, async (req, res) => {
    const payment = await db.payment.findFirst({
      where: { id: req.params.id, order: { userId: req.userId } },
    });
    if (!payment) throw fail(404, 'Payment not found.');
    res.json(payment);
  });
  app.post('/payments/orders/:orderId/initiate', auth, customer, async (req, res) => {
    const order = await db.order.findFirst({
      where: { id: req.params.orderId, userId: req.userId },
      include: { items: { include: { meal: true } }, user: true, paymentRecord: true },
    });
    if (!order) throw fail(404, 'Order not found.');
    const payment = order.paymentRecord;
    if (payment?.method !== 'ONLINE_CARD') throw fail(400, 'This order does not use online card payment.');
    if (payment.status === 'PAID') throw fail(409, 'This payment is already confirmed.');
    if (payment.initiationState === 'AMBIGUOUS')
      throw fail(409, 'Payment checkout status is being reconciled. Do not retry payment.');
    const reserved = await db.payment.updateMany({
      where: { id: payment.id, initiationState: 'IDLE', providerReference: null, status: { not: 'PAID' } },
      data: { initiationState: 'RESERVED', initiationKey: payment.id, initiationStartedAt: new Date() },
    });
    if (reserved.count !== 1) throw fail(409, 'Payment checkout was already initiated or is in progress.');
    let result;
    try {
      result = await provider.createIntention({ order, user: order.user });
    } catch (error) {
      await db.payment.update({
        where: { id: payment.id },
        data: error.ambiguous
          ? { initiationState: 'AMBIGUOUS' }
          : { initiationState: 'IDLE', initiationKey: null, initiationStartedAt: null },
      });
      throw error;
    }
    await db.payment.update({
      where: { id: payment.id },
      data: { providerReference: result.providerReference, initiationState: 'READY' },
    });
    res.json({ paymentId: payment.id, checkoutUrl: result.checkoutUrl, status: 'PENDING' });
  });
  app.post('/payments/paymob/webhook', async (req, res) => {
    const obj = req.body?.obj,
      signature = req.query.hmac;
    if (!obj || !verifyPaymobHmac(obj, signature, process.env.PAYMOB_HMAC_SECRET))
      throw fail(401, 'Invalid payment callback signature.');
    const incoming = callbackStatus(obj),
      eventId = `${String(obj.id)}:${incoming}`,
      orderId = String(obj.order?.merchant_order_id ?? obj.order?.special_reference ?? '');
    const payment = await db.payment.findUnique({ where: { orderId } });
    if (!payment) return res.json({ ok: true });
    if (obj.currency !== 'EGP' || Number(obj.amount_cents) !== payment.amount * 100)
      throw fail(400, 'Payment callback amount does not match.');
    if (String(obj.integration_id) !== String(process.env.PAYMOB_CARD_INTEGRATION_ID))
      throw fail(400, 'Payment callback integration does not match.');
    try {
      await db.$transaction(
        async (tx) => {
          if (await tx.paymentProviderEvent.findUnique({ where: { providerEventId: eventId } })) return;
          await tx.paymentProviderEvent.create({ data: { providerEventId: eventId, paymentId: payment.id } });
          const status = nextCallbackStatus(payment.status, incoming);
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status,
              providerTransactionId: String(obj.id),
              ...(status === 'PAID' ? { confirmedAt: new Date() } : { confirmedAt: null }),
            },
          });
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (error?.code !== 'P2002') throw error;
    }
    res.json({ ok: true });
  });
  app.get('/admin/payments', auth, admin, async (req, res) => {
    const status = enumFilter(req.query.status, PAYMENT_STATUSES, 'status');
    const search = searchTerm(req.query.search);
    const where = {
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { orderId: { startsWith: search.toLowerCase() } },
              { order: { user: { name: { contains: search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };
    // Statistics always describe every payment, independent of the page or filter.
    const [page, statistics] = await Promise.all([
      paginate({
        query: req.query,
        order: CREATED_NEWEST,
        where,
        fetchRows: (args) =>
          db.payment.findMany({
            ...args,
            include: {
              order: { select: { id: true, placedAt: true, user: { select: { name: true } } } },
              confirmedBy: { select: { name: true } },
            },
          }),
      }),
      paymentStatisticsFromDatabase(db),
    ]);
    res.json({ statistics, ...page });
  });
  app.post('/admin/payments/:id/confirm-cash', auth, admin, async (req, res) => {
    const payment = await db.payment.findUnique({ where: { id: req.params.id } });
    if (!payment) throw fail(404, 'Payment not found.');
    if (payment.method !== 'CASH_ON_DELIVERY')
      throw fail(400, 'Only cash payments can be confirmed manually.');
    const changed = await db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'PAID', confirmedAt: new Date(), confirmedById: req.userId },
    });
    if (changed.count !== 1)
      throw fail(
        409,
        payment.status === 'PAID'
          ? 'Cash collection is already confirmed.'
          : 'This payment cannot be confirmed.',
      );
    res.json(await db.payment.findUnique({ where: { id: payment.id } }));
  });
}
