import argon2 from 'argon2';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { closePool, pool } from '../../src/db/pool.js';
import { authorize, authenticate, REFRESH_COOKIE_NAME } from '../../src/plugins/auth.js';

function extractCookieValue(res, name) {
  const setCookie = res.headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const entry of list) {
    const [pair] = entry.split(';');
    const [k, v] = pair.split('=');
    if (k.trim() === name) {
      return v;
    }
  }
  return null;
}

describe('auth module integration', () => {
  let app;
  const activeEmail = 'active.auth@stockflow.test';
  const inactiveEmail = 'inactive.auth@stockflow.test';
  const password = 'Password123!';

  beforeAll(async () => {
    app = await buildApp();
    app.get('/api/v1/test-admin-only', { preHandler: [authenticate, authorize('ADMIN')] }, async () => {
      return { ok: true };
    });
    await app.ready();
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE audit_logs, refresh_tokens, users RESTART IDENTITY CASCADE');
    const hash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ('Active User', $1, $2, 'OPERATOR', 'ACTIVE'),
              ('Inactive User', $3, $2, 'VIEWER', 'INACTIVE')`,
      [activeEmail, hash, inactiveEmail],
    );
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('logs in successfully, sets HttpOnly refresh cookie and records audit log', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: activeEmail.toUpperCase(), password },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.accessToken).toBeTruthy();
    expect(body.user).toMatchObject({ email: activeEmail, role: 'OPERATOR', status: 'ACTIVE' });
    expect(body.user.password_hash).toBeUndefined();

    const refreshCookie = extractCookieValue(res, REFRESH_COOKIE_NAME);
    expect(refreshCookie).toBeTruthy();

    const auditRes = await pool.query(
      `SELECT action FROM audit_logs WHERE action = 'AUTH_LOGIN_SUCCESS'`,
    );
    expect(auditRes.rowCount).toBe(1);
  });

  it('rejects invalid credentials with 401 INVALID_CREDENTIALS', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: activeEmail, password: 'WrongPassword!' },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('INVALID_CREDENTIALS');

    const auditRes = await pool.query(
      `SELECT action FROM audit_logs WHERE action = 'AUTH_LOGIN_FAILED'`,
    );
    expect(auditRes.rowCount).toBe(1);
  });

  it('rejects inactive user login with 403 USER_INACTIVE', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: inactiveEmail, password },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('USER_INACTIVE');
  });

  it('validates /me and enforces RBAC with authorize()', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: activeEmail, password },
    });
    const { accessToken } = loginRes.json();

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.email).toBe(activeEmail);

    const adminRes = await app.inject({
      method: 'GET',
      url: '/api/v1/test-admin-only',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(adminRes.statusCode).toBe(403);
    expect(adminRes.json().code).toBe('FORBIDDEN');
  });

  it('rotates refresh token and rejects reuse of old token', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: activeEmail, password },
    });
    const firstCookie = extractCookieValue(loginRes, REFRESH_COOKIE_NAME);

    const refreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      cookies: { [REFRESH_COOKIE_NAME]: firstCookie },
    });
    expect(refreshRes.statusCode).toBe(200);
    expect(refreshRes.json().accessToken).toBeTruthy();

    const secondCookie = extractCookieValue(refreshRes, REFRESH_COOKIE_NAME);
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(firstCookie);

    const reuseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      cookies: { [REFRESH_COOKIE_NAME]: firstCookie },
    });
    expect(reuseRes.statusCode).toBe(401);
    expect(reuseRes.json().code).toBe('UNAUTHORIZED');
  });

  it('revokes refresh token on logout and clears cookie', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: activeEmail, password },
    });
    const { accessToken } = loginRes.json();
    const refreshCookie = extractCookieValue(loginRes, REFRESH_COOKIE_NAME);

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${accessToken}` },
      cookies: { [REFRESH_COOKIE_NAME]: refreshCookie },
    });
    expect(logoutRes.statusCode).toBe(204);

    const refreshAfterLogout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      cookies: { [REFRESH_COOKIE_NAME]: refreshCookie },
    });
    expect(refreshAfterLogout.statusCode).toBe(401);

    const auditRes = await pool.query(
      `SELECT action FROM audit_logs WHERE action = 'AUTH_LOGOUT'`,
    );
    expect(auditRes.rowCount).toBe(1);
  });
});

