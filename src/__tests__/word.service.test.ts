import { describe, expect, it, vi } from 'vitest';
import type { AskQuery, WordItem } from '../schemas/word.schema.js';
import { DailyBudgetGuard } from '../services/budget.service.js';
import { TtlCache } from '../services/cache.service.js';
import type { WordProvider } from '../services/word-provider.js';
import { WordService } from '../services/word.service.js';

function makeWords(count: number, prefix = 'Word'): WordItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    word: `${prefix}${idx + 1}`,
    description: `Descrição em português ${idx + 1}.`,
    useCase: `Example sentence using ${prefix}${idx + 1}.`,
  }));
}

const DEFAULT_QUERY: AskQuery = {
  topic: 'technology',
  level: 'B2',
  count: 5,
  refresh: false,
};

describe('WordService', () => {
  it('calls provider on cache miss, returns llm source, decrements budget, and caches hit', async () => {
    let currentMs = 1_000_000;
    const provider: WordProvider = {
      name: 'mock-llm',
      generateWords: vi.fn(async () => makeWords(5, 'Cloud')),
    };

    const service = new WordService({
      provider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000, now: () => currentMs }),
      budgetGuard: new DailyBudgetGuard({
        dailyLimit: 5,
        now: () => new Date(currentMs),
      }),
      timeoutMs: 2000,
      refreshCooldownMs: 5000,
      now: () => currentMs,
    });

    const first = await service.getWords(DEFAULT_QUERY);
    expect(first.source).toBe('llm');
    expect(first.words).toHaveLength(5);
    expect(service.getBudgetRemaining()).toBe(4);
    expect(provider.generateWords).toHaveBeenCalledTimes(1);

    // Advance 10s (still within 60s TTL) -> cache hit without LLM call
    currentMs += 10_000;
    const second = await service.getWords(DEFAULT_QUERY);
    expect(second.source).toBe('cache');
    expect(second.words).toEqual(first.words);
    expect(service.getBudgetRemaining()).toBe(4);
    expect(provider.generateWords).toHaveBeenCalledTimes(1);
  });

  it('coalesces simultaneous identical requests via single-flight', async () => {
    let resolveProvider!: (value: WordItem[]) => void;
    const deferred = new Promise<WordItem[]>((resolve) => {
      resolveProvider = resolve;
    });

    const generateWords = vi.fn(() => deferred);
    const provider: WordProvider = {
      name: 'slow-mock',
      generateWords,
    };

    const service = new WordService({
      provider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000 }),
      budgetGuard: new DailyBudgetGuard({ dailyLimit: 10 }),
      timeoutMs: 2000,
      refreshCooldownMs: 5000,
    });

    const pendingRequests = Array.from({ length: 5 }, () =>
      service.getWords(DEFAULT_QUERY),
    );

    resolveProvider(makeWords(5, 'Flight'));
    const results = await Promise.all(pendingRequests);

    expect(generateWords).toHaveBeenCalledTimes(1);
    expect(service.getBudgetRemaining()).toBe(9);
    for (const res of results) {
      expect(res.source).toBe('llm');
      expect(res.words[0]?.word).toBe('Flight1');
    }
  });

  it('activates fallback-budget when daily limit is exhausted and resets at UTC midnight', async () => {
    let currentMs = Date.parse('2026-12-05T23:55:00.000Z');
    const generateWords = vi.fn(async () => makeWords(5, 'Budget'));
    const provider: WordProvider = {
      name: 'mock',
      generateWords,
    };

    const service = new WordService({
      provider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 1000, now: () => currentMs }),
      budgetGuard: new DailyBudgetGuard({
        dailyLimit: 1,
        now: () => new Date(currentMs),
      }),
      timeoutMs: 2000,
      refreshCooldownMs: 0,
      now: () => currentMs,
    });

    const first = await service.getWords(DEFAULT_QUERY);
    expect(first.source).toBe('llm');
    expect(service.getBudgetRemaining()).toBe(0);

    // Expire cache and try another query -> budget exhausted
    currentMs += 2000;
    const exhausted = await service.getWords({
      ...DEFAULT_QUERY,
      level: 'C1',
    });
    expect(exhausted.source).toBe('fallback-budget');
    expect(exhausted.words).toHaveLength(5);
    expect(generateWords).toHaveBeenCalledTimes(1);

    // Cross UTC midnight -> budget resets cleanly
    currentMs = Date.parse('2026-12-06T00:01:00.000Z');
    expect(service.getBudgetRemaining()).toBe(1);
    const nextDay = await service.getWords({
      ...DEFAULT_QUERY,
      level: 'A2',
    });
    expect(nextDay.source).toBe('llm');
    expect(generateWords).toHaveBeenCalledTimes(2);
  });

  it('falls back gracefully with fallback-error when provider throws or returns malformed output', async () => {
    const failingProvider: WordProvider = {
      name: 'failing',
      generateWords: vi.fn(async () => {
        throw new Error('Upstream 500');
      }),
    };

    const serviceOnError = new WordService({
      provider: failingProvider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000 }),
      budgetGuard: new DailyBudgetGuard({ dailyLimit: 5 }),
      timeoutMs: 2000,
      refreshCooldownMs: 5000,
    });

    const errResult = await serviceOnError.getWords(DEFAULT_QUERY);
    expect(errResult.source).toBe('fallback-error');
    expect(errResult.words).toHaveLength(5);
    for (const item of errResult.words) {
      expect(Object.keys(item).sort()).toEqual([
        'description',
        'useCase',
        'word',
      ]);
    }

    const malformedProvider: WordProvider = {
      name: 'malformed',
      generateWords: vi.fn(async () => ({ wrong: 'shape' })),
    };

    const serviceOnMalformed = new WordService({
      provider: malformedProvider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000 }),
      budgetGuard: new DailyBudgetGuard({ dailyLimit: 5 }),
      timeoutMs: 2000,
      refreshCooldownMs: 5000,
    });

    const malformedResult = await serviceOnMalformed.getWords(DEFAULT_QUERY);
    expect(malformedResult.source).toBe('fallback-error');
    expect(malformedResult.words).toHaveLength(5);
  });

  it('aborts provider on timeout and returns fallback-error', async () => {
    let aborted = false;
    const hangingProvider: WordProvider = {
      name: 'hanging',
      generateWords: vi.fn(
        (_params, signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              aborted = true;
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      ),
    };

    const service = new WordService({
      provider: hangingProvider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000 }),
      budgetGuard: new DailyBudgetGuard({ dailyLimit: 5 }),
      timeoutMs: 30,
      refreshCooldownMs: 5000,
    });

    const result = await service.getWords(DEFAULT_QUERY);
    expect(aborted).toBe(true);
    expect(result.source).toBe('fallback-error');
    expect(result.words).toHaveLength(5);
  });

  it('uses fallback-error when provider is null (no API key configured)', async () => {
    const service = new WordService({
      provider: null,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000 }),
      budgetGuard: new DailyBudgetGuard({ dailyLimit: 5 }),
      timeoutMs: 2000,
      refreshCooldownMs: 5000,
    });

    const result = await service.getWords(DEFAULT_QUERY);
    expect(result.source).toBe('fallback-error');
    expect(result.words).toHaveLength(5);
  });

  it('pauses LLM calls with growing backoff after failures and resets on success', async () => {
    let currentMs = Date.parse('2026-12-05T10:00:00.000Z');
    let healthy = false;
    const generateWords = vi.fn(async () => {
      if (!healthy) throw new Error('Upstream 500');
      return makeWords(5, 'Back');
    });

    const service = new WordService({
      provider: { name: 'flaky', generateWords },
      cache: new TtlCache<WordItem[]>({ ttlMs: 1000, now: () => currentMs }),
      budgetGuard: new DailyBudgetGuard({
        dailyLimit: 40,
        now: () => new Date(currentMs),
      }),
      timeoutMs: 2000,
      refreshCooldownMs: 0,
      failureCooldownMs: 60_000,
      now: () => currentMs,
    });

    const callAfter = async (ms: number) => {
      currentMs += ms;
      return service.getWords(DEFAULT_QUERY);
    };

    await callAfter(0); // 1st failure -> 60s pause
    const paused = await callAfter(59_000);
    expect(paused.source).toBe('fallback-error');
    expect(paused.words).toHaveLength(5);
    expect(generateWords).toHaveBeenCalledTimes(1);
    expect(service.getBudgetRemaining()).toBe(39);

    await callAfter(1000); // 2nd failure -> 120s pause
    await callAfter(119_000);
    expect(generateWords).toHaveBeenCalledTimes(2);

    healthy = true;
    expect((await callAfter(1000)).source).toBe('llm');

    // After a success the next failure starts again at 60s
    healthy = false;
    await callAfter(2000);
    await callAfter(60_000);
    expect(generateWords).toHaveBeenCalledTimes(5);
  });

  it('counts simultaneous failures once and caps the pause at 30 minutes', async () => {
    let currentMs = Date.parse('2026-12-05T01:00:00.000Z');
    const generateWords = vi.fn(async () => ({ wrong: 'shape' }));

    const service = new WordService({
      provider: { name: 'malformed', generateWords },
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000, now: () => currentMs }),
      budgetGuard: new DailyBudgetGuard({
        dailyLimit: 100,
        now: () => new Date(currentMs),
      }),
      timeoutMs: 2000,
      refreshCooldownMs: 0,
      failureCooldownMs: 60_000,
      now: () => currentMs,
    });

    await Promise.all(
      (['A2', 'B1', 'C1'] as const).map((level) =>
        service.getWords({ ...DEFAULT_QUERY, level }),
      ),
    );
    currentMs += 60_000;
    await service.getWords(DEFAULT_QUERY);
    expect(generateWords).toHaveBeenCalledTimes(4);

    for (let i = 0; i < 10; i += 1) {
      currentMs += 30 * 60_000;
      await service.getWords(DEFAULT_QUERY);
    }
    expect(generateWords).toHaveBeenCalledTimes(14);
  });

  function createPausingService(
    generateWords: WordProvider['generateWords'],
    clock: () => number,
  ): WordService {
    return new WordService({
      provider: { name: 'mock', generateWords },
      cache: new TtlCache<WordItem[]>({ ttlMs: 1000, now: clock }),
      budgetGuard: new DailyBudgetGuard({ dailyLimit: 40, now: () => new Date(clock()) }),
      timeoutMs: 2000,
      refreshCooldownMs: 0,
      failureCooldownMs: 60_000,
      now: clock,
    });
  }

  it('lets a single probe through after a pause expires', async () => {
    let currentMs = Date.parse('2026-12-05T10:00:00.000Z');
    let release!: (words: WordItem[]) => void;
    const generateWords = vi
      .fn<WordProvider['generateWords']>()
      .mockRejectedValueOnce(new Error('Upstream 500'))
      .mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }))
      .mockResolvedValue(makeWords(5));
    const service = createPausingService(generateWords, () => currentMs);

    await service.getWords(DEFAULT_QUERY);
    currentMs += 60_000;
    const probe = service.getWords({ ...DEFAULT_QUERY, level: 'A2' });
    const waiting = await Promise.all(
      (['B1', 'C1'] as const).map((level) => service.getWords({ ...DEFAULT_QUERY, level })),
    );
    expect(waiting.map((result) => result.source)).toEqual(['fallback-error', 'fallback-error']);
    expect(generateWords).toHaveBeenCalledTimes(2);

    release(makeWords(5));
    expect((await probe).source).toBe('llm');
    expect((await service.getWords({ ...DEFAULT_QUERY, level: 'B1' })).source).toBe('llm');
  });

  it.each([
    ['malformed shape', async () => ({ wrong: 'shape' })],
    ['truncated JSON', async () => JSON.parse('{"words": [')],
  ])('pauses only the affected filters on %s', async (_label, invalid) => {
    const currentMs = Date.parse('2026-12-05T10:00:00.000Z');
    const generateWords = vi.fn<WordProvider['generateWords']>(async (params) =>
      params.level === 'C1' ? invalid() : makeWords(5),
    );
    const service = createPausingService(generateWords, () => currentMs);

    await service.getWords({ ...DEFAULT_QUERY, level: 'C1' });
    await service.getWords({ ...DEFAULT_QUERY, level: 'C1' });
    expect(generateWords).toHaveBeenCalledTimes(1);
    expect((await service.getWords(DEFAULT_QUERY)).source).toBe('llm');
  });

  it('enforces refresh cooldown while allowing refresh after cooldown expires', async () => {
    let currentMs = 500_000;
    let callCounter = 0;
    const provider: WordProvider = {
      name: 'counter',
      generateWords: vi.fn(async () => {
        callCounter += 1;
        return makeWords(5, `Batch${callCounter}_`);
      }),
    };

    const service = new WordService({
      provider,
      cache: new TtlCache<WordItem[]>({ ttlMs: 60_000, now: () => currentMs }),
      budgetGuard: new DailyBudgetGuard({
        dailyLimit: 10,
        now: () => new Date(currentMs),
      }),
      timeoutMs: 2000,
      refreshCooldownMs: 5000,
      now: () => currentMs,
    });

    const first = await service.getWords(
      { ...DEFAULT_QUERY, refresh: true },
      '1.2.3.4',
    );
    expect(first.source).toBe('llm');
    expect(first.words[0]?.word).toBe('Batch1_1');

    // Within 5s cooldown -> returns cached batch without touching LLM
    currentMs += 2000;
    const throttled = await service.getWords(
      { ...DEFAULT_QUERY, refresh: true },
      '1.2.3.4',
    );
    expect(throttled.source).toBe('cache');
    expect(throttled.words[0]?.word).toBe('Batch1_1');
    expect(provider.generateWords).toHaveBeenCalledTimes(1);

    // After 5s cooldown -> fetches fresh batch
    currentMs += 4000;
    const refreshed = await service.getWords(
      { ...DEFAULT_QUERY, refresh: true },
      '1.2.3.4',
    );
    expect(refreshed.source).toBe('llm');
    expect(refreshed.words[0]?.word).toBe('Batch2_1');
    expect(provider.generateWords).toHaveBeenCalledTimes(2);
  });
});
