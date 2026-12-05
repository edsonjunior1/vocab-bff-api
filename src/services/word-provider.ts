import OpenAI from 'openai';
import type { AppConfig } from '../config/env.js';
import type { Level, Topic } from '../schemas/word.schema.js';

export interface GenerateWordsParams {
  topic: Topic;
  level: Level;
  count: number;
  excludeWords?: readonly string[];
}

/** The provider answered, but with nothing usable for this particular request. */
export class InvalidLlmResponseError extends Error {}

export interface WordProvider {
  readonly name: string;
  generateWords(
    params: GenerateWordsParams,
    signal: AbortSignal,
  ): Promise<unknown>;
}

const TOPIC_DESCRIPTIONS: Record<Topic, string> = {
  general: 'general academic and everyday communication',
  technology: 'software engineering, cloud, and modern technology',
  business: 'corporate management, strategy, and workplace communication',
  travel: 'international travel, airports, hotels, and tourism',
  daily: 'daily life, household routines, and casual conversations',
};

const LEVEL_DESCRIPTIONS: Record<Level, string> = {
  A2: 'CEFR A2 (elementary, practical everyday vocabulary)',
  B1: 'CEFR B1 (intermediate, clear workplace and travel vocabulary)',
  B2: 'CEFR B2 (upper-intermediate, nuanced professional and descriptive vocabulary)',
  C1: 'CEFR C1 (advanced, sophisticated and idiomatic vocabulary)',
};

function buildPromptMessages(params: GenerateWordsParams): {
  system: string;
  user: string;
} {
  const topicDesc = TOPIC_DESCRIPTIONS[params.topic];
  const levelDesc = LEVEL_DESCRIPTIONS[params.level];

  // Sanitize internal excludeWords to letters/spaces/hyphens only so nothing unexpected ever enters prompt
  const sanitizedExclusions = (params.excludeWords ?? [])
    .map((word) => word.replace(/[^a-zA-Z\s-]/g, '').trim())
    .filter((word) => word.length > 0)
    .slice(0, 10);

  const exclusionClause =
    sanitizedExclusions.length > 0
      ? ` Avoid repeating these words: ${sanitizedExclusions.join(', ')}.`
      : '';

  return {
    system:
      'You are an English vocabulary tutor for Brazilian Portuguese speakers. Return strictly valid JSON matching the requested schema, with natural explanations in Brazilian Portuguese and realistic example sentences in English.',
    user: `Generate exactly ${params.count} distinct English vocabulary words or expressions for ${levelDesc} in the topic of ${topicDesc}.${exclusionClause} Each item must have: "word" (English term, capitalized), "description" (concise clear explanation in Brazilian Portuguese), and "useCase" (one natural English sentence using the word).`,
  };
}

function extractWordsPayload(rawJsonText: string): unknown {
  const parsed: unknown = JSON.parse(rawJsonText);
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (
    parsed !== null &&
    typeof parsed === 'object' &&
    'words' in parsed &&
    Array.isArray((parsed as { words: unknown }).words)
  ) {
    return (parsed as { words: unknown }).words;
  }
  return parsed;
}

export class OpenAIWordProvider implements WordProvider {
  readonly name = 'openai';
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(options: { apiKey: string; model: string; maxTokens: number }) {
    this.client = new OpenAI({
      apiKey: options.apiKey,
      maxRetries: 0,
    });
    this.model = options.model;
    this.maxTokens = options.maxTokens;
  }

  async generateWords(
    params: GenerateWordsParams,
    signal: AbortSignal,
  ): Promise<unknown> {
    const messages = buildPromptMessages(params);

    const completion = await this.client.chat.completions.create(
      {
        model: this.model,
        temperature: 0.7,
        max_completion_tokens: this.maxTokens,
        messages: [
          { role: 'system', content: messages.system },
          { role: 'user', content: messages.user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'vocabulary_list',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['words'],
              properties: {
                words: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['word', 'description', 'useCase'],
                    properties: {
                      word: { type: 'string' },
                      description: { type: 'string' },
                      useCase: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      { signal },
    );

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new InvalidLlmResponseError('OpenAI returned an empty response payload');
    }

    return extractWordsPayload(content);
  }
}

export class GeminiWordProvider implements WordProvider {
  readonly name = 'gemini';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(options: { apiKey: string; model: string; maxTokens: number }) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.maxTokens = options.maxTokens;
  }

  async generateWords(
    params: GenerateWordsParams,
    signal: AbortSignal,
  ): Promise<unknown> {
    const messages = buildPromptMessages(params);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: messages.system }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: messages.user }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: this.maxTokens,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            required: ['words'],
            properties: {
              words: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  required: ['word', 'description', 'useCase'],
                  properties: {
                    word: { type: 'STRING' },
                    description: { type: 'STRING' },
                    useCase: { type: 'STRING' },
                  },
                },
              },
            },
          },
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API responded with HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new InvalidLlmResponseError('Gemini returned an empty response payload');
    }

    return extractWordsPayload(text);
  }
}

export function createWordProvider(config: AppConfig): WordProvider | null {
  if (!config.llmApiKey) {
    return null;
  }

  if (config.llmProvider === 'gemini') {
    return new GeminiWordProvider({
      apiKey: config.llmApiKey,
      model: config.llmModel,
      maxTokens: config.llmMaxTokens,
    });
  }

  return new OpenAIWordProvider({
    apiKey: config.llmApiKey,
    model: config.llmModel,
    maxTokens: config.llmMaxTokens,
  });
}
