import { getDashboardOverview } from '../services/dashboardService.js';

export async function overview(req, res, next) {
  try {
    const data = await getDashboardOverview(req.user, {
      facilityId: req.query.facility_id,
    });
    return res.status(200).json({
      success: true,
      message: 'Dashboard overview retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
