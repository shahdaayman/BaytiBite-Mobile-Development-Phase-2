import { CREATED_NEWEST, ORDERS_NEWEST, paginate } from './pagination.js';
export function reviewInput(body) {
  const rating = body?.rating,
    raw = body?.comment;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    throw Object.assign(new Error('Choose a rating from 1 to 5.'), { status: 400 });
  if (raw != null && typeof raw !== 'string')
    throw Object.assign(new Error('Review comment is invalid.'), { status: 400 });
  const comment = typeof raw === 'string' ? raw.trim() : '';
  if (comment.length > 500)
    throw Object.assign(new Error('Keep your review to 500 characters or fewer.'), { status: 400 });
  return { rating, comment: comment || null };
}
export function ratingStatistics(reviews) {
  const meal = new Map(),
    kitchen = new Map();
  for (const review of reviews) {
    const mealValue = meal.get(review.mealId) ?? { sum: 0, count: 0 };
    mealValue.sum += review.rating;
    mealValue.count++;
    meal.set(review.mealId, mealValue);
    const kitchenId = review.meal.kitchenId;
    const kitchenValue = kitchen.get(kitchenId) ?? { sum: 0, count: 0 };
    kitchenValue.sum += review.rating;
    kitchenValue.count++;
    kitchen.set(kitchenId, kitchenValue);
  }
  const finish = (source) =>
    new Map(
      [...source].map(([id, value]) => [
        id,
        { rating: Math.round((value.sum / value.count) * 10) / 10, reviewCount: value.count },
      ]),
    );
  return { meals: finish(meal), kitchens: finish(kitchen) };
}
export function canReview(order, userId, mealId) {
  return (
    !!order &&
    order.userId === userId &&
    order.status === 'Delivered' &&
    order.items.some((item) => item.mealId === mealId)
  );
}
export function reviewEligibility(order, userId, mealId) {
  if (!order) return 'missing';
  if (order.userId !== userId) return 'forbidden';
  if (order.status !== 'Delivered') return 'undelivered';
  if (!order.items.some((item) => item.mealId === mealId)) return 'meal_missing';
  return 'eligible';
}
export function canModifyReview(review, userId) {
  return !!review && review.userId === userId;
}
export function reviewIdentity(userId, mealId, orderId) {
  return `${userId}:${mealId}:${orderId}`;
}

export function registerReviews(app, db, auth, fail) {
  const own = async (id, userId) => {
    const review = await db.review.findUnique({ where: { id } });
    if (!review || review.deletedAt) throw fail(404, 'Review not found.');
    if (!canModifyReview(review, userId)) throw fail(403, 'You can only change your own reviews.');
    return review;
  };
  // Paginated by delivered order; each order contributes one entry per ordered meal.
  app.get('/reviews/eligible', auth, async (req, res) => {
    const page = await paginate({
      query: req.query,
      order: ORDERS_NEWEST,
      where: { userId: req.userId, status: 'Delivered' },
      fetchRows: (args) =>
        db.order.findMany({
          ...args,
          include: {
            items: { include: { meal: true } },
            reviews: {
              where: { deletedAt: null },
              select: { id: true, mealId: true, rating: true, comment: true },
            },
          },
        }),
    });
    res.json({
      nextCursor: page.nextCursor,
      items: page.items.flatMap((order) =>
        order.items.map((item) => ({
          orderId: order.id,
          mealId: item.mealId,
          mealName: item.meal.name,
          mealImage: item.meal.details?.image ?? '',
          placedAt: order.placedAt,
          review: order.reviews.find((review) => review.mealId === item.mealId) ?? null,
        })),
      ),
    });
  });
  app.get('/meals/:mealId/reviews', auth, async (req, res) => {
    res.json(
      await paginate({
        query: req.query,
        order: CREATED_NEWEST,
        where: { mealId: req.params.mealId, moderation: null, deletedAt: null },
        fetchRows: (args) =>
          db.review.findMany({
            ...args,
            select: {
              id: true,
              rating: true,
              comment: true,
              createdAt: true,
              updatedAt: true,
              user: { select: { id: true, name: true } },
            },
          }),
      }),
    );
  });
  app.post('/reviews', auth, async (req, res) => {
    const { orderId, mealId } = req.body ?? {};
    if (typeof orderId !== 'string' || typeof mealId !== 'string')
      throw fail(400, 'Order and meal are required.');
    const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
    const eligibility = reviewEligibility(order, req.userId, mealId);
    if (eligibility === 'missing') throw fail(404, 'Order not found.');
    if (eligibility === 'forbidden') throw fail(403, 'This order is not available to your account.');
    if (eligibility === 'undelivered') throw fail(400, 'Reviews are available after delivery.');
    if (eligibility === 'meal_missing') throw fail(400, 'This meal is not part of the order.');
    const input = reviewInput(req.body);
    // A review the customer deleted earlier is kept as history; reviewing the same
    // order item again restores that row instead of violating the unique key.
    const restored = await db.review.updateMany({
      where: { userId: req.userId, orderId, mealId, deletedAt: { not: null } },
      data: { ...input, deletedAt: null },
    });
    if (restored.count === 1)
      return res.status(201).json(
        await db.review.findUnique({
          where: { userId_mealId_orderId: { userId: req.userId, mealId, orderId } },
        }),
      );
    try {
      res
        .status(201)
        .json(await db.review.create({ data: { userId: req.userId, orderId, mealId, ...input } }));
    } catch (error) {
      if (error.code === 'P2002') throw fail(409, 'You have already reviewed this meal for this order.');
      throw error;
    }
  });
  app.patch('/reviews/:id', auth, async (req, res) => {
    await own(req.params.id, req.userId);
    res.json(await db.review.update({ where: { id: req.params.id }, data: reviewInput(req.body) }));
  });
  app.delete('/reviews/:id', auth, async (req, res) => {
    await own(req.params.id, req.userId);
    // Soft delete: the review leaves every public view but the record and any
    // moderation history are retained (M-13).
    await db.review.update({ where: { id: req.params.id }, data: { deletedAt: new Date() } });
    res.json({ ok: true });
  });
}
