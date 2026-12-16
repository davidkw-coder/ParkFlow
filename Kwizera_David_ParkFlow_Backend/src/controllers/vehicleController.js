import {
  getVehicle,
  listVehicles,
  registerVehicle,
} from '../services/vehicleService.js';

export async function register(req, res, next) {
  try {
    const data = await registerVehicle(req.body, req.user.id);
    return res.status(201).json({
      success: true,
      message: 'Vehicle registered successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function list(req, res, next) {
  try {
    const data = await listVehicles(req.user, {
      registrationNumber: req.query.registration_number,
      facilityId: req.query.facility_id,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Vehicles retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const data = await getVehicle(req.params.id, req.user, {
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Vehicle retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
