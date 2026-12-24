import crypto from 'node:crypto';
import { AppError } from '../db/errors.js';
import { pool } from '../db/pool.js';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canonicalize(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalize(value[key]);
    }
    return sorted;
  }
  return value;
}

export function hashRequestBody(body) {
  const normalized = JSON.stringify(canonicalize(body ?? null));
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export async function withIdempotency(request, reply, handler) {
  const rawKey = request.headers['idempotency-key'];
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';

  if (!key || !UUID_V4_REGEX.test(key)) {
    throw new AppError({
      statusCode: 400,
      code: 'MISSING_IDEMPOTENCY_KEY',
      message: 'Header Idempotency-Key (UUID v4 válido) é obrigatório.',
    });
  }

  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Usuário não autenticado.',
    });
  }

  const method = request.method;
  const path = request.routeOptions?.url ?? request.url.split('?')[0];
  const requestHash = hashRequestBody(request.body);

  const insertRes = await pool.query(
    `INSERT INTO idempotency_keys (key, user_id, method, path, request_hash, status, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'PROCESSING', NOW() + INTERVAL '24 hours')
     ON CONFLICT (key, user_id, path) DO NOTHING
     RETURNING key`,
    [key, userId, method, path, requestHash],
  );

  if (insertRes.rowCount === 0) {
    const existingRes = await pool.query(
      `SELECT request_hash, status, status_code, response_body
       FROM idempotency_keys
       WHERE key = $1 AND user_id = $2 AND path = $3`,
      [key, userId, path],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError({
        statusCode: 409,
        code: 'CONCURRENT_REQUEST_IN_PROGRESS',
        message: 'Requisição idêntica em andamento. Tente novamente.',
      });
    }

    if (existing.request_hash !== requestHash) {
      throw new AppError({
        statusCode: 409,
        code: 'IDEMPOTENCY_KEY_CONFLICT',
        message: 'Esta Idempotency-Key já foi utilizada com um payload diferente.',
      });
    }

    if (existing.status === 'PROCESSING') {
      throw new AppError({
        statusCode: 409,
        code: 'CONCURRENT_REQUEST_IN_PROGRESS',
        message: 'Requisição com esta Idempotency-Key ainda está em processamento.',
      });
    }

    return reply.status(existing.status_code).send(existing.response_body);
  }

  try {
    const { statusCode, body } = await handler();

    await pool.query(
      `UPDATE idempotency_keys
       SET status = 'COMPLETED', status_code = $1, response_body = $2
       WHERE key = $3 AND user_id = $4 AND path = $5`,
      [statusCode, JSON.stringify(body), key, userId, path],
    );

    return reply.status(statusCode).send(body);
  } catch (err) {
    const isDeterministicBusinessError =
      err instanceof AppError && (err.statusCode === 409 || err.statusCode === 422);

    if (isDeterministicBusinessError) {
      const errorBody = {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId: request.id,
      };
      await pool.query(
        `UPDATE idempotency_keys
         SET status = 'COMPLETED', status_code = $1, response_body = $2
         WHERE key = $3 AND user_id = $4 AND path = $5`,
        [err.statusCode, JSON.stringify(errorBody), key, userId, path],
      );
      return reply.status(err.statusCode).send(errorBody);
    }

    await pool.query(
      `DELETE FROM idempotency_keys WHERE key = $1 AND user_id = $2 AND path = $3`,
      [key, userId, path],
    );
    throw err;
  }
}

