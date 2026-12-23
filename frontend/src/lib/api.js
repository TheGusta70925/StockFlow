export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333/api/v1';

export function createIdempotencyKey() {
  return crypto.randomUUID();
}

