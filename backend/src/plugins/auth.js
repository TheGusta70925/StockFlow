import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../db/errors.js';
import { pool } from '../db/pool.js';

export const REFRESH_COOKIE_NAME = 'sf_refresh_token';
const DEV_FALLBACK_JWT_SECRET = 'stockflow-dev-fallback-jwt-secret-change-in-production-32ch';

export function getJwtSecret() {
  if (env.JWT_ACCESS_SECRET) {
    return env.JWT_ACCESS_SECRET;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_ACCESS_SECRET must be defined in production');
  }
  return DEV_FALLBACK_JWT_SECRET;
}

export function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400,
  };
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN },
  );
}

export function generateRefreshToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function authenticate(request) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Token de autenticação ausente ou inválido.',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new AppError({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Token de autenticação ausente ou inválido.',
    });
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      throw new AppError({
        statusCode: 401,
        code: 'TOKEN_EXPIRED',
        message: 'Token de acesso expirado.',
      });
    }
    throw new AppError({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Token de autenticação inválido.',
    });
  }

  if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
    throw new AppError({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Token de autenticação inválido.',
    });
  }

  const result = await pool.query(
    `SELECT id, name, email, role, status
     FROM users
     WHERE id = $1`,
    [payload.sub],
  );

  const user = result.rows[0];
  if (!user) {
    throw new AppError({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Usuário não encontrado.',
    });
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError({
      statusCode: 403,
      code: 'USER_INACTIVE',
      message: 'Usuário inativo.',
    });
  }

  request.user = user;
}

export function authorize(...allowedRoles) {
  return async (request) => {
    if (!request.user) {
      throw new AppError({
        statusCode: 401,
        code: 'UNAUTHORIZED',
        message: 'Usuário não autenticado.',
      });
    }

    if (!allowedRoles.includes(request.user.role)) {
      throw new AppError({
        statusCode: 403,
        code: 'FORBIDDEN',
        message: 'Acesso negado para este perfil.',
      });
    }
  };
}

