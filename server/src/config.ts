import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  DB_QUERY_TIMEOUT_MS: z.coerce.number().int().positive().default(25000),
  JWT_SECRET: z.string().min(32),
  ADMIN_KEY: z.string().min(16),
  ORIGIN_VERIFY_SECRET: z.string().min(16),
  ORIGIN_VERIFY_REQUIRED: z.enum(['true', 'false']).default('true'),
  APP_ORIGIN: z.string().url().optional(),
  FLAGSMITH_API_URL: z.string().url().default('http://127.0.0.1:8000/api/v1/'),
  FLAGSMITH_ENVIRONMENT_KEY: z.string().optional().default(''),
  ROLLOUT_SALT: z.string().min(8),
  ACTIVE_WINDOW_DAYS: z.coerce.number().positive().default(15),
  METRICS_ENABLED_SEGMENTS: z.string().default('treatment,control'),
  EXPERIMENT_TARGET_MULTIPLE: z.coerce.number().positive().default(10),
  LAMBDA_OPS_FUNCTION: z.string().optional().default(''),
}).refine((value) => value.NODE_ENV !== 'production' || value.ORIGIN_VERIFY_REQUIRED === 'true', {
  message: 'Origin verification cannot be disabled in production',
  path: ['ORIGIN_VERIFY_REQUIRED'],
})

export const config = schema.parse(process.env)
export const metricsEnabledSegments = config.METRICS_ENABLED_SEGMENTS
  .split(',')
  .map((segment) => segment.trim())
  .filter((segment): segment is 'treatment' | 'control' =>
    segment === 'treatment' || segment === 'control')
