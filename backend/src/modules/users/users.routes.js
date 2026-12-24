import argon2 from 'argon2';
import { z } from 'zod';
import { AppError } from '../../db/errors.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { authenticate, authorize } from '../../plugins/auth.js';
import { recordAuditLog } from '../audit/audit.service.js';

const roleEnum = z.enum(['ADMIN', 'MANAGER', 'OPERATOR', 'VIEWER']);
const statusEnum = z.enum(['ACTIVE', 'INACTIVE']);

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().min(5).max(254).email().transform((v) => v.toLowerCase()),
  password: z.string().min(8).max(128),
  role: roleEnum.optional(),
  managerId: z.string().uuid().nullable().optional(),
  warehouseIds: z.array(z.string().uuid()).max(50).optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().min(5).max(254).email().transform((v) => v.toLowerCase()).optional(),
  password: z.string().min(8).max(128).optional(),
  role: roleEnum.optional(),
  managerId: z.string().uuid().nullable().optional(),
  warehouseIds: z.array(z.string().uuid()).max(50).optional(),
});

const statusSchema = z.object({
  status: statusEnum,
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

async function hashPassword(password) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function assertWarehousesExist(client, warehouseIds) {
  const uniqueIds = [...new Set(warehouseIds)];
  if (uniqueIds.length === 0) return [];
  const res = await client.query(
    `SELECT id FROM warehouses WHERE id = ANY($1::uuid[])`,
    [uniqueIds],
  );
  if (res.rowCount !== uniqueIds.length) {
    throw new AppError({
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Um ou mais depósitos informados não existem.',
    });
  }
  return uniqueIds;
}

async function assertManagerExists(client, managerId) {
  if (!managerId) return;
  const res = await client.query(
    `SELECT id, role FROM users WHERE id = $1`,
    [managerId],
  );
  if (!res.rows[0]) {
    throw new AppError({
      statusCode: 404,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Gestor informado não encontrado.',
    });
  }
  if (res.rows[0].role !== 'MANAGER') {
    throw new AppError({
      statusCode: 422,
      code: 'UNPROCESSABLE_BUSINESS_RULE',
      message: 'O usuário responsável deve possuir perfil MANAGER.',
    });
  }
}

async function syncManagerWarehouses(client, managerId, warehouseIds) {
  const uniqueIds = await assertWarehousesExist(client, warehouseIds);
  await client.query(`DELETE FROM warehouse_managers WHERE manager_id = $1`, [managerId]);
  for (const warehouseId of uniqueIds) {
    await client.query(
      `INSERT INTO warehouse_managers (warehouse_id, manager_id)
       VALUES ($1, $2)
       ON CONFLICT (warehouse_id, manager_id) DO NOTHING`,
      [warehouseId, managerId],
    );
  }
  return uniqueIds;
}

async function ensureNotLastActiveAdmin(client, targetUser, nextRole, nextStatus) {
  if (targetUser.role !== 'ADMIN' || targetUser.status !== 'ACTIVE') return;
  if (nextRole === 'ADMIN' && nextStatus === 'ACTIVE') return;

  const countRes = await client.query(
    `SELECT COUNT(*)::int AS total
     FROM users
     WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id <> $1`,
    [targetUser.id],
  );
  if ((countRes.rows[0]?.total ?? 0) === 0) {
    throw new AppError({
      statusCode: 422,
      code: 'UNPROCESSABLE_BUSINESS_RULE',
      message: 'Não é permitido inativar ou rebaixar o último administrador ativo.',
    });
  }
}

function formatUserRow(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    managerId: row.manager_id ?? null,
    warehouseIds: Array.isArray(row.warehouse_ids) ? row.warehouse_ids : [],
    operatorCount: Number(row.operator_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function usersRoutes(app) {
  const guard = [authenticate, authorize('ADMIN', 'MANAGER')];

  app.get('/', { preHandler: guard }, async (request) => {
    const actor = request.user;

    if (actor.role === 'MANAGER') {
      const res = await pool.query(
        `SELECT u.id, u.name, u.email, u.role, u.status, u.manager_id, u.created_at, u.updated_at,
                '[]'::json AS warehouse_ids,
                0 AS operator_count
         FROM users u
         WHERE u.role = 'OPERATOR' AND u.manager_id = $1
         ORDER BY u.created_at DESC`,
        [actor.id],
      );
      return { items: res.rows.map(formatUserRow) };
    }

    const res = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.status, u.manager_id, u.created_at, u.updated_at,
              COALESCE(
                (SELECT json_agg(wm.warehouse_id) FROM warehouse_managers wm WHERE wm.manager_id = u.id),
                '[]'::json
              ) AS warehouse_ids,
              (SELECT COUNT(*)::int FROM users op WHERE op.manager_id = u.id AND op.role = 'OPERATOR') AS operator_count
       FROM users u
       ORDER BY u.created_at DESC`,
    );

    return { items: res.rows.map(formatUserRow) };
  });

  app.post('/', { preHandler: guard }, async (request, reply) => {
    const actor = request.user;
    const input = createUserSchema.parse(request.body);
    const meta = getRequestMeta(request);

    let targetRole = input.role;
    let targetManagerId = input.managerId ?? null;
    let requestedWarehouses = input.warehouseIds ?? [];

    if (actor.role === 'MANAGER') {
      if (targetRole && targetRole !== 'OPERATOR') {
        throw new AppError({
          statusCode: 403,
          code: 'FORBIDDEN',
          message: 'Gestores podem criar apenas contas de Operador.',
        });
      }
      targetRole = 'OPERATOR';
      targetManagerId = actor.id;
      requestedWarehouses = [];
    } else if (!targetRole) {
      throw new AppError({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Informe o perfil do usuário.',
      });
    }

    const passwordHash = await hashPassword(input.password);

    const created = await withTransaction(async (client) => {
      if (targetRole === 'OPERATOR' && targetManagerId) {
        await assertManagerExists(client, targetManagerId);
      } else if (targetRole !== 'OPERATOR') {
        targetManagerId = null;
      }

      const insertRes = await client.query(
        `INSERT INTO users (name, email, password_hash, role, status, manager_id)
         VALUES ($1, $2, $3, $4, 'ACTIVE', $5)
         RETURNING id, name, email, role, status, manager_id, created_at, updated_at`,
        [input.name, input.email, passwordHash, targetRole, targetManagerId],
      );

      const newUser = insertRes.rows[0];
      let assignedWarehouses = [];

      if (targetRole === 'MANAGER' && requestedWarehouses.length > 0) {
        assignedWarehouses = await syncManagerWarehouses(client, newUser.id, requestedWarehouses);
      }

      await recordAuditLog(client, {
        actorId: actor.id,
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: newUser.id,
        afterData: {
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          managerId: newUser.manager_id,
          warehouseIds: assignedWarehouses,
        },
        ...meta,
      });

      return formatUserRow({
        ...newUser,
        warehouse_ids: assignedWarehouses,
        operator_count: 0,
      });
    });

    return reply.status(201).send({ user: created });
  });

  app.patch('/:id', { preHandler: guard }, async (request) => {
    const actor = request.user;
    const { id } = idParamSchema.parse(request.params);
    const input = updateUserSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `SELECT id, name, email, role, status, manager_id, created_at, updated_at
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [id],
      );

      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Usuário não encontrado.',
        });
      }

      if (actor.role === 'MANAGER') {
        if (existing.role !== 'OPERATOR' || existing.manager_id !== actor.id) {
          throw new AppError({
            statusCode: 403,
            code: 'FORBIDDEN',
            message: 'Você só pode gerenciar operadores vinculados a você.',
          });
        }
        if (input.role && input.role !== 'OPERATOR') {
          throw new AppError({
            statusCode: 403,
            code: 'FORBIDDEN',
            message: 'Gestores não podem alterar o perfil do usuário.',
          });
        }
      }

      const nextName = input.name ?? existing.name;
      const nextEmail = input.email ?? existing.email;
      const nextRole = actor.role === 'ADMIN' ? (input.role ?? existing.role) : existing.role;
      let nextManagerId =
        actor.role === 'ADMIN' && input.managerId !== undefined
          ? input.managerId
          : existing.manager_id;

      if (nextRole !== 'OPERATOR') {
        nextManagerId = null;
      } else if (nextManagerId) {
        await assertManagerExists(client, nextManagerId);
      }

      await ensureNotLastActiveAdmin(client, existing, nextRole, existing.status);

      let newPasswordHash = null;
      if (input.password) {
        newPasswordHash = await hashPassword(input.password);
      }

      const updRes = await client.query(
        `UPDATE users
         SET name = $1,
             email = $2,
             role = $3,
             manager_id = $4,
             password_hash = COALESCE($5, password_hash),
             updated_at = NOW()
         WHERE id = $6
         RETURNING id, name, email, role, status, manager_id, created_at, updated_at`,
        [nextName, nextEmail, nextRole, nextManagerId, newPasswordHash, id],
      );

      let assignedWarehouses = [];
      if (actor.role === 'ADMIN' && nextRole === 'MANAGER' && input.warehouseIds !== undefined) {
        assignedWarehouses = await syncManagerWarehouses(client, id, input.warehouseIds);
      } else if (nextRole === 'MANAGER') {
        const wmRes = await client.query(
          `SELECT warehouse_id FROM warehouse_managers WHERE manager_id = $1`,
          [id],
        );
        assignedWarehouses = wmRes.rows.map((r) => r.warehouse_id);
      }

      const row = updRes.rows[0];
      await recordAuditLog(client, {
        actorId: actor.id,
        action: 'USER_UPDATED',
        entityType: 'USER',
        entityId: id,
        beforeData: { name: existing.name, email: existing.email, role: existing.role },
        afterData: {
          name: row.name,
          email: row.email,
          role: row.role,
          managerId: row.manager_id,
          warehouseIds: assignedWarehouses,
        },
        ...meta,
      });

      return formatUserRow({
        ...row,
        warehouse_ids: assignedWarehouses,
      });
    });

    return { user: updated };
  });

  app.patch('/:id/status', { preHandler: guard }, async (request) => {
    const actor = request.user;
    const { id } = idParamSchema.parse(request.params);
    const { status } = statusSchema.parse(request.body);
    const meta = getRequestMeta(request);

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `SELECT id, name, email, role, status, manager_id
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [id],
      );

      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError({
          statusCode: 404,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Usuário não encontrado.',
        });
      }

      if (actor.role === 'MANAGER' && (existing.role !== 'OPERATOR' || existing.manager_id !== actor.id)) {
        throw new AppError({
          statusCode: 403,
          code: 'FORBIDDEN',
          message: 'Você só pode gerenciar operadores vinculados a você.',
        });
      }

      await ensureNotLastActiveAdmin(client, existing, existing.role, status);

      const updRes = await client.query(
        `UPDATE users
         SET status = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, name, email, role, status, manager_id, created_at, updated_at`,
        [status, id],
      );

      if (status === 'INACTIVE') {
        await client.query(
          `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [id],
        );
      }

      await recordAuditLog(client, {
        actorId: actor.id,
        action: 'USER_STATUS_CHANGED',
        entityType: 'USER',
        entityId: id,
        beforeData: { status: existing.status },
        afterData: { status },
        ...meta,
      });

      return formatUserRow(updRes.rows[0]);
    });

    return { user: updated };
  });
}

