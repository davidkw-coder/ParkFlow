import { Router } from 'express';
import { query } from 'express-validator';
import * as reportController from '../controllers/reportController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import {
  dateRangeValidator,
  dateValidator,
  facilityIdValidator,
  paginationValidators,
} from '../utils/reportQueryValidators.js';

const router = Router();
const reportRoles = ['OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER'];
const sessionStatuses = ['ACTIVE', 'COMPLETED', 'CANCELLED'];
const vehicleTypes = ['CAR', 'MOTORCYCLE', 'VAN', 'TRUCK', 'BUS', 'OTHER'];
const paymentMethods = ['CASH', 'MOBILE_MONEY'];

const commonDateValidators = [
  dateValidator('start_date'),
  dateValidator('end_date'),
  dateRangeValidator,
  facilityIdValidator(),
];

router.get(
  '/revenue',
  authenticate,
  authorizeRoles(...reportRoles),
  [
    ...commonDateValidators,
    query('payment_method')
      .optional()
      .isString().withMessage('payment_method must be a string.')
      .bail()
      .trim()
      .toUpperCase()
      .isIn(paymentMethods)
      .withMessage(`payment_method must be one of: ${paymentMethods.join(', ')}.`),
  ],
  validateRequest,
  reportController.revenue,
);

router.get(
  '/sessions',
  authenticate,
  authorizeRoles(...reportRoles),
  [
    ...commonDateValidators,
    ...paginationValidators,
    query('status')
      .optional()
      .isString().withMessage('status must be a string.')
      .bail()
      .trim()
      .toUpperCase()
      .isIn(sessionStatuses)
      .withMessage(`status must be one of: ${sessionStatuses.join(', ')}.`),
    query('vehicle_type')
      .optional()
      .isString().withMessage('vehicle_type must be a string.')
      .bail()
      .trim()
      .toUpperCase()
      .isIn(vehicleTypes)
      .withMessage(`vehicle_type must be one of: ${vehicleTypes.join(', ')}.`),
  ],
  validateRequest,
  reportController.sessions,
);

router.get(
  '/vehicles',
  authenticate,
  authorizeRoles(...reportRoles),
  [
    ...commonDateValidators,
    ...paginationValidators,
    query('vehicle_type')
      .optional()
      .isString().withMessage('vehicle_type must be a string.')
      .bail()
      .trim()
      .toUpperCase()
      .isIn(vehicleTypes)
      .withMessage(`vehicle_type must be one of: ${vehicleTypes.join(', ')}.`),
    query('registration_number')
      .optional()
      .isString().withMessage('registration_number must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 20 })
      .withMessage('registration_number must contain from 1 to 20 characters.')
      .bail()
      .matches(/^[A-Za-z0-9\s-]+$/)
      .withMessage('registration_number may contain letters, numbers, spaces, and hyphens only.'),
  ],
  validateRequest,
  reportController.vehicles,
);

router.get(
  '/occupancy',
  authenticate,
  authorizeRoles(...reportRoles),
  [
    facilityIdValidator(),
    dateValidator('start_date'),
    dateValidator('end_date'),
    dateRangeValidator,
  ],
  validateRequest,
  reportController.occupancy,
);

export default router;
