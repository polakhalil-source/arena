import 'dotenv/config';
import { z } from 'zod';

// A variable without a value counts as not set: hosting panels keep the name after the value was cleared.
const given = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value.trim()));
const amount = z.coerce.number().int().positive();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: amount.default(8000),
  CLIENT_ORIGIN: z.string().default('http://localhost:6060'),
  MONGO_URI: z.string().default('mongodb://localhost:27017/arena'),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  RATE_LIMIT_WINDOW_MS: amount.default(60_000),
  // Per IP address. A whole classroom on one wifi shares a single address, so this is generous;
  // the password endpoints have their own, much lower, limit.
  RATE_LIMIT_MAX: amount.default(1500),
  AUTH_RATE_LIMIT_MAX: amount.default(40),
}).superRefine((_, ctx) => {
  // The default is a database on this same machine. A hosting service has none there, and says so in
  // a way nobody understands.
  if (given.NODE_ENV === 'production' && !given.MONGO_URI) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['MONGO_URI'], message: 'Required in production: the address of your MongoDB database' });
  }
});

const parsed = envSchema.safeParse(given);
if (!parsed.success) {
  console.error('❌ Invalid environment variables:\n', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
