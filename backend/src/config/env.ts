import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('127.0.0.1'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  PASS_MASTER_KEY: z.string().min(32, 'PASS_MASTER_KEY must be at least 32 characters'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  STORAGE_DIR: z.string().min(1).optional(),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  DEFAULT_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  COLLEGE_HOURS_START: z.string().regex(/^\d{2}:\d{2}$/).default('09:00'),
  COLLEGE_HOURS_END: z.string().regex(/^\d{2}:\d{2}$/).default('17:00'),
  PASS_VALIDITY_GRACE_MINUTES: z.coerce.number().int().min(0).default(30),
  SEED_ADMIN_NAME: z.string().min(2).default('System Administrator'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@college.edu'),
  SEED_ADMIN_PASSWORD: z.string().min(10),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed');
}

export const env = {
  ...parsed.data,
  STORAGE_DIR: parsed.data.STORAGE_DIR ?? parsed.data.STORAGE_ROOT,
};
