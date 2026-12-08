// Shared cursor (keyset) pagination for database-backed collections.
//
// Every paginated query orders by one or more business fields followed by a
// unique tie-breaker (normally `id`), so a page boundary can never skip or
// repeat a record when several rows share the same timestamp, name or rank.
// The cursor is an opaque, URL-safe token holding the ordering values of the
// last row on the previous page.

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;
const MAX_CURSOR_LENGTH = 512;

const badRequest = (message) =>
  Object.assign(new Error(message), { status: 400, code: 'INVALID_PAGINATION' });

export function encodeCursor(values) {
  return Buffer.from(JSON.stringify(values), 'utf8').toString('base64url');
}

export function decodeCursor(token, fields) {
  if (
    typeof token !== 'string' ||
    !token ||
    token.length > MAX_CURSOR_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(token)
  )
    throw badRequest('The page cursor is invalid.');
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    throw badRequest('The page cursor is invalid.');
  }
  if (!Array.isArray(parsed) || parsed.length !== fields.length)
    throw badRequest('The page cursor is invalid.');
  return fields.map((field, index) => {
    const value = parsed[index];
    if (value === null && field.nullable) return null;
    if (field.type === 'date') {
      const date = typeof value === 'string' ? new Date(value) : null;
      if (!date || Number.isNaN(date.getTime())) throw badRequest('The page cursor is invalid.');
      return date;
    }
    if (field.type === 'int') {
      if (!Number.isSafeInteger(value)) throw badRequest('The page cursor is invalid.');
      return value;
    }
    if (typeof value !== 'string' || value.length > 200) throw badRequest('The page cursor is invalid.');
    return value;
  });
}

// Validates `limit` and `cursor` query parameters. Unknown or malformed values are
// rejected rather than silently replaced, so clients notice contract mistakes.
export function parsePageQuery(
  query = {},
  { defaultLimit = DEFAULT_PAGE_SIZE, maxLimit = MAX_PAGE_SIZE } = {},
) {
  let limit = defaultLimit;
  if (query.limit !== undefined) {
    if (typeof query.limit !== 'string' || !/^\d{1,4}$/.test(query.limit))
      throw badRequest(`Page size must be a whole number between 1 and ${maxLimit}.`);
    limit = Number(query.limit);
    if (limit < 1 || limit > maxLimit)
      throw badRequest(`Page size must be a whole number between 1 and ${maxLimit}.`);
  }
  if (query.cursor !== undefined && typeof query.cursor !== 'string')
    throw badRequest('The page cursor is invalid.');
  return { limit, cursor: query.cursor || null };
}

// Builds a Prisma `where` clause selecting rows strictly after the cursor for the
// given ordering, e.g. [{field:'placedAt',direction:'desc'},{field:'id',direction:'desc'}].
// Nullable ordering fields are not supported here; callers order by non-null columns.
export function keysetWhere(order, cursorValues) {
  if (!cursorValues) return {};
  const branches = order.map((field, index) => {
    const branch = {};
    for (let i = 0; i < index; i++) branch[order[i].field] = cursorValues[i];
    branch[field.field] = { [field.direction === 'desc' ? 'lt' : 'gt']: cursorValues[index] };
    return branch;
  });
  return { OR: branches };
}

export const orderByFor = (order) => order.map((field) => ({ [field.field]: field.direction }));

const cursorValueFor = (row, field) => {
  const value = field.field.split('.').reduce((current, key) => current?.[key], row);
  return value instanceof Date ? value.toISOString() : value;
};

// Fetches one page. `fetchRows` receives Prisma arguments ({ where, orderBy, take })
// and must apply them unchanged. One extra row is requested to detect another page.
export async function paginate({ query, order, where = {}, fetchRows, options }) {
  const { limit, cursor } = parsePageQuery(query, options);
  const cursorValues = cursor ? decodeCursor(cursor, order) : null;
  const pageWhere = cursorValues ? { AND: [where, keysetWhere(order, cursorValues)] } : where;
  const rows = await fetchRows({ where: pageWhere, orderBy: orderByFor(order), take: limit + 1 });
  const items = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(order.map((field) => cursorValueFor(last, field))) : null,
  };
}

// Bounded, trimmed free-text search parameter.
export function searchTerm(value, max = 100) {
  if (value === undefined) return '';
  if (typeof value !== 'string') throw badRequest('The search term is invalid.');
  return value.trim().slice(0, max);
}

// Validates an optional enumerated filter; anything outside `allowed` is a 400.
export function enumFilter(value, allowed, name = 'filter') {
  if (value === undefined || value === '' || value === 'ALL' || value === 'All') return undefined;
  if (typeof value !== 'string' || !allowed.includes(value))
    throw badRequest(`The ${name} filter is invalid.`);
  return value;
}

export const ORDERS_NEWEST = [
  { field: 'placedAt', direction: 'desc', type: 'date' },
  { field: 'id', direction: 'desc', type: 'string' },
];
export const CREATED_NEWEST = [
  { field: 'createdAt', direction: 'desc', type: 'date' },
  { field: 'id', direction: 'desc', type: 'string' },
];
export const UPDATED_NEWEST = [
  { field: 'updatedAt', direction: 'desc', type: 'date' },
  { field: 'id', direction: 'desc', type: 'string' },
];
export const NAME_ASC = [
  { field: 'name', direction: 'asc', type: 'string' },
  { field: 'id', direction: 'asc', type: 'string' },
];
export const FAQ_DISPLAY = [
  { field: 'displayOrder', direction: 'asc', type: 'int' },
  { field: 'createdAt', direction: 'asc', type: 'date' },
  { field: 'id', direction: 'asc', type: 'string' },
];
export const MESSAGES_NEWEST = CREATED_NEWEST;
