import { z } from 'zod';
import { AppError } from '../../db/errors.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { authenticate, authorize } from '../../plugins/auth.js';
import { recordAuditLog } from '../audit/audit.service.js';

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(255).nullable().optional(),
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(255).nullable().optional(),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

function formatCategory(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function categoriesRoutes(app) {
  app.get('/', { preHandler: [authenticate] }, async () => {
    const res = await pool.query(`SELECT * FROM categories ORDER BY name ASC`);
    return { items: res.rows.map(formatCategory) };
  });

  app.post(
    '/',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request, reply) => {
      const input = createCategorySchema.parse(request.body);
      const created = await withTransaction(async (client) => {
        const res = await client.query(
          `INSERT INTO categories (name, description)
           VALUES ($1, $2)
           RETURNING *`,
          [input.name, input.description ?? null],
        );
        const cat = formatCategory(res.rows[0]);
        await recordAuditLog(client, {
          actorId: request.user.id,
          action: 'CATEGORY_CREATED',
          entityType: 'CATEGORY',
          entityId: cat.id,
          afterData: { name: cat.name },
          ipAddress: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return cat;
      });
      return reply.status(201).send({ category: created });
    },
  );

  app.patch(
    '/:id',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const input = updateCategorySchema.parse(request.body);

      const updated = await withTransaction(async (client) => {
        const existingRes = await client.query(
          `SELECT * FROM categories WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new AppError({
            statusCode: 404,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Categoria não encontrada.',
          });
        }

        const res = await client.query(
          `UPDATE categories
           SET name = $1, description = $2, updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [
            input.name ?? existing.name,
            input.description !== undefined ? input.description : existing.description,
            id,
          ],
        );
        const cat = formatCategory(res.rows[0]);
        await recordAuditLog(client, {
          actorId: request.user.id,
          action: 'CATEGORY_UPDATED',
          entityType: 'CATEGORY',
          entityId: id,
          beforeData: { name: existing.name },
          afterData: { name: cat.name },
          ipAddress: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return cat;
      });

      return { category: updated };
    },
  );

  app.delete(
    '/:id',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request, reply) => {
      const { id } = idParamSchema.parse(request.params);

      await withTransaction(async (client) => {
        const existingRes = await client.query(
          `SELECT * FROM categories WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new AppError({
            statusCode: 404,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Categoria não encontrada.',
          });
        }

        const linkedRes = await client.query(
          `SELECT 1 FROM products WHERE category_id = $1 LIMIT 1`,
          [id],
        );
        if (linkedRes.rowCount > 0) {
          throw new AppError({
            statusCode: 409,
            code: 'ENTITY_HAS_ACTIVE_DEPENDENCIES',
            message: 'Não é possível excluir uma categoria com produtos vinculados.',
          });
        }

        await client.query(`DELETE FROM categories WHERE id = $1`, [id]);
        await recordAuditLog(client, {
          actorId: request.user.id,
          action: 'CATEGORY_DELETED',
          entityType: 'CATEGORY',
          entityId: id,
          beforeData: { name: existing.name },
          ipAddress: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        });
      });

      return reply.status(204).send();
    },
  );
}

