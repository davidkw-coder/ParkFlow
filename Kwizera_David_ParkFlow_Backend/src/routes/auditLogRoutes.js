import { Router } from 'express';
import { query } from 'express-validator';
import * as auditLogController from '../controllers/auditLogController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import {
  dateRangeValidator,
  dateValidator,
  facilityIdValidator,
  paginationValidators,
} from '../utils/reportQueryValidators.js';
import { isPositiveDatabaseId } from '../utils/validation.js';

const router = Router();

router.get(
  '/',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER'),
  [
    facilityIdValidator(),
    ...paginationValidators,
    query('user_id')
      .optional()
      .custom(isPositiveDatabaseId)
      .withMessage('user_id must be a positive database ID.'),
    query('action')
      .optional()
      .isString().withMessage('action must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 80 })
      .withMessage('action must contain from 1 to 80 characters.'),
    query('entity_type')
      .optional()
      .isString().withMessage('entity_type must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 80 })
      .withMessage('entity_type must contain from 1 to 80 characters.'),
    dateValidator('start_date'),
    dateValidator('end_date'),
    dateRangeValidator,
  ],
  validateRequest,
  auditLogController.list,
);

export default router;
