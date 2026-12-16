import {
  getOccupancyReport,
  getRevenueReport,
  getSessionsReport,
  getVehiclesReport,
} from '../services/reportService.js';

export async function revenue(req, res, next) {
  try {
    const data = await getRevenueReport(req.user, {
      startDate: req.query.start_date,
      endDate: req.query.end_date,
      facilityId: req.query.facility_id,
      paymentMethod: req.query.payment_method,
    });
    return res.status(200).json({
      success: true,
      message: 'Revenue report retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function sessions(req, res, next) {
  try {
    const data = await getSessionsReport(req.user, {
      startDate: req.query.start_date,
      endDate: req.query.end_date,
      facilityId: req.query.facility_id,
      status: req.query.status,
      vehicleType: req.query.vehicle_type,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Parking sessions report retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function vehicles(req, res, next) {
  try {
    const data = await getVehiclesReport(req.user, {
      startDate: req.query.start_date,
      endDate: req.query.end_date,
      facilityId: req.query.facility_id,
      vehicleType: req.query.vehicle_type,
      registrationNumber: req.query.registration_number,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Vehicle report retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function occupancy(req, res, next) {
  try {
    const data = await getOccupancyReport(req.user, {
      facilityId: req.query.facility_id,
      startDate: req.query.start_date,
      endDate: req.query.end_date,
    });
    return res.status(200).json({
      success: true,
      message: 'Occupancy report retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
