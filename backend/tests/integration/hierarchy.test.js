import argon2 from 'argon2';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { closePool, pool } from '../../src/db/pool.js';

describe('hierarchy (Admin -> Manager -> Operator) and warehouses', () => {
  let app;
  const password = 'Password123!';
  let adminToken;
  let managerAToken;
  let managerBToken;
  let managerAId;
  let managerBId;

  async function loginAs(email) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email, password },
    });
    expect(res.statusCode).toBe(200);
    return res.json().accessToken;
  }

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  beforeEach(async () => {
    await pool.query(
      'TRUNCATE TABLE audit_logs, refresh_tokens, warehouse_managers, withdrawal_request_items, withdrawal_requests, stock_movements, inventory_balances, products, categories, warehouses, users RESTART IDENTITY CASCADE',
    );
    const hash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const res = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ('Admin', 'admin@test.local', $1, 'ADMIN', 'ACTIVE'),
              ('Manager A', 'ma@test.local', $1, 'MANAGER', 'ACTIVE'),
              ('Manager B', 'mb@test.local', $1, 'MANAGER', 'ACTIVE')
       RETURNING id, email`,
      [hash],
    );
    managerAId = res.rows.find((r) => r.email === 'ma@test.local').id;
    managerBId = res.rows.find((r) => r.email === 'mb@test.local').id;

    adminToken = await loginAs('admin@test.local');
    managerAToken = await loginAs('ma@test.local');
    managerBToken = await loginAs('mb@test.local');
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('allows ADMIN to create/delete warehouses and assign managers', async () => {
    const createW1 = await app.inject({
      method: 'POST',
      url: '/api/v1/warehouses',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { code: 'cd-sp', name: 'CD São Paulo', managerIds: [managerAId] },
    });
    expect(createW1.statusCode).toBe(201);
    const w1 = createW1.json().warehouse;
    expect(w1.code).toBe('CD-SP');
    expect(w1.managers.map((m) => m.id)).toEqual([managerAId]);

    const createW2 = await app.inject({
      method: 'POST',
      url: '/api/v1/warehouses',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { code: 'cd-rj', name: 'CD Rio', managerIds: [managerBId] },
    });
    expect(createW2.statusCode).toBe(201);
    const w2 = createW2.json().warehouse;

    // Manager A sees only CD-SP
    const listA = await app.inject({
      method: 'GET',
      url: '/api/v1/warehouses',
      headers: { authorization: `Bearer ${managerAToken}` },
    });
    expect(listA.statusCode).toBe(200);
    expect(listA.json().items.map((w) => w.id)).toEqual([w1.id]);

    // Admin reassigns CD-SP to Manager B
    const reassign = await app.inject({
      method: 'PUT',
      url: `/api/v1/warehouses/${w1.id}/managers`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { managerIds: [managerBId] },
    });
    expect(reassign.statusCode).toBe(200);
    expect(reassign.json().warehouse.managers.map((m) => m.id)).toEqual([managerBId]);

    // Admin deletes CD-RJ
    const del = await app.inject({
      method: 'DELETE',
      url: `/api/v1/warehouses/${w2.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(del.statusCode).toBe(204);
  });

  it('scopes manager user management to own operators only', async () => {
    // Manager A creates Operator A
    const createOpA = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${managerAToken}` },
      payload: { name: 'Operador A', email: 'opa@test.local', password, role: 'OPERATOR' },
    });
    expect(createOpA.statusCode).toBe(201);
    const opA = createOpA.json().user;
    expect(opA.managerId).toBe(managerAId);

    // Manager A cannot create MANAGER
    const forbidMgr = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${managerAToken}` },
      payload: { name: 'Bad', email: 'bad@test.local', password, role: 'MANAGER' },
    });
    expect(forbidMgr.statusCode).toBe(403);

    // Manager B cannot see or edit Operator A
    const listB = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${managerBToken}` },
    });
    expect(listB.statusCode).toBe(200);
    expect(listB.json().items).toHaveLength(0);

    const editForbidden = await app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${opA.id}/status`,
      headers: { authorization: `Bearer ${managerBToken}` },
      payload: { status: 'INACTIVE' },
    });
    expect(editForbidden.statusCode).toBe(403);

    // Operator A cannot access /users at all
    const opAToken = await loginAs('opa@test.local');
    const opUsers = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { authorization: `Bearer ${opAToken}` },
    });
    expect(opUsers.statusCode).toBe(403);
  });
});

