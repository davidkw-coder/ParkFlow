import { pool } from '../config/db.js';
import {
  dateRangePredicates,
  facilityPredicate,
  pagination,
  resolveFacilityScope,
} from './reportAccessService.js';

export async function listAuditLogs(user, {
  userId,
  facilityId,
  action,
  entityType,
  startDate,
  endDate,
  page = 1,
  limit = 20,
}) {
  const facilityIds = await resolveFacilityScope(user, facilityId);
  const where = [];
  const values = [];
  const dateRange = dateRangePredicates('al.created_at', startDate, endDate);
  where.push(...dateRange.predicates);
  values.push(...dateRange.values);
  if (userId !== undefined) {
    where.push('al.user_id = ?');
    values.push(userId);
  }
  if (action !== undefined) {
    where.push('al.action = ?');
    values.push(action);
  }
  if (entityType !== undefined) {
    where.push('al.entity_type = ?');
    values.push(entityType);
  }
  const scope = facilityPredicate('al', facilityIds);
  if (scope.sql) {
    where.push(scope.sql);
  }
  values.push(...scope.values);
  const whereSql = where.length === 0 ? '1 = 1' : where.join(' AND ');

  const [[countRows], [items]] = await Promise.all([
    pool.execute(
      `SELECT COUNT(*) AS total
         FROM audit_logs AS al
        WHERE ${whereSql}`,
      values,
    ),
    pool.execute(
      `SELECT al.id, al.user_id, u.full_name AS user_name,
              al.facility_id, f.name AS facility_name,
              al.action, al.description, al.entity_type, al.entity_id,
              al.ip_address,
              DATE_FORMAT(al.created_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS created_at
         FROM audit_logs AS al
         LEFT JOIN users AS u ON u.id = al.user_id
         LEFT JOIN facilities AS f ON f.id = al.facility_id
        WHERE ${whereSql}
        ORDER BY al.created_at DESC, al.id DESC
        LIMIT ? OFFSET ?`,
      [...values, limit, (page - 1) * limit],
    ),
  ]);
  const total = Number(countRows[0].total);
  return { items, pagination: pagination(page, limit, total) };
}
