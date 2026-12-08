import { randomUUID } from 'node:crypto';
import { validateImageUrl } from './imageUrl.js';
import { CREATED_NEWEST, NAME_ASC, enumFilter, paginate, searchTerm } from './pagination.js';
const text = (value, name, max = 500) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    throw Object.assign(new Error(`Enter a valid ${name}.`), { status: 400 });
  return value.trim();
};
const strings = (value) => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim()))
    throw Object.assign(new Error('Enter a valid list.'), { status: 400 });
  return value.map((item) => item.trim());
};
export function adminDashboardStats({
  customers,
  orders,
  availableMeals,
  availableRiders,
  deliveredSales,
  confirmedPayments = 0,
  pendingPayments = 0,
}) {
  return {
    totalCustomers: customers,
    totalOrders: orders.total,
    pendingOrders: orders.pending,
    deliveredOrders: orders.delivered,
    availableMeals,
    availableRiders,
    deliveredOrderSales: deliveredSales,
    confirmedCollectedPayments: confirmedPayments,
    pendingPayments,
  };
}
export function validAdminMeal(input) {
  return (
    typeof input?.name === 'string' &&
    !!input.name.trim() &&
    Number.isInteger(input.price) &&
    input.price >= 0 &&
    (input.featuredRank == null || (Number.isInteger(input.featuredRank) && input.featuredRank >= 0)) &&
    typeof input.categoryName === 'string' &&
    typeof input.kitchenId === 'string'
  );
}
export const KITCHEN_OPTION_LIMIT = 200;
export function registerAdminManagement(app, db, auth, admin, fail) {
  const guarded = [auth, admin];
  app.get('/admin/dashboard', guarded, async (req, res) => {
    const [
      customers,
      total,
      pending,
      delivered,
      availableMeals,
      availableRiders,
      sales,
      confirmed,
      pendingPaymentValue,
      recentOrders,
    ] = await Promise.all([
      db.user.count({ where: { role: 'CUSTOMER' } }),
      db.order.count(),
      db.order.count({ where: { status: { not: 'Delivered' } } }),
      db.order.count({ where: { status: 'Delivered' } }),
      db.meal.count({ where: { available: true, archived: false } }),
      db.rider.count({ where: { available: true } }),
      db.order.aggregate({ where: { status: 'Delivered' }, _sum: { total: true } }),
      db.payment.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
      db.payment.aggregate({ where: { status: 'PENDING' }, _sum: { amount: true } }),
      db.order.findMany({
        take: 5,
        orderBy: { placedAt: 'desc' },
        select: { id: true, status: true, total: true, placedAt: true, user: { select: { name: true } } },
      }),
    ]);
    res.json({
      ...adminDashboardStats({
        customers,
        orders: { total, pending, delivered },
        availableMeals,
        availableRiders,
        deliveredSales: sales._sum.total ?? 0,
        confirmedPayments: confirmed._sum.amount ?? 0,
        pendingPayments: pendingPaymentValue._sum.amount ?? 0,
      }),
      recentOrders,
    });
  });
  app.get('/admin/meals', guarded, async (req, res) => {
    const search = searchTerm(req.query.search);
    const where = search ? { name: { contains: search, mode: 'insensitive' } } : {};
    res.json(
      await paginate({
        query: req.query,
        order: NAME_ASC,
        where,
        fetchRows: (args) => db.meal.findMany({ ...args, include: { kitchen: { select: { name: true } } } }),
      }),
    );
  });
  app.post('/admin/meals', guarded, async (req, res) => {
    const x = req.body ?? {};
    if (!validAdminMeal(x)) throw fail(400, 'Enter valid meal details.');
    const [kitchen, category] = await Promise.all([
      db.kitchen.findUnique({ where: { id: x.kitchenId } }),
      db.category.findUnique({ where: { name: x.categoryName } }),
    ]);
    if (!kitchen || !category) throw fail(400, 'Select a valid kitchen and category.');
    const details = {
      cook: kitchen.name,
      image: validateImageUrl(x.image, 'image URL'),
      description: text(x.description, 'description', 1000),
      ingredients: strings(x.ingredients),
      tags: Array.isArray(x.tags) ? strings(x.tags) : [],
    };
    res.status(201).json(
      await db.meal.create({
        data: {
          id: randomUUID(),
          name: text(x.name, 'meal name', 100),
          price: x.price,
          kitchenId: x.kitchenId,
          categoryName: x.categoryName,
          available: x.available !== false,
          featuredRank: Number.isInteger(x.featuredRank) ? x.featuredRank : null,
          details,
        },
      }),
    );
  });
  app.patch('/admin/meals/:id', guarded, async (req, res) => {
    const current = await db.meal.findUnique({ where: { id: req.params.id } });
    if (!current) throw fail(404, 'Meal not found.');
    const x = req.body ?? {},
      details = {
        ...current.details,
        ...(x.description !== undefined ? { description: text(x.description, 'description', 1000) } : {}),
        ...(x.image !== undefined ? { image: validateImageUrl(x.image, 'image URL') } : {}),
        ...(x.ingredients !== undefined ? { ingredients: strings(x.ingredients) } : {}),
      };
    if (x.price !== undefined && (!Number.isInteger(x.price) || x.price < 0))
      throw fail(400, 'Enter a valid meal price.');
    if (x.featuredRank != null && (!Number.isInteger(x.featuredRank) || x.featuredRank < 0))
      throw fail(400, 'Enter a valid featured rank.');
    if (x.kitchenId) {
      const kitchen = await db.kitchen.findUnique({ where: { id: x.kitchenId } });
      if (!kitchen) throw fail(400, 'Select a valid kitchen.');
      details.cook = kitchen.name;
    }
    res.json(
      await db.meal.update({
        where: { id: current.id },
        data: {
          ...(x.name !== undefined ? { name: text(x.name, 'meal name', 100) } : {}),
          ...(x.price !== undefined ? { price: x.price } : {}),
          ...(x.kitchenId ? { kitchenId: x.kitchenId } : {}),
          ...(x.categoryName ? { categoryName: x.categoryName } : {}),
          ...(typeof x.available === 'boolean' ? { available: x.available } : {}),
          ...(x.featuredRank === null || Number.isInteger(x.featuredRank)
            ? { featuredRank: x.featuredRank }
            : {}),
          details,
        },
      }),
    );
  });
  app.post('/admin/meals/:id/archive', guarded, async (req, res) =>
    res.json(
      await db.meal.update({
        where: { id: req.params.id },
        data: { archived: true, available: false, featuredRank: null },
      }),
    ),
  );
  app.get('/admin/kitchens', guarded, async (req, res) => {
    const search = searchTerm(req.query.search);
    const where = search ? { name: { contains: search, mode: 'insensitive' } } : {};
    res.json(
      await paginate({
        query: req.query,
        order: NAME_ASC,
        where,
        fetchRows: (args) =>
          db.kitchen.findMany({ ...args, include: { _count: { select: { meals: true } } } }),
      }),
    );
  });
  // Compact kitchen list for the meal form picker. Bounded; `truncated` tells the
  // client when more kitchens exist than the picker can show.
  app.get('/admin/kitchens/options', guarded, async (req, res) => {
    const rows = await db.kitchen.findMany({
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: KITCHEN_OPTION_LIMIT + 1,
    });
    res.json({ items: rows.slice(0, KITCHEN_OPTION_LIMIT), truncated: rows.length > KITCHEN_OPTION_LIMIT });
  });
  app.post('/admin/kitchens', guarded, async (req, res) => {
    const x = req.body ?? {},
      name = text(x.name, 'kitchen name', 100),
      details = {
        avatar: validateImageUrl(x.avatar, 'avatar URL'),
        banner: validateImageUrl(x.banner, 'banner URL'),
        description: text(x.description, 'description', 1000),
        verified: x.verified === true,
        years: Number.isInteger(x.years) && x.years >= 0 ? x.years : 0,
      };
    res.status(201).json(await db.kitchen.create({ data: { id: randomUUID(), name, details } }));
  });
  app.patch('/admin/kitchens/:id', guarded, async (req, res) => {
    const current = await db.kitchen.findUnique({ where: { id: req.params.id } });
    if (!current) throw fail(404, 'Kitchen not found.');
    const x = req.body ?? {},
      details = {
        ...current.details,
        ...(x.avatar !== undefined ? { avatar: validateImageUrl(x.avatar, 'avatar URL') } : {}),
        ...(x.banner !== undefined ? { banner: validateImageUrl(x.banner, 'banner URL') } : {}),
        ...(x.description !== undefined ? { description: text(x.description, 'description', 1000) } : {}),
      };
    res.json(
      await db.kitchen.update({
        where: { id: current.id },
        data: { ...(x.name !== undefined ? { name: text(x.name, 'kitchen name', 100) } : {}), details },
      }),
    );
  });
  app.get('/admin/categories', guarded, async (req, res) =>
    res.json(
      await db.category.findMany({
        include: { _count: { select: { meals: true } } },
        orderBy: { name: 'asc' },
      }),
    ),
  );
  app.post('/admin/categories', guarded, async (req, res) =>
    res
      .status(201)
      .json(await db.category.create({ data: { name: text(req.body?.name, 'category name', 80) } })),
  );
  app.patch('/admin/categories/:name', guarded, async (req, res) =>
    res.json(
      await db.category.update({
        where: { name: req.params.name },
        data: { name: text(req.body?.name, 'category name', 80) },
      }),
    ),
  );
  app.get('/admin/customers', guarded, async (req, res) => {
    const search = searchTerm(req.query.search);
    const where = {
      role: 'CUSTOMER',
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search } },
            ],
          }
        : {}),
    };
    res.json(
      await paginate({
        query: req.query,
        order: CREATED_NEWEST,
        where,
        fetchRows: (args) =>
          db.user.findMany({
            ...args,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              emailVerified: true,
              createdAt: true,
              _count: { select: { orders: true } },
            },
          }),
      }),
    );
  });
  app.get('/admin/reviews', guarded, async (req, res) => {
    const visibility = enumFilter(req.query.visibility, ['VISIBLE', 'MODERATED', 'DELETED'], 'visibility');
    const where =
      {
        VISIBLE: { moderation: null, deletedAt: null },
        MODERATED: { moderation: { isNot: null } },
        DELETED: { deletedAt: { not: null } },
      }[visibility] ?? {};
    res.json(
      await paginate({
        query: req.query,
        order: CREATED_NEWEST,
        where,
        fetchRows: (args) =>
          db.review.findMany({
            ...args,
            select: {
              id: true,
              rating: true,
              comment: true,
              createdAt: true,
              meal: { select: { id: true, name: true } },
              user: { select: { id: true, name: true } },
              moderation: true,
              deletedAt: true,
            },
          }),
      }),
    );
  });
  app.post('/admin/reviews/:id/moderate', guarded, async (req, res) => {
    const reason = text(req.body?.reason, 'moderation reason', 500);
    if (!(await db.review.findUnique({ where: { id: req.params.id } }))) throw fail(404, 'Review not found.');
    res.status(201).json(
      await db.reviewModeration.create({
        data: { reviewId: req.params.id, moderatorId: req.userId, reason },
      }),
    );
  });
}
