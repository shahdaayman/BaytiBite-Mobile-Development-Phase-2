import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
const db = new PrismaClient();
const { meals, kitchens } = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'));
try {
  for (const k of kitchens) {
    const data = { name: k.name, details: k };
    await db.kitchen.upsert({ where: { id: k.id }, create: { id: k.id, ...data }, update: data });
  }
  for (const m of meals) {
    await db.category.upsert({ where: { name: m.category }, create: { name: m.category }, update: {} });
    const data = {
      name: m.name,
      kitchenId: m.cookId,
      categoryName: m.category,
      price: m.price,
      featuredRank: m.featuredRank ?? null,
      available: m.available ?? true,
      details: m,
    };
    await db.meal.upsert({ where: { id: m.id }, create: { id: m.id, ...data }, update: data });
  }
} finally {
  await db.$disconnect();
}
