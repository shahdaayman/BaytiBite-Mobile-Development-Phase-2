import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createChallenge, evaluateOtp } from './otp.js';

export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const domainSecret = (secret, purpose) =>
  createHmac('sha256', secret).update(`baytibite:${purpose}:v1`).digest();

export function createResetChallenge(userId, secret, now = new Date()) {
  return createChallenge(userId, domainSecret(secret, 'password-reset-otp'), now);
}
export function evaluateResetOtp(challenge, otp, secret, now = new Date()) {
  return evaluateOtp(challenge, otp, domainSecret(secret, 'password-reset-otp'), now);
}
export function hashResetToken(token, secret) {
  return createHmac('sha256', domainSecret(secret, 'password-reset-token')).update(token).digest('hex');
}
export function createResetAuthorization(secret, now = new Date()) {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashResetToken(token, secret),
    expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS),
  };
}
export function resetTokenMatches(token, expectedHash, secret) {
  if (typeof token !== 'string' || !expectedHash) return false;
  const actual = Buffer.from(hashResetToken(token, secret), 'hex'),
    expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function resetAuthorizationValid(challenge, token, secret, now = new Date()) {
  return (
    !challenge.consumedAt &&
    !!challenge.otpVerifiedAt &&
    !!challenge.resetTokenExpiresAt &&
    challenge.resetTokenExpiresAt > now &&
    resetTokenMatches(token, challenge.resetTokenHash, secret)
  );
}
