import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { loadEnv, type AppConfig } from '../config/env.js';
import type { WordProvider } from '../services/word-provider.js';

function createTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    port: 3333,
    host: '127.0.0.1',
    allowedOrigins: ['http://localhost:5173'],
    llmProvider: 'openai',
    llmApiKey: undefined,
    llmModel: 'gpt-4o-mini',
    dailyLlmLimit: 40,
    cacheTtlMs: 900_000,
    llmTimeoutMs: 5000,
    llmMaxTokens: 600,
    llmFailureCooldownMs: 60_000,
    rateLimitMax: 10,
    rateLimitWindowMs: 60_000,
    rateLimitStrategy: 'reject',
    refreshCooldownMs: 5000,
    trustProxyHops: 1,
    ...overrides,
  };
}

describe('HTTP Routes', () => {
  it('GET /health returns status ok and remaining LLM budget', async () => {
    const { app } = await buildApp({
      config: createTestConfig({ dailyLlmLimit: 25 }),
      wordProvider: null,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('ok');
    expect(body.llmBudgetRemaining).toBe(25);
    expect(typeof body.timestamp).toBe('string');

    await app.close();
  });

  it('GET /ask returns strict JSON array and X-Data-Source header', async () => {
    const provider: WordProvider = {
      name: 'mock',
      generateWords: vi.fn(async ({ count }) =>
        Array.from({ length: count }, (_, idx) => ({
          word: `Term${idx + 1}`,
          description: `Significado ${idx + 1}.`,
          useCase: `Sentence ${idx + 1}.`,
        })),
      ),
    };

    const { app } = await buildApp({
      config: createTestConfig(),
      wordProvider: provider,
    });

    const first = await app.inject({
      method: 'GET',
      url: '/ask?topic=technology&level=B2&count=4',
      headers: {
        origin: 'http://localhost:5173',
      },
    });

    expect(first.statusCode).toBe(200);
    expect(first.headers['x-data-source']).toBe('llm');
    expect(first.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(
      String(first.headers['access-control-expose-headers'] ?? '').toLowerCase(),
    ).toContain('x-data-source');

    const payload = first.json();
    expect(Array.isArray(payload)).toBe(true);
    expect(payload).toHaveLength(4);
    for (const item of payload) {
      expect(Object.keys(item).sort()).toEqual([
        'description',
        'useCase',
        'word',
      ]);
    }

    const second = await app.inject({
      method: 'GET',
      url: '/ask?topic=technology&level=B2&count=4',
    });
    expect(second.statusCode).toBe(200);
    expect(second.headers['x-data-source']).toBe('cache');

    await app.close();
  });

  it('GET /ask rejects invalid query parameters with 400', async () => {
    const { app } = await buildApp({
      config: createTestConfig(),
      wordProvider: null,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/ask?topic=prompt_injection&count=99',
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(typeof body.error).toBe('string');

    await app.close();
  });

  it('GET /ask returns 429 with retryAfterSeconds when rateLimitMax is exceeded and keeps /health open', async () => {
    const { app } = await buildApp({
      config: createTestConfig({ rateLimitMax: 2, rateLimitWindowMs: 30_000 }),
      wordProvider: null,
    });

    const r1 = await app.inject({ method: 'GET', url: '/ask' });
    const r2 = await app.inject({ method: 'GET', url: '/ask' });
    const r3 = await app.inject({ method: 'GET', url: '/ask' });

    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(r3.statusCode).toBe(429);

    const body = r3.json();
    expect(typeof body.error).toBe('string');
    expect(typeof body.retryAfterSeconds).toBe('number');
    expect(body.retryAfterSeconds).toBeGreaterThan(0);

    // Health endpoint remains unaffected
    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);

    await app.close();
  });

  it('serves fallback-rate-limit with 200 OK when RATE_LIMIT_STRATEGY=fallback', async () => {
    const { app } = await buildApp({
      config: createTestConfig({
        rateLimitMax: 2,
        rateLimitWindowMs: 30_000,
        rateLimitStrategy: 'fallback',
      }),
      wordProvider: null,
    });

    await app.inject({ method: 'GET', url: '/ask' });
    await app.inject({ method: 'GET', url: '/ask' });
    const third = await app.inject({ method: 'GET', url: '/ask' });

    expect(third.statusCode).toBe(200);
    expect(third.headers['x-data-source']).toBe('fallback-rate-limit');
    expect(Array.isArray(third.json())).toBe(true);

    await app.close();
  });

  it.each(['reject', 'fallback'] as const)(
    'ignores client-forged X-Forwarded-For entries (strategy=%s)',
    async (rateLimitStrategy) => {
      const { app } = await buildApp({
        config: createTestConfig({ rateLimitMax: 2, rateLimitStrategy }),
        wordProvider: null,
      });

      // The proxy appends the real client IP after whatever the client sent
      const call = (forged: string, real = '203.0.113.7') =>
        app.inject({
          method: 'GET',
          url: '/ask',
          headers: { 'x-forwarded-for': `${forged}, ${real}` },
        });

      await call('198.51.100.1');
      await call('198.51.100.2');
      const third = await call('198.51.100.3');
      const otherClient = await call('198.51.100.3', '203.0.113.8');

      if (rateLimitStrategy === 'reject') {
        expect(third.statusCode).toBe(429);
        expect(otherClient.statusCode).toBe(200);
      } else {
        expect(third.headers['x-data-source']).toBe('fallback-rate-limit');
        expect(otherClient.headers['x-data-source']).toBe('fallback-error');
      }

      await app.close();
    },
  );

  it('ignores X-Forwarded-For entirely when no proxy is trusted', async () => {
    const { app } = await buildApp({
      config: createTestConfig({ rateLimitMax: 2, trustProxyHops: 0 }),
      wordProvider: null,
    });

    const call = (forged: string) =>
      app.inject({
        method: 'GET',
        url: '/ask',
        headers: { 'x-forwarded-for': forged },
      });

    await call('198.51.100.1');
    await call('198.51.100.2');
    expect((await call('198.51.100.3')).statusCode).toBe(429);

    await app.close();
  });

  it('reads TRUST_PROXY as a hop count, keeping true/false as 1/0', () => {
    expect(loadEnv({}).trustProxyHops).toBe(1);
    expect(loadEnv({ TRUST_PROXY: 'true' }).trustProxyHops).toBe(1);
    expect(loadEnv({ TRUST_PROXY: 'false' }).trustProxyHops).toBe(0);
    expect(loadEnv({ TRUST_PROXY: '3' }).trustProxyHops).toBe(3);
    expect(() => loadEnv({ TRUST_PROXY: 'yes' })).toThrow(/TRUST_PROXY/);
    expect(() => loadEnv({ TRUST_PROXY: '   ' })).toThrow(/TRUST_PROXY/);
  });

  it('does not send Access-Control-Allow-Origin for unauthorized origins', async () => {
    const { app } = await buildApp({
      config: createTestConfig({ allowedOrigins: ['http://localhost:5173'] }),
      wordProvider: null,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/ask',
      headers: {
        origin: 'https://evil-site.example.com',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();

    await app.close();
  });
});
