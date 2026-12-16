import {
  createFacility,
  getFacility,
  listFacilities,
  updateFacility,
  updateFacilityStatus,
} from '../services/facilityService.js';

export async function list(req, res, next) {
  try {
    const facilities = await listFacilities(req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Facilities retrieved successfully.',
      data: facilities,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const facility = await getFacility(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: 'Facility retrieved successfully.',
      data: facility,
    });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const facility = await createFacility(req.body, req.user.id);
    return res.status(201).json({
      success: true,
      message: 'Facility created successfully.',
      data: facility,
    });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const facility = await updateFacility(req.params.id, req.body, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Facility updated successfully.',
      data: facility,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const facility = await updateFacilityStatus(
      req.params.id,
      req.body.is_active,
      req.user.id,
    );
    return res.status(200).json({
      success: true,
      message: `Facility ${facility.is_active ? 'activated' : 'deactivated'} successfully.`,
      data: facility,
    });
  } catch (error) {
    return next(error);
  }
}
