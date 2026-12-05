import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/env.js';
import { AskQuerySchema } from '../schemas/word.schema.js';
import type { WordService } from '../services/word.service.js';

interface IpWindowCounter {
  count: number;
  resetAt: number;
}

const MAX_IP_WINDOW_ENTRIES = 5000;

export function registerAskRoute(
  app: FastifyInstance,
  options: {
    config: AppConfig;
    wordService: WordService;
    now?: () => number;
  },
): void {
  const { config, wordService } = options;
  const now = options.now ?? (() => Date.now());
  const fallbackIpCounters = new Map<string, IpWindowCounter>();

  const isIpRateLimitedForFallback = (ip: string): boolean => {
    const current = now();
    const existing = fallbackIpCounters.get(ip);

    if (!existing || current >= existing.resetAt) {
      if (!existing && fallbackIpCounters.size >= MAX_IP_WINDOW_ENTRIES) {
        const oldestKey = fallbackIpCounters.keys().next().value;
        if (oldestKey !== undefined) {
          fallbackIpCounters.delete(oldestKey);
        }
      }
      fallbackIpCounters.set(ip, {
        count: 1,
        resetAt: current + config.rateLimitWindowMs,
      });
      return false;
    }

    existing.count += 1;
    return existing.count > config.rateLimitMax;
  };

  const routeConfig =
    config.rateLimitStrategy === 'reject'
      ? {
          rateLimit: {
            max: config.rateLimitMax,
            timeWindow: config.rateLimitWindowMs,
            errorResponseBuilder: (
              _request: unknown,
              context: { ttl: number },
            ) => {
              const retryAfterSeconds = Math.max(
                1,
                Math.ceil(context.ttl / 1000),
              );
              return {
                statusCode: 429,
                error:
                  'Muitas requisições em pouco tempo. Aguarde antes de tentar novamente.',
                retryAfterSeconds,
              };
            },
          },
        }
      : undefined;

  app.get(
    '/ask',
    routeConfig ? { config: routeConfig } : {},
    async (request, reply) => {
      const parsedQuery = AskQuerySchema.safeParse(request.query);

      if (!parsedQuery.success) {
        return reply.status(400).send({
          error: 'Parâmetros de consulta inválidos.',
          details: parsedQuery.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        });
      }

      if (
        config.rateLimitStrategy === 'fallback' &&
        isIpRateLimitedForFallback(request.ip)
      ) {
        const fallback = wordService.getFallbackWords(
          parsedQuery.data,
          'fallback-rate-limit',
        );
        return reply
          .status(200)
          .header('X-Data-Source', fallback.source)
          .header('Cache-Control', 'no-store')
          .send(fallback.words);
      }

      const result = await wordService.getWords(parsedQuery.data, request.ip);

      return reply
        .status(200)
        .header('X-Data-Source', result.source)
        .header('Cache-Control', 'no-store')
        .send(result.words);
    },
  );
}
