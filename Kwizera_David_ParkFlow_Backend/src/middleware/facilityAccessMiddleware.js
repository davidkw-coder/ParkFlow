import { assertUserFacilityAccess } from '../services/facilityAccessService.js';
import { ApiError } from '../utils/apiError.js';

export function requireFacilityAccess(selectFacilityIds, options = {}) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication is required.'));
    }

    let facilityIds;
    try {
      facilityIds = selectFacilityIds(req);
    } catch (error) {
      return next(error);
    }
    if (!Array.isArray(facilityIds) || facilityIds.length === 0) {
      return next(new ApiError(400, 'At least one facility ID is required.'));
    }

    try {
      assertUserFacilityAccess(req.user, facilityIds, options);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
