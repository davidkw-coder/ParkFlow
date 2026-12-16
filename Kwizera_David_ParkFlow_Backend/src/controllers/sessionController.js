import {
  getSession,
  listActiveSessions,
  searchActiveSessions,
} from '../services/sessionService.js';
import { getCheckoutSummary } from '../services/checkoutService.js';

export async function listActive(req, res, next) {
  try {
    const data = await listActiveSessions(req.user, {
      facilityId: req.query.facility_id,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Active parking sessions retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function search(req, res, next) {
  try {
    const data = await searchActiveSessions(req.user, {
      facilityId: req.query.facility_id,
      search: req.query.q,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Active parking sessions searched successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const data = await getSession(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: 'Parking session retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function checkout(req, res, next) {
  try {
    const data = await getCheckoutSummary(req.params.id, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Checkout fee calculated successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
