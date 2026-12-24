import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { authenticate, authorize } from '../../plugins/auth.js';

const querySchema = z.object({
  entityType: z.string().trim().max(40).optional(),
  action: z.string().trim().max(64).optional(),
  actorId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function auditRoutes(app) {
  app.get(
    '/',
    { preHandler: [authenticate, authorize('ADMIN', 'MANAGER', 'VIEWER')] },
    async (request) => {
      const query = querySchema.parse(request.query);
      const conditions = [];
      const params = [];

      // Operational scope for MANAGER and VIEWER (hide USER and AUTH logs)
      if (request.user.role !== 'ADMIN') {
        conditions.push(`a.entity_type NOT IN ('USER', 'AUTH')`);
      }

      if (query.entityType) {
        params.push(query.entityType);
        conditions.push(`a.entity_type = $${params.length}`);
      }
      if (query.action) {
        params.push(query.action);
        conditions.push(`a.action = $${params.length}`);
      }
      if (query.actorId) {
        params.push(query.actorId);
        conditions.push(`a.actor_id = $${params.length}`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const offset = (query.page - 1) * query.pageSize;

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM audit_logs a ${where}`,
        params,
      );

      const res = await pool.query(
        `SELECT a.id, a.actor_id, u.name AS actor_name, u.email AS actor_email,
                a.action, a.entity_type, a.entity_id, a.before_data, a.after_data,
                a.ip_address, a.user_agent, a.created_at
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         ${where}
         ORDER BY a.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, query.pageSize, offset],
      );

      return {
        items: res.rows.map((r) => ({
          id: r.id,
          actorId: r.actor_id,
          actorName: r.actor_name ?? 'Sistema',
          actorEmail: r.actor_email ?? null,
          action: r.action,
          entityType: r.entity_type,
          entityId: r.entity_id,
          beforeData: r.before_data,
          afterData: r.after_data,
          ipAddress: r.ip_address,
          createdAt: r.created_at,
        })),
        total: countRes.rows[0]?.total ?? 0,
        page: query.page,
        pageSize: query.pageSize,
      };
    },
  );
}

