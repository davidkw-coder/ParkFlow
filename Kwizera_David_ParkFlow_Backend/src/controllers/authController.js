import { login } from '../services/authService.js';
import { createUser, getUserProfile } from '../services/userService.js';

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
    const result = await login(req.body.email, req.body.password, req.ip);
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
