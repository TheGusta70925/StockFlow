import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/db/errors.js';
import {
  authorize,
  generateRefreshToken,
  getJwtSecret,
  hashToken,
  signAccessToken,
} from '../../src/plugins/auth.js';

describe('auth plugin helpers', () => {
  it('hashes tokens deterministically with SHA-256 (64 hex chars)', () => {
    const raw = generateRefreshToken();
    const h1 = hashToken(raw);
    const h2 = hashToken(raw);
    expect(raw).toHaveLength(64);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
  });

  it('signs a valid JWT containing sub, role and email', () => {
    const token = signAccessToken({
      id: 'user-1',
      role: 'MANAGER',
      email: 'manager@stockflow.local',
    });
    const decoded = jwt.verify(token, getJwtSecret());
    expect(decoded.sub).toBe('user-1');
    expect(decoded.role).toBe('MANAGER');
    expect(decoded.email).toBe('manager@stockflow.local');
  });

  it('allows authorized roles in authorize()', async () => {
    const guard = authorize('ADMIN', 'MANAGER');
    await expect(guard({ user: { role: 'MANAGER' } })).resolves.toBeUndefined();
  });

  it('rejects unauthorized roles with 403 FORBIDDEN', async () => {
    const guard = authorize('ADMIN');
    await expect(guard({ user: { role: 'OPERATOR' } })).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('rejects missing request.user with 401 UNAUTHORIZED', async () => {
    const guard = authorize('ADMIN');
    let caught;
    try {
      await guard({});
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect(caught.statusCode).toBe(401);
    expect(caught.code).toBe('UNAUTHORIZED');
  });
});

