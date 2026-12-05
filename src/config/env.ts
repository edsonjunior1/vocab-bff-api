import { z } from 'zod';

const RawEnvSchema = z.object({
  NODE_ENV: z.string().optional().default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173'),
  LLM_PROVIDER: z.enum(['openai', 'gemini']).default('openai'),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  DAILY_LLM_LIMIT: z.coerce.number().int().min(0).max(10000).default(40),
  CACHE_TTL_MS: z.coerce.number().int().min(1000).max(86_400_000).default(900_000),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).default(8000),
  LLM_MAX_TOKENS: z.coerce.number().int().min(100).max(2000).default(600),
  LLM_FAILURE_COOLDOWN_MS: z.coerce.number().int().min(0).max(1_800_000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1000).default(10),
  RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(3_600_000)
    .default(60_000),
  RATE_LIMIT_STRATEGY: z.enum(['reject', 'fallback']).default('reject'),
  REFRESH_COOLDOWN_MS: z.coerce
    .number()
    .int()
    .min(0)
    .max(300_000)
    .default(5000),
  // Number of reverse proxies in front of the app. "true" means 1, "false" means 0.
  TRUST_PROXY: z
    .string()
    .trim()
    .min(1)
    .default('true')
    .transform((value) => (value === 'true' ? '1' : value === 'false' ? '0' : value))
    .pipe(z.coerce.number<string>().int().min(0).max(10)),
});

export type LlmProviderName = 'openai' | 'gemini';
export type RateLimitStrategy = 'reject' | 'fallback';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  host: string;
  allowedOrigins: string[];
  llmProvider: LlmProviderName;
  llmApiKey: string | undefined;
  llmModel: string;
  dailyLlmLimit: number;
  cacheTtlMs: number;
  llmTimeoutMs: number;
  llmMaxTokens: number;
  llmFailureCooldownMs: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  rateLimitStrategy: RateLimitStrategy;
  refreshCooldownMs: number;
  trustProxyHops: number;
}

export function loadEnv(rawEnv: NodeJS.ProcessEnv = process.env): AppConfig {
  const sanitizedEnv: Record<string, string | undefined> = { ...rawEnv };
  for (const key of Object.keys(sanitizedEnv)) {
    if (sanitizedEnv[key] === '') {
      sanitizedEnv[key] = undefined;
    }
  }

  const parsed = RawEnvSchema.safeParse(sanitizedEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  const trimmedApiKey = data.LLM_API_KEY?.trim();
  const trimmedModel = data.LLM_MODEL?.trim();

  const allowedOrigins = data.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const defaultModel =
    data.LLM_PROVIDER === 'gemini' ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini';

  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    host: data.HOST,
    allowedOrigins,
    llmProvider: data.LLM_PROVIDER,
    llmApiKey: trimmedApiKey && trimmedApiKey.length > 0 ? trimmedApiKey : undefined,
    llmModel: trimmedModel && trimmedModel.length > 0 ? trimmedModel : defaultModel,
    dailyLlmLimit: data.DAILY_LLM_LIMIT,
    cacheTtlMs: data.CACHE_TTL_MS,
    llmTimeoutMs: data.LLM_TIMEOUT_MS,
    llmMaxTokens: data.LLM_MAX_TOKENS,
    llmFailureCooldownMs: data.LLM_FAILURE_COOLDOWN_MS,
    rateLimitMax: data.RATE_LIMIT_MAX,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitStrategy: data.RATE_LIMIT_STRATEGY,
    refreshCooldownMs: data.REFRESH_COOLDOWN_MS,
    trustProxyHops: data.TRUST_PROXY,
  };
}
