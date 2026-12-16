import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import {
  assertCurrentFacilityAssignments,
  getAssignedFacilitiesForUser,
} from './facilityAccessService.js';

export async function resolveFacilityScope(user, facilityId) {
  if (facilityId !== undefined) {
    if (user.role === 'OWNER') {
      const [rows] = await pool.execute(
        'SELECT id FROM facilities WHERE id = ? LIMIT 1',
        [facilityId],
      );
      if (rows.length === 0) {
        throw new ApiError(404, 'Facility not found.');
      }
    } else {
      await assertCurrentFacilityAssignments(
        pool,
        user.id,
        [facilityId],
        { includeInactive: true },
      );
    }
    return [String(facilityId)];
  }

  if (user.role === 'OWNER') {
    return null;
  }

  const facilities = await getAssignedFacilitiesForUser(user.id);
  return facilities.map((facility) => String(facility.id));
}

export function facilityPredicate(alias, facilityIds) {
  if (facilityIds === null) {
    return { sql: null, values: [] };
  }
  if (facilityIds.length === 0) {
    return { sql: '1 = 0', values: [] };
  }
  return {
    sql: `${alias}.facility_id IN (${facilityIds.map(() => '?').join(', ')})`,
    values: facilityIds,
  };
}

export function vehicleFacilityPredicate(facilityIds) {
  if (facilityIds === null) {
    return { sql: null, values: [] };
  }
  if (facilityIds.length === 0) {
    return { sql: '1 = 0', values: [] };
  }
  return {
    sql: `EXISTS (
      SELECT 1
        FROM parking_sessions AS scope_session
       WHERE scope_session.vehicle_id = v.id
         AND scope_session.facility_id IN (${facilityIds.map(() => '?').join(', ')})
    )`,
    values: facilityIds,
  };
}

export function dateRangePredicates(column, startDate, endDate) {
  const predicates = [];
  const values = [];
  if (startDate !== undefined) {
    predicates.push(`${column} >= ?`);
    values.push(`${startDate} 00:00:00`);
  }
  if (endDate !== undefined) {
    predicates.push(`${column} < DATE_ADD(?, INTERVAL 1 DAY)`);
    values.push(`${endDate} 00:00:00`);
  }
  return { predicates, values };
}

export function pagination(page = 1, limit = 20, total = 0) {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}
