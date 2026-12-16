import { listAuditLogs } from '../services/auditLogService.js';

export async function list(req, res, next) {
  try {
    const data = await listAuditLogs(req.user, {
      userId: req.query.user_id,
      facilityId: req.query.facility_id,
      action: req.query.action,
      entityType: req.query.entity_type,
      startDate: req.query.start_date,
      endDate: req.query.end_date,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Audit logs retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
