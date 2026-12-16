import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import { generateAccessToken } from '../utils/generateToken.js';
import { verifyPassword } from '../utils/passwordUtils.js';
import { getActiveFacilitiesForUser } from './facilityAccessService.js';

const invalidCredentials = () => new ApiError(401, 'Invalid email or password.');

export async function login(email, password) {
  const [rows] = await pool.execute(
    `SELECT id, full_name, email, phone, password_hash, role, is_active
       FROM users
      WHERE email = ?
      LIMIT 1`,
    [email],
  );
  const user = rows[0];
  const passwordMatches = await verifyPassword(password, user?.password_hash);
  if (!user || !passwordMatches || !user.is_active) {
    throw invalidCredentials();
  }

  const facilities = await getActiveFacilitiesForUser(user.id);
  const accessToken = generateAccessToken(user, facilities.map((facility) => facility.id));

  return {
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      facilities,
    },
    accessToken,
  };
}
