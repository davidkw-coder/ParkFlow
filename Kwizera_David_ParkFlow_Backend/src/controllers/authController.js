import { validationResult } from 'express-validator';
import { login } from '../services/authService.js';
import { createUser, getUserProfile } from '../services/userService.js';
import { ApiError } from '../utils/apiError.js';

function ensureValidRequest(req) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return;
  }

  const errors = result.array().map(({ path, msg }) => ({
    field: path,
    message: msg,
  }));
  throw new ApiError(400, 'Invalid request data.', errors);
}

export function validateRequest(req, res, next) {
  try {
    ensureValidRequest(req);
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function register(req, res, next) {
  try {
    const user = await createUser(req.body, req.user);
    return res.status(201).json({
      success: true,
      message: 'User created successfully.',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
}

export async function signIn(req, res, next) {
  try {
    const result = await login(req.body.email, req.body.password);
    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res, next) {
  try {
    const user = await getUserProfile(req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Profile retrieved successfully.',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
}

export function logout(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Logged out. Discard this access token; it remains valid until it expires.',
  });
}
