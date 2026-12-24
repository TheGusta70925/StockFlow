import argon2 from 'argon2';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { closePool } from './pool.js';
import { withTransaction } from './transaction.js';

async function runSeed() {
  const adminEmail = (env.SEED_ADMIN_EMAIL ?? 'admin@stockflow.local').toLowerCase();
  const adminPassword = env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO warehouses (code, name, address, status)
       VALUES ('MAIN', 'Depósito Principal', NULL, 'ACTIVE')
       ON CONFLICT (code) DO NOTHING`,
    );

    await client.query(
      `INSERT INTO categories (name, description)
       SELECT 'Geral', 'Categoria padrão inicial'
       WHERE NOT EXISTS (
         SELECT 1 FROM categories WHERE lower(name) = lower('Geral')
       )`,
    );

    const existingAdmin = await client.query(
      `SELECT id FROM users WHERE lower(email) = lower($1::text)`,
      [adminEmail],
    );

    if (existingAdmin.rowCount > 0) {
      await client.query(
        `UPDATE users
         SET password_hash = $1,
             role = 'ADMIN',
             status = 'ACTIVE',
             updated_at = NOW()
         WHERE id = $2`,
        [passwordHash, existingAdmin.rows[0].id],
      );
    } else {
      await client.query(
        `INSERT INTO users (name, email, password_hash, role, status)
         VALUES ('Administrador', $1::varchar, $2, 'ADMIN', 'ACTIVE')`,
        [adminEmail, passwordHash],
      );
    }
    // Associate any product without a warehouse balance to MAIN
    await client.query(
      `INSERT INTO inventory_balances (product_id, warehouse_id, on_hand_qty, reserved_qty)
       SELECT p.id, w.id, 0, 0
       FROM products p
       CROSS JOIN (SELECT id FROM warehouses WHERE code = 'MAIN' LIMIT 1) w
       WHERE NOT EXISTS (
         SELECT 1 FROM inventory_balances ib WHERE ib.product_id = p.id
       )
       ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
    );
  });

  logger.info({ adminEmail }, 'Seed completed successfully');
}

runSeed()
  .catch((err) => {
    logger.error({ err }, 'Seed failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
