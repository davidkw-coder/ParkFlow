import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { canCreateRole } from '../utils/permissions.js';
import { hashPassword } from '../utils/passwordUtils.js';
import { assertFacilityAssignments, getActiveFacilitiesForUser } from './facilityAccessService.js';

function assertCanCreateRole(actorRole, requestedRole) {
  if (!canCreateRole(actorRole, requestedRole)) {
    throw new ApiError(403, 'You are not authorized to create a user with that role.');
  }
}

export async function getUserProfile(userId) {
  const [rows] = await pool.execute(
    `SELECT id, full_name, email, phone, role, is_active
       FROM users
      WHERE id = ?
      LIMIT 1`,
    [userId],
  );

  if (rows.length === 0) {
    throw new ApiError(404, 'User not found.');
  }

  return {
    ...rows[0],
    is_active: Boolean(rows[0].is_active),
    facilities: await getActiveFacilitiesForUser(rows[0].id),
  };
}

export async function createUser(input, authenticatedActor) {
  assertCanCreateRole(authenticatedActor.role, input.role);

  const passwordHash = await hashPassword(input.password);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [actorRows] = await connection.execute(
      'SELECT id, role, is_active FROM users WHERE id = ? FOR UPDATE',
      [authenticatedActor.id],
    );
    const actor = actorRows[0];
    if (!actor || !actor.is_active) {
      throw new ApiError(401, 'Authentication is required.');
    }
    assertCanCreateRole(actor.role, input.role);

    await assertFacilityAssignments(connection, actor.id, input.facility_ids);

    const [existingUsers] = await connection.execute(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [input.email],
    );
    if (existingUsers.length > 0) {
      throw new ApiError(409, 'An account with this email already exists.');
    }

    const [insertResult] = await connection.execute(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.full_name,
        input.email,
        input.phone || null,
        passwordHash,
        input.role,
      ],
    );

    for (const facilityId of input.facility_ids) {
      await connection.execute(
        'INSERT INTO facility_users (facility_id, user_id) VALUES (?, ?)',
        [facilityId, insertResult.insertId],
      );
    }

    const [facilities] = await connection.execute(
      `SELECT f.id, f.name
         FROM facilities AS f
        WHERE f.id IN (${input.facility_ids.map(() => '?').join(', ')})
        ORDER BY f.name, f.id`,
      input.facility_ids,
    );

    await connection.commit();
    return {
      id: insertResult.insertId,
      full_name: input.full_name,
      email: input.email,
      phone: input.phone || null,
      role: input.role,
      is_active: true,
      facilities,
    };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'An account or facility assignment already exists.');
    }
    throw error;
  } finally {
    connection.release();
  }
}
