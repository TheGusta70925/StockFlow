import { z } from 'zod';
import { AppError } from '../../db/errors.js';
import { lockInventoryBalances } from '../../db/locks.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { authenticate, authorize } from '../../plugins/auth.js';
import { withIdempotency } from '../../plugins/idempotency.js';
import { assertWarehouseAccess, getAccessibleWarehouseIds } from '../../plugins/warehouseScope.js';
import { recordAuditLog } from '../audit/audit.service.js';

const createWithdrawalSchema = z.object({
  warehouseId: z.string().uuid(),
  reason: z.string().trim().min(5).max(300),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        requestedQty: z.coerce.number().int().min(1).max(1_000_000),
      }),
    )
    .min(1)
    .max(50)
    .refine(
      (items) => new Set(items.map((i) => i.productId)).size === items.length,
      'Não é permitido repetir o mesmo produto no mesmo pedido.',
    ),
});

const cancelSchema = z.object({
  cancellationReason: z.string().trim().min(5).max(300),
});

const rejectSchema = z.object({
  rejectionReason: z.string().trim().min(5).max(300),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

const listQuerySchema = z.object({
  warehouseId: z.string().uuid().optional(),
  status: z
    .enum(['PENDING_APPROVAL', 'RESERVED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'])
    .optional(),
});

async function nextWithdrawalCode(client) {
  const res = await client.query(`SELECT nextval('withdrawal_code_seq') AS seq`);
  const year = new Date().getUTCFullYear();
  const padded = String(res.rows[0].seq).padStart(6, '0');
  return `RET-${year}-${padded}`;
}

async function reserveItemsOrThrow(client, warehouseId, items) {
  const productIds = items.map((i) => i.productId);
  const prodRes = await client.query(
    `SELECT id, sku, status FROM products WHERE id = ANY($1::uuid[])`,
    [productIds],
  );
  if (prodRes.rowCount !== productIds.length) {
    throw new AppError({
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Um ou mais produtos não encontrados.',
    });
  }
  const prodMap = new Map(prodRes.rows.map((p) => [p.id, p]));
  for (const p of prodRes.rows) {
    if (p.status !== 'ACTIVE') {
      throw new AppError({
        statusCode: 422,
        code: 'UNPROCESSABLE_BUSINESS_RULE',
        message: `Produto ${p.sku} está inativo e não pode ser reservado.`,
      });
    }
  }

  const pairs = items.map((i) => ({ productId: i.productId, warehouseId }));
  const balances = await lockInventoryBalances(client, pairs);
  const balMap = new Map(balances.map((b) => [b.product_id, b]));

  const insufficient = [];
  for (const item of items) {
    const bal = balMap.get(item.productId);
    const availableQty = bal.on_hand_qty - bal.reserved_qty;
    if (availableQty < item.requestedQty) {
      insufficient.push({
        productId: item.productId,
        sku: prodMap.get(item.productId)?.sku,
        requestedQty: item.requestedQty,
        availableQty,
      });
    }
  }

  if (insufficient.length > 0) {
    throw new AppError({
      statusCode: 409,
      code: 'INSUFFICIENT_STOCK',
      message: 'Saldo disponível insuficiente para um ou mais itens do pedido.',
      details: { items: insufficient },
    });
  }

  // Deterministic update order
  const sortedItems = [...items].sort((a, b) => a.productId.localeCompare(b.productId));
  for (const item of sortedItems) {
    const bal = balMap.get(item.productId);
    await client.query(
      `UPDATE inventory_balances
       SET reserved_qty = reserved_qty + $1, version = version + 1, updated_at = NOW()
       WHERE id = $2`,
      [item.requestedQty, bal.id],
    );
  }
}

function formatWithdrawal(row, items = []) {
  return {
    id: row.id,
    code: row.code,
    warehouseId: row.warehouse_id,
    warehouseName: row.warehouse_name ?? null,
    requesterId: row.requester_id,
    requesterName: row.requester_name ?? null,
    approvedBy: row.approved_by ?? null,
    rejectedBy: row.rejected_by ?? null,
    completedBy: row.completed_by ?? null,
    cancelledBy: row.cancelled_by ?? null,
    status: row.status,
    reason: row.reason,
    cancellationReason: row.cancellation_reason ?? null,
    rejectionReason: row.rejection_reason ?? null,
    expiresAt: row.expires_at ?? null,
    completedAt: row.completed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  };
}

export async function withdrawalsRoutes(app) {
  app.get('/', { preHandler: [authenticate] }, async (request) => {
    const query = listQuerySchema.parse(request.query);
    const allowedWarehouses = await getAccessibleWarehouseIds(pool, request.user);

    if (query.warehouseId) {
      await assertWarehouseAccess(pool, request.user, query.warehouseId);
    }

    const conditions = [];
    const params = [];

    if (query.warehouseId) {
      params.push(query.warehouseId);
      conditions.push(`wr.warehouse_id = $${params.length}`);
    } else if (allowedWarehouses !== null) {
      if (allowedWarehouses.length === 0) {
        return { items: [] };
      }
      params.push(allowedWarehouses);
      conditions.push(`wr.warehouse_id = ANY($${params.length}::uuid[])`);
    }

    if (query.status) {
      params.push(query.status);
      conditions.push(`wr.status = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await pool.query(
      `SELECT wr.*, w.name AS warehouse_name, u.name AS requester_name,
              (SELECT COUNT(*)::int FROM withdrawal_request_items wri WHERE wri.withdrawal_request_id = wr.id) AS item_count
       FROM withdrawal_requests wr
       JOIN warehouses w ON w.id = wr.warehouse_id
       JOIN users u ON u.id = wr.requester_id
       ${where}
       ORDER BY wr.created_at DESC`,
      params,
    );

    return {
      items: res.rows.map((r) => ({
        ...formatWithdrawal(r),
        itemCount: r.item_count,
      })),
    };
  });

  app.get('/:id', { preHandler: [authenticate] }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const wrRes = await pool.query(
      `SELECT wr.*, w.name AS warehouse_name, u.name AS requester_name
       FROM withdrawal_requests wr
       JOIN warehouses w ON w.id = wr.warehouse_id
       JOIN users u ON u.id = wr.requester_id
       WHERE wr.id = $1`,
      [id],
    );
    const wr = wrRes.rows[0];
    if (!wr) {
      throw new AppError({
        statusCode: 404,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pedido de retirada não encontrado.',
      });
    }

    await assertWarehouseAccess(pool, request.user, wr.warehouse_id);

    const itemsRes = await pool.query(
      `SELECT wri.product_id, p.sku, p.name AS product_name, p.unit, wri.requested_qty
       FROM withdrawal_request_items wri
       JOIN products p ON p.id = wri.product_id
       WHERE wri.withdrawal_request_id = $1
       ORDER BY p.name ASC`,
      [id],
    );

    return {
      withdrawal: formatWithdrawal(
        wr,
        itemsRes.rows.map((i) => ({
          productId: i.product_id,
          sku: i.sku,
          productName: i.product_name,
          unit: i.unit,
          requestedQty: i.requested_qty,
        })),
      ),
    };
  });

  app.post(
    '/',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER', 'OPERATOR')] },
    async (request, reply) => {
      const input = createWithdrawalSchema.parse(request.body);

      return withIdempotency(request, reply, async () => {
        const created = await withTransaction(async (client) => {
          await assertWarehouseAccess(client, request.user, input.warehouseId);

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
              message: 'Depósito inativo não aceita pedidos de retirada.',
            });
          }

          const isOperator = request.user.role === 'OPERATOR';
          if (!isOperator) {
            await reserveItemsOrThrow(client, input.warehouseId, input.items);
          }

          const code = await nextWithdrawalCode(client);
          const initialStatus = isOperator ? 'PENDING_APPROVAL' : 'RESERVED';
          const approvedBy = isOperator ? null : request.user.id;
          const expiresSql = isOperator ? 'NULL' : "NOW() + INTERVAL '24 hours'";

          const wrRes = await client.query(
            `INSERT INTO withdrawal_requests (
               code, warehouse_id, requester_id, approved_by, status, reason, expires_at
             ) VALUES ($1, $2, $3, $4, $5, $6, ${expiresSql})
             RETURNING *`,
            [code, input.warehouseId, request.user.id, approvedBy, initialStatus, input.reason],
          );

          const wr = wrRes.rows[0];
          for (const item of input.items) {
            await client.query(
              `INSERT INTO withdrawal_request_items (withdrawal_request_id, product_id, requested_qty)
               VALUES ($1, $2, $3)`,
              [wr.id, item.productId, item.requestedQty],
            );
          }

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: 'WITHDRAWAL_CREATED',
            entityType: 'WITHDRAWAL_REQUEST',
            entityId: wr.id,
            afterData: { code: wr.code, status: wr.status, itemsCount: input.items.length },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return formatWithdrawal(wr, input.items);
        });

        return { statusCode: 201, body: { withdrawal: created } };
      });
    },
  );

  app.post(
    '/:id/approve',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);

      return withIdempotency(request, reply, async () => {
        const updated = await withTransaction(async (client) => {
          const wrRes = await client.query(
            `SELECT * FROM withdrawal_requests WHERE id = $1 FOR UPDATE`,
            [id],
          );
          const wr = wrRes.rows[0];
          if (!wr) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pedido de retirada não encontrado.',
            });
          }

          await assertWarehouseAccess(client, request.user, wr.warehouse_id);

          if (wr.status !== 'PENDING_APPROVAL') {
            throw new AppError({
              statusCode: 409,
              code: 'INVALID_STATE_TRANSITION',
              message: `Pedido não pode ser aprovado no status atual (${wr.status}).`,
            });
          }

          const itemsRes = await client.query(
            `SELECT product_id, requested_qty
             FROM withdrawal_request_items
             WHERE withdrawal_request_id = $1
             ORDER BY product_id ASC`,
            [id],
          );
          const items = itemsRes.rows.map((r) => ({
            productId: r.product_id,
            requestedQty: r.requested_qty,
          }));

          const balances = await lockInventoryBalances(
            client,
            items.map((i) => ({ productId: i.productId, warehouseId: wr.warehouse_id })),
          );
          const balMap = new Map(balances.map((b) => [b.product_id, b]));

          const insufficient = [];
          for (const item of items) {
            const bal = balMap.get(item.productId);
            const availableQty = bal ? bal.on_hand_qty - bal.reserved_qty : 0;
            if (!bal || availableQty < item.requestedQty) {
              insufficient.push({
                productId: item.productId,
                requestedQty: item.requestedQty,
                availableQty,
              });
            }
          }

          if (insufficient.length > 0) {
            throw new AppError({
              statusCode: 409,
              code: 'INSUFFICIENT_STOCK',
              message: 'Saldo disponível insuficiente para um ou mais itens do pedido.',
              details: { items: insufficient },
            });
          }

          for (const item of items) {
            const bal = balMap.get(item.productId);
            const balanceBefore = bal.on_hand_qty;
            const balanceAfter = balanceBefore - item.requestedQty;

            await client.query(
              `UPDATE inventory_balances
               SET on_hand_qty = on_hand_qty - $1,
                   version = version + 1,
                   updated_at = NOW()
               WHERE id = $2`,
              [item.requestedQty, bal.id],
            );

            await client.query(
              `INSERT INTO stock_movements (
                 product_id, warehouse_id, type, quantity, balance_before, balance_after,
                 reference_type, reference_id, reason, performed_by
               ) VALUES ($1, $2, 'OUT', $3, $4, $5, 'WITHDRAWAL_REQUEST', $6, $7, $8)`,
              [
                item.productId,
                wr.warehouse_id,
                item.requestedQty,
                balanceBefore,
                balanceAfter,
                wr.id,
                wr.reason,
                request.user.id,
              ],
            );
          }

          const updRes = await client.query(
            `UPDATE withdrawal_requests
             SET status = 'COMPLETED',
                 approved_by = $1,
                 completed_by = $1,
                 completed_at = NOW(),
                 updated_at = NOW()
             WHERE id = $2
             RETURNING *`,
            [request.user.id, id],
          );

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: 'WITHDRAWAL_APPROVED',
            entityType: 'WITHDRAWAL_REQUEST',
            entityId: id,
            beforeData: { status: wr.status },
            afterData: { status: 'COMPLETED' },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return formatWithdrawal(updRes.rows[0], items);
        });

        return { statusCode: 200, body: { withdrawal: updated } };
      });
    },
  );

  app.post(
    '/:id/reject',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const { rejectionReason } = rejectSchema.parse(request.body);

      return withIdempotency(request, reply, async () => {
        const updated = await withTransaction(async (client) => {
          const wrRes = await client.query(
            `SELECT * FROM withdrawal_requests WHERE id = $1 FOR UPDATE`,
            [id],
          );
          const wr = wrRes.rows[0];
          if (!wr) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pedido de retirada não encontrado.',
            });
          }

          await assertWarehouseAccess(client, request.user, wr.warehouse_id);

          if (wr.status !== 'PENDING_APPROVAL') {
            throw new AppError({
              statusCode: 409,
              code: 'INVALID_STATE_TRANSITION',
              message: `Pedido não pode ser rejeitado no status atual (${wr.status}).`,
            });
          }

          const updRes = await client.query(
            `UPDATE withdrawal_requests
             SET status = 'REJECTED',
                 rejected_by = $1,
                 rejection_reason = $2,
                 updated_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [request.user.id, rejectionReason, id],
          );

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: 'WITHDRAWAL_REJECTED',
            entityType: 'WITHDRAWAL_REQUEST',
            entityId: id,
            beforeData: { status: wr.status },
            afterData: { status: 'REJECTED', rejectionReason },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return formatWithdrawal(updRes.rows[0]);
        });

        return { statusCode: 200, body: { withdrawal: updated } };
      });
    },
  );

  app.post(
    '/:id/complete',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER', 'OPERATOR')] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);

      return withIdempotency(request, reply, async () => {
        const updated = await withTransaction(async (client) => {
          const wrRes = await client.query(
            `SELECT * FROM withdrawal_requests WHERE id = $1 FOR UPDATE`,
            [id],
          );
          const wr = wrRes.rows[0];
          if (!wr) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pedido de retirada não encontrado.',
            });
          }

          await assertWarehouseAccess(client, request.user, wr.warehouse_id);

          if (wr.status !== 'RESERVED') {
            throw new AppError({
              statusCode: 409,
              code: 'INVALID_STATE_TRANSITION',
              message: `Pedido não pode ser concluído no status atual (${wr.status}).`,
            });
          }

          const itemsRes = await client.query(
            `SELECT product_id, requested_qty
             FROM withdrawal_request_items
             WHERE withdrawal_request_id = $1
             ORDER BY product_id ASC`,
            [id],
          );
          const items = itemsRes.rows.map((r) => ({
            productId: r.product_id,
            requestedQty: r.requested_qty,
          }));

          const balances = await lockInventoryBalances(
            client,
            items.map((i) => ({ productId: i.productId, warehouseId: wr.warehouse_id })),
          );
          const balMap = new Map(balances.map((b) => [b.product_id, b]));

          for (const item of items) {
            const bal = balMap.get(item.productId);
            const balanceBefore = bal.on_hand_qty;
            const balanceAfter = balanceBefore - item.requestedQty;

            await client.query(
              `UPDATE inventory_balances
               SET on_hand_qty = on_hand_qty - $1,
                   reserved_qty = reserved_qty - $1,
                   version = version + 1,
                   updated_at = NOW()
               WHERE id = $2`,
              [item.requestedQty, bal.id],
            );

            await client.query(
              `INSERT INTO stock_movements (
                 product_id, warehouse_id, type, quantity, balance_before, balance_after,
                 reference_type, reference_id, reason, performed_by
               ) VALUES ($1, $2, 'OUT', $3, $4, $5, 'WITHDRAWAL_REQUEST', $6, $7, $8)`,
              [
                item.productId,
                wr.warehouse_id,
                item.requestedQty,
                balanceBefore,
                balanceAfter,
                wr.id,
                wr.reason,
                request.user.id,
              ],
            );
          }

          const updRes = await client.query(
            `UPDATE withdrawal_requests
             SET status = 'COMPLETED',
                 completed_by = $1,
                 completed_at = NOW(),
                 updated_at = NOW()
             WHERE id = $2
             RETURNING *`,
            [request.user.id, id],
          );

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: 'WITHDRAWAL_COMPLETED',
            entityType: 'WITHDRAWAL_REQUEST',
            entityId: id,
            beforeData: { status: wr.status },
            afterData: { status: 'COMPLETED' },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return formatWithdrawal(updRes.rows[0], items);
        });

        return { statusCode: 200, body: { withdrawal: updated } };
      });
    },
  );

  app.post(
    '/:id/cancel',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER', 'OPERATOR')] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);
      const { cancellationReason } = cancelSchema.parse(request.body);

      return withIdempotency(request, reply, async () => {
        const updated = await withTransaction(async (client) => {
          const wrRes = await client.query(
            `SELECT * FROM withdrawal_requests WHERE id = $1 FOR UPDATE`,
            [id],
          );
          const wr = wrRes.rows[0];
          if (!wr) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Pedido de retirada não encontrado.',
            });
          }

          await assertWarehouseAccess(client, request.user, wr.warehouse_id);

          if (request.user.role === 'OPERATOR' && wr.requester_id !== request.user.id) {
            throw new AppError({
              statusCode: 403,
              code: 'FORBIDDEN',
              message: 'Operadores podem cancelar apenas os próprios pedidos.',
            });
          }

          if (wr.status !== 'PENDING_APPROVAL' && wr.status !== 'RESERVED') {
            throw new AppError({
              statusCode: 409,
              code: 'INVALID_STATE_TRANSITION',
              message: `Pedido não pode ser cancelado no status atual (${wr.status}).`,
            });
          }

          if (wr.status === 'RESERVED') {
            const itemsRes = await client.query(
              `SELECT product_id, requested_qty
               FROM withdrawal_request_items
               WHERE withdrawal_request_id = $1
               ORDER BY product_id ASC`,
              [id],
            );
            const items = itemsRes.rows.map((r) => ({
              productId: r.product_id,
              requestedQty: r.requested_qty,
            }));

            const balances = await lockInventoryBalances(
              client,
              items.map((i) => ({ productId: i.productId, warehouseId: wr.warehouse_id })),
            );
            const balMap = new Map(balances.map((b) => [b.product_id, b]));

            for (const item of items) {
              const bal = balMap.get(item.productId);
              await client.query(
                `UPDATE inventory_balances
                 SET reserved_qty = reserved_qty - $1, version = version + 1, updated_at = NOW()
                 WHERE id = $2`,
                [item.requestedQty, bal.id],
              );
            }
          }

          const updRes = await client.query(
            `UPDATE withdrawal_requests
             SET status = 'CANCELLED',
                 cancelled_by = $1,
                 cancellation_reason = $2,
                 updated_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [request.user.id, cancellationReason, id],
          );

          await recordAuditLog(client, {
            actorId: request.user.id,
            action: 'WITHDRAWAL_CANCELLED',
            entityType: 'WITHDRAWAL_REQUEST',
            entityId: id,
            beforeData: { status: wr.status },
            afterData: { status: 'CANCELLED', cancellationReason },
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return formatWithdrawal(updRes.rows[0]);
        });

        return { statusCode: 200, body: { withdrawal: updated } };
      });
    },
  );
}

