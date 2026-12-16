import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { hasFacilityAccess } from '../utils/permissions.js';

export async function getActiveFacilitiesForUser(userId, executor = pool) {
  const [rows] = await executor.execute(
    `SELECT f.id, f.name
       FROM facility_users AS fu
       INNER JOIN facilities AS f ON f.id = fu.facility_id
      WHERE fu.user_id = ? AND f.is_active = TRUE
      ORDER BY f.name, f.id`,
    [userId],
  );
  return rows;
}

export async function assertFacilityAssignments(executor, userId, facilityIds) {
  const uniqueIds = [...new Set(facilityIds.map(String))];
  if (uniqueIds.length === 0 || uniqueIds.length !== facilityIds.length) {
    throw new ApiError(400, 'Select one or more distinct facilities.');
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');
  const [rows] = await executor.execute(
    `SELECT f.id
       FROM facility_users AS fu
       INNER JOIN facilities AS f ON f.id = fu.facility_id
      WHERE fu.user_id = ?
        AND f.is_active = TRUE
        AND f.id IN (${placeholders})
      FOR UPDATE`,
    [userId, ...uniqueIds],
  );

  if (rows.length !== uniqueIds.length) {
    throw new ApiError(403, 'You are not authorized to assign users to one or more selected facilities.');
  }
}

export function assertUserFacilityAccess(user, facilityIds) {
  if (!hasFacilityAccess(user, facilityIds)) {
    throw new ApiError(403, 'You are not authorized to access one or more selected facilities.');
  }
}
