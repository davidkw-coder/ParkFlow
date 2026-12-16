import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeRegistration } from '../utils/normalizeRegistration.js';
import { assertCurrentFacilityAssignments } from './facilityAccessService.js';

const sessionSelect = `
  SELECT ps.id, ps.ticket_number,
         DATE_FORMAT(ps.entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS entry_time,
         ps.status, ps.facility_id, f.name AS facility_name, f.location AS facility_location,
         ps.slot_id, s.slot_number, s.slot_type, s.status AS slot_status,
         v.id AS vehicle_id, v.registration_number, v.vehicle_type,
         v.phone_number, v.photo_reference,
         ps.registered_by, u.full_name AS attendant_name
`;
const sessionJoins = `
  FROM parking_sessions AS ps
  INNER JOIN facility_users AS fu
    ON fu.facility_id = ps.facility_id AND fu.user_id = ?
  INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
  INNER JOIN parking_slots AS s ON s.id = ps.slot_id
  INNER JOIN facilities AS f ON f.id = ps.facility_id
  INNER JOIN users AS u ON u.id = ps.registered_by
`;

function pagination(page, limit, total) {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}

function toSession(row) {
  return {
    id: row.id,
    ticket_number: row.ticket_number,
    entry_time: row.entry_time,
    status: row.status,
    vehicle: {
      id: row.vehicle_id,
      registration_number: row.registration_number,
      vehicle_type: row.vehicle_type,
      phone_number: row.phone_number,
      photo_reference: row.photo_reference,
    },
    facility: {
      id: row.facility_id,
      name: row.facility_name,
      location: row.facility_location,
    },
    slot: {
      id: row.slot_id,
      slot_number: row.slot_number,
      slot_type: row.slot_type,
      status: row.slot_status,
    },
    attendant: {
      id: row.registered_by,
      full_name: row.attendant_name,
    },
  };
}

async function verifyFacilityFilter(userId, facilityId) {
  if (facilityId !== undefined) {
    await assertCurrentFacilityAssignments(
      pool,
      userId,
      [facilityId],
      { includeInactive: true },
    );
  }
}

async function listSessions(user, { facilityId, search, page, limit }) {
  await verifyFacilityFilter(user.id, facilityId);

  const filters = ["ps.status = 'ACTIVE'"];
  const values = [user.id];
  if (facilityId !== undefined) {
    filters.push('ps.facility_id = ?');
    values.push(facilityId);
  }
  if (search !== undefined) {
    const normalizedRegistration = normalizeRegistration(search);
    const literalSearch = search.trim().toUpperCase();
    filters.push(`(
      v.registration_number LIKE ?
      OR ps.ticket_number LIKE ?
      OR s.slot_number LIKE ?
    )`);
    values.push(
      `%${normalizedRegistration}%`,
      `%${literalSearch}%`,
      `%${literalSearch}%`,
    );
  }
  const where = filters.join(' AND ');

  const [[countRow]] = await pool.execute(
    `SELECT COUNT(*) AS total ${sessionJoins} WHERE ${where}`,
    values,
  );
  const total = Number(countRow.total);
  const [rows] = await pool.execute(
    `${sessionSelect}
     ${sessionJoins}
     WHERE ${where}
     ORDER BY ps.entry_time DESC, ps.id DESC
     LIMIT ? OFFSET ?`,
    [...values, limit, (page - 1) * limit],
  );
  return {
    items: rows.map(toSession),
    pagination: pagination(page, limit, total),
  };
}

export function listActiveSessions(user, options) {
  return listSessions(user, options);
}

export function searchActiveSessions(user, options) {
  return listSessions(user, options);
}

export async function getSession(sessionId, user) {
  const [rows] = await pool.execute(
    `${sessionSelect}
     ${sessionJoins}
     WHERE ps.id = ?
     LIMIT 1`,
    [user.id, sessionId],
  );
  if (rows.length === 0) {
    throw new ApiError(404, 'Parking session not found.');
  }
  return toSession(rows[0]);
}
