import {
  createSlot,
  getAvailability,
  getSlot,
  listSlots,
  updateSlot,
  updateSlotStatus,
} from '../services/slotService.js';

export async function list(req, res, next) {
  try {
    const slots = await listSlots(req.user, {
      facilityId: req.query.facility_id,
      status: req.query.status,
    });
    return res.status(200).json({
      success: true,
      message: 'Parking slots retrieved successfully.',
      data: slots,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const slot = await getSlot(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: 'Parking slot retrieved successfully.',
      data: slot,
    });
  } catch (error) {
    return next(error);
  }
}

export async function availability(req, res, next) {
  try {
    const data = await getAvailability(req.user, req.query.facility_id);
    return res.status(200).json({
      success: true,
      message: 'Slot availability retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const slot = await createSlot(req.body, req.user.id);
    return res.status(201).json({
      success: true,
      message: 'Parking slot created successfully.',
      data: slot,
    });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const slot = await updateSlot(req.params.id, req.body, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Parking slot updated successfully.',
      data: slot,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const slot = await updateSlotStatus(
      req.params.id,
      req.body.status,
      req.user.id,
    );
    return res.status(200).json({
      success: true,
      message: 'Parking slot status updated successfully.',
      data: slot,
    });
  } catch (error) {
    return next(error);
  }
}
