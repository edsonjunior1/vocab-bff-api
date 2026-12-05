import 'dotenv/config';
import { buildApp } from './app.js';

async function start(): Promise<void> {
  const { app, config } = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down vocab-bff-api');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ host: config.host, port: config.port });
    app.log.info(
      {
        host: config.host,
        port: config.port,
        llmProvider: config.llmProvider,
        llmModel: config.llmModel,
        llmMode: config.llmApiKey ? 'live' : 'fallback-only',
        dailyLlmLimit: config.dailyLlmLimit,
        rateLimitStrategy: config.rateLimitStrategy,
      },
      'vocab-bff-api listening',
    );
  } catch (error) {
    app.log.error(error, 'Failed to start vocab-bff-api');
    process.exit(1);
  }
}

void start();
