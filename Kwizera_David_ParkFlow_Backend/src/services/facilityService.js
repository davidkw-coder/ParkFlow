import { pool } from '../config/db.js';
import {
  assertCurrentFacilityAssignments,
  assertFacilityAssignments,
  lockActiveActor,
} from './facilityAccessService.js';
import { ApiError } from '../utils/apiError.js';
import { withTransaction } from '../utils/withTransaction.js';
import { recordAuditLog } from '../utils/auditLog.js';

const facilityColumns = `
  id, name, location, address, description, total_capacity, is_active
`;

function toFacility(row) {
  return {
    ...row,
    is_active: Boolean(row.is_active),
  };
}

async function findFacility(executor, facilityId, { lock = false } = {}) {
  const [rows] = await executor.execute(
    `SELECT ${facilityColumns}
       FROM facilities
      WHERE id = ?
      LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [facilityId],
  );
  return rows[0] ?? null;
}

export async function listFacilities(userId) {
  const [rows] = await pool.execute(
    `SELECT f.id, f.name, f.location, f.address, f.description,
            f.total_capacity, f.is_active
       FROM facilities AS f
       INNER JOIN facility_users AS fu ON fu.facility_id = f.id
      WHERE fu.user_id = ?
      ORDER BY f.name, f.id`,
    [userId],
  );
  return rows.map(toFacility);
}

export async function getFacility(facilityId, user) {
  const facility = await findFacility(pool, facilityId);
  if (!facility) {
    throw new ApiError(404, 'Facility not found.');
  }
  await assertCurrentFacilityAssignments(pool, user.id, [facility.id], { includeInactive: true });
  return toFacility(facility);
}

export async function createFacility(input, userId) {
  try {
    return await withTransaction(async (connection) => {
      await lockActiveActor(connection, userId, ['OWNER']);
      const [result] = await connection.execute(
        `INSERT INTO facilities
          (name, location, address, description, total_capacity)
         VALUES (?, ?, ?, ?, ?)`,
        [
          input.name,
          input.location,
          input.address ?? null,
          input.description ?? null,
          input.total_capacity,
        ],
      );
      await connection.execute(
        'INSERT INTO facility_users (facility_id, user_id) VALUES (?, ?)',
        [result.insertId, userId],
      );
      await recordAuditLog(connection, {
        userId,
        facilityId: result.insertId,
        action: 'FACILITY_CREATED',
        description: `Facility ${input.name} was created.`,
        entityType: 'FACILITY',
        entityId: result.insertId,
      });
      const facility = await findFacility(connection, result.insertId);
      return toFacility(facility);
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'The facility could not be created because it conflicts with an existing record.');
    }
    throw error;
  }
}

export async function updateFacility(facilityId, input, userId) {
  return withTransaction(async (connection) => {
    await lockActiveActor(connection, userId, ['OWNER']);
    const facility = await findFacility(connection, facilityId, { lock: true });
    if (!facility) {
      throw new ApiError(404, 'Facility not found.');
    }
    await assertFacilityAssignments(connection, userId, [facility.id], { includeInactive: true });

    if (input.total_capacity !== undefined) {
      const [slotCountRows] = await connection.execute(
        'SELECT COUNT(*) AS slot_count FROM parking_slots WHERE facility_id = ?',
        [facility.id],
      );
      if (Number(slotCountRows[0].slot_count) > input.total_capacity) {
        throw new ApiError(409, 'Total capacity cannot be less than the number of existing slots.');
      }
    }

    const columns = {
      name: 'name',
      location: 'location',
      address: 'address',
      description: 'description',
      total_capacity: 'total_capacity',
    };
    const fields = Object.keys(input).filter((field) => columns[field]);
    if (fields.length > 0) {
      const assignments = fields.map((field) => `${columns[field]} = ?`).join(', ');
      await connection.execute(
        `UPDATE facilities SET ${assignments} WHERE id = ?`,
        [...fields.map((field) => input[field]), facility.id],
      );
      await recordAuditLog(connection, {
        userId,
        facilityId: facility.id,
        action: 'FACILITY_UPDATED',
        description: `Facility ${facility.id} details were updated.`,
        entityType: 'FACILITY',
        entityId: facility.id,
      });
    }

    return toFacility(await findFacility(connection, facility.id));
  });
}

export async function updateFacilityStatus(facilityId, isActive, userId) {
  return withTransaction(async (connection) => {
    await lockActiveActor(connection, userId, ['OWNER']);
    const facility = await findFacility(connection, facilityId, { lock: true });
    if (!facility) {
      throw new ApiError(404, 'Facility not found.');
    }
    await assertFacilityAssignments(connection, userId, [facility.id], { includeInactive: true });

    if (facility.is_active && !isActive) {
      const [activeSessions] = await connection.execute(
        `SELECT id
           FROM parking_sessions
          WHERE facility_id = ? AND status = 'ACTIVE'
          LIMIT 1
          FOR UPDATE`,
        [facility.id],
      );
      const [occupiedSlots] = await connection.execute(
        `SELECT id
           FROM parking_slots
          WHERE facility_id = ? AND status = 'OCCUPIED'
          LIMIT 1
          FOR UPDATE`,
        [facility.id],
      );
      if (activeSessions.length > 0 || occupiedSlots.length > 0) {
        throw new ApiError(409, 'A facility with active sessions or occupied slots cannot be deactivated.');
      }
    }

    if (Boolean(facility.is_active) !== isActive) {
      await connection.execute(
        'UPDATE facilities SET is_active = ? WHERE id = ?',
        [isActive, facility.id],
      );
      await recordAuditLog(connection, {
        userId,
        facilityId: facility.id,
        action: 'FACILITY_STATUS_CHANGED',
        description: `Facility ${facility.id} was ${isActive ? 'activated' : 'deactivated'}.`,
        entityType: 'FACILITY',
        entityId: facility.id,
      });
    }
    return toFacility(await findFacility(connection, facility.id));
  });
}
