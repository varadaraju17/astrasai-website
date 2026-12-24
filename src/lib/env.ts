import { z } from 'zod';

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().optional().default('openai/gpt-oss-120b'),
  GEMINI_API_KEY: z.string().optional().default(''),
  OPENROUTER_API_KEY: z.string().optional().default(''),
  EMAIL_USER: z.string().optional().default(''),
  EMAIL_PASS: z.string().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
  FASTAPI_URL: z.string().optional().default(''),
  FASTAPI_SHARED_SECRET: z.string().optional().default(''),
  SENTRY_DSN: z.string().optional().default(''),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),
  ADMIN_EMAILS: z.string().optional().default(''),
  DEMO_GLOBAL_DAILY_LIMIT: z.coerce.number().int().positive().max(100_000).default(200),
  ASK_GLOBAL_DAILY_LIMIT: z.coerce.number().int().positive().max(500_000).default(1500),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached && process.env.NODE_ENV !== 'test') return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (parsed.success) {
    cached = parsed.data;
    return cached;
  }
  return serverEnvSchema.parse({});
}

export function isConfiguredValue(value: string, placeholderPrefix = 'your_'): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed && !trimmed.toLowerCase().startsWith(placeholderPrefix));
}
