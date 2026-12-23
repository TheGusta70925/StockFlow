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

    await client.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       SELECT 'Administrador', $1::varchar, $2, 'ADMIN', 'ACTIVE'
       WHERE NOT EXISTS (
         SELECT 1 FROM users WHERE lower(email) = lower($1::text)
       )`,
      [adminEmail, passwordHash],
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
