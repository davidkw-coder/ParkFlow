import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { generateTicketNumber } from '../utils/generateTicket.js';
import { normalizeRegistration } from '../utils/normalizeRegistration.js';
import { withTransaction } from '../utils/withTransaction.js';
import { recordAuditLog } from '../utils/auditLog.js';
import {
  assertCurrentFacilityAssignments,
  assertFacilityAssignments,
  lockActiveActor,
} from './facilityAccessService.js';

const ticketInsertAttempts = 3;

function isDuplicateOf(error, indexName) {
  return error.code === 'ER_DUP_ENTRY'
    && String(error.message).toLowerCase().includes(indexName.toLowerCase());
}

function pagination(page, limit, total) {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}

async function insertSession(connection, { vehicleId, facilityId, slotId, userId }) {
  for (let attempt = 0; attempt < ticketInsertAttempts; attempt += 1) {
    const ticketNumber = generateTicketNumber();
    try {
      const [result] = await connection.execute(
        `INSERT INTO parking_sessions
          (ticket_number, vehicle_id, facility_id, slot_id, entry_time, status, registered_by)
         VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), 'ACTIVE', ?)`,
        [ticketNumber, vehicleId, facilityId, slotId, userId],
      );
      return { id: result.insertId, ticketNumber };
    } catch (error) {
      if (!isDuplicateOf(error, 'uq_parking_sessions_ticket')) {
        throw error;
      }
    }
  }

  throw new ApiError(503, 'A unique parking ticket could not be generated. Please retry.');
}

async function assertNoActiveSession(connection, vehicleId) {
  const [rows] = await connection.execute(
    `SELECT id
       FROM parking_sessions
      WHERE active_vehicle_id = ?
      LIMIT 1
      FOR UPDATE`,
    [vehicleId],
  );
  if (rows.length > 0) {
    throw new ApiError(409, 'This vehicle already has an active parking session.');
  }
}

async function loadRegistrationResult(connection, vehicleId, sessionId, slotId) {
  const [[vehicle]] = await connection.execute(
    `SELECT id, registration_number, vehicle_type, phone_number, photo_reference
       FROM vehicles
      WHERE id = ?`,
    [vehicleId],
  );
  const [[session]] = await connection.execute(
    `SELECT id, ticket_number, facility_id, slot_id,
            DATE_FORMAT(entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS entry_time, status
       FROM parking_sessions
      WHERE id = ?`,
    [sessionId],
  );
  const [[slot]] = await connection.execute(
    'SELECT id, slot_number, status FROM parking_slots WHERE id = ?',
    [slotId],
  );

  return { vehicle, session, slot };
}

export async function registerVehicle(input, userId) {
  try {
    return await withTransaction(async (connection) => {
      await lockActiveActor(connection, userId, ['ATTENDANT']);

      const [facilityRows] = await connection.execute(
        'SELECT id, is_active FROM facilities WHERE id = ? FOR UPDATE',
        [input.facility_id],
      );
      const facility = facilityRows[0];
      if (!facility) {
        throw new ApiError(404, 'Facility not found.');
      }
      if (!facility.is_active) {
        throw new ApiError(409, 'Vehicles cannot be registered at an inactive facility.');
      }
      await assertFacilityAssignments(connection, userId, [facility.id]);

      const [slotRows] = await connection.execute(
        `SELECT id, facility_id, slot_number, status
           FROM parking_slots
          WHERE id = ? AND facility_id = ?
          FOR UPDATE`,
        [input.slot_id, facility.id],
      );
      const slot = slotRows[0];
      if (!slot) {
        throw new ApiError(404, 'Parking slot not found in the selected facility.');
      }
      if (slot.status === 'OCCUPIED') {
        throw new ApiError(409, 'The selected parking slot is already occupied.');
      }
      if (slot.status === 'MAINTENANCE') {
        throw new ApiError(409, 'The selected parking slot is under maintenance.');
      }

      const registrationNumber = normalizeRegistration(input.registration_number);
      const [existingRows] = await connection.execute(
        'SELECT id FROM vehicles WHERE registration_number = ? LIMIT 1',
        [registrationNumber],
      );

      let vehicleId;
      const isNewVehicle = existingRows.length === 0;
      if (existingRows.length > 0) {
        vehicleId = existingRows[0].id;
        const [lockedVehicleRows] = await connection.execute(
          'SELECT id FROM vehicles WHERE id = ? FOR UPDATE',
          [vehicleId],
        );
        if (lockedVehicleRows.length === 0) {
          throw new ApiError(409, 'The vehicle record changed while registration was being processed.');
        }

        await assertNoActiveSession(connection, vehicleId);

        const updates = ['vehicle_type = ?'];
        const values = [input.vehicle_type];
        if (input.phone_number !== undefined) {
          updates.push('phone_number = ?');
          values.push(input.phone_number);
        }
        if (input.photo_reference !== undefined) {
          updates.push('photo_reference = ?');
          values.push(input.photo_reference);
        }
        values.push(vehicleId);
        await connection.execute(
          `UPDATE vehicles SET ${updates.join(', ')} WHERE id = ?`,
          values,
        );
      } else {
        const [result] = await connection.execute(
          `INSERT INTO vehicles
            (registration_number, vehicle_type, phone_number, photo_reference)
           VALUES (?, ?, ?, ?)`,
          [
            registrationNumber,
            input.vehicle_type,
            input.phone_number ?? null,
            input.photo_reference ?? null,
          ],
        );
        vehicleId = result.insertId;
      }

      const createdSession = await insertSession(connection, {
        vehicleId,
        facilityId: facility.id,
        slotId: slot.id,
        userId,
      });

      const [slotUpdate] = await connection.execute(
        `UPDATE parking_slots
            SET status = 'OCCUPIED'
          WHERE id = ? AND status = 'AVAILABLE'`,
        [slot.id],
      );
      if (slotUpdate.affectedRows !== 1) {
        throw new ApiError(409, 'The selected parking slot is no longer available.');
      }

      if (isNewVehicle) {
        await recordAuditLog(connection, {
          userId,
          facilityId: facility.id,
          action: 'VEHICLE_REGISTERED',
          description: `Vehicle ${registrationNumber} was registered.`,
          entityType: 'VEHICLE',
          entityId: vehicleId,
        });
      }
      await recordAuditLog(connection, {
        userId,
        facilityId: facility.id,
        action: 'PARKING_SESSION_CREATED',
        description: `Ticket ${createdSession.ticketNumber} was created for vehicle ${registrationNumber}.`,
        entityType: 'PARKING_SESSION',
        entityId: createdSession.id,
      });
      await recordAuditLog(connection, {
        userId,
        facilityId: facility.id,
        action: 'PARKING_SLOT_OCCUPIED',
        description: `Slot ${slot.slot_number} was occupied by ticket ${createdSession.ticketNumber}.`,
        entityType: 'PARKING_SLOT',
        entityId: slot.id,
      });

      return loadRegistrationResult(
        connection,
        vehicleId,
        createdSession.id,
        slot.id,
      );
    });
  } catch (error) {
    if (isDuplicateOf(error, 'uq_parking_sessions_active_vehicle')) {
      throw new ApiError(409, 'This vehicle already has an active parking session.');
    }
    if (isDuplicateOf(error, 'uq_parking_sessions_active_slot')) {
      throw new ApiError(409, 'The selected parking slot is already occupied.');
    }
    if (isDuplicateOf(error, 'uq_vehicles_registration_number')) {
      throw new ApiError(409, 'This vehicle was registered concurrently. Please retry.');
    }
    throw error;
  }
}

function vehicleScope(userId, facilityId) {
  const filters = [
    `EXISTS (
       SELECT 1
         FROM parking_sessions AS scoped_session
         INNER JOIN facility_users AS fu
           ON fu.facility_id = scoped_session.facility_id
        WHERE scoped_session.vehicle_id = v.id
          AND fu.user_id = ?`,
  ];
  const values = [userId];
  if (facilityId !== undefined) {
    filters[0] += ' AND scoped_session.facility_id = ?';
    values.push(facilityId);
  }
  filters[0] += ')';
  return { filters, values };
}

export async function listVehicles(user, {
  registrationNumber,
  facilityId,
  page,
  limit,
}) {
  if (facilityId !== undefined) {
    await assertCurrentFacilityAssignments(
      pool,
      user.id,
      [facilityId],
      { includeInactive: true },
    );
  }

  const { filters, values } = vehicleScope(user.id, facilityId);
  if (registrationNumber !== undefined) {
    filters.push('v.registration_number LIKE ?');
    values.push(`%${normalizeRegistration(registrationNumber)}%`);
  }
  const where = filters.join(' AND ');

  const [[countRow]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM vehicles AS v WHERE ${where}`,
    values,
  );
  const total = Number(countRow.total);
  const [rows] = await pool.execute(
    `SELECT v.id, v.registration_number, v.vehicle_type, v.phone_number,
            v.photo_reference, v.created_at, v.updated_at
       FROM vehicles AS v
      WHERE ${where}
      ORDER BY v.registration_number, v.id
      LIMIT ? OFFSET ?`,
    [...values, limit, (page - 1) * limit],
  );

  return { items: rows, pagination: pagination(page, limit, total) };
}

export async function getVehicle(vehicleId, user, { page, limit }) {
  const [vehicleRows] = await pool.execute(
    `SELECT v.id, v.registration_number, v.vehicle_type, v.phone_number,
            v.photo_reference, v.created_at, v.updated_at
       FROM vehicles AS v
      WHERE v.id = ?
        AND EXISTS (
          SELECT 1
            FROM parking_sessions AS scoped_session
            INNER JOIN facility_users AS fu
              ON fu.facility_id = scoped_session.facility_id
           WHERE scoped_session.vehicle_id = v.id
             AND fu.user_id = ?
        )
      LIMIT 1`,
    [vehicleId, user.id],
  );
  const vehicle = vehicleRows[0];
  if (!vehicle) {
    throw new ApiError(404, 'Vehicle not found.');
  }

  const historyFilters = 'ps.vehicle_id = ? AND fu.user_id = ?';
  const historyValues = [vehicleId, user.id];
  const [[countRow]] = await pool.execute(
    `SELECT COUNT(*) AS total
       FROM parking_sessions AS ps
       INNER JOIN facility_users AS fu ON fu.facility_id = ps.facility_id
      WHERE ${historyFilters}`,
    historyValues,
  );
  const total = Number(countRow.total);
  const [history] = await pool.execute(
    `SELECT ps.id, ps.ticket_number, ps.facility_id, f.name AS facility_name,
            ps.slot_id, s.slot_number,
            DATE_FORMAT(ps.entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS entry_time,
            DATE_FORMAT(ps.exit_time, '%Y-%m-%dT%H:%i:%s.000Z') AS exit_time,
            ps.duration_minutes, ps.status
       FROM parking_sessions AS ps
       INNER JOIN facility_users AS fu ON fu.facility_id = ps.facility_id
       INNER JOIN facilities AS f ON f.id = ps.facility_id
       INNER JOIN parking_slots AS s ON s.id = ps.slot_id
      WHERE ${historyFilters}
      ORDER BY ps.entry_time DESC, ps.id DESC
      LIMIT ? OFFSET ?`,
    [...historyValues, limit, (page - 1) * limit],
  );

  return {
    vehicle,
    parking_history: {
      items: history,
      pagination: pagination(page, limit, total),
    },
  };
}
