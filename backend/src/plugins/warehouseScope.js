import { AppError } from '../db/errors.js';

export async function getAccessibleWarehouseIds(executor, user) {
  if (!user) return [];
  if (user.role === 'ADMIN' || user.role === 'VIEWER') {
    return null; // null = unrestricted access
  }

  if (user.role === 'MANAGER') {
    const res = await executor.query(
      `SELECT warehouse_id FROM warehouse_managers WHERE manager_id = $1`,
      [user.id],
    );
    return res.rows.map((r) => r.warehouse_id);
  }

  // OPERATOR: inherits warehouses linked to their manager
  const res = await executor.query(
    `SELECT wm.warehouse_id
     FROM users op
     JOIN warehouse_managers wm ON wm.manager_id = op.manager_id
     WHERE op.id = $1`,
    [user.id],
  );
  return res.rows.map((r) => r.warehouse_id);
}

export async function assertWarehouseAccess(executor, user, warehouseId) {
  const allowed = await getAccessibleWarehouseIds(executor, user);
  if (allowed === null) return;

  if (!allowed.includes(warehouseId)) {
    throw new AppError({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'Você não tem acesso a este depósito.',
    });
  }
}

