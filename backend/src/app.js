import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { loggerOptions } from './config/logger.js';
import { AppError, mapPgError } from './db/errors.js';
import { checkDatabaseHealth } from './db/pool.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { categoriesRoutes } from './modules/categories/categories.routes.js';
import { inventoryRoutes } from './modules/inventory/inventory.routes.js';
import { movementsRoutes } from './modules/movements/movements.routes.js';
import { productsRoutes } from './modules/products/products.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { warehousesRoutes } from './modules/warehouses/warehouses.routes.js';
import { withdrawalsRoutes } from './modules/withdrawals/withdrawals.routes.js';

export async function buildApp() {
  const isProduction = env.NODE_ENV === 'production';
  const app = Fastify({
    logger: loggerOptions,
    bodyLimit: 1024 * 1024, // 1 MB
    trustProxy: isProduction,
  });

  if (isProduction) {
    app.addHook('onRequest', async (request, reply) => {
      if (request.url === '/api/v1/health') return;
      const host = String(request.headers.host ?? '');
      const hostname = host.split(':')[0];
      if (hostname === 'localhost' || hostname === '127.0.0.1') return;
      if (request.headers['x-forwarded-proto'] === 'http') {
        return reply.redirect(`https://${host}${request.url}`, 301);
      }
    });
  }

  await app.register(helmet, {
    hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  });
  await app.register(rateLimit, {
    max: env.NODE_ENV === 'production' ? 120 : 1000,
    timeWindow: '1 minute',
    errorResponseBuilder: (request, context) => ({
      statusCode: context.statusCode ?? 429,
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Muitas requisições. Tente novamente em instantes.',
      details: null,
      requestId: request.id,
    }),
  });
  await app.register(cors, {
    origin: env.WEB_ORIGIN,
    credentials: true,
  });
  await app.register(cookie);

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({
        code: 'VALIDATION_ERROR',
        message: 'Dados de entrada inválidos.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
        requestId: request.id,
      });
    }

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

  app.get('/api/v1/health', async (request, reply) => {
    try {
      await checkDatabaseHealth();
      return { status: 'ok', service: 'stockflow-api', db: 'connected' };
    } catch (err) {
      const mapped = mapPgError(err);
      return reply.status(503).send({
        code: mapped ? mapped.code : 'SERVICE_UNAVAILABLE',
        message: 'Banco de dados indisponível.',
        details: null,
        requestId: request.id,
      });
    }
  });

  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(usersRoutes, { prefix: '/api/v1/users' });
  await app.register(warehousesRoutes, { prefix: '/api/v1/warehouses' });
  await app.register(categoriesRoutes, { prefix: '/api/v1/categories' });
  await app.register(productsRoutes, { prefix: '/api/v1/products' });
  await app.register(inventoryRoutes, { prefix: '/api/v1' });
  await app.register(movementsRoutes, { prefix: '/api/v1' });
  await app.register(withdrawalsRoutes, { prefix: '/api/v1/withdrawals' });
  await app.register(auditRoutes, { prefix: '/api/v1/audit-logs' });

  return app;
}
