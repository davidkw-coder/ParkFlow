import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import {
  assertCurrentFacilityAssignments,
  assertFacilityAssignments,
  lockActiveActor,
} from './facilityAccessService.js';
import { withTransaction } from '../utils/withTransaction.js';
import { recordAuditLog } from '../utils/auditLog.js';

const slotColumns = 'id, facility_id, slot_number, slot_type, status';

function toAvailability(row) {
  const totalSlots = Number(row.total_slots);
  const availableSlots = Number(row.available_slots);
  const occupiedSlots = Number(row.occupied_slots);
  const maintenanceSlots = Number(row.maintenance_slots);
  return {
    total_slots: totalSlots,
    available_slots: availableSlots,
    occupied_slots: occupiedSlots,
    maintenance_slots: maintenanceSlots,
    occupancy_percentage: totalSlots === 0
      ? 0
      : Number(((occupiedSlots / totalSlots) * 100).toFixed(2)),
  };
}

async function findSlot(executor, slotId, { lock = false } = {}) {
  const [rows] = await executor.execute(
    `SELECT ${slotColumns}
       FROM parking_slots
      WHERE id = ?
      LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [slotId],
  );
  return rows[0] ?? null;
}

async function lockActiveFacility(executor, actorId, facilityId) {
  const [rows] = await executor.execute(
    'SELECT id, total_capacity, is_active FROM facilities WHERE id = ? FOR UPDATE',
    [facilityId],
  );
  const facility = rows[0];
  if (!facility) {
    throw new ApiError(404, 'Facility not found.');
  }

  await assertFacilityAssignments(executor, actorId, [facility.id], { includeInactive: true });
  if (!facility.is_active) {
    throw new ApiError(409, 'Parking slots cannot be managed while the facility is inactive.');
  }
  return facility;
}

export async function listSlots(user, { facilityId, status } = {}) {
  if (facilityId !== undefined) {
    await assertCurrentFacilityAssignments(pool, user.id, [facilityId], { includeInactive: true });
  }

  const values = [user.id];
  let filters = '';
  if (facilityId !== undefined) {
    filters += ' AND s.facility_id = ?';
    values.push(facilityId);
  }
  if (status !== undefined) {
    filters += ' AND s.status = ?';
    values.push(status);
  }

  const [rows] = await pool.execute(
    `SELECT s.id, s.facility_id, s.slot_number, s.slot_type, s.status
       FROM parking_slots AS s
       INNER JOIN facility_users AS fu ON fu.facility_id = s.facility_id
      WHERE fu.user_id = ?${filters}
      ORDER BY s.facility_id, s.slot_number, s.id`,
    values,
  );
  return rows;
}

export async function getSlot(slotId, user) {
  const slot = await findSlot(pool, slotId);
  if (!slot) {
    throw new ApiError(404, 'Parking slot not found.');
  }
  await assertCurrentFacilityAssignments(pool, user.id, [slot.facility_id], { includeInactive: true });
  return slot;
}

export async function getAvailability(user, facilityId) {
  if (facilityId !== undefined) {
    await assertCurrentFacilityAssignments(pool, user.id, [facilityId], { includeInactive: true });
  }
  const filters = facilityId === undefined ? '' : ' AND s.facility_id = ?';
  const values = facilityId === undefined ? [user.id] : [user.id, facilityId];
  const [rows] = await pool.execute(
    `SELECT COUNT(s.id) AS total_slots,
            COALESCE(SUM(s.status = 'AVAILABLE'), 0) AS available_slots,
            COALESCE(SUM(s.status = 'OCCUPIED'), 0) AS occupied_slots,
            COALESCE(SUM(s.status = 'MAINTENANCE'), 0) AS maintenance_slots
       FROM parking_slots AS s
       INNER JOIN facility_users AS fu ON fu.facility_id = s.facility_id
      WHERE fu.user_id = ?${filters}`,
    values,
  );
  return toAvailability(rows[0]);
}

export async function createSlot(input, userId) {
  try {
    return await withTransaction(async (connection) => {
      await lockActiveActor(connection, userId, ['OWNER', 'MANAGER']);
      const facility = await lockActiveFacility(connection, userId, input.facility_id);
      const [countRows] = await connection.execute(
        'SELECT COUNT(*) AS slot_count FROM parking_slots WHERE facility_id = ?',
        [facility.id],
      );
      if (Number(countRows[0].slot_count) >= Number(facility.total_capacity)) {
        throw new ApiError(409, 'The facility has reached its configured slot capacity.');
      }

      const [result] = await connection.execute(
        `INSERT INTO parking_slots (facility_id, slot_number, slot_type)
         VALUES (?, ?, ?)`,
        [facility.id, input.slot_number, input.slot_type ?? 'STANDARD'],
      );
      const slot = await findSlot(connection, result.insertId);
      await recordAuditLog(connection, {
        userId,
        facilityId: facility.id,
        action: 'PARKING_SLOT_CREATED',
        description: `Slot ${slot.slot_number} was created.`,
        entityType: 'PARKING_SLOT',
        entityId: slot.id,
      });
      return slot;
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'A slot with that number already exists in this facility.');
    }
    throw error;
  }
}

export async function updateSlot(slotId, input, userId) {
  try {
    return await withTransaction(async (connection) => {
      await lockActiveActor(connection, userId, ['OWNER', 'MANAGER']);
      const currentSlot = await findSlot(connection, slotId);
      if (!currentSlot) {
        throw new ApiError(404, 'Parking slot not found.');
      }
      await lockActiveFacility(connection, userId, currentSlot.facility_id);
      const slot = await findSlot(connection, slotId, { lock: true });
      if (!slot || String(slot.facility_id) !== String(currentSlot.facility_id)) {
        throw new ApiError(409, 'The slot changed while the update was being processed.');
      }

      const [activeSessions] = await connection.execute(
        `SELECT id
           FROM parking_sessions
          WHERE active_slot_id = ?
          LIMIT 1
          FOR UPDATE`,
        [slot.id],
      );
      if (slot.status === 'OCCUPIED' || activeSessions.length > 0) {
        throw new ApiError(409, 'A slot with an active session cannot be edited.');
      }

      const columns = { slot_number: 'slot_number', slot_type: 'slot_type' };
      const fields = Object.keys(input).filter((field) => columns[field]);
      const assignments = fields.map((field) => `${columns[field]} = ?`).join(', ');
      await connection.execute(
        `UPDATE parking_slots SET ${assignments} WHERE id = ?`,
        [...fields.map((field) => input[field]), slot.id],
      );
      const updatedSlot = await findSlot(connection, slot.id);
      await recordAuditLog(connection, {
        userId,
        facilityId: slot.facility_id,
        action: 'PARKING_SLOT_UPDATED',
        description: `Slot ${slot.id} details were updated.`,
        entityType: 'PARKING_SLOT',
        entityId: slot.id,
      });
      return updatedSlot;
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'A slot with that number already exists in this facility.');
    }
    throw error;
  }
}

export async function updateSlotStatus(slotId, status, userId) {
  return withTransaction(async (connection) => {
    await lockActiveActor(connection, userId, ['OWNER', 'MANAGER']);
    const currentSlot = await findSlot(connection, slotId);
    if (!currentSlot) {
      throw new ApiError(404, 'Parking slot not found.');
    }
    await lockActiveFacility(connection, userId, currentSlot.facility_id);
    const slot = await findSlot(connection, slotId, { lock: true });
    if (!slot || String(slot.facility_id) !== String(currentSlot.facility_id)) {
      throw new ApiError(409, 'The slot changed while the update was being processed.');
    }
    if (slot.status === status) {
      return slot;
    }

    const [activeSessions] = await connection.execute(
      `SELECT id
         FROM parking_sessions
        WHERE active_slot_id = ?
        LIMIT 1
        FOR UPDATE`,
      [slot.id],
    );
    if (activeSessions.length > 0) {
      throw new ApiError(409, 'A slot with an active session cannot be manually changed.');
    }
    if (slot.status === 'OCCUPIED' || status === 'OCCUPIED') {
      throw new ApiError(409, 'OCCUPIED status is managed by vehicle entry and checkout operations.');
    }

    const allowedTransitions = new Set([
      'AVAILABLE:MAINTENANCE',
      'MAINTENANCE:AVAILABLE',
    ]);
    if (!allowedTransitions.has(`${slot.status}:${status}`)) {
      throw new ApiError(409, 'This parking slot status transition is not permitted.');
    }

    await connection.execute(
      'UPDATE parking_slots SET status = ? WHERE id = ?',
      [status, slot.id],
    );
    await recordAuditLog(connection, {
      userId,
      facilityId: slot.facility_id,
      action: 'PARKING_SLOT_STATUS_CHANGED',
      description: `Slot ${slot.slot_number} changed from ${slot.status} to ${status}.`,
      entityType: 'PARKING_SLOT',
      entityId: slot.id,
    });
    return await findSlot(connection, slot.id);
  });
}
