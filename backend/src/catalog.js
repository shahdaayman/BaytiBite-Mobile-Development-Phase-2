export function selectFeaturedMealId(meals) {
  return (
    meals
      .filter((meal) => meal.available && meal.featuredRank != null)
      .sort(
        (a, b) => a.featuredRank - b.featuredRank || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      )[0]?.id ?? null
  );
}
// Delivered quantity ranks first; meals with no delivered history rank at zero,
// with name and id providing a stable fallback order.
export function rankPopularMealIds(meals, deliveredItems, limit = 4) {
  const quantities = new Map();
  for (const item of deliveredItems)
    quantities.set(item.mealId, (quantities.get(item.mealId) ?? 0) + item.quantity);
  return meals
    .filter((meal) => meal.available)
    .sort(
      (a, b) =>
        (quantities.get(b.id) ?? 0) - (quantities.get(a.id) ?? 0) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit)
    .map((meal) => meal.id);
}
export function kitchenStatistics(kitchens, meals, deliveredItems) {
  const orderIds = new Map(kitchens.map((kitchen) => [kitchen.id, new Set()]));
  for (const item of deliveredItems) orderIds.get(item.meal.kitchenId)?.add(item.orderId);
  return new Map(
    kitchens.map((kitchen) => [
      kitchen.id,
      {
        completedOrders: orderIds.get(kitchen.id)?.size ?? 0,
        dishCount: meals.filter((meal) => meal.kitchenId === kitchen.id && meal.available).length,
      },
    ]),
  );
}
export function unavailableCartMealIds(cart, meals) {
  const availability = new Map(meals.map((meal) => [meal.id, meal.available]));
  return cart.filter((item) => availability.get(item.mealId) !== true).map((item) => item.mealId);
}

// Equivalent of kitchenStatistics() using per-kitchen delivered-order counts that the
// database has already aggregated, instead of every delivered order item.
export function kitchenStatisticsFromCounts(kitchens, meals, completedOrdersByKitchen) {
  return new Map(
    kitchens.map((kitchen) => [
      kitchen.id,
      {
        completedOrders: completedOrdersByKitchen.get(kitchen.id) ?? 0,
        dishCount: meals.filter((meal) => meal.kitchenId === kitchen.id && meal.available).length,
      },
    ]),
  );
}

// Equivalent of ratingStatistics() built from per-meal rating sums and counts.
export function ratingStatisticsFromGroups(groups, kitchenOfMeal) {
  const meal = new Map(),
    kitchen = new Map();
  for (const group of groups) {
    const value = { sum: group.sum, count: group.count };
    meal.set(group.mealId, value);
    const kitchenId = kitchenOfMeal.get(group.mealId);
    if (!kitchenId) continue;
    const current = kitchen.get(kitchenId) ?? { sum: 0, count: 0 };
    current.sum += value.sum;
    current.count += value.count;
    kitchen.set(kitchenId, current);
  }
  const finish = (source) =>
    new Map(
      [...source]
        .filter(([, value]) => value.count > 0)
        .map(([id, value]) => [
          id,
          { rating: Math.round((value.sum / value.count) * 10) / 10, reviewCount: value.count },
        ]),
    );
  return { meals: finish(meal), kitchens: finish(kitchen) };
}

// Database-side aggregation for the public catalog. Result size depends on the
// number of meals and kitchens, not on how many orders or reviews exist.
export async function loadCatalogAggregates(db) {
  const [quantityGroups, kitchenCounts, ratingGroups] = await Promise.all([
    db.orderItem.groupBy({
      by: ['mealId'],
      where: { order: { status: 'Delivered' } },
      _sum: { quantity: true },
    }),
    db.$queryRaw`SELECT m."kitchenId" AS "kitchenId", COUNT(DISTINCT oi."orderId")::int AS "orders"
      FROM "OrderItem" oi
      JOIN "Order" o ON o."id" = oi."orderId"
      JOIN "Meal" m ON m."id" = oi."mealId"
      WHERE o."status" = 'Delivered'
      GROUP BY m."kitchenId"`,
    db.review.groupBy({
      by: ['mealId'],
      where: { moderation: null, deletedAt: null },
      _sum: { rating: true },
      _count: { _all: true },
    }),
  ]);
  const reviewedMeals = ratingGroups.length
    ? await db.meal.findMany({
        where: { id: { in: ratingGroups.map((group) => group.mealId) } },
        select: { id: true, kitchenId: true },
      })
    : [];
  return {
    deliveredQuantities: quantityGroups.map((group) => ({
      mealId: group.mealId,
      quantity: group._sum.quantity ?? 0,
    })),
    completedOrdersByKitchen: new Map(kitchenCounts.map((row) => [row.kitchenId, Number(row.orders)])),
    ratings: ratingStatisticsFromGroups(
      ratingGroups.map((group) => ({
        mealId: group.mealId,
        sum: group._sum.rating ?? 0,
        count: group._count._all,
      })),
      new Map(reviewedMeals.map((meal) => [meal.id, meal.kitchenId])),
    ),
  };
}
