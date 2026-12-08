import {
  FAQ_DISPLAY,
  MESSAGES_NEWEST,
  UPDATED_NEWEST,
  encodeCursor,
  enumFilter,
  orderByFor,
  paginate,
  searchTerm,
} from './pagination.js';
export const SUPPORT_CATEGORIES = [
  'ACCOUNT_AUTHENTICATION',
  'ORDERS',
  'DELIVERY',
  'PAYMENTS',
  'MEAL_QUALITY',
  'APPLICATION_ISSUE',
  'OTHER',
];
export const SUPPORT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
export const activeTicket = (status) => status === 'OPEN' || status === 'IN_PROGRESS';
export const validMessage = (value) =>
  typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 2000;
export function validTicketInput(input) {
  return (
    typeof input?.subject === 'string' &&
    input.subject.trim().length >= 4 &&
    input.subject.trim().length <= 120 &&
    SUPPORT_CATEGORIES.includes(input.category) &&
    validMessage(input.description) &&
    (input.orderId == null || typeof input.orderId === 'string')
  );
}
export function validAdminTransition(from, to) {
  return (ADMIN_TRANSITIONS[from] ?? []).includes(to);
}
export const customerCanClose = (status) => status === 'RESOLVED';
export const ADMIN_TRANSITIONS = {
  OPEN: ['IN_PROGRESS', 'RESOLVED'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: [],
};
// Actions the client may offer, derived from the authoritative backend rules so the
// app does not have to duplicate the support workflow.
export const customerTicketActions = (status) => ({
  canReply: activeTicket(status),
  canClose: customerCanClose(status),
});
export const adminTicketActions = (status) => ({
  canReply: activeTicket(status),
  statusTransitions: [...(ADMIN_TRANSITIONS[status] ?? [])],
});
export const MESSAGE_PAGE_SIZE = 50;
export const conflict = (message) =>
  Object.assign(new Error(message), { status: 409, code: 'TICKET_CONFLICT' });
export const STALE_TICKET_MESSAGE =
  'This ticket was updated by someone else. Refresh to see its latest status.';
// Resolution timestamps: set when a ticket becomes RESOLVED, cleared when it is
// reopened (IN_PROGRESS), and preserved when a resolved ticket is CLOSED.
export function resolutionTimestamp(previous, next, now = new Date()) {
  if (next === 'RESOLVED') return now;
  if (next === 'IN_PROGRESS') return null;
  return previous;
}
export const customerTicketWhere = (id, customerId) => ({ id, customerId });
export const customerOrderWhere = (id, userId) => ({ id, userId });
export const bestEffortNotification = (promise, onFailure = () => {}) =>
  Promise.resolve(promise).catch(() => {
    onFailure();
    return false;
  });
export function validFaqInput(input) {
  return (
    typeof input?.question === 'string' &&
    input.question.trim().length >= 5 &&
    input.question.trim().length <= 250 &&
    typeof input.answer === 'string' &&
    input.answer.trim().length >= 5 &&
    input.answer.trim().length <= 3000 &&
    typeof input.category === 'string' &&
    input.category.trim().length >= 2 &&
    input.category.trim().length <= 80 &&
    Number.isInteger(input.displayOrder) &&
    input.displayOrder >= 0 &&
    input.displayOrder <= 10000 &&
    typeof input.published === 'boolean'
  );
}
const participantSelect = { sender: { select: { id: true, name: true, role: true } } };
const ticketSummaryInclude = {
  order: { select: { id: true, status: true, total: true, placedAt: true } },
  customer: { select: { id: true, name: true, email: true } },
};

// Adds a message to an active ticket. The status check and the message insert run in
// one transaction behind a conditional UPDATE, so a ticket that is resolved or closed
// concurrently can never receive a late reply.
export async function appendMessageAtomically(
  db,
  { ticketId, senderId, message, promoteOpen = false, now = new Date() },
) {
  return db.$transaction(async (tx) => {
    let touched = 0;
    if (promoteOpen) {
      touched = (
        await tx.supportTicket.updateMany({
          where: { id: ticketId, status: 'OPEN' },
          data: { status: 'IN_PROGRESS', updatedAt: now },
        })
      ).count;
    }
    if (!touched)
      touched = (
        await tx.supportTicket.updateMany({
          where: { id: ticketId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
          data: { updatedAt: now },
        })
      ).count;
    if (touched !== 1) throw conflict('This ticket is no longer open for replies.');
    return tx.supportMessage.create({ data: { ticketId, senderId, message } });
  });
}

// Applies an administrator status change only if the ticket still has the status the
// administrator saw. Concurrent changes produce a 409 instead of overwriting each other.
export async function transitionTicketAtomically(db, { ticket, to, expectedStatus, now = new Date() }) {
  if (expectedStatus !== undefined && expectedStatus !== ticket.status) throw conflict(STALE_TICKET_MESSAGE);
  if (!validAdminTransition(ticket.status, to))
    throw conflict('That support status transition is not allowed.');
  const changed = await db.supportTicket.updateMany({
    where: { id: ticket.id, status: ticket.status },
    data: { status: to, resolvedAt: resolutionTimestamp(ticket.resolvedAt, to, now) },
  });
  if (changed.count !== 1) throw conflict(STALE_TICKET_MESSAGE);
}

async function ticketDetail(db, where, actionsFor) {
  const ticket = await db.supportTicket.findFirst({ where, include: ticketSummaryInclude });
  if (!ticket) return null;
  const rows = await db.supportMessage.findMany({
    where: { ticketId: ticket.id },
    include: participantSelect,
    orderBy: orderByFor(MESSAGES_NEWEST),
    take: MESSAGE_PAGE_SIZE + 1,
  });
  const page = rows.slice(0, MESSAGE_PAGE_SIZE);
  const oldest = page[page.length - 1];
  return {
    ...ticket,
    messages: page.reverse(),
    olderMessagesCursor:
      rows.length > MESSAGE_PAGE_SIZE && oldest
        ? encodeCursor([oldest.createdAt.toISOString(), oldest.id])
        : null,
    actions: actionsFor(ticket.status),
  };
}

async function olderMessages(db, ticketId, query) {
  const page = await paginate({
    query,
    order: MESSAGES_NEWEST,
    where: { ticketId },
    options: { defaultLimit: MESSAGE_PAGE_SIZE, maxLimit: MESSAGE_PAGE_SIZE },
    fetchRows: (args) => db.supportMessage.findMany({ ...args, include: participantSelect }),
  });
  // Pages are fetched newest-first but returned in reading order.
  return { items: page.items.reverse(), nextCursor: page.nextCursor };
}

export function registerSupport(app, db, auth, admin, customer, fail, emailService, env = process.env) {
  const notify = (promise, label) =>
    bestEffortNotification(promise, () => console.error(`${label} email failed.`));
  const customerDetail = (id, customerId) =>
    ticketDetail(db, customerTicketWhere(id, customerId), customerTicketActions);
  const adminDetail = (id) => ticketDetail(db, { id }, adminTicketActions);

  app.get('/support/faqs', auth, async (req, res) =>
    res.json(
      await paginate({
        query: req.query,
        order: FAQ_DISPLAY,
        where: { published: true },
        fetchRows: (args) => db.frequentlyAskedQuestion.findMany(args),
      }),
    ),
  );
  app.post('/support/tickets', auth, customer, async (req, res) => {
    if (!validTicketInput(req.body)) throw fail(400, 'Enter a valid category, subject and description.');
    const { subject, category, description, orderId } = req.body;
    if (orderId && !(await db.order.findFirst({ where: customerOrderWhere(orderId, req.userId) })))
      throw fail(400, 'Select an order from your account.');
    const created = await db.supportTicket.create({
      data: {
        customerId: req.userId,
        orderId: orderId || null,
        subject: subject.trim(),
        category,
        messages: { create: { senderId: req.userId, message: description.trim() } },
      },
    });
    if (env.SUPPORT_EMAIL)
      notify(
        emailService.sendSupportCreated(env.SUPPORT_EMAIL, created.id, created.subject),
        'Support-ticket',
      );
    res.status(201).json(await customerDetail(created.id, req.userId));
  });
  app.get('/support/tickets', auth, customer, async (req, res) => {
    const page = await paginate({
      query: req.query,
      order: UPDATED_NEWEST,
      where: { customerId: req.userId },
      fetchRows: (args) =>
        db.supportTicket.findMany({
          ...args,
          include: { order: { select: { id: true, status: true } }, _count: { select: { messages: true } } },
        }),
    });
    res.json(page);
  });
  app.get('/support/tickets/:id', auth, customer, async (req, res) => {
    const ticket = await customerDetail(req.params.id, req.userId);
    if (!ticket) throw fail(404, 'Support ticket not found.');
    res.json(ticket);
  });
  app.get('/support/tickets/:id/messages', auth, customer, async (req, res) => {
    const ticket = await db.supportTicket.findFirst({
      where: customerTicketWhere(req.params.id, req.userId),
      select: { id: true },
    });
    if (!ticket) throw fail(404, 'Support ticket not found.');
    res.json(await olderMessages(db, ticket.id, req.query));
  });
  app.post('/support/tickets/:id/messages', auth, customer, async (req, res) => {
    if (!validMessage(req.body?.message)) throw fail(400, 'Enter a message between 2 and 2000 characters.');
    const ticket = await db.supportTicket.findFirst({
      where: customerTicketWhere(req.params.id, req.userId),
      select: { id: true, status: true },
    });
    if (!ticket) throw fail(404, 'Support ticket not found.');
    if (!activeTicket(ticket.status)) throw fail(409, 'This ticket is not open for replies.');
    await appendMessageAtomically(db, {
      ticketId: ticket.id,
      senderId: req.userId,
      message: req.body.message.trim(),
    });
    res.status(201).json(await customerDetail(ticket.id, req.userId));
  });
  app.post('/support/tickets/:id/close', auth, customer, async (req, res) => {
    const ticket = await db.supportTicket.findFirst({
      where: customerTicketWhere(req.params.id, req.userId),
      select: { id: true, status: true },
    });
    if (!ticket) throw fail(404, 'Support ticket not found.');
    if (!customerCanClose(ticket.status)) throw fail(409, 'Only a resolved ticket can be closed.');
    const changed = await db.supportTicket.updateMany({
      where: { id: ticket.id, customerId: req.userId, status: 'RESOLVED' },
      data: { status: 'CLOSED' },
    });
    if (changed.count !== 1) throw conflict(STALE_TICKET_MESSAGE);
    res.json(await customerDetail(ticket.id, req.userId));
  });
  app.get('/admin/support/tickets', auth, admin, async (req, res) => {
    const status = enumFilter(req.query.status, SUPPORT_STATUSES, 'status');
    const search = searchTerm(req.query.search);
    const where = {
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { subject: { contains: search, mode: 'insensitive' } },
              { customer: { name: { contains: search, mode: 'insensitive' } } },
              { customer: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [page, groups, total] = await Promise.all([
      paginate({
        query: req.query,
        order: UPDATED_NEWEST,
        where,
        fetchRows: (args) =>
          db.supportTicket.findMany({
            ...args,
            include: {
              customer: { select: { id: true, name: true, email: true } },
              order: { select: { id: true, status: true } },
              _count: { select: { messages: true } },
            },
          }),
      }),
      db.supportTicket.groupBy({ by: ['status'], _count: { _all: true } }),
      db.supportTicket.count(),
    ]);
    const counts = Object.fromEntries(
      SUPPORT_STATUSES.map((x) => [x, groups.find((g) => g.status === x)?._count._all ?? 0]),
    );
    res.json({ summary: { total, ...counts }, ...page });
  });
  app.get('/admin/support/tickets/:id', auth, admin, async (req, res) => {
    const ticket = await adminDetail(req.params.id);
    if (!ticket) throw fail(404, 'Support ticket not found.');
    res.json(ticket);
  });
  app.get('/admin/support/tickets/:id/messages', auth, admin, async (req, res) => {
    const ticket = await db.supportTicket.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!ticket) throw fail(404, 'Support ticket not found.');
    res.json(await olderMessages(db, ticket.id, req.query));
  });
  app.post('/admin/support/tickets/:id/messages', auth, admin, async (req, res) => {
    if (!validMessage(req.body?.message)) throw fail(400, 'Enter a message between 2 and 2000 characters.');
    const ticket = await db.supportTicket.findUnique({
      where: { id: req.params.id },
      include: { customer: { select: { email: true } } },
    });
    if (!ticket) throw fail(404, 'Support ticket not found.');
    if (!activeTicket(ticket.status)) throw fail(409, 'This ticket is not open for replies.');
    await appendMessageAtomically(db, {
      ticketId: ticket.id,
      senderId: req.userId,
      message: req.body.message.trim(),
      promoteOpen: true,
    });
    notify(emailService.sendSupportReply(ticket.customer.email, ticket.id), 'Support-reply');
    res.status(201).json(await adminDetail(ticket.id));
  });
  app.patch('/admin/support/tickets/:id/status', auth, admin, async (req, res) => {
    const ticket = await db.supportTicket.findUnique({
      where: { id: req.params.id },
      include: { customer: { select: { email: true } } },
    });
    if (!ticket) throw fail(404, 'Support ticket not found.');
    const status = req.body?.status;
    const expectedStatus = req.body?.expectedStatus;
    if (expectedStatus !== undefined && !SUPPORT_STATUSES.includes(expectedStatus))
      throw fail(400, 'Enter a valid expected status.');
    await transitionTicketAtomically(db, { ticket, to: status, expectedStatus });
    if (status === 'RESOLVED')
      notify(emailService.sendSupportResolved(ticket.customer.email, ticket.id), 'Support-resolution');
    res.json(await adminDetail(ticket.id));
  });
  app.get('/admin/support/faqs', auth, admin, async (req, res) =>
    res.json(
      await paginate({
        query: req.query,
        order: FAQ_DISPLAY,
        fetchRows: (args) => db.frequentlyAskedQuestion.findMany(args),
      }),
    ),
  );
  app.post('/admin/support/faqs', auth, admin, async (req, res) => {
    if (!validFaqInput(req.body)) throw fail(400, 'Enter valid FAQ content and display settings.');
    const { question, answer, category, displayOrder, published } = req.body;
    res.status(201).json(
      await db.frequentlyAskedQuestion.create({
        data: {
          question: question.trim(),
          answer: answer.trim(),
          category: category.trim(),
          displayOrder,
          published,
        },
      }),
    );
  });
  app.patch('/admin/support/faqs/:id', auth, admin, async (req, res) => {
    if (!validFaqInput(req.body)) throw fail(400, 'Enter valid FAQ content and display settings.');
    const { question, answer, category, displayOrder, published } = req.body;
    res.json(
      await db.frequentlyAskedQuestion.update({
        where: { id: req.params.id },
        data: {
          question: question.trim(),
          answer: answer.trim(),
          category: category.trim(),
          displayOrder,
          published,
        },
      }),
    );
  });
  app.delete('/admin/support/faqs/:id', auth, admin, async (req, res) => {
    await db.frequentlyAskedQuestion.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  });
}
