import crypto from 'node:crypto';
import argon2 from 'argon2';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { closePool, pool } from '../../src/db/pool.js';

async function assertInventoryInvariants() {
  // 1. No negative balance or reserved > on_hand
  const inv1 = await pool.query(`
    SELECT product_id, warehouse_id, on_hand_qty, reserved_qty
    FROM inventory_balances
    WHERE on_hand_qty < 0 OR reserved_qty < 0 OR reserved_qty > on_hand_qty
  `);
  expect(inv1.rowCount).toBe(0);

  // 2. on_hand_qty equals algebraic sum of stock_movements
  const inv2 = await pool.query(`
    SELECT ib.product_id, ib.warehouse_id, ib.on_hand_qty, COALESCE(m.net_qty, 0) AS ledger_qty
    FROM inventory_balances ib
    LEFT JOIN (
      SELECT product_id, warehouse_id,
        SUM(CASE
          WHEN type IN ('IN', 'ADJUSTMENT_IN', 'TRANSFER_IN') THEN quantity
          ELSE -quantity
        END) AS net_qty
      FROM stock_movements
      GROUP BY product_id, warehouse_id
    ) m ON m.product_id = ib.product_id AND m.warehouse_id = ib.warehouse_id
    WHERE ib.on_hand_qty <> COALESCE(m.net_qty, 0)
  `);
  expect(inv2.rowCount).toBe(0);

  // 3. reserved_qty equals sum of RESERVED withdrawal_request_items
  const inv3 = await pool.query(`
    SELECT ib.product_id, ib.warehouse_id, ib.reserved_qty, COALESCE(r.req_qty, 0) AS active_reserved
    FROM inventory_balances ib
    LEFT JOIN (
      SELECT wr.warehouse_id, wri.product_id, SUM(wri.requested_qty) AS req_qty
      FROM withdrawal_requests wr
      JOIN withdrawal_request_items wri ON wri.withdrawal_request_id = wr.id
      WHERE wr.status = 'RESERVED'
      GROUP BY wr.warehouse_id, wri.product_id
    ) r ON r.product_id = ib.product_id AND r.warehouse_id = ib.warehouse_id
    WHERE ib.reserved_qty <> COALESCE(r.req_qty, 0)
  `);
  expect(inv3.rowCount).toBe(0);
}

describe('stock concurrency suite (C1-C6)', () => {
  let app;
  let adminToken;
  let warehouseA;
  let warehouseB;
  let productA;
  let productB;
  const password = 'Password123!';

  async function seedStock(productId, warehouseId, qty) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/movements',
      headers: {
        authorization: `Bearer ${adminToken}`,
        'idempotency-key': crypto.randomUUID(),
      },
      payload: { productId, warehouseId, type: 'IN', quantity: qty },
    });
    expect(res.statusCode).toBe(201);
  }

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  beforeEach(async () => {
    await pool.query(
      'TRUNCATE TABLE audit_logs, idempotency_keys, refresh_tokens, warehouse_managers, withdrawal_request_items, withdrawal_requests, stock_movements, inventory_balances, products, categories, warehouses, users RESTART IDENTITY CASCADE',
    );
    const hash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ('Admin', 'admin.conc@test.local', $1, 'ADMIN', 'ACTIVE')`,
      [hash],
    );

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'admin.conc@test.local', password },
    });
    adminToken = loginRes.json().accessToken;

    const wARes = await app.inject({
      method: 'POST',
      url: '/api/v1/warehouses',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { code: 'WH-A', name: 'Depósito A' },
    });
    const wBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/warehouses',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { code: 'WH-B', name: 'Depósito B' },
    });
    warehouseA = wARes.json().warehouse.id;
    warehouseB = wBRes.json().warehouse.id;

    const catRes = await app.inject({
      method: 'POST',
      url: '/api/v1/categories',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Geral' },
    });
    const categoryId = catRes.json().category.id;

    const pARes = await app.inject({
      method: 'POST',
      url: '/api/v1/products',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { sku: 'SKU-A', name: 'Produto A', categoryId, unit: 'UN', minStock: 1 },
    });
    const pBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/products',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { sku: 'SKU-B', name: 'Produto B', categoryId, unit: 'UN', minStock: 1 },
    });
    productA = pARes.json().product.id;
    productB = pBRes.json().product.id;
  });

  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('C1: 20 simultaneous withdrawals of 1 unit on stock=5 allows exactly 5 and rejects 15', async () => {
    await seedStock(productA, warehouseA, 5);

    const requests = Array.from({ length: 20 }, () =>
      app.inject({
        method: 'POST',
        url: '/api/v1/withdrawals',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
        payload: {
          warehouseId: warehouseA,
          reason: 'Retirada concorrente C1',
          items: [{ productId: productA, requestedQty: 1 }],
        },
      }),
    );

    const responses = await Promise.all(requests);
    const created = responses.filter((r) => r.statusCode === 201);
    const insufficient = responses.filter(
      (r) => r.statusCode === 409 && r.json().code === 'INSUFFICIENT_STOCK',
    );

    expect(created).toHaveLength(5);
    expect(insufficient).toHaveLength(15);

    const balRes = await pool.query(
      `SELECT on_hand_qty, reserved_qty FROM inventory_balances WHERE product_id = $1 AND warehouse_id = $2`,
      [productA, warehouseA],
    );
    expect(balRes.rows[0]).toEqual({ on_hand_qty: 5, reserved_qty: 5 });
    await assertInventoryInvariants();
  });

  it('C2: crossed multi-item orders [A,B] vs [B,A] complete without deadlock or 500', async () => {
    await seedStock(productA, warehouseA, 10);
    await seedStock(productB, warehouseA, 10);

    const requests = Array.from({ length: 20 }, (_, i) => {
      const items =
        i % 2 === 0
          ? [
              { productId: productA, requestedQty: 1 },
              { productId: productB, requestedQty: 1 },
            ]
          : [
              { productId: productB, requestedQty: 1 },
              { productId: productA, requestedQty: 1 },
            ];
      return app.inject({
        method: 'POST',
        url: '/api/v1/withdrawals',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
        payload: { warehouseId: warehouseA, reason: 'Retirada cruzada C2', items },
      });
    });

    const responses = await Promise.all(requests);
    expect(responses.every((r) => r.statusCode === 201 || r.statusCode === 409)).toBe(true);
    expect(responses.filter((r) => r.statusCode === 201)).toHaveLength(10);
    await assertInventoryInvariants();
  });

  it('C3: 5 parallel /complete calls on same RESERVED order succeed exactly once', async () => {
    await seedStock(productA, warehouseA, 5);
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/withdrawals',
      headers: {
        authorization: `Bearer ${adminToken}`,
        'idempotency-key': crypto.randomUUID(),
      },
      payload: {
        warehouseId: warehouseA,
        reason: 'Retirada para dupla conclusão',
        items: [{ productId: productA, requestedQty: 3 }],
      },
    });
    const wrId = createRes.json().withdrawal.id;

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.inject({
          method: 'POST',
          url: `/api/v1/withdrawals/${wrId}/complete`,
          headers: {
            authorization: `Bearer ${adminToken}`,
            'idempotency-key': crypto.randomUUID(),
          },
        }),
      ),
    );

    expect(responses.filter((r) => r.statusCode === 200)).toHaveLength(1);
    expect(
      responses.filter((r) => r.statusCode === 409 && r.json().code === 'INVALID_STATE_TRANSITION'),
    ).toHaveLength(4);

    const outMovs = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM stock_movements WHERE reference_id = $1 AND type = 'OUT'`,
      [wrId],
    );
    expect(outMovs.rows[0].cnt).toBe(1);
    await assertInventoryInvariants();
  });

  it('C4: simultaneous /cancel vs /complete lets exactly one win', async () => {
    await seedStock(productA, warehouseA, 5);
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/withdrawals',
      headers: {
        authorization: `Bearer ${adminToken}`,
        'idempotency-key': crypto.randomUUID(),
      },
      payload: {
        warehouseId: warehouseA,
        reason: 'Corrida cancel vs complete',
        items: [{ productId: productA, requestedQty: 2 }],
      },
    });
    const wrId = createRes.json().withdrawal.id;

    const [cancelRes, completeRes] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/withdrawals/${wrId}/cancel`,
        headers: {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
        payload: { cancellationReason: 'Cancelamento concorrente' },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/withdrawals/${wrId}/complete`,
        headers: {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      }),
    ]);

    const statuses = [cancelRes.statusCode, completeRes.statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    await assertInventoryInvariants();
  });

  it('C5: 5 parallel POST /withdrawals with same Idempotency-Key create only 1 order', async () => {
    await seedStock(productA, warehouseA, 10);
    const sameKey = crypto.randomUUID();
    const payload = {
      warehouseId: warehouseA,
      reason: 'Teste idempotência paralela',
      items: [{ productId: productA, requestedQty: 2 }],
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.inject({
          method: 'POST',
          url: '/api/v1/withdrawals',
          headers: {
            authorization: `Bearer ${adminToken}`,
            'idempotency-key': sameKey,
          },
          payload,
        }),
      ),
    );

    expect(responses.filter((r) => r.statusCode === 201).length).toBeGreaterThanOrEqual(1);
    expect(
      responses.every(
        (r) =>
          r.statusCode === 201 ||
          (r.statusCode === 409 && r.json().code === 'CONCURRENT_REQUEST_IN_PROGRESS'),
      ),
    ).toBe(true);

    const countRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM withdrawal_requests`);
    expect(countRes.rows[0].cnt).toBe(1);
    await assertInventoryInvariants();
  });

  it('C6: bidirectional transfers A->B and B->A run without deadlock and conserve total stock', async () => {
    await seedStock(productA, warehouseA, 10);
    await seedStock(productA, warehouseB, 10);

    const requests = Array.from({ length: 20 }, (_, i) => {
      const fromA = i % 2 === 0;
      return app.inject({
        method: 'POST',
        url: '/api/v1/transfers',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
        payload: {
          productId: productA,
          sourceWarehouseId: fromA ? warehouseA : warehouseB,
          targetWarehouseId: fromA ? warehouseB : warehouseA,
          quantity: 1,
          reason: 'Transferência bidirecional C6',
        },
      });
    });

    const responses = await Promise.all(requests);
    expect(responses.every((r) => r.statusCode === 201)).toBe(true);

    const sumRes = await pool.query(
      `SELECT SUM(on_hand_qty)::int AS total FROM inventory_balances WHERE product_id = $1`,
      [productA],
    );
    expect(sumRes.rows[0].total).toBe(20);
    await assertInventoryInvariants();
  });
});

