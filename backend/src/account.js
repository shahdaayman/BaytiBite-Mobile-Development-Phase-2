export const validProfileName = (value) =>
  typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 100;
export const validPhone = (value) => typeof value === 'string' && /^\+?[\d\s-]{8,18}$/.test(value.trim());
export function profileUpdate(input) {
  if (!validProfileName(input?.name) || !validPhone(input?.phone)) return null;
  return { name: input.name.trim(), phone: input.phone.trim() };
}
export function preferenceUpdate(input) {
  if (typeof input?.orderUpdateEmails !== 'boolean' || typeof input?.promotionalEmails !== 'boolean')
    return null;
  return { orderUpdateEmails: input.orderUpdateEmails, promotionalEmails: input.promotionalEmails };
}
export const shouldSendOrderUpdate = (preference) => preference?.orderUpdateEmails !== false;
export function passwordChangeDecision(
  { currentPassword, newPassword, confirmation, currentMatches, newMatchesCurrent },
  passwordValid,
) {
  if (typeof currentPassword !== 'string' || !passwordValid(newPassword) || newPassword !== confirmation)
    return 'invalid';
  if (!currentMatches) return 'current';
  if (newMatchesCurrent) return 'same';
  return 'allowed';
}
