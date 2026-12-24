import { z } from 'zod';
import { AppError } from '../../db/errors.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { authenticate, authorize } from '../../plugins/auth.js';
import { recordAuditLog } from '../audit/audit.service.js';

const createWarehouseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9_-]+$/.test(v), 'Código deve conter apenas letras maiúsculas, números, _ ou -.'),
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().max(255).nullable().optional(),
  managerIds: z.array(z.string().uuid()).max(50).optional(),
});

const updateWarehouseSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  address: z.string().trim().max(255).nullable().optional(),
});

const statusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

const assignManagersSchema = z.object({
  managerIds: z.array(z.string().uuid()).max(50),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

function getRequestMeta(request) {
  return {
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

function formatWarehouseRow(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    address: row.address ?? null,
    status: row.status,
    managers: Array.isArray(row.managers) ? row.managers : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function syncWarehouseManagers(client, warehouseId, managerIds) {
  const uniqueIds = [...new Set(managerIds)];
  if (uniqueIds.length > 0) {
    const usersRes = await client.query(
      `SELECT id, role FROM users WHERE id = ANY($1::uuid[])`,
      [uniqueIds],
    );
    if (usersRes.rowCount !== uniqueIds.length) {
      throw new AppError({
        statusCode: 404,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Um ou mais gestores informados não existem.',
      });
    }
    const nonManager = usersRes.rows.find((u) => u.role !== 'MANAGER');
    if (nonManager) {
      throw new AppError({
        statusCode: 422,
        code: 'UNPROCESSABLE_BUSINESS_RULE',
        message: 'Apenas usuários com perfil MANAGER podem ser atribuídos a depósitos.',
      });
    }
  }

  await client.query(`DELETE FROM warehouse_managers WHERE warehouse_id = $1`, [warehouseId]);
  for (const managerId of uniqueIds) {
    await client.query(
      `INSERT INTO warehouse_managers (warehouse_id, manager_id)
       VALUES ($1, $2)
       ON CONFLICT (warehouse_id, manager_id) DO NOTHING`,
      [warehouseId, managerId],
    );
  }

  const mgrRes = await client.query(
    `SELECT u.id, u.name, u.email
     FROM warehouse_managers wm
     JOIN users u ON u.id = wm.manager_id
     WHERE wm.warehouse_id = $1
     ORDER BY u.name ASC`,
    [warehouseId],
  );
  return mgrRes.rows;
}

const WAREHOUSE_SELECT = `
  SELECT w.id, w.code, w.name, w.address, w.status, w.created_at, w.updated_at,
         COALESCE(
           (
             SELECT json_agg(json_build_object('id', u.id, 'name', u.name, 'email', u.email) ORDER BY u.name ASC)
             FROM warehouse_managers wm
             JOIN users u ON u.id = wm.manager_id
             WHERE wm.warehouse_id = w.id
           ),
           '[]'::json
         ) AS managers
  FROM warehouses w
`;

export async function warehousesRoutes(app) {
  app.get('/', { preHandler: [authenticate] }, async (request) => {
    const actor = request.user;

    if (actor.role === 'MANAGER') {
      const res = await pool.query(
        `${WAREHOUSE_SELECT}
         WHERE EXISTS (
           SELECT 1 FROM warehouse_managers wm
           WHERE wm.warehouse_id = w.id AND wm.manager_id = $1
         )
         ORDER BY w.name ASC`,
        [actor.id],
      );
      return { items: res.rows.map(formatWarehouseRow) };
    }

    if (actor.role === 'OPERATOR') {
      const res = await pool.query(
        `${WAREHOUSE_SELECT}
         WHERE EXISTS (
           SELECT 1
           FROM users op
           JOIN warehouse_managers wm ON wm.manager_id = op.manager_id
           WHERE op.id = $1 AND wm.warehouse_id = w.id
         )
         ORDER BY w.name ASC`,
        [actor.id],
      );
      return { items: res.rows.map(formatWarehouseRow) };
    }

    const res = await pool.query(`${WAREHOUSE_SELECT} ORDER BY w.name ASC`);
    return { items: res.rows.map(formatWarehouseRow) };
  });

  app.post('/', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const input = createWarehouseSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const created = await withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO warehouses (code, name, address, status)
         VALUES ($1, $2, $3, 'ACTIVE')
         RETURNING id, code, name, address, status, created_at, updated_at`,
        [input.code, input.name, input.address ?? null],
      );

      const warehouse = res.rows[0];
      const managers = input.managerIds?.length
        ? await syncWarehouseManagers(client, warehouse.id, input.managerIds)
        : [];

      await recordAuditLog(client, {
        actorId: request.user.id,
        action: 'WAREHOUSE_CREATED',
        entityType: 'WAREHOUSE',
        entityId: warehouse.id,
        afterData: {
          code: warehouse.code,
          name: warehouse.name,
          managerIds: managers.map((m) => m.id),
        },
        ...meta,
      });

      return formatWarehouseRow({ ...warehouse, managers });
    });

    return reply.status(201).send({ warehouse: created });
  });

  app.patch('/:id', { preHandler: [authenticate, authorize('ADMIN')] }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const input = updateWarehouseSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM warehouses WHERE id = $1 FOR UPDATE`, [
        id,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Depósito não encontrado.',
        });
      }

      const updRes = await client.query(
        `UPDATE warehouses
         SET name = $1, address = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING id, code, name, address, status, created_at, updated_at`,
        [
          input.name ?? existing.name,
          input.address !== undefined ? input.address : existing.address,
          id,
        ],
      );

      const row = updRes.rows[0];
      await recordAuditLog(client, {
        actorId: request.user.id,
        action: 'WAREHOUSE_UPDATED',
        entityType: 'WAREHOUSE',
        entityId: id,
        beforeData: { name: existing.name, address: existing.address },
        afterData: { name: row.name, address: row.address },
        ...meta,
      });

      const mgrRes = await client.query(
        `SELECT u.id, u.name, u.email
         FROM warehouse_managers wm
         JOIN users u ON u.id = wm.manager_id
         WHERE wm.warehouse_id = $1
         ORDER BY u.name ASC`,
        [id],
      );

      return formatWarehouseRow({ ...row, managers: mgrRes.rows });
    });

    return { warehouse: updated };
  });

  app.patch('/:id/status', { preHandler: [authenticate, authorize('ADMIN')] }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const { status } = statusSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM warehouses WHERE id = $1 FOR UPDATE`, [
        id,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Depósito não encontrado.',
        });
      }

      if (status === 'INACTIVE') {
        const balanceRes = await client.query(
          `SELECT 1 FROM inventory_balances
           WHERE warehouse_id = $1 AND (on_hand_qty > 0 OR reserved_qty > 0)
           LIMIT 1`,
          [id],
        );
        if (balanceRes.rowCount > 0) {
          throw new AppError({
            statusCode: 409,
            code: 'ENTITY_HAS_ACTIVE_DEPENDENCIES',
            message: 'Não é possível inativar um depósito com saldo ou reserva ativa.',
          });
        }
      }

      const updRes = await client.query(
        `UPDATE warehouses
         SET status = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, code, name, address, status, created_at, updated_at`,
        [status, id],
      );

      await recordAuditLog(client, {
        actorId: request.user.id,
        action: 'WAREHOUSE_STATUS_CHANGED',
        entityType: 'WAREHOUSE',
        entityId: id,
        beforeData: { status: existing.status },
        afterData: { status },
        ...meta,
      });

      return formatWarehouseRow(updRes.rows[0]);
    });

    return { warehouse: updated };
  });

  app.put('/:id/managers', { preHandler: [authenticate, authorize('ADMIN')] }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const { managerIds } = assignManagersSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM warehouses WHERE id = $1 FOR UPDATE`, [
        id,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Depósito não encontrado.',
        });
      }

      const managers = await syncWarehouseManagers(client, id, managerIds);

      await recordAuditLog(client, {
        actorId: request.user.id,
        action: 'WAREHOUSE_MANAGERS_UPDATED',
        entityType: 'WAREHOUSE',
        entityId: id,
        afterData: { managerIds: managers.map((m) => m.id) },
        ...meta,
      });

      return formatWarehouseRow({ ...existing, managers });
    });

    return { warehouse: result };
  });

  app.delete('/:id', { preHandler: [authenticate, authorize('ADMIN')] }, async (request, reply) => {
    const { id } = idParamSchema.parse(request.params);
    const meta = getRequestMeta(request);

    await withTransaction(async (client) => {
      const existingRes = await client.query(`SELECT * FROM warehouses WHERE id = $1 FOR UPDATE`, [
        id,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Depósito não encontrado.',
        });
      }

      const nonZeroBal = await client.query(
        `SELECT 1 FROM inventory_balances
         WHERE warehouse_id = $1 AND (on_hand_qty > 0 OR reserved_qty > 0)
         LIMIT 1`,
        [id],
      );
      if (nonZeroBal.rowCount > 0) {
        throw new AppError({
          statusCode: 409,
          code: 'ENTITY_HAS_ACTIVE_DEPENDENCIES',
          message: 'Não é possível apagar um depósito com saldo físico ou reserva ativa.',
        });
      }

      const hasMovements = await client.query(
        `SELECT 1 FROM stock_movements WHERE warehouse_id = $1 LIMIT 1`,
        [id],
      );
      const hasWithdrawals = await client.query(
        `SELECT 1 FROM withdrawal_requests WHERE warehouse_id = $1 LIMIT 1`,
        [id],
      );
      if (hasMovements.rowCount > 0 || hasWithdrawals.rowCount > 0) {
        throw new AppError({
          statusCode: 409,
          code: 'ENTITY_HAS_ACTIVE_DEPENDENCIES',
          message: 'Não é possível apagar um depósito com movimentações ou pedidos vinculados.',
        });
      }

      await client.query(`DELETE FROM inventory_balances WHERE warehouse_id = $1`, [id]);
      await client.query(`DELETE FROM warehouses WHERE id = $1`, [id]);

      await recordAuditLog(client, {
        actorId: request.user.id,
        action: 'WAREHOUSE_DELETED',
        entityType: 'WAREHOUSE',
        entityId: id,
        beforeData: { code: existing.code, name: existing.name },
        ...meta,
      });
    });

    return reply.status(204).send();
  });
}

