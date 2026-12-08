import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export function generateOtp() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}
export function hashOtp(userId, otp, secret) {
  return createHmac('sha256', secret).update(`${userId}:${otp}`).digest('hex');
}
export function otpMatches(userId, otp, expectedHash, secret) {
  const actual = Buffer.from(hashOtp(userId, otp, secret), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function createChallenge(userId, secret, now = new Date()) {
  const otp = generateOtp();
  return {
    otp,
    data: {
      userId,
      otpHash: hashOtp(userId, otp, secret),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      resendAvailableAt: new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS),
    },
  };
}
export function evaluateOtp(challenge, otp, secret, now = new Date()) {
  if (challenge.consumedAt) return { ok: false, reason: 'consumed' };
  if (challenge.failedAttempts >= OTP_MAX_ATTEMPTS) return { ok: false, reason: 'attempts' };
  if (challenge.expiresAt <= now) return { ok: false, reason: 'expired' };
  if (!/^\d{6}$/.test(otp) || !otpMatches(challenge.userId, otp, challenge.otpHash, secret))
    return { ok: false, reason: 'incorrect' };
  return { ok: true, reason: 'verified' };
}
export function resendWaitSeconds(challenge, now = new Date()) {
  return Math.max(0, Math.ceil((challenge.resendAvailableAt.getTime() - now.getTime()) / 1000));
}
