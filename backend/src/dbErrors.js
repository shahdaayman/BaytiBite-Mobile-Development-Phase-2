// Friendly responses for database integrity failures (M-09, M-13). The raw database
// message is never returned or logged here because it can echo row contents.
export function integrityErrorResponse(err) {
  const text = typeof err?.message === 'string' ? err.message : '';
  if (err?.code === 'P2003')
    return {
      error: 'This record is linked to order, payment, review or support history and cannot be removed.',
      code: 'HISTORY_PROTECTED',
    };
  if (err?.code === 'P2004' || /\b23514\b|violates check constraint/.test(text))
    return { error: 'This change conflicts with a data integrity rule.', code: 'INTEGRITY_CONSTRAINT' };
  return null;
}
