import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

const connectionString = env.NODE_ENV === 'test' ? env.TEST_DATABASE_URL : env.DATABASE_URL;

export const pool = new Pool({
  connectionString,
  max: 20,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

export async function checkDatabaseHealth() {
  if (!connectionString) {
    throw Object.assign(new Error('DATABASE_URL is not configured'), { code: 'ECONNREFUSED' });
  }
  await pool.query('SELECT 1');
}

export async function closePool() {
  await pool.end();
}

