import jwt from 'jsonwebtoken';
import { config, getJwtSecret } from '../config/env.js';

export function generateAccessToken(user, facilityIds) {
  return jwt.sign(
    {
      role: user.role,
      facility_ids: facilityIds.map(String),
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      subject: String(user.id),
      expiresIn: config.jwtExpiresIn,
    },
  );
}
