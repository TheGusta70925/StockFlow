import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify from 'fastify';
import { env } from './config/env.js';
import { loggerOptions } from './config/logger.js';
import { AppError, mapPgError } from './db/errors.js';
import { checkDatabaseHealth } from './db/pool.js';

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

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({
        code: err.code,
        message: err.message,
        details: err.details,
        requestId: request.id,
      });
    }

    const mappedPg = mapPgError(err);
    if (mappedPg) {
      return reply.status(mappedPg.statusCode).send({
        code: mappedPg.code,
        message: mappedPg.message,
        details: mappedPg.details,
        requestId: request.id,
      });
    }

    if (err && typeof err.statusCode === 'number' && err.statusCode < 500) {
      return reply.status(err.statusCode).send({
        code: err.code ?? 'VALIDATION_ERROR',
        message: err.message,
        details: null,
        requestId: request.id,
      });
    }

    request.log.error({ err }, 'Unhandled internal error');
    return reply.status(500).send({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno do servidor.',
      details: null,
      requestId: request.id,
    });
  });

  app.get('/api/v1/health', async (_request, reply) => {
    try {
      await checkDatabaseHealth();
      return { status: 'ok', service: 'stockflow-api', db: 'connected' };
    } catch (err) {
      const mapped = mapPgError(err);
      return reply.status(503).send({
        code: mapped ? mapped.code : 'SERVICE_UNAVAILABLE',
        message: 'Banco de dados indisponível.',
        details: null,
        requestId: _request.id,
      });
    }
  });

  return app;
}
