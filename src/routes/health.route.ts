import type { FastifyInstance } from 'fastify';
import type { WordService } from '../services/word.service.js';

export function registerHealthRoute(
  app: FastifyInstance,
  wordService: WordService,
  nowDate: () => Date = () => new Date(),
): void {
  app.get('/health', async (_request, reply) => {
    return reply.status(200).send({
      status: 'ok',
      llmBudgetRemaining: wordService.getBudgetRemaining(),
      timestamp: nowDate().toISOString(),
    });
  });
}
