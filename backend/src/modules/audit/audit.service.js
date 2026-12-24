export async function recordAuditLog(
  executor,
  {
    actorId = null,
    action,
    entityType,
    entityId = null,
    beforeData = null,
    afterData = null,
    ipAddress = null,
    userAgent = null,
  },
) {
  await executor.query(
    `INSERT INTO audit_logs (
       actor_id, action, entity_type, entity_id, before_data, after_data, ip_address, user_agent
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      actorId,
      action,
      entityType,
      entityId,
      beforeData ? JSON.stringify(beforeData) : null,
      afterData ? JSON.stringify(afterData) : null,
      ipAddress,
      userAgent,
    ],
  );
}

