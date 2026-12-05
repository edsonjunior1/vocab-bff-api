import { z } from 'zod';

export const LEVELS = ['A2', 'B1', 'B2', 'C1'] as const;
export const TOPICS = [
  'general',
  'technology',
  'business',
  'travel',
  'daily',
] as const;

export const DATA_SOURCES = [
  'llm',
  'cache',
  'fallback-error',
  'fallback-budget',
  'fallback-rate-limit',
] as const;

export type Level = (typeof LEVELS)[number];
export type Topic = (typeof TOPICS)[number];
export type DataSource = (typeof DATA_SOURCES)[number];

export const AskQuerySchema = z.object({
  level: z.enum(LEVELS).default('B2'),
  topic: z.enum(TOPICS).default('general'),
  count: z.coerce.number().int().min(3).max(6).default(5),
  refresh: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export type AskQuery = z.infer<typeof AskQuerySchema>;

export const WordItemSchema = z.object({
  word: z.string().trim().min(1),
  description: z.string().trim().min(1),
  useCase: z.string().trim().min(1),
});

export const WordListSchema = z.array(WordItemSchema).min(1);

export type WordItem = z.infer<typeof WordItemSchema>;
