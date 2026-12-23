import { pool as defaultPool } from './pool.js';

const DEADLOCK_ERROR_CODE = '40P01';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBackoffMs() {
  return 20 + Math.floor(Math.random() * 61);
}

export async function withTransaction(fn, { pool = defaultPool, maxDeadlockRetries = 2 } = {}) {
  let attempt = 0;

  while (true) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout = '3000ms'");
      await client.query("SET LOCAL statement_timeout = '10000ms'");

      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failure when the connection is already broken
      }

      if (err && err.code === DEADLOCK_ERROR_CODE && attempt < maxDeadlockRetries) {
        attempt += 1;
        await sleep(randomBackoffMs());
        continue;
      }

      throw err;
    } finally {
      client.release();
    }
  }
}

