export function sortLockPairs(pairs) {
  const unique = new Map();

  for (const pair of pairs) {
    const key = `${pair.productId}:${pair.warehouseId}`;
    if (!unique.has(key)) {
      unique.set(key, { productId: pair.productId, warehouseId: pair.warehouseId });
    }
  }

  return Array.from(unique.values()).sort((a, b) => {
    if (a.productId < b.productId) return -1;
    if (a.productId > b.productId) return 1;
    if (a.warehouseId < b.warehouseId) return -1;
    if (a.warehouseId > b.warehouseId) return 1;
    return 0;
  });
}

export async function lockInventoryBalances(client, pairs) {
  const sorted = sortLockPairs(pairs);
  if (sorted.length === 0) {
    return [];
  }

  const insertValues = [];
  const params = [];
  let idx = 1;

  for (const { productId, warehouseId } of sorted) {
    insertValues.push(`($${idx}, $${idx + 1}, 0, 0)`);
    params.push(productId, warehouseId);
    idx += 2;
  }

  await client.query(
    `INSERT INTO inventory_balances (product_id, warehouse_id, on_hand_qty, reserved_qty)
     VALUES ${insertValues.join(', ')}
     ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
    params,
  );

  const tuples = [];
  for (let i = 1; i <= sorted.length * 2; i += 2) {
    tuples.push(`($${i}, $${i + 1})`);
  }

  const result = await client.query(
    `SELECT id, product_id, warehouse_id, on_hand_qty, reserved_qty, version, updated_at
     FROM inventory_balances
     WHERE (product_id, warehouse_id) IN (${tuples.join(', ')})
     ORDER BY product_id ASC, warehouse_id ASC
     FOR UPDATE`,
    params,
  );

  return result.rows;
}

