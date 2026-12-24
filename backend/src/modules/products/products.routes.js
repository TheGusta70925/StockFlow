import { z } from 'zod';
import { AppError } from '../../db/errors.js';
import { pool } from '../../db/pool.js';
import { withTransaction } from '../../db/transaction.js';
import { authenticate, authorize } from '../../plugins/auth.js';
import { assertWarehouseAccess, getAccessibleWarehouseIds } from '../../plugins/warehouseScope.js';
import { recordAuditLog } from '../audit/audit.service.js';

const unitEnum = z.enum(['UN', 'CX', 'PCT', 'KG', 'L']);
const statusEnum = z.enum(['ACTIVE', 'INACTIVE']);

const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9._-]+$/.test(v), 'SKU inválido.'),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  categoryId: z.string().uuid(),
  unit: unitEnum,
  minStock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  warehouseId: z.string().uuid().optional(),
});

const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  categoryId: z.string().uuid().optional(),
  unit: unitEnum.optional(),
  minStock: z.coerce.number().int().min(0).max(1_000_000).optional(),
});

const statusSchema = z.object({
  status: statusEnum,
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.string().uuid().optional(),
  status: statusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

function formatProduct(row) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description ?? null,
    categoryId: row.category_id,
    categoryName: row.category_name ?? null,
    unit: row.unit,
    minStock: row.min_stock,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function productsRoutes(app) {
  app.get('/', { preHandler: [authenticate] }, async (request) => {
    const query = listQuerySchema.parse(request.query);
    const conditions = [];
    const params = [];

    if (query.search) {
      params.push(`%${query.search}%`);
      conditions.push(`(p.sku ILIKE $${params.length} OR p.name ILIKE $${params.length})`);
    }
    if (query.categoryId) {
      params.push(query.categoryId);
      conditions.push(`p.category_id = $${params.length}`);
    }
    if (query.status) {
      params.push(query.status);
      conditions.push(`p.status = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (query.page - 1) * query.pageSize;

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM products p ${where}`,
      params,
    );

    const res = await pool.query(
      `SELECT p.*, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${where}
       ORDER BY p.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, query.pageSize, offset],
    );

    return {
      items: res.rows.map(formatProduct),
      total: countRes.rows[0]?.total ?? 0,
      page: query.page,
      pageSize: query.pageSize,
    };
  });

  app.get('/:id', { preHandler: [authenticate] }, async (request) => {
    const { id } = idParamSchema.parse(request.params);
    const prodRes = await pool.query(
      `SELECT p.*, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.id = $1`,
      [id],
    );
    const product = prodRes.rows[0];
    if (!product) {
      throw new AppError({
        statusCode: 404,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Produto não encontrado.',
      });
    }

    const allowedWarehouses = await getAccessibleWarehouseIds(pool, request.user);
    const balParams = [id];
    let balWhere = 'WHERE ib.product_id = $1';
    if (allowedWarehouses !== null) {
      if (allowedWarehouses.length === 0) {
        return { product: formatProduct(product), balances: [] };
      }
      balParams.push(allowedWarehouses);
      balWhere += ` AND ib.warehouse_id = ANY($2::uuid[])`;
    }

    const balRes = await pool.query(
      `SELECT ib.warehouse_id, w.code AS warehouse_code, w.name AS warehouse_name,
              ib.on_hand_qty, ib.reserved_qty, (ib.on_hand_qty - ib.reserved_qty) AS available_qty,
              ib.version, ib.updated_at
       FROM inventory_balances ib
       JOIN warehouses w ON w.id = ib.warehouse_id
       ${balWhere}
       ORDER BY w.name ASC`,
      balParams,
    );

    return {
      product: formatProduct(product),
      balances: balRes.rows.map((r) => ({
        warehouseId: r.warehouse_id,
        warehouseCode: r.warehouse_code,
        warehouseName: r.warehouse_name,
        onHandQty: r.on_hand_qty,
        reservedQty: r.reserved_qty,
        availableQty: r.available_qty,
        version: r.version,
        updatedAt: r.updated_at,
      })),
    };
  });

  app.post(
    '/',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request, reply) => {
      const input = createProductSchema.parse(request.body);

      const created = await withTransaction(async (client) => {
        const catRes = await client.query(`SELECT id FROM categories WHERE id = $1`, [
          input.categoryId,
        ]);
        if (catRes.rowCount === 0) {
          throw new AppError({
            statusCode: 404,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Categoria não encontrada.',
          });
        }

        let targetWarehouseId = input.warehouseId ?? null;
        if (targetWarehouseId) {
          await assertWarehouseAccess(client, request.user, targetWarehouseId);
          const whRes = await client.query(
            `SELECT id, status FROM warehouses WHERE id = $1`,
            [targetWarehouseId],
          );
          if (!whRes.rows[0]) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Depósito não encontrado.',
            });
          }
          if (whRes.rows[0].status !== 'ACTIVE') {
            throw new AppError({
              statusCode: 422,
              code: 'UNPROCESSABLE_BUSINESS_RULE',
              message: 'O depósito associado deve estar ativo.',
            });
          }
        } else {
          const defaultWhRes = await client.query(
            `SELECT id FROM warehouses
             WHERE status = 'ACTIVE'
             ORDER BY (CASE WHEN code = 'MAIN' THEN 0 ELSE 1 END), created_at ASC
             LIMIT 1`,
          );
          if (!defaultWhRes.rows[0]) {
            throw new AppError({
              statusCode: 422,
              code: 'UNPROCESSABLE_BUSINESS_RULE',
              message: 'É necessário ter pelo menos um depósito ativo para cadastrar produtos.',
            });
          }
          targetWarehouseId = defaultWhRes.rows[0].id;
        }

        const res = await client.query(
          `INSERT INTO products (sku, name, description, category_id, unit, min_stock, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
           RETURNING *`,
          [
            input.sku,
            input.name,
            input.description ?? null,
            input.categoryId,
            input.unit,
            input.minStock,
          ],
        );

        const product = formatProduct(res.rows[0]);

        await client.query(
          `INSERT INTO inventory_balances (product_id, warehouse_id, on_hand_qty, reserved_qty)
           VALUES ($1, $2, 0, 0)
           ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
          [product.id, targetWarehouseId],
        );

        await recordAuditLog(client, {
          actorId: request.user.id,
          action: 'PRODUCT_CREATED',
          entityType: 'PRODUCT',
          entityId: product.id,
          afterData: {
            sku: product.sku,
            name: product.name,
            minStock: product.minStock,
            warehouseId: targetWarehouseId,
          },
          ipAddress: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return product;
      });

      return reply.status(201).send({ product: created });
    },
  );

  app.patch(
    '/:id',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const input = updateProductSchema.parse(request.body);

      const updated = await withTransaction(async (client) => {
        const existingRes = await client.query(
          `SELECT * FROM products WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new AppError({
            statusCode: 404,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Produto não encontrado.',
          });
        }

        if (input.categoryId) {
          const catRes = await client.query(`SELECT id FROM categories WHERE id = $1`, [
            input.categoryId,
          ]);
          if (catRes.rowCount === 0) {
            throw new AppError({
              statusCode: 404,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Categoria não encontrada.',
            });
          }
        }

        const res = await client.query(
          `UPDATE products
           SET name = $1,
               description = $2,
               category_id = $3,
               unit = $4,
               min_stock = $5,
               updated_at = NOW()
           WHERE id = $6
           RETURNING *`,
          [
            input.name ?? existing.name,
            input.description !== undefined ? input.description : existing.description,
            input.categoryId ?? existing.category_id,
            input.unit ?? existing.unit,
            input.minStock !== undefined ? input.minStock : existing.min_stock,
            id,
          ],
        );

        const product = formatProduct(res.rows[0]);
        await recordAuditLog(client, {
          actorId: request.user.id,
          action: 'PRODUCT_UPDATED',
          entityType: 'PRODUCT',
          entityId: id,
          beforeData: { name: existing.name, minStock: existing.min_stock },
          afterData: { name: product.name, minStock: product.minStock },
          ipAddress: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return product;
      });

      return { product: updated };
    },
  );

  app.patch(
    '/:id/status',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER')] },
    async (request) => {
      const { id } = idParamSchema.parse(request.params);
      const { status } = statusSchema.parse(request.body);

      const updated = await withTransaction(async (client) => {
        const existingRes = await client.query(
          `SELECT * FROM products WHERE id = $1 FOR UPDATE`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw new AppError({
            statusCode: 404,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Produto não encontrado.',
          });
        }

        if (status === 'INACTIVE') {
          const resvRes = await client.query(
            `SELECT 1 FROM inventory_balances WHERE product_id = $1 AND reserved_qty > 0 LIMIT 1`,
            [id],
          );
          if (resvRes.rowCount > 0) {
            throw new AppError({
              statusCode: 409,
              code: 'ENTITY_HAS_ACTIVE_DEPENDENCIES',
              message: 'Não é possível inativar um produto com reservas ativas.',
            });
          }
        }

        const res = await client.query(
          `UPDATE products SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
          [status, id],
        );

        const product = formatProduct(res.rows[0]);
        await recordAuditLog(client, {
          actorId: request.user.id,
          action: 'PRODUCT_STATUS_CHANGED',
          entityType: 'PRODUCT',
          entityId: id,
          beforeData: { status: existing.status },
          afterData: { status },
          ipAddress: request.ip ?? null,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return product;
      });

      return { product: updated };
    },
  );
}

