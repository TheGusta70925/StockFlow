import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { authenticate } from '../../plugins/auth.js';
import { assertWarehouseAccess, getAccessibleWarehouseIds } from '../../plugins/warehouseScope.js';

const balancesQuerySchema = z.object({
  warehouseId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['OK', 'LOW_STOCK', 'OUT_OF_STOCK']).optional(),
});

const summaryQuerySchema = z.object({
  warehouseId: z.string().uuid().optional(),
  period: z.enum(['7d', '30d']).default('7d'),
});

function computeStockStatus(availableQty, minStock) {
  if (availableQty <= 0) return 'OUT_OF_STOCK';
  if (availableQty <= minStock) return 'LOW_STOCK';
  return 'OK';
}

export async function inventoryRoutes(app) {
  app.get('/inventory/balances', { preHandler: [authenticate] }, async (request) => {
    const query = balancesQuerySchema.parse(request.query);
    const allowedWarehouses = await getAccessibleWarehouseIds(pool, request.user);

    if (query.warehouseId) {
      await assertWarehouseAccess(pool, request.user, query.warehouseId);
    }

    const conditions = [];
    const params = [];

    if (query.warehouseId) {
      params.push(query.warehouseId);
      conditions.push(`ib.warehouse_id = $${params.length}`);
    } else if (allowedWarehouses !== null) {
      if (allowedWarehouses.length === 0) {
        return { items: [] };
      }
      params.push(allowedWarehouses);
      conditions.push(`ib.warehouse_id = ANY($${params.length}::uuid[])`);
    }

    if (query.productId) {
      params.push(query.productId);
      conditions.push(`ib.product_id = $${params.length}`);
    }

    if (query.search) {
      params.push(`%${query.search}%`);
      conditions.push(`(p.sku ILIKE $${params.length} OR p.name ILIKE $${params.length})`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await pool.query(
      `SELECT ib.id, ib.product_id, p.sku, p.name AS product_name, p.unit, p.min_stock,
              p.status AS product_status, p.category_id, c.name AS category_name,
              ib.warehouse_id, w.code AS warehouse_code, w.name AS warehouse_name,
              ib.on_hand_qty, ib.reserved_qty, (ib.on_hand_qty - ib.reserved_qty) AS available_qty,
              ib.version, ib.updated_at
       FROM inventory_balances ib
       JOIN products p ON p.id = ib.product_id
       JOIN categories c ON c.id = p.category_id
       JOIN warehouses w ON w.id = ib.warehouse_id
       ${where}
       ORDER BY p.name ASC, w.name ASC`,
      params,
    );

    let items = res.rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      sku: r.sku,
      productName: r.product_name,
      unit: r.unit,
      minStock: r.min_stock,
      productStatus: r.product_status,
      categoryId: r.category_id,
      categoryName: r.category_name,
      warehouseId: r.warehouse_id,
      warehouseCode: r.warehouse_code,
      warehouseName: r.warehouse_name,
      onHandQty: r.on_hand_qty,
      reservedQty: r.reserved_qty,
      availableQty: r.available_qty,
      stockStatus: computeStockStatus(r.available_qty, r.min_stock),
      version: r.version,
      updatedAt: r.updated_at,
    }));

    if (query.status) {
      items = items.filter((item) => item.stockStatus === query.status);
    }

    return { items };
  });

  app.get('/dashboard/summary', { preHandler: [authenticate] }, async (request) => {
    const query = summaryQuerySchema.parse(request.query);
    const allowedWarehouses = await getAccessibleWarehouseIds(pool, request.user);

    if (query.warehouseId) {
      await assertWarehouseAccess(pool, request.user, query.warehouseId);
    }

    const whFilterParams = [];
    let whBalanceClause = '';
    let whMovementClause = '';
    let whWithdrawalClause = '';

    if (query.warehouseId) {
      whFilterParams.push(query.warehouseId);
      whBalanceClause = 'AND ib.warehouse_id = $1';
      whMovementClause = 'AND sm.warehouse_id = $1';
      whWithdrawalClause = 'AND wr.warehouse_id = $1';
    } else if (allowedWarehouses !== null) {
      if (allowedWarehouses.length === 0) {
        return {
          kpis: { activeSkus: 0, onHandUnits: 0, reservedOrders: 0, reservedUnits: 0, alertsCount: 0 },
          criticalAlerts: [],
          recentMovements: [],
          chartSeries: [],
        };
      }
      whFilterParams.push(allowedWarehouses);
      whBalanceClause = 'AND ib.warehouse_id = ANY($1::uuid[])';
      whMovementClause = 'AND sm.warehouse_id = ANY($1::uuid[])';
      whWithdrawalClause = 'AND wr.warehouse_id = ANY($1::uuid[])';
    }

    const skuRes = await pool.query(
      `SELECT COUNT(*)::int AS active_skus FROM products WHERE status = 'ACTIVE'`,
    );

    const balRes = await pool.query(
      `SELECT COALESCE(SUM(ib.on_hand_qty), 0)::int AS on_hand_units,
              COALESCE(SUM(ib.reserved_qty), 0)::int AS reserved_units,
              COUNT(*) FILTER (WHERE (ib.on_hand_qty - ib.reserved_qty) <= p.min_stock)::int AS alerts_count
       FROM inventory_balances ib
       JOIN products p ON p.id = ib.product_id
       WHERE p.status = 'ACTIVE' ${whBalanceClause}`,
      whFilterParams,
    );

    const resvOrdersRes = await pool.query(
      `SELECT COUNT(*)::int AS reserved_orders
       FROM withdrawal_requests wr
       WHERE wr.status IN ('RESERVED', 'PENDING_APPROVAL') ${whWithdrawalClause}`,
      whFilterParams,
    );

    const alertsRes = await pool.query(
      `SELECT ib.product_id, p.sku, p.name AS product_name, p.unit, p.min_stock,
              ib.warehouse_id, w.name AS warehouse_name,
              (ib.on_hand_qty - ib.reserved_qty) AS available_qty
       FROM inventory_balances ib
       JOIN products p ON p.id = ib.product_id
       JOIN warehouses w ON w.id = ib.warehouse_id
       WHERE p.status = 'ACTIVE'
         AND (ib.on_hand_qty - ib.reserved_qty) <= p.min_stock
         ${whBalanceClause}
       ORDER BY (CASE WHEN (ib.on_hand_qty - ib.reserved_qty) <= 0 THEN 0 ELSE 1 END),
                (ib.on_hand_qty - ib.reserved_qty)::float / GREATEST(p.min_stock, 1) ASC
       LIMIT 5`,
      whFilterParams,
    );

    const recentMovRes = await pool.query(
      `SELECT sm.id, sm.type, sm.quantity, sm.balance_before, sm.balance_after,
              sm.reference_type, sm.reference_id, sm.reason, sm.created_at,
              p.sku, p.name AS product_name,
              w.name AS warehouse_name,
              u.name AS performed_by_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       JOIN warehouses w ON w.id = sm.warehouse_id
       JOIN users u ON u.id = sm.performed_by
       WHERE 1=1 ${whMovementClause}
       ORDER BY sm.created_at DESC
       LIMIT 10`,
      whFilterParams,
    );

    const days = query.period === '30d' ? 30 : 7;
    const chartRes = await pool.query(
      `SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
              COALESCE(SUM(CASE WHEN sm.type IN ('IN', 'ADJUSTMENT_IN', 'TRANSFER_IN') THEN sm.quantity ELSE 0 END), 0)::int AS entradas,
              COALESCE(SUM(CASE WHEN sm.type IN ('OUT', 'ADJUSTMENT_OUT', 'TRANSFER_OUT') THEN sm.quantity ELSE 0 END), 0)::int AS saidas
       FROM generate_series(CURRENT_DATE - ($${whFilterParams.length + 1}::int - 1), CURRENT_DATE, INTERVAL '1 day') AS d
       LEFT JOIN stock_movements sm
         ON sm.created_at::date = d::date ${whMovementClause}
       GROUP BY d
       ORDER BY d ASC`,
      [...whFilterParams, days],
    );

    return {
      kpis: {
        activeSkus: skuRes.rows[0]?.active_skus ?? 0,
        onHandUnits: balRes.rows[0]?.on_hand_units ?? 0,
        reservedOrders: resvOrdersRes.rows[0]?.reserved_orders ?? 0,
        reservedUnits: balRes.rows[0]?.reserved_units ?? 0,
        alertsCount: balRes.rows[0]?.alerts_count ?? 0,
      },
      criticalAlerts: alertsRes.rows.map((r) => ({
        productId: r.product_id,
        sku: r.sku,
        productName: r.product_name,
        unit: r.unit,
        minStock: r.min_stock,
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        availableQty: r.available_qty,
        stockStatus: computeStockStatus(r.available_qty, r.min_stock),
      })),
      recentMovements: recentMovRes.rows.map((r) => ({
        id: r.id,
        type: r.type,
        quantity: r.quantity,
        balanceBefore: r.balance_before,
        balanceAfter: r.balance_after,
        referenceType: r.reference_type,
        referenceId: r.reference_id,
        reason: r.reason,
        sku: r.sku,
        productName: r.product_name,
        warehouseName: r.warehouse_name,
        performedByName: r.performed_by_name,
        createdAt: r.created_at,
      })),
      chartSeries: chartRes.rows,
    };
  });
}

