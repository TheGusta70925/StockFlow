import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify from 'fastify';
import { env } from './config/env.js';
import { loggerOptions } from './config/logger.js';

export async function buildApp() {
  const app = Fastify({
    logger: loggerOptions,
    bodyLimit: 1024 * 1024, // 1 MB
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: env.WEB_ORIGIN,
    credentials: true,
  });
  await app.register(cookie);

  app.get('/api/v1/health', async () => {
    return { status: 'ok', service: 'stockflow-api' };
  });

  return app;
}

