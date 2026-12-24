import argon2 from 'argon2';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../db/errors.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import {
  authenticate,
  generateRefreshToken,
  getRefreshCookieOptions,
  hashToken,
  REFRESH_COOKIE_NAME,
  signAccessToken,
} from '../../plugins/auth.js';
import { recordAuditLog } from '../audit/audit.service.js';

const loginSchema = z.object({
  email: z.string().trim().min(5).max(254).email().transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
});

function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
  };
}

function getRefreshExpiryDate() {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400 * 1000);
}

function getRequestMeta(request) {
  return {
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

export async function authRoutes(app) {
  app.post('/login', async (request, reply) => {
    const { email, password } = loginSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const result = await pool.query(
      `SELECT id, name, email, password_hash, role, status
       FROM users
       WHERE lower(email) = lower($1)`,
      [email],
    );

    const user = result.rows[0];
    if (!user) {
      await recordAuditLog(pool, {
        actorId: null,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'AUTH',
        afterData: { email, reason: 'USER_NOT_FOUND' },
        ...meta,
      });
      throw new AppError({
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha inválidos.',
      });
    }

    const passwordValid = await argon2.verify(user.password_hash, password);
    if (!passwordValid) {
      await recordAuditLog(pool, {
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'AUTH',
        entityId: user.id,
        afterData: { email, reason: 'INVALID_PASSWORD' },
        ...meta,
      });
      throw new AppError({
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha inválidos.',
      });
    }

    if (user.status !== 'ACTIVE') {
      await recordAuditLog(pool, {
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'AUTH',
        entityId: user.id,
        afterData: { email, reason: 'USER_INACTIVE' },
        ...meta,
      });
      throw new AppError({
        statusCode: 403,
        code: 'USER_INACTIVE',
        message: 'Usuário inativo.',
      });
    }

    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const expiresAt = getRefreshExpiryDate();

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [user.id, tokenHash, expiresAt],
      );

      await recordAuditLog(client, {
        actorId: user.id,
        action: 'AUTH_LOGIN_SUCCESS',
        entityType: 'AUTH',
        entityId: user.id,
        afterData: { email: user.email, role: user.role },
        ...meta,
      });
    });

    const publicUser = toPublicUser(user);
    const accessToken = signAccessToken(publicUser);

    reply.setCookie(REFRESH_COOKIE_NAME, rawRefreshToken, getRefreshCookieOptions());
    return reply.status(200).send({ accessToken, user: publicUser });
  });

  app.post('/refresh', async (request, reply) => {
    const rawCookie = request.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawCookie || typeof rawCookie !== 'string') {
      throw new AppError({
        statusCode: 401,
        code: 'UNAUTHORIZED',
        message: 'Refresh token ausente.',
      });
    }

    const currentHash = hashToken(rawCookie);
    const nextRawToken = generateRefreshToken();
    const nextHash = hashToken(nextRawToken);
    const nextExpiresAt = getRefreshExpiryDate();

    const user = await withTransaction(async (client) => {
      const tokenRes = await client.query(
        `SELECT id, user_id, expires_at, revoked_at
         FROM refresh_tokens
         WHERE token_hash = $1
         FOR UPDATE`,
        [currentHash],
      );

      const stored = tokenRes.rows[0];
      if (!stored || stored.revoked_at !== null || new Date(stored.expires_at) <= new Date()) {
        throw new AppError({
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Refresh token inválido ou expirado.',
        });
      }

      const userRes = await client.query(
        `SELECT id, name, email, role, status
         FROM users
         WHERE id = $1`,
        [stored.user_id],
      );

      const foundUser = userRes.rows[0];
      if (!foundUser) {
        throw new AppError({
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Usuário não encontrado.',
        });
      }

      if (foundUser.status !== 'ACTIVE') {
        throw new AppError({
          statusCode: 403,
          code: 'USER_INACTIVE',
          message: 'Usuário inativo.',
        });
      }

      await client.query(
        `UPDATE refresh_tokens
         SET revoked_at = NOW()
         WHERE id = $1`,
        [stored.id],
      );

      await client.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [foundUser.id, nextHash, nextExpiresAt],
      );

      return foundUser;
    });

    const publicUser = toPublicUser(user);
    const accessToken = signAccessToken(publicUser);

    reply.setCookie(REFRESH_COOKIE_NAME, nextRawToken, getRefreshCookieOptions());
    return reply.status(200).send({ accessToken, user: publicUser });
  });

  app.post('/logout', { preHandler: [authenticate] }, async (request, reply) => {
    const rawCookie = request.cookies?.[REFRESH_COOKIE_NAME];
    const meta = getRequestMeta(request);

    await withTransaction(async (client) => {
      if (rawCookie && typeof rawCookie === 'string') {
        await client.query(
          `UPDATE refresh_tokens
           SET revoked_at = NOW()
           WHERE token_hash = $1 AND revoked_at IS NULL`,
          [hashToken(rawCookie)],
        );
      }

      await recordAuditLog(client, {
        actorId: request.user.id,
        action: 'AUTH_LOGOUT',
        entityType: 'AUTH',
        entityId: request.user.id,
        ...meta,
      });
    });

    reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    return reply.status(204).send();
  });

  app.get('/me', { preHandler: [authenticate] }, async (request) => {
    return { user: toPublicUser(request.user) };
  });
}

