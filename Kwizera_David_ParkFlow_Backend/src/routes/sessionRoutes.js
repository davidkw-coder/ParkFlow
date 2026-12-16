import { Router } from 'express';
import { param, query } from 'express-validator';
import * as sessionController from '../controllers/sessionController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import { isPositiveDatabaseId } from '../utils/validation.js';

const router = Router();

const paginationValidators = [
  query('page')
    .optional()
    .isInt({ min: 1, max: 1000000 }).withMessage('page must be a positive integer.')
    .bail()
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('limit must be an integer from 1 to 100.')
    .bail()
    .toInt(),
];

const facilityIdQuery = query('facility_id')
  .optional()
  .custom(isPositiveDatabaseId)
  .withMessage('facility_id must be a positive database ID.');

const sessionIdValidator = param('id')
  .custom(isPositiveDatabaseId)
  .withMessage('Session ID must be a positive database ID.');

const searchValidator = query('q')
  .isString().withMessage('q is required and must be a string.')
  .bail()
  .trim()
  .isLength({ min: 1, max: 40 }).withMessage('q must be between 1 and 40 characters.')
  .bail()
  .matches(/^[A-Za-z0-9][A-Za-z0-9\s-]*$/)
  .withMessage('q may contain letters, numbers, spaces, and hyphens only.')
  .bail()
  .toUpperCase();

router.get(
  '/active',
  authenticate,
  [facilityIdQuery, ...paginationValidators],
  validateRequest,
  sessionController.listActive,
);
router.get(
  '/search',
  authenticate,
  [searchValidator, facilityIdQuery, ...paginationValidators],
  validateRequest,
  sessionController.search,
);
router.get(
  '/:id',
  authenticate,
  [sessionIdValidator],
  validateRequest,
  sessionController.getById,
);
router.post(
  '/:id/checkout',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER', 'CASHIER'),
  sessionIdValidator,
  validateRequest,
  sessionController.checkout,
);

export default router;
