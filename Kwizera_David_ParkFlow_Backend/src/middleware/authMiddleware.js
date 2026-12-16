import jwt from 'jsonwebtoken';
import { pool } from '../config/db.js';
import { getJwtSecret } from '../config/env.js';
import { getAssignedFacilitiesForUser } from '../services/facilityAccessService.js';
import { ApiError } from '../utils/apiError.js';

const unauthorized = () => new ApiError(401, 'A valid access token is required.');

export async function authenticate(req, res, next) {
  const authorization = req.get('authorization');
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return next(unauthorized());
  }

  let payload;
  try {
    payload = jwt.verify(match[1], getJwtSecret(), { algorithms: ['HS256'] });
  } catch (error) {
    if (['TokenExpiredError', 'JsonWebTokenError', 'NotBeforeError'].includes(error.name)) {
      return next(unauthorized());
    }
    return next(error);
  }

  if (
    typeof payload !== 'object'
    || payload === null
    || !/^[1-9]\d*$/.test(String(payload.sub ?? ''))
  ) {
    return next(unauthorized());
  }

  try {
    const [rows] = await pool.execute(
      `SELECT id, full_name, email, phone, role, is_active
         FROM users
        WHERE id = ? AND is_active = TRUE
        LIMIT 1`,
      [payload.sub],
    );
    const user = rows[0];
    if (!user) {
      return next(unauthorized());
    }

    const facilities = await getAssignedFacilitiesForUser(user.id);
    req.user = {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      is_active: Boolean(user.is_active),
      facilityIds: facilities.map((facility) => facility.id),
      assignedFacilityIds: facilities.map((facility) => facility.id),
    };
    return next();
  } catch (error) {
    return next(error);
  }
}
