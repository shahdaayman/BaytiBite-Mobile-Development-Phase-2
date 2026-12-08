export function loginDecision(user, passwordMatches) {
  if (!user || !passwordMatches) return 'invalid';
  if (!user.emailVerified) return 'unverified';
  return 'allowed';
}
