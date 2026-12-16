import { validationResult } from 'express-validator';
import { ApiError } from '../utils/apiError.js';

export function validateRequest(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const errors = result.array().map(({ path, msg }) => ({
    field: path,
    message: msg,
  }));
  return next(new ApiError(400, 'Invalid request data.', errors));
}
