import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { createClient } from 'redis';
import { accountRateKey } from './security.js';
export async function createRateLimitInfrastructure(env = process.env) {
  let client = null;
  if (env.REDIS_URL) {
    client = createClient({ url: env.REDIS_URL });
    client.on('error', (error) =>
      console.error(
        JSON.stringify({
          level: 'error',
          category: 'redis',
          message: String(error?.message ?? 'Redis error').slice(0, 200),
        }),
      ),
    );
    await client.connect();
  } else if (env.NODE_ENV === 'production')
    throw new Error('REDIS_URL is required in production for distributed rate limiting.');
  let sequence = 0;
  const limiter = ({ windowMs, limit, keyGenerator, prefix = 'rl' }) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator,
      store: client
        ? new RedisStore({
            sendCommand: (...args) => client.sendCommand(args),
            prefix: `${prefix}:${sequence++}:`,
          })
        : undefined,
      handler: (req, res) =>
        res.status(429).json({
          error: 'Too many requests. Please wait and try again.',
          retryAfter: Math.max(
            1,
            Math.ceil(((req.rateLimit?.resetTime?.getTime() ?? Date.now() + windowMs) - Date.now()) / 1000),
          ),
        }),
    });
  return {
    client,
    limiter,
    close: async () => {
      if (client?.isOpen) await client.quit();
    },
    accountKey: (req) => `${ipKeyGenerator(req.ip)}:${accountRateKey(req.body?.email)}`,
  };
}
