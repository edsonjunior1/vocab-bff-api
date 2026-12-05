import { selectFallbackWords } from '../data/fallback-words.js';
import {
  WordListSchema,
  type AskQuery,
  type DataSource,
  type WordItem,
} from '../schemas/word.schema.js';
import type { DailyBudgetGuard } from './budget.service.js';
import type { TtlCache } from './cache.service.js';
import type { WordProvider } from './word-provider.js';

export interface WordResult {
  words: WordItem[];
  source: DataSource;
}

export interface WordServiceOptions {
  provider: WordProvider | null;
  cache: TtlCache<WordItem[]>;
  budgetGuard: DailyBudgetGuard;
  timeoutMs: number;
  refreshCooldownMs: number;
  /** Base pause after a failed LLM call; doubles on consecutive failures. 0 disables. */
  failureCooldownMs?: number;
  now?: () => number;
}

const MAX_COOLDOWN_ENTRIES = 5000;
const MAX_FAILURE_PAUSE_MS = 30 * 60_000;

export class WordService {
  private readonly provider: WordProvider | null;
  private readonly cache: TtlCache<WordItem[]>;
  private readonly budgetGuard: DailyBudgetGuard;
  private readonly timeoutMs: number;
  private readonly refreshCooldownMs: number;
  private readonly now: () => number;
  private readonly inFlight = new Map<string, Promise<WordResult>>();
  private readonly refreshTimestamps = new Map<string, number>();
  private readonly failureCooldownMs: number;
  private consecutiveFailures = 0;
  private providerPausedUntil = 0;

  constructor(options: WordServiceOptions) {
    this.provider = options.provider;
    this.cache = options.cache;
    this.budgetGuard = options.budgetGuard;
    this.timeoutMs = options.timeoutMs;
    this.refreshCooldownMs = options.refreshCooldownMs;
    this.failureCooldownMs = options.failureCooldownMs ?? 0;
    this.now = options.now ?? (() => Date.now());
  }

  getBudgetRemaining(): number {
    return this.budgetGuard.getRemaining();
  }

  getFallbackWords(query: AskQuery, source: DataSource): WordResult {
    return {
      words: selectFallbackWords({
        topic: query.topic,
        level: query.level,
        count: query.count,
      }),
      source,
    };
  }

  async getWords(query: AskQuery, clientId = 'global'): Promise<WordResult> {
    const cacheKey = `${query.topic}:${query.level}:${query.count}`;
    const cachedWords = this.cache.get(cacheKey);

    if (!query.refresh && cachedWords) {
      return {
        words: cachedWords,
        source: 'cache',
      };
    }

    if (query.refresh) {
      const cooldownKey = `${clientId}:${cacheKey}`;
      const currentTime = this.now();
      const lastRefreshAt = this.refreshTimestamps.get(cooldownKey);

      if (
        lastRefreshAt !== undefined &&
        currentTime - lastRefreshAt < this.refreshCooldownMs
      ) {
        if (cachedWords) {
          return {
            words: cachedWords,
            source: 'cache',
          };
        }
        return this.getFallbackWords(query, 'fallback-rate-limit');
      }

      this.recordRefreshTimestamp(cooldownKey, currentTime);
    }

    const singleFlightKey = query.refresh ? `refresh:${cacheKey}` : cacheKey;
    const existingFlight = this.inFlight.get(singleFlightKey);
    if (existingFlight) {
      return existingFlight;
    }

    const excludeWords = cachedWords?.map((item) => item.word);

    const execution = this.fetchOrFallback(
      query,
      cacheKey,
      excludeWords,
    ).finally(() => {
      this.inFlight.delete(singleFlightKey);
    });

    this.inFlight.set(singleFlightKey, execution);
    return execution;
  }

  private recordRefreshTimestamp(key: string, timestamp: number): void {
    if (this.refreshTimestamps.size >= MAX_COOLDOWN_ENTRIES) {
      const oldestKey = this.refreshTimestamps.keys().next().value;
      if (oldestKey !== undefined) {
        this.refreshTimestamps.delete(oldestKey);
      }
    }
    this.refreshTimestamps.set(key, timestamp);
  }

  // Failed calls may still be billed, so they stay counted in the daily budget.
  // Pausing the provider keeps an outage from burning through that budget.
  private recordProviderFailure(): void {
    const currentTime = this.now();
    // Requests already in flight when the pause started belong to the same outage
    if (currentTime < this.providerPausedUntil) {
      return;
    }
    this.consecutiveFailures += 1;
    const pauseMs = Math.min(
      this.failureCooldownMs * 2 ** (this.consecutiveFailures - 1),
      MAX_FAILURE_PAUSE_MS,
    );
    this.providerPausedUntil = currentTime + pauseMs;
  }

  private recordProviderSuccess(): void {
    this.consecutiveFailures = 0;
    this.providerPausedUntil = 0;
  }

  private async fetchOrFallback(
    query: AskQuery,
    cacheKey: string,
    excludeWords?: string[],
  ): Promise<WordResult> {
    if (!this.budgetGuard.canConsume()) {
      return {
        words: selectFallbackWords({
          topic: query.topic,
          level: query.level,
          count: query.count,
          excludeWords,
        }),
        source: 'fallback-budget',
      };
    }

    if (!this.provider || this.now() < this.providerPausedUntil) {
      return {
        words: selectFallbackWords({
          topic: query.topic,
          level: query.level,
          count: query.count,
          excludeWords,
        }),
        source: 'fallback-error',
      };
    }

    if (!this.budgetGuard.tryConsume()) {
      return {
        words: selectFallbackWords({
          topic: query.topic,
          level: query.level,
          count: query.count,
          excludeWords,
        }),
        source: 'fallback-budget',
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const rawPayload = await this.provider.generateWords(
        {
          topic: query.topic,
          level: query.level,
          count: query.count,
          excludeWords,
        },
        controller.signal,
      );

      const parsed = WordListSchema.safeParse(rawPayload);
      if (!parsed.success) {
        this.recordProviderFailure();
        return {
          words: selectFallbackWords({
            topic: query.topic,
            level: query.level,
            count: query.count,
            excludeWords,
          }),
          source: 'fallback-error',
        };
      }

      let finalWords = parsed.data.slice(0, query.count);
      if (finalWords.length < query.count) {
        const missingCount = query.count - finalWords.length;
        const alreadyIncluded = finalWords.map((item) => item.word);
        const topUp = selectFallbackWords({
          topic: query.topic,
          level: query.level,
          count: missingCount,
          excludeWords: [...(excludeWords ?? []), ...alreadyIncluded],
        });
        finalWords = [...finalWords, ...topUp];
      }

      this.recordProviderSuccess();
      this.cache.set(cacheKey, finalWords);

      return {
        words: finalWords,
        source: 'llm',
      };
    } catch {
      this.recordProviderFailure();
      return {
        words: selectFallbackWords({
          topic: query.topic,
          level: query.level,
          count: query.count,
          excludeWords,
        }),
        source: 'fallback-error',
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
