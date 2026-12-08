import { createHash, randomUUID } from 'node:crypto';
export const normalizeOrigin = (value) => (typeof value === 'string' ? value.trim().replace(/\/$/, '') : '');
export function approvedOrigins(env = process.env) {
  return new Set(
    [
      ...(env.CORS_ALLOWED_ORIGINS ?? '').split(','),
      ...(env.NODE_ENV === 'production'
        ? []
        : [
            'http://localhost:8081',
            'http://localhost:19006',
            'http://127.0.0.1:8081',
            'http://127.0.0.1:19006',
          ]),
    ]
      .map(normalizeOrigin)
      .filter(Boolean),
  );
}
export function corsDecision(origin, env = process.env) {
  if (!origin) return true;
  return approvedOrigins(env).has(normalizeOrigin(origin));
}
export function validateProductionEnv(env = process.env) {
  if (env.NODE_ENV !== 'production') return { ok: true, errors: [] };
  const errors = [];
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('REPLACE'))
    errors.push('JWT_SECRET');
  if (
    !env.OTP_HMAC_SECRET ||
    env.OTP_HMAC_SECRET.length < 32 ||
    env.OTP_HMAC_SECRET.startsWith('REPLACE') ||
    env.OTP_HMAC_SECRET === env.JWT_SECRET
  )
    errors.push('OTP_HMAC_SECRET');
  if (!/^postgres(ql)?:\/\/.+sslmode=(require|verify-full)/i.test(env.DATABASE_URL ?? ''))
    errors.push('DATABASE_URL_TLS');
  if (!approvedOrigins(env).size) errors.push('CORS_ALLOWED_ORIGINS');
  if (!env.REDIS_URL?.startsWith('rediss://') && !env.ALLOW_INSECURE_REDIS) errors.push('REDIS_URL_TLS');
  if (!/^\d+$/.test(env.TRUST_PROXY_HOPS ?? '')) errors.push('TRUST_PROXY_HOPS');
  if (String(env.SMTP_SECURE).toLowerCase() !== 'true' && Number(env.SMTP_PORT) !== 587)
    errors.push('SMTP_SECURITY');
  if (env.PUBLIC_API_URL && !env.PUBLIC_API_URL.startsWith('https://')) errors.push('PUBLIC_API_URL_HTTPS');
  const paymob = env.PAYMOB_ENABLED === 'true';
  if (paymob) {
    for (const key of [
      'PAYMOB_SECRET_KEY',
      'PAYMOB_PUBLIC_KEY',
      'PAYMOB_CARD_INTEGRATION_ID',
      'PAYMOB_HMAC_SECRET',
      'PAYMOB_WEBHOOK_URL',
      'PAYMOB_REDIRECT_URL',
    ])
      if (!env[key]) errors.push(key);
    if (env.PAYMOB_WEBHOOK_URL && !env.PAYMOB_WEBHOOK_URL.startsWith('https://'))
      errors.push('PAYMOB_WEBHOOK_URL_HTTPS');
  }
  return { ok: errors.length === 0, errors };
}
const sensitive =
  /(password|otp|token|authorization|cookie|secret|credential|database_url|smtp_pass|paymob)/i;
export function sanitizeLogValue(value, key = '', depth = 0) {
  if (sensitive.test(key)) return '[redacted]';
  if (depth > 3) return '[truncated]';
  if (typeof value === 'string')
    return value
      .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
      .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[redacted database url]')
      .slice(0, 500);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !sensitive.test(k))
        .map(([k, v]) => [k, sanitizeLogValue(v, k, depth + 1)]),
    );
  return value;
}
export function requestId(req) {
  const supplied = req.headers?.['x-request-id'];
  return typeof supplied === 'string' && /^[A-Za-z0-9._-]{8,100}$/.test(supplied) ? supplied : randomUUID();
}
export const accountRateKey = (email) =>
  createHash('sha256')
    .update(
      String(email ?? '')
        .trim()
        .toLowerCase(),
    )
    .digest('hex');
export const jwtVerificationOptions = (env = process.env) => ({
  algorithms: ['HS256'],
  issuer: env.JWT_ISSUER || 'baytibite-api',
  audience: env.JWT_AUDIENCE || 'baytibite-app',
});
export function sessionAccepts(session, payload, now = new Date()) {
  return Boolean(
    session &&
    !session.revokedAt &&
    session.expiresAt > now &&
    payload?.sub === session.userId &&
    payload?.ver === session.user?.sessionVersion,
  );
}
export const provisioningDecision = (existing) => (existing ? 'reject-existing' : 'create');
export const helmetOptions = (env = process.env) => ({
  contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
  hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: false } : false,
  crossOriginResourcePolicy: false,
});
