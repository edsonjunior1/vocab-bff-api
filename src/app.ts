import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadEnv, type AppConfig } from './config/env.js';
import { registerAskRoute } from './routes/ask.route.js';
import { registerHealthRoute } from './routes/health.route.js';
import { DailyBudgetGuard } from './services/budget.service.js';
import { TtlCache } from './services/cache.service.js';
import {
  createWordProvider,
  type WordProvider,
} from './services/word-provider.js';
import { WordService } from './services/word.service.js';
import type { WordItem } from './schemas/word.schema.js';

export interface BuildAppOptions {
  config?: AppConfig;
  wordProvider?: WordProvider | null;
  now?: () => number;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<{ app: FastifyInstance; config: AppConfig; wordService: WordService }> {
  const config = options.config ?? loadEnv();
  const now = options.now ?? (() => Date.now());

  const app = Fastify({
    logger: config.nodeEnv !== 'test',
    // Trust only the addresses appended by our own proxies. Trusting the whole
    // X-Forwarded-For chain would let clients pick their own IP and skip rate limits.
    // A function is required: Fastify ignores a plain numeric hop count.
    trustProxy:
      config.trustProxyHops > 0
        ? (_address: string, hop: number) => hop < config.trustProxyHops
        : false,
  });

  const allowedOriginsSet = new Set(config.allowedOrigins);

  await app.register(cors, {
    origin: (origin, callback) => {
      // Allow requests without Origin header (curl, health checks, server-to-server)
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOriginsSet.has(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    methods: ['GET', 'OPTIONS'],
    exposedHeaders: [
      'X-Data-Source',
      'Retry-After',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
    ],
  });

  await app.register(rateLimit, {
    global: false,
  });

  app.setErrorHandler((error, _request, reply) => {
    const errWithStatus = error as {
      statusCode?: number;
      error?: string;
      message?: string;
      retryAfterSeconds?: number;
    };

    if (errWithStatus.statusCode === 429) {
      return reply.status(429).send({
        error:
          errWithStatus.error ??
          errWithStatus.message ??
          'Muitas requisições em pouco tempo. Aguarde antes de tentar novamente.',
        retryAfterSeconds: errWithStatus.retryAfterSeconds ?? 60,
      });
    }

    const statusCode =
      typeof errWithStatus.statusCode === 'number' &&
      errWithStatus.statusCode >= 400
        ? errWithStatus.statusCode
        : 500;

    return reply.status(statusCode).send({
      error:
        statusCode >= 500
          ? 'Erro interno no servidor.'
          : errWithStatus.message ?? 'Requisição inválida.',
    });
  });

  const provider =
    options.wordProvider !== undefined
      ? options.wordProvider
      : createWordProvider(config);

  const cache = new TtlCache<WordItem[]>({
    ttlMs: config.cacheTtlMs,
    now,
  });

  const budgetGuard = new DailyBudgetGuard({
    dailyLimit: config.dailyLlmLimit,
    now: () => new Date(now()),
  });

  const wordService = new WordService({
    provider,
    cache,
    budgetGuard,
    timeoutMs: config.llmTimeoutMs,
    refreshCooldownMs: config.refreshCooldownMs,
    failureCooldownMs: config.llmFailureCooldownMs,
    now,
  });

  registerHealthRoute(app, wordService, () => new Date(now()));
  registerAskRoute(app, { config, wordService, now });

  return { app, config, wordService };
}
