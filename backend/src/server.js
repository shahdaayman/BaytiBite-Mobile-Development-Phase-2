import { registerFeatures } from './features.js';
import { validPassword } from './password.js';
import { loginResponse, publicUser, registrationResponse } from './authResponses.js';
import { loginDecision } from './authPolicy.js';
import { createChallenge, evaluateOtp, OTP_MAX_ATTEMPTS, resendWaitSeconds } from './otp.js';
import { createEmailService } from './email.js';
import {
  createResetAuthorization,
  createResetChallenge,
  evaluateResetOtp,
  hashResetToken,
  resetAuthorizationValid,
} from './passwordReset.js';
import { passwordChangeDecision, preferenceUpdate, profileUpdate } from './account.js';
import {
  kitchenStatisticsFromCounts,
  loadCatalogAggregates,
  rankPopularMealIds,
  selectFeaturedMealId,
} from './catalog.js';
import { registerReviews } from './reviews.js';
import { isAdministrator, isCustomer, registerDelivery } from './delivery.js';
import { registerAdminManagement } from './admin.js';
import { registerPayments } from './payments.js';
import { registerSupport } from './support.js';
import {
  corsDecision,
  helmetOptions,
  jwtVerificationOptions,
  requestId,
  sanitizeLogValue,
  sessionAccepts,
  validateProductionEnv,
} from './security.js';
import { createRateLimitInfrastructure } from './rateLimits.js';
import { integrityErrorResponse } from './dbErrors.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const productionValidation = validateProductionEnv();
if (!productionValidation.ok)
  throw new Error(`Invalid production configuration: ${productionValidation.errors.join(', ')}`);
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || secret.startsWith('REPLACE')) throw new Error('Set a strong JWT_SECRET');
const otpSecret = process.env.OTP_HMAC_SECRET;
if (!otpSecret || otpSecret.length < 32 || otpSecret.startsWith('REPLACE'))
  throw new Error('Set a strong OTP_HMAC_SECRET');
const emailService = createEmailService();
const app = express();
const rateInfrastructure = await createRateLimitInfrastructure();
if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
app.disable('x-powered-by');
app.use((req, res, next) => {
  req.requestId = requestId(req);
  res.setHeader('X-Request-Id', req.requestId);
  next();
});
app.use(helmet(helmetOptions()));
app.use(
  cors({
    origin(origin, callback) {
      callback(
        corsDecision(origin) ? null : Object.assign(new Error('Origin is not allowed.'), { status: 403 }),
        corsDecision(origin),
      );
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    credentials: false,
    maxAge: 600,
  }),
);
app.use(express.json({ limit: '64kb' }));
const fail = (status, message, code) => Object.assign(new Error(message), { status, code });
const auth = async (req, res, next) => {
  try {
    const payload = jwt.verify(
      (req.headers.authorization || '').replace(/^Bearer /, ''),
      secret,
      jwtVerificationOptions(),
    );
    if (typeof payload.sid !== 'string') throw fail(401, 'Please log in again.');
    const session = await db.authSession.findUnique({
      where: { id: payload.sid },
      include: { user: { select: { sessionVersion: true } } },
    });
    if (!sessionAccepts(session, payload)) throw fail(401, 'Please log in again.');
    req.userId = payload.sub;
    req.sessionId = payload.sid;
    next();
  } catch (error) {
    next(error?.status ? error : fail(401, 'Please log in again.'));
  }
};
const admin = async (req, res, next) => {
  try {
    const user = await db.user.findUnique({ where: { id: req.userId }, select: { role: true } });
    if (!isAdministrator(user?.role)) throw fail(403, 'Administrator access is required.');
    next();
  } catch (error) {
    next(error);
  }
};
const customer = async (req, res, next) => {
  try {
    const user = await db.user.findUnique({ where: { id: req.userId }, select: { role: true } });
    if (!isCustomer(user?.role)) throw fail(403, 'Customer access is required.');
    next();
  } catch (error) {
    next(error);
  }
};
let ready = true;
app.get('/health', async (req, res) => {
  if (!ready) return res.status(503).json({ ok: false });
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});
const authLimit = rateInfrastructure.limiter({ windowMs: 60000, limit: 30, prefix: 'auth' }),
  loginIpLimit = rateInfrastructure.limiter({ windowMs: 15 * 60000, limit: 10, prefix: 'login-ip' }),
  loginAccountLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 8,
    prefix: 'login-account',
    keyGenerator: rateInfrastructure.accountKey,
  }),
  verifyLimit = rateInfrastructure.limiter({ windowMs: 15 * 60000, limit: 10, prefix: 'otp-verify' }),
  resendLimit = rateInfrastructure.limiter({ windowMs: 15 * 60000, limit: 5, prefix: 'otp-resend' }),
  forgotLimit = rateInfrastructure.limiter({ windowMs: 15 * 60000, limit: 5, prefix: 'forgot' }),
  passwordChangeLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 5,
    prefix: 'password-change',
    keyGenerator: (req) => req.userId,
  }),
  supportLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 30,
    prefix: 'support',
    keyGenerator: (req) => req.userId,
  }),
  reviewLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 12,
    prefix: 'reviews',
    keyGenerator: (req) => req.userId,
  }),
  geocodeLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 20,
    prefix: 'geocode',
    keyGenerator: (req) => req.userId,
  }),
  checkoutLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 10,
    prefix: 'checkout',
    keyGenerator: (req) => req.userId,
  }),
  paymentInitiationLimit = rateInfrastructure.limiter({
    windowMs: 15 * 60000,
    limit: 6,
    prefix: 'payment-init',
    keyGenerator: (req) => req.userId,
  });
app.use('/auth', authLimit);
const normalizedEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
async function stageAndSendChallenge(user) {
  const { otp, data } = createChallenge(user.id, otpSecret);
  const pending = await db.emailVerificationChallenge.create({ data: { ...data, consumedAt: new Date() } });
  try {
    await emailService.sendVerificationOtp(user.email, otp);
    return pending;
  } catch {
    await db.emailVerificationChallenge.deleteMany({ where: { id: pending.id } });
    throw fail(503, 'Verification email could not be sent. Please try again.');
  }
}
const forgotResponse = () => ({
  ok: true,
  message: 'If an eligible account exists, a reset code has been sent.',
});
async function stageAndSendReset(user) {
  const { otp, data } = createResetChallenge(user.id, otpSecret);
  const pending = await db.passwordResetChallenge.create({ data: { ...data, consumedAt: new Date() } });
  try {
    await emailService.sendPasswordResetOtp(user.email, otp);
    return pending;
  } catch {
    await db.passwordResetChallenge.deleteMany({ where: { id: pending.id } });
    return null;
  }
}
app.post('/auth/signup', async (req, res) => {
  const { name, email, phone, password } = req.body ?? {};
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof email !== 'string' ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof phone !== 'string' ||
    !/^\+?[\d\s-]{8,18}$/.test(phone)
  )
    throw fail(400, 'Check your registration details.');
  if (!validPassword(password)) throw fail(400, 'Password does not meet the required security rules.');
  const u = await db.user.create({
    data: {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone,
      passwordHash: await bcrypt.hash(password, 12),
    },
  });
  let challenge;
  try {
    challenge = await stageAndSendChallenge(u);
    await db.emailVerificationChallenge.update({ where: { id: challenge.id }, data: { consumedAt: null } });
  } catch (error) {
    await db.user.deleteMany({ where: { id: u.id } });
    throw error;
  }
  res.status(201).json(registrationResponse());
});
app.post('/auth/verify-otp', verifyLimit, async (req, res) => {
  const email = normalizedEmail(req.body?.email),
    otp = req.body?.otp;
  if (!email || typeof otp !== 'string' || !/^\d{6}$/.test(otp))
    throw fail(400, 'Enter the six-digit verification code.');
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw fail(400, 'The verification code is invalid or expired.');
  const challenge = await db.emailVerificationChallenge.findFirst({
    where: { userId: user.id, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!challenge) throw fail(400, 'The verification code is invalid or expired.');
  const result = evaluateOtp(challenge, otp, otpSecret);
  if (!result.ok) {
    const attempts = challenge.failedAttempts + 1;
    await db.emailVerificationChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: {
        failedAttempts: { increment: 1 },
        ...(attempts >= OTP_MAX_ATTEMPTS || result.reason === 'expired' ? { consumedAt: new Date() } : {}),
      },
    });
    throw fail(
      400,
      result.reason === 'attempts'
        ? 'Too many attempts. Request a new code.'
        : 'The verification code is invalid or expired.',
    );
  }
  await db.$transaction(
    async (tx) => {
      const consumed = await tx.emailVerificationChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          failedAttempts: { lt: OTP_MAX_ATTEMPTS },
          expiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) throw fail(409, 'Verification could not be completed. Request a new code.');
      await tx.user.update({ where: { id: user.id }, data: { emailVerified: true } });
    },
    { isolationLevel: 'Serializable' },
  );
  res.json({ verified: true });
});
app.post('/auth/resend-otp', resendLimit, async (req, res) => {
  const email = normalizedEmail(req.body?.email);
  if (!email) throw fail(400, 'Enter a valid email address.');
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.emailVerified) return res.json({ ok: true });
  const previous = await db.emailVerificationChallenge.findFirst({
    where: { userId: user.id, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (previous && resendWaitSeconds(previous) > 0) return res.json({ ok: true });
  const pending = await stageAndSendChallenge(user);
  await db.$transaction([
    db.emailVerificationChallenge.updateMany({
      where: { userId: user.id, consumedAt: null, id: { not: pending.id } },
      data: { consumedAt: new Date() },
    }),
    db.emailVerificationChallenge.update({ where: { id: pending.id }, data: { consumedAt: null } }),
  ]);
  res.json({ ok: true });
});
const dummyPasswordHash = '$2b$12$opCuMJLG7I6gQ/.KEKd0Deocw/fGdKZiJLSs8dNvuqdD2sVBu5t2m';
app.post('/auth/login', loginIpLimit, loginAccountLimit, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') throw fail(400, 'Enter email and password.');
  const u = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  const passwordMatches = await bcrypt.compare(password, u?.passwordHash ?? dummyPasswordHash);
  const decision = loginDecision(u, passwordMatches);
  if (decision === 'invalid') throw fail(401, 'Invalid email or password.');
  if (decision === 'unverified') throw fail(403, 'Verify your email before logging in.', 'EMAIL_UNVERIFIED');
  const session = await db.authSession.create({
    data: { userId: u.id, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
  });
  res.json(loginResponse(u, secret, session.id));
});
app.post('/auth/forgot-password', forgotLimit, async (req, res) => {
  const email = normalizedEmail(req.body?.email);
  const user = /^\S+@[^\s@]+\.[^\s@]+$/.test(email) ? await db.user.findUnique({ where: { email } }) : null;
  res.json(forgotResponse());
  if (!user) return;
  setImmediate(async () => {
    try {
      const recent = await db.passwordResetChallenge.count({
        where: { userId: user.id, sentAt: { gt: new Date(Date.now() - 15 * 60 * 1000) } },
      });
      if (recent >= 5) return;
      const pending = await stageAndSendReset(user);
      if (pending)
        await db.$transaction([
          db.passwordResetChallenge.updateMany({
            where: { userId: user.id, consumedAt: null, id: { not: pending.id } },
            data: { consumedAt: new Date() },
          }),
          db.passwordResetChallenge.update({ where: { id: pending.id }, data: { consumedAt: null } }),
        ]);
    } catch (error) {
      console.error(
        JSON.stringify({
          level: 'error',
          category: 'password-reset-email',
          requestId: req.requestId,
          error: sanitizeLogValue(error),
        }),
      );
    }
  });
});
app.post('/auth/verify-reset-otp', verifyLimit, async (req, res) => {
  const email = normalizedEmail(req.body?.email),
    otp = req.body?.otp;
  if (!email || typeof otp !== 'string' || !/^\d{6}$/.test(otp))
    throw fail(400, 'The reset code is invalid or expired.');
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw fail(400, 'The reset code is invalid or expired.');
  const challenge = await db.passwordResetChallenge.findFirst({
    where: { userId: user.id, consumedAt: null, otpVerifiedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!challenge) throw fail(400, 'The reset code is invalid or expired.');
  const result = evaluateResetOtp(challenge, otp, otpSecret);
  if (!result.ok) {
    const attempts = challenge.failedAttempts + 1;
    await db.passwordResetChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: {
        failedAttempts: { increment: 1 },
        ...(attempts >= OTP_MAX_ATTEMPTS || result.reason === 'expired' ? { consumedAt: new Date() } : {}),
      },
    });
    throw fail(
      400,
      result.reason === 'attempts'
        ? 'Too many attempts. Request a new code.'
        : 'The reset code is invalid or expired.',
    );
  }
  const authorization = createResetAuthorization(otpSecret);
  const updated = await db.passwordResetChallenge.updateMany({
    where: {
      id: challenge.id,
      consumedAt: null,
      otpVerifiedAt: null,
      failedAttempts: { lt: OTP_MAX_ATTEMPTS },
      expiresAt: { gt: new Date() },
    },
    data: {
      otpVerifiedAt: new Date(),
      resetTokenHash: authorization.tokenHash,
      resetTokenExpiresAt: authorization.expiresAt,
    },
  });
  if (updated.count !== 1) throw fail(409, 'Reset verification could not be completed.');
  res.json({ resetToken: authorization.token, expiresInSeconds: 600 });
});
app.post('/auth/resend-reset-otp', resendLimit, async (req, res) => {
  const email = normalizedEmail(req.body?.email);
  const user = email ? await db.user.findUnique({ where: { email } }) : null;
  if (!user) return res.json(forgotResponse());
  const previous = await db.passwordResetChallenge.findFirst({
    where: { userId: user.id, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (previous && resendWaitSeconds(previous) > 0) return res.json(forgotResponse());
  const recent = await db.passwordResetChallenge.count({
    where: { userId: user.id, sentAt: { gt: new Date(Date.now() - 15 * 60 * 1000) } },
  });
  if (recent >= 5) return res.json(forgotResponse());
  const pending = await stageAndSendReset(user);
  if (pending)
    await db.$transaction([
      db.passwordResetChallenge.updateMany({
        where: { userId: user.id, consumedAt: null, id: { not: pending.id } },
        data: { consumedAt: new Date() },
      }),
      db.passwordResetChallenge.update({ where: { id: pending.id }, data: { consumedAt: null } }),
    ]);
  res.json(forgotResponse());
});
app.post('/auth/reset-password', async (req, res) => {
  const { resetToken, password, passwordConfirmation } = req.body ?? {};
  if (typeof resetToken !== 'string' || !validPassword(password) || password !== passwordConfirmation)
    throw fail(400, 'Enter matching passwords that meet the security requirements.');
  const tokenHash = hashResetToken(resetToken, otpSecret);
  const challenge = await db.passwordResetChallenge.findUnique({
    where: { resetTokenHash: tokenHash },
    include: { user: true },
  });
  if (!challenge || !resetAuthorizationValid(challenge, resetToken, otpSecret))
    throw fail(400, 'The password reset authorization is invalid or expired.');
  const passwordHash = await bcrypt.hash(password, 12);
  await db.$transaction(
    async (tx) => {
      const consumed = await tx.passwordResetChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          resetTokenHash: tokenHash,
          resetTokenExpiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date(), resetTokenHash: null },
      });
      if (consumed.count !== 1) throw fail(409, 'This password reset authorization has already been used.');
      await tx.user.update({
        where: { id: challenge.userId },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
    },
    { isolationLevel: 'Serializable' },
  );
  emailService
    .sendPasswordChanged(challenge.user.email)
    .catch(() => console.error('Password-change notification email failed.'));
  res.json({ ok: true });
});
app.get('/catalog', async (req, res) => {
  const [meals, kitchens, categories, aggregates] = await Promise.all([
    db.meal.findMany({ where: { archived: false } }),
    db.kitchen.findMany(),
    db.category.findMany({ orderBy: { name: 'asc' } }),
    loadCatalogAggregates(db),
  ]);
  const stats = kitchenStatisticsFromCounts(kitchens, meals, aggregates.completedOrdersByKitchen),
    ratings = aggregates.ratings;
  res.json({
    meals: meals.map((m) => {
      const r = ratings.meals.get(m.id);
      return {
        ...m.details,
        id: m.id,
        name: m.name,
        price: m.price,
        cookId: m.kitchenId,
        category: m.categoryName,
        available: m.available,
        rating: r?.rating ?? null,
        reviews: r?.reviewCount ?? 0,
      };
    }),
    kitchens: kitchens.map((k) => {
      const r = ratings.kitchens.get(k.id);
      return {
        ...k.details,
        id: k.id,
        name: k.name,
        ...stats.get(k.id),
        rating: r?.rating ?? null,
        reviews: r?.reviewCount ?? 0,
      };
    }),
    categories: categories.map((category) => category.name),
    featuredMealId: selectFeaturedMealId(meals),
    popularMealIds: rankPopularMealIds(meals, aggregates.deliveredQuantities),
  });
});
app.use('/me/change-password', auth, passwordChangeLimit);
app.get('/me', auth, async (req, res) => {
  const u = await db.user.findUnique({ where: { id: req.userId } });
  if (!u) throw fail(401, 'Account not found.');
  res.json({ ...publicUser(u), emailVerified: u.emailVerified });
});
app.patch('/me', auth, async (req, res) => {
  const data = profileUpdate(req.body);
  if (!data) throw fail(400, 'Enter a valid full name and phone number.');
  const u = await db.user.update({ where: { id: req.userId }, data });
  res.json({ ...publicUser(u), emailVerified: u.emailVerified });
});
app.post('/me/change-password', auth, async (req, res) => {
  const { currentPassword, newPassword, newPasswordConfirmation } = req.body ?? {};
  const inputValid =
    typeof currentPassword === 'string' &&
    validPassword(newPassword) &&
    newPassword === newPasswordConfirmation;
  if (!inputValid) throw fail(400, 'Enter your current password and matching secure new passwords.');
  const user = await db.user.findUnique({ where: { id: req.userId } });
  if (!user) throw fail(401, 'Account not found.');
  const decision = passwordChangeDecision(
    {
      currentPassword,
      newPassword,
      confirmation: newPasswordConfirmation,
      currentMatches: await bcrypt.compare(currentPassword, user.passwordHash),
      newMatchesCurrent: await bcrypt.compare(newPassword, user.passwordHash),
    },
    validPassword,
  );
  if (decision === 'current') throw fail(400, 'The current password is incorrect.');
  if (decision === 'same') throw fail(400, 'Choose a password different from your current password.');
  if (decision !== 'allowed')
    throw fail(400, 'Enter your current password and matching secure new passwords.');
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } },
  });
  emailService
    .sendPasswordChanged(user.email)
    .catch(() => console.error('Password-change notification email failed.'));
  res.json({ ok: true });
});
app.get('/me/preferences', auth, async (req, res) => {
  const preference = await db.userPreference.findUnique({ where: { userId: req.userId } });
  res.json(preference ?? { orderUpdateEmails: true, promotionalEmails: false });
});
app.put('/me/preferences', auth, async (req, res) => {
  const data = preferenceUpdate(req.body);
  if (!data) throw fail(400, 'Enter valid notification preferences.');
  res.json(
    await db.userPreference.upsert({
      where: { userId: req.userId },
      create: { userId: req.userId, ...data },
      update: data,
    }),
  );
});
app.post('/auth/logout', auth, async (req, res) => {
  await db.authSession.updateMany({
    where: { id: req.sessionId, userId: req.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  res.json({ ok: true });
});
app.post('/auth/logout-all', auth, async (req, res) => {
  await db.$transaction([
    db.authSession.updateMany({
      where: { userId: req.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    db.user.update({ where: { id: req.userId }, data: { sessionVersion: { increment: 1 } } }),
  ]);
  res.json({ ok: true });
});
app.use(
  ['/state', '/addresses', '/checkout', '/orders', '/reviews', '/meals/:mealId/reviews', '/geocode'],
  auth,
  customer,
);
app.use('/support/tickets', auth, customer, supportLimit);
app.use('/reviews', reviewLimit);
app.use('/geocode', geocodeLimit);
app.use(['/checkout', '/orders'], checkoutLimit);
app.use('/payments/orders', auth, customer, paymentInitiationLimit);
registerFeatures(app, db, auth, fail);
registerReviews(app, db, auth, fail);
registerDelivery(app, db, auth, admin, fail, emailService);
registerAdminManagement(app, db, auth, admin, fail);
registerPayments(app, db, auth, admin, customer, fail);
registerSupport(app, db, auth, admin, customer, fail, emailService);
app.use((err, req, res, next) => {
  const integrity = integrityErrorResponse(err);
  if (integrity) return res.status(409).json({ ...integrity, requestId: req.requestId });
  if (err.code === 'P2002')
    return res.status(409).json({
      error:
        req.path === '/auth/signup'
          ? 'Email already registered.'
          : 'A record with these details already exists.',
      requestId: req.requestId,
    });
  const status = err.status || 500;
  if (status >= 500)
    console.error(
      JSON.stringify({
        level: 'error',
        category: err.code || err.name || 'server',
        requestId: req.requestId,
        error: sanitizeLogValue({ name: err.name, message: err.message, code: err.code }),
      }),
    );
  res.status(status).json({
    error: status >= 500 ? 'Server request failed.' : err.message,
    ...(err.code ? { code: err.code } : {}),
    requestId: req.requestId,
  });
});
const server = app.listen(Number(process.env.PORT || 4000), '0.0.0.0', () =>
  console.log('BaytiBite API ready'),
);
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  ready = false;
  console.log(JSON.stringify({ level: 'info', category: 'shutdown', signal }));
  const deadline = setTimeout(() => process.exit(1), 10000);
  deadline.unref();
  server.close(async () => {
    try {
      await rateInfrastructure.close();
      await db.$disconnect();
      clearTimeout(deadline);
      process.exit(0);
    } catch {
      process.exit(1);
    }
  });
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
