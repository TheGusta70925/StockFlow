import { describe, expect, it, vi } from 'vitest';
import { AppError, mapPgError } from '../../src/db/errors.js';
import { sortLockPairs } from '../../src/db/locks.js';
import { withTransaction } from '../../src/db/transaction.js';

describe('mapPgError', () => {
  it('maps unique violation (23505) to 409 DUPLICATE_RESOURCE', () => {
    const err = mapPgError({ code: '23505', constraint: 'products_sku_key' });
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('DUPLICATE_RESOURCE');
  });

  it('maps foreign key violation (23503) to 409 ENTITY_HAS_ACTIVE_DEPENDENCIES', () => {
    const err = mapPgError({ code: '23503', constraint: 'products_category_id_fkey' });
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('ENTITY_HAS_ACTIVE_DEPENDENCIES');
  });

  it('maps check violation (23514) on inventory_balances to 409 INSUFFICIENT_STOCK', () => {
    const err = mapPgError({
      code: '23514',
      table: 'inventory_balances',
      constraint: 'chk_inventory_balances_reserved_lte_on_hand',
    });
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('INSUFFICIENT_STOCK');
  });

  it('maps check violation (23514) on other tables to 422 UNPROCESSABLE_BUSINESS_RULE', () => {
    const err = mapPgError({ code: '23514', table: 'products', constraint: 'chk_products_unit' });
    expect(err.statusCode).toBe(422);
    expect(err.code).toBe('UNPROCESSABLE_BUSINESS_RULE');
  });

  it('maps lock_timeout (55P03) and deadlock (40P01) to 503 LOCK_TIMEOUT', () => {
    expect(mapPgError({ code: '55P03' }).statusCode).toBe(503);
    expect(mapPgError({ code: '55P03' }).code).toBe('LOCK_TIMEOUT');
    expect(mapPgError({ code: '40P01' }).statusCode).toBe(503);
    expect(mapPgError({ code: '40P01' }).code).toBe('LOCK_TIMEOUT');
  });

  it('maps ECONNREFUSED to 503 SERVICE_UNAVAILABLE', () => {
    const err = mapPgError({ code: 'ECONNREFUSED' });
    expect(err.statusCode).toBe(503);
    expect(err.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('returns null for unmapped errors', () => {
    expect(mapPgError(new Error('unknown'))).toBeNull();
  });
});

describe('sortLockPairs', () => {
  it('deduplicates and sorts deterministically by productId then warehouseId', () => {
    const sorted = sortLockPairs([
      { productId: 'p2', warehouseId: 'w1' },
      { productId: 'p1', warehouseId: 'w2' },
      { productId: 'p1', warehouseId: 'w1' },
      { productId: 'p1', warehouseId: 'w2' },
    ]);

    expect(sorted).toEqual([
      { productId: 'p1', warehouseId: 'w1' },
      { productId: 'p1', warehouseId: 'w2' },
      { productId: 'p2', warehouseId: 'w1' },
    ]);
  });
});

describe('withTransaction', () => {
  function createMockPool() {
    const queries = [];
    const client = {
      query: vi.fn(async (sql) => {
        queries.push(sql);
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = {
      connect: vi.fn(async () => client),
    };
    return { pool, client, queries };
  }

  it('sets lock_timeout and statement_timeout and commits on success', async () => {
    const { pool, client, queries } = createMockPool();

    const value = await withTransaction(async (c) => {
      await c.query('SELECT 42');
      return 42;
    }, { pool });

    expect(value).toBe(42);
    expect(queries).toEqual([
      'BEGIN',
      "SET LOCAL lock_timeout = '3000ms'",
      "SET LOCAL statement_timeout = '10000ms'",
      'SELECT 42',
      'COMMIT',
    ]);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back and rethrows non-deadlock errors', async () => {
    const { pool, client, queries } = createMockPool();
    const failure = new Error('boom');

    await expect(
      withTransaction(async () => {
        throw failure;
      }, { pool }),
    ).rejects.toBe(failure);

    expect(queries[queries.length - 1]).toBe('ROLLBACK');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('retries automatically on deadlock (40P01) up to maxDeadlockRetries', async () => {
    const { pool, client } = createMockPool();
    let calls = 0;

    const result = await withTransaction(
      async () => {
        calls += 1;
        if (calls < 2) {
          throw Object.assign(new Error('deadlock detected'), { code: '40P01' });
        }
        return 'ok';
      },
      { pool, maxDeadlockRetries: 2 },
    );

    expect(result).toBe('ok');
    expect(calls).toBe(2);
    expect(pool.connect).toHaveBeenCalledTimes(2);
    expect(client.release).toHaveBeenCalledTimes(2);
  });
});

