export async function recordAuditLog(executor, {
  userId = null,
  facilityId = null,
  action,
  description = null,
  entityType = null,
  entityId = null,
  ipAddress = null,
}) {
  await executor.execute(
    `INSERT INTO audit_logs
      (user_id, facility_id, action, description, entity_type, entity_id, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, facilityId, action, description, entityType, entityId, ipAddress],
  );
}
