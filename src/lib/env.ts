import { z } from 'zod';

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  VERCEL_ENV: z.string().optional().default(''),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().optional().default('openai/gpt-oss-120b'),
  GEMINI_API_KEY: z.string().optional().default(''),
  OPENROUTER_API_KEY: z.string().optional().default(''),
  EMAIL_USER: z.string().optional().default(''),
  EMAIL_PASS: z.string().optional().default(''),
  EMAIL_TO: z.string().optional().default(''),
  MFA_ENCRYPTION_KEY: z.string().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
  REDIS_KEY_PREFIX: z.string().optional().default(''),
  ALLOWED_EXTRA_ORIGINS: z.string().optional().default(''),
  FASTAPI_URL: z.string().optional().default(''),
  FASTAPI_SHARED_SECRET: z.string().optional().default(''),
  SENTRY_DSN: z.string().optional().default(''),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),
  ADMIN_EMAILS: z.string().optional().default(''),
  DEMO_GLOBAL_DAILY_LIMIT: z.coerce.number().int().positive().max(100_000).default(200),
  ASK_GLOBAL_DAILY_LIMIT: z.coerce.number().int().positive().max(500_000).default(1500),
  GEMINI_PROVIDER_DAILY_LIMIT: z.coerce.number().int().positive().max(1_000_000).default(500),
  GROQ_PROVIDER_DAILY_LIMIT: z.coerce.number().int().positive().max(1_000_000).default(300),
  OPENROUTER_PROVIDER_DAILY_LIMIT: z.coerce.number().int().positive().max(1_000_000).default(50),
  CLOUDFLARE_PROVIDER_DAILY_LIMIT: z.coerce.number().int().positive().max(1_000_000).default(100),
  ALLOW_PAID_INFERENCE: z.enum(['true', 'false']).optional().default('false'),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;
const warnedInvalidKeys = new Set<string>();

function parseServerEnvFieldByField(rawEnv: NodeJS.ProcessEnv): ServerEnv {
  const shape = serverEnvSchema.shape;
  const fallback: Record<string, unknown> = {};
  const invalidKeys: string[] = [];

  for (const [key, fieldSchema] of Object.entries(shape)) {
    const parsedField = fieldSchema.safeParse(rawEnv[key]);
    if (parsedField.success) {
      fallback[key] = parsedField.data;
    } else {
      invalidKeys.push(key);
      const defaultField = fieldSchema.safeParse(undefined);
      fallback[key] = defaultField.success ? defaultField.data : '';
    }
  }

  const freshInvalid = invalidKeys.filter((k) => !warnedInvalidKeys.has(k));
  if (freshInvalid.length > 0) {
    for (const k of freshInvalid) warnedInvalidKeys.add(k);
    console.warn(`[env] Invalid environment configuration keys: ${freshInvalid.join(', ')}`);
  }

  return fallback as ServerEnv;
}

export function getServerEnv(): ServerEnv {
  if (cached && process.env.NODE_ENV !== 'test') return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (parsed.success) {
    cached = parsed.data;
    return cached;
  }
  const recovered = parseServerEnvFieldByField(process.env);
  if (process.env.NODE_ENV !== 'test') {
    cached = recovered;
  }
  return recovered;
}

export function isConfiguredValue(value: string, placeholderPrefix = 'your_'): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed && !trimmed.toLowerCase().startsWith(placeholderPrefix));
}
