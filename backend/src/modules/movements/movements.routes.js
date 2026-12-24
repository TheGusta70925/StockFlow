import crypto from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../db/errors.js';
import { lockInventoryBalances } from '../../db/locks.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { authenticate, authorize } from '../../plugins/auth.js';
import { withIdempotency } from '../../plugins/idempotency.js';
import { assertWarehouseAccess, getAccessibleWarehouseIds } from '../../plugins/warehouseScope.js';
import { recordAuditLog } from '../audit/audit.service.js';

const movementTypeEnum = z.enum(['IN', 'OUT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT']);

const createMovementSchema = z
  .object({
    productId: z.string().uuid(),
    warehouseId: z.string().uuid(),
    type: movementTypeEnum,
    quantity: z.coerce.number().int().min(1).max(1_000_000),
    reason: z.string().trim().max(300).optional(),
    expectedVersion: z.coerce.number().int().min(0).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type !== 'IN' && (!val.reason || val.reason.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Motivo (mínimo 5 caracteres) é obrigatório para saídas e ajustes.',
      });
    }
  });

const transferSchema = z.object({
  productId: z.string().uuid(),
  sourceWarehouseId: z.string().uuid(),
  targetWarehouseId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  reason: z.string().trim().max(300).optional(),
});

const listQuerySchema = z.object({
  productId: z.string().uuid().optional(),
  warehouseId: z.string().uuid().optional(),
  type: z
    .enum(['IN', 'OUT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'TRANSFER_IN', 'TRANSFER_OUT'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function movementsRoutes(app) {
  app.get('/movements', { preHandler: [authenticate] }, async (request) => {
    const query = listQuerySchema.parse(request.query);
    const allowedWarehouses = await getAccessibleWarehouseIds(pool, request.user);

    if (query.warehouseId) {
      await assertWarehouseAccess(pool, request.user, query.warehouseId);
    }

    const conditions = [];
    const params = [];

    if (query.warehouseId) {
      params.push(query.warehouseId);
      conditions.push(`sm.warehouse_id = $${params.length}`);
    } else if (allowedWarehouses !== null) {
      if (allowedWarehouses.length === 0) {
        return { items: [], total: 0, page: query.page, pageSize: query.pageSize };
      }
      params.push(allowedWarehouses);
      conditions.push(`sm.warehouse_id = ANY($${params.length}::uuid[])`);
    }

    if (query.productId) {
      params.push(query.productId);
      conditions.push(`sm.product_id = $${params.length}`);
    }
    if (query.type) {
      params.push(query.type);
      conditions.push(`sm.type = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.pageSize;

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM stock_movements sm ${where}`,
      params,
    );

    const res = await pool.query(
      `SELECT sm.*, p.sku, p.name AS product_name, w.code AS warehouse_code, w.name AS warehouse_name,
              u.name AS performed_by_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       JOIN warehouses w ON w.id = sm.warehouse_id
       JOIN users u ON u.id = sm.performed_by
       ${where}
       ORDER BY sm.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, query.pageSize, offset],
    );

    return {
      items: res.rows.map((r) => ({
        id: r.id,
        productId: r.product_id,
        sku: r.sku,
        productName: r.product_name,
        warehouseId: r.warehouse_id,
        warehouseCode: r.warehouse_code,
        warehouseName: r.warehouse_name,
        type: r.type,
        quantity: r.quantity,
        balanceBefore: r.balance_before,
        balanceAfter: r.balance_after,
        referenceType: r.reference_type,
        referenceId: r.reference_id,
        reason: r.reason,
        performedBy: r.performed_by,
        performedByName: r.performed_by_name,
        createdAt: r.created_at,
      })),
      total: countRes.rows[0]?.total ?? 0,
      page: query.page,
      pageSize: query.pageSize,
    };
  });

  app.post(
    '/movements',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER', 'OPERATOR')] },
    async (request, reply) => {
      const input = createMovementSchema.parse(request.body);

      if (input.type !== 'IN' && request.user.role === 'OPERATOR') {
        throw new AppError({
          statusCode: 403,
          code: 'FORBIDDEN',
          message: 'Operadores podem registrar apenas entradas (IN).',
        });
      }

      return withIdempotency(request, reply, async () => {
        const result = await withTransaction(async (client) => {
          await assertWarehouseAccess(client, request.user, input.warehouseId);

          const prodRes = await client.query(`SELECT id, sku, status FROM products WHERE id = $1`, [
            input.productId,
          ]);
          const product = prodRes.rows[0];
          if (!product) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Produto não encontrado.',
            });
          }
          if (input.type === 'IN' && product.status !== 'ACTIVE') {
            throw new AppError({
              statusCode: 422,
              code: 'UNPROCESSABLE_BUSINESS_RULE',
              message: 'Produto inativo não aceita novas entradas.',
            });
          }

          const whRes = await client.query(`SELECT id, status FROM warehouses WHERE id = $1`, [
            input.warehouseId,
          ]);
          const warehouse = whRes.rows[0];
          if (!warehouse) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Depósito não encontrado.',
            });
          }
          if (warehouse.status !== 'ACTIVE') {
            throw new AppError({
              statusCode: 422,
              code: 'UNPROCESSABLE_BUSINESS_RULE',
              message: 'Depósito inativo não aceita movimentações.',
            });
          }

          const [balance] = await lockInventoryBalances(client, [
            { productId: input.productId, warehouseId: input.warehouseId },
          ]);

          if (input.expectedVersion !== undefined && balance.version !== input.expectedVersion) {
            throw new AppError({
              statusCode: 409,
              code: 'OPTIMISTIC_LOCK_CONFLICT',
              message: 'O saldo foi alterado por outro usuário. Atualize e tente novamente.',
              details: { currentVersion: balance.version, expectedVersion: input.expectedVersion },
            });
          }

          const isInbound = input.type === 'IN' || input.type === 'ADJUSTMENT_IN';
          const availableQty = balance.on_hand_qty - balance.reserved_qty;

          if (!isInbound && availableQty < input.quantity) {
            throw new AppError({
              statusCode: 409,
              code: 'INSUFFICIENT_STOCK',
              message: 'Saldo disponível insuficiente para esta saída.',
              details: {
                items: [
                  {
                    productId: input.productId,
                    sku: product.sku,
                    requestedQty: input.quantity,
                    availableQty,
                  },
                ],
              },
            });
          }

          const balanceBefore = balance.on_hand_qty;
          const balanceAfter = isInbound
            ? balanceBefore + input.quantity
            : balanceBefore - input.quantity;

          const updRes = await client.query(
            `UPDATE inventory_balances
             SET on_hand_qty = $1, version = version + 1, updated_at = NOW()
             WHERE id = $2
             RETURNING on_hand_qty, reserved_qty, version`,
            [balanceAfter, balance.id],
          );

          const movRes = await client.query(
            `INSERT INTO stock_movements (
               product_id, warehouse_id, type, quantity, balance_before, balance_after,
               reference_type, reason, performed_by
             ) VALUES ($1, $2, $3, $4, $5, $6, 'MANUAL', $7, $8)
             RETURNING *`,
            [
              input.productId,
              input.warehouseId,
              input.type,
              input.quantity,
              balanceBefore,
              balanceAfter,
              input.reason ?? null,
              request.user.id,
            ],
          );

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: `MOVEMENT_${input.type}`,
            entityType: 'MOVEMENT',
            entityId: movRes.rows[0].id,
            beforeData: { onHandQty: balanceBefore, version: balance.version },
            afterData: { onHandQty: balanceAfter, version: updRes.rows[0].version },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return {
            movement: {
              id: movRes.rows[0].id,
              productId: input.productId,
              warehouseId: input.warehouseId,
              type: input.type,
              quantity: input.quantity,
              balanceBefore,
              balanceAfter,
              reason: input.reason ?? null,
              createdAt: movRes.rows[0].created_at,
            },
            balance: {
              onHandQty: updRes.rows[0].on_hand_qty,
              reservedQty: updRes.rows[0].reserved_qty,
              availableQty: updRes.rows[0].on_hand_qty - updRes.rows[0].reserved_qty,
              version: updRes.rows[0].version,
            },
          };
        });

        return { statusCode: 201, body: result };
      });
    },
  );

  app.post(
    '/transfers',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER', 'OPERATOR')] },
    async (request, reply) => {
      const input = transferSchema.parse(request.body);

      if (input.sourceWarehouseId === input.targetWarehouseId) {
        throw new AppError({
          statusCode: 422,
          code: 'UNPROCESSABLE_BUSINESS_RULE',
          message: 'Depósito de origem e destino devem ser diferentes.',
        });
      }

      return withIdempotency(request, reply, async () => {
        const result = await withTransaction(async (client) => {
          await assertWarehouseAccess(client, request.user, input.sourceWarehouseId);
          await assertWarehouseAccess(client, request.user, input.targetWarehouseId);

          const prodRes = await client.query(`SELECT id, sku, status FROM products WHERE id = $1`, [
            input.productId,
          ]);
          const product = prodRes.rows[0];
          if (!product) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Produto não encontrado.',
            });
          }
          if (product.status !== 'ACTIVE') {
            throw new AppError({
              statusCode: 422,
              code: 'UNPROCESSABLE_BUSINESS_RULE',
              message: 'Produto inativo não pode ser transferido.',
            });
          }

          const whRes = await client.query(
            `SELECT id, status FROM warehouses WHERE id = ANY($1::uuid[])`,
            [[input.sourceWarehouseId, input.targetWarehouseId]],
          );
          if (whRes.rowCount !== 2) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Um ou mais depósitos não encontrados.',
            });
          }
          if (whRes.rows.some((w) => w.status !== 'ACTIVE')) {
            throw new AppError({
              statusCode: 422,
              code: 'UNPROCESSABLE_BUSINESS_RULE',
              message: 'Ambos os depósitos devem estar ativos para transferência.',
            });
          }

          // Deterministic ordered lock prevents deadlock on simultaneous A->B and B->A
          const balances = await lockInventoryBalances(client, [
            { productId: input.productId, warehouseId: input.sourceWarehouseId },
            { productId: input.productId, warehouseId: input.targetWarehouseId },
          ]);

          const srcBal = balances.find((b) => b.warehouse_id === input.sourceWarehouseId);
          const dstBal = balances.find((b) => b.warehouse_id === input.targetWarehouseId);
          const srcAvailable = srcBal.on_hand_qty - srcBal.reserved_qty;

          if (srcAvailable < input.quantity) {
            throw new AppError({
              statusCode: 409,
              code: 'INSUFFICIENT_STOCK',
              message: 'Saldo disponível insuficiente no depósito de origem.',
              details: {
                items: [
                  {
                    productId: input.productId,
                    sku: product.sku,
                    requestedQty: input.quantity,
                    availableQty: srcAvailable,
                  },
                ],
              },
            });
          }

          const referenceId = crypto.randomUUID();
          const srcAfter = srcBal.on_hand_qty - input.quantity;
          const dstAfter = dstBal.on_hand_qty + input.quantity;

          await client.query(
            `UPDATE inventory_balances SET on_hand_qty = $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
            [srcAfter, srcBal.id],
          );
          await client.query(
            `UPDATE inventory_balances SET on_hand_qty = $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
            [dstAfter, dstBal.id],
          );

          await client.query(
            `INSERT INTO stock_movements (
               product_id, warehouse_id, type, quantity, balance_before, balance_after,
               reference_type, reference_id, reason, performed_by
             ) VALUES
               ($1, $2, 'TRANSFER_OUT', $3, $4, $5, 'TRANSFER', $6, $7, $8),
               ($1, $9, 'TRANSFER_IN', $3, $10, $11, 'TRANSFER', $6, $7, $8)`,
            [
              input.productId,
              input.sourceWarehouseId,
              input.quantity,
              srcBal.on_hand_qty,
              srcAfter,
              referenceId,
              input.reason ?? null,
              request.user.id,
              input.targetWarehouseId,
              dstBal.on_hand_qty,
              dstAfter,
            ],
          );

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: 'TRANSFER_COMPLETED',
            entityType: 'MOVEMENT',
            entityId: referenceId,
            afterData: {
              productId: input.productId,
              sourceWarehouseId: input.sourceWarehouseId,
              targetWarehouseId: input.targetWarehouseId,
              quantity: input.quantity,
            },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return {
            referenceId,
            productId: input.productId,
            sourceWarehouseId: input.sourceWarehouseId,
            targetWarehouseId: input.targetWarehouseId,
            quantity: input.quantity,
            sourceBalanceAfter: srcAfter,
            targetBalanceAfter: dstAfter,
          };
        });

        return { statusCode: 201, body: { transfer: result } };
      });
    },
  );
}

