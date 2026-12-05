import { selectFallbackWords } from '../data/fallback-words.js';
import {
  WordListSchema,
  type AskQuery,
  type DataSource,
  type WordItem,
} from '../schemas/word.schema.js';
import type { DailyBudgetGuard } from './budget.service.js';
import type { TtlCache } from './cache.service.js';
import { InvalidLlmResponseError, type WordProvider } from './word-provider.js';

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
// Distinct requests answered with unusable payloads before pausing every request
const INVALID_KEYS_BEFORE_GLOBAL_PAUSE = 3;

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
  private probeInFlight = false;
  private readonly keyPauses = new Map<string, { failures: number; until: number }>();
  private readonly invalidKeys = new Set<string>();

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
  private isProviderPaused(cacheKey: string): boolean {
    const currentTime = this.now();
    return (
      currentTime < this.providerPausedUntil ||
      // After an outage, a single call tests the provider while the rest wait
      this.probeInFlight ||
      currentTime < (this.keyPauses.get(cacheKey)?.until ?? 0)
    );
  }

  private getPauseMs(failures: number): number {
    return Math.min(this.failureCooldownMs * 2 ** (failures - 1), MAX_FAILURE_PAUSE_MS);
  }

  private recordProviderFailure(): void {
    const currentTime = this.now();
    // Requests already in flight when the pause started belong to the same outage
    if (currentTime < this.providerPausedUntil) {
      return;
    }
    this.consecutiveFailures += 1;
    this.providerPausedUntil = currentTime + this.getPauseMs(this.consecutiveFailures);
  }

  // An unusable payload may be specific to one filter combination, so it only
  // pauses that one unless several different requests fail the same way.
  private recordInvalidResponse(cacheKey: string): void {
    const currentTime = this.now();
    const previous = this.keyPauses.get(cacheKey);
    if (!previous || currentTime >= previous.until) {
      const failures = (previous?.failures ?? 0) + 1;
      this.keyPauses.set(cacheKey, {
        failures,
        until: currentTime + this.getPauseMs(failures),
      });
    }

    this.invalidKeys.add(cacheKey);
    if (this.invalidKeys.size >= INVALID_KEYS_BEFORE_GLOBAL_PAUSE) {
      this.recordProviderFailure();
    }
  }

  private recordProviderSuccess(cacheKey: string): void {
    this.consecutiveFailures = 0;
    this.providerPausedUntil = 0;
    this.invalidKeys.clear();
    this.keyPauses.delete(cacheKey);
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

    if (!this.provider || this.isProviderPaused(cacheKey)) {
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

    const isProbe = this.failureCooldownMs > 0 && this.consecutiveFailures > 0;
    if (isProbe) {
      this.probeInFlight = true;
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
        this.recordInvalidResponse(cacheKey);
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

      this.recordProviderSuccess(cacheKey);
      this.cache.set(cacheKey, finalWords);

      return {
        words: finalWords,
        source: 'llm',
      };
    } catch (error) {
      // SyntaxError: the model returned truncated or malformed JSON
      if (error instanceof SyntaxError || error instanceof InvalidLlmResponseError) {
        this.recordInvalidResponse(cacheKey);
      } else {
        this.recordProviderFailure();
      }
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
      if (isProbe) {
        this.probeInFlight = false;
      }
    }
  }
}
