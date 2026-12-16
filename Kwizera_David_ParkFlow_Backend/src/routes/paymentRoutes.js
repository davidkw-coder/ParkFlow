import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as paymentController from '../controllers/paymentController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import { parseMoneyToCents } from '../utils/calculateParkingFee.js';
import { isPositiveDatabaseId, objectBodyValidator } from '../utils/validation.js';

const router = Router();
const paymentRoles = ['OWNER', 'MANAGER', 'CASHIER'];
const paymentMethods = ['CASH', 'MOBILE_MONEY'];
const paymentStatuses = ['PENDING', 'SUCCESS', 'FAILED', 'VOIDED'];

const paymentIdValidator = param('id')
  .custom(isPositiveDatabaseId)
  .withMessage('Payment ID must be a positive database ID.');
const facilityIdQuery = query('facility_id')
  .optional()
  .custom(isPositiveDatabaseId)
  .withMessage('facility_id must be a positive database ID.');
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
const dateValidator = (field) => query(field)
  .optional()
  .matches(/^\d{4}-\d{2}-\d{2}$/)
  .withMessage(`${field} must use YYYY-MM-DD format.`)
  .bail()
  .isISO8601({ strict: true, strictSeparator: true })
  .withMessage(`${field} must be a valid calendar date.`);

const createPaymentValidators = [
  objectBodyValidator(['session_id', 'amount', 'method']),
  body('session_id')
    .custom(isPositiveDatabaseId)
    .withMessage('session_id must be a positive database ID.'),
  body('amount')
    .custom((value) => parseMoneyToCents(value) !== null)
    .withMessage('amount must be a non-negative decimal with at most two fraction digits.'),
  body('method')
    .isString().withMessage('method must be a string.')
    .bail()
    .trim()
    .toUpperCase()
    .isIn(paymentMethods).withMessage(`method must be one of: ${paymentMethods.join(', ')}.`),
];

router.post(
  '/',
  authenticate,
  authorizeRoles(...paymentRoles),
  createPaymentValidators,
  validateRequest,
  paymentController.create,
);
router.get(
  '/',
  authenticate,
  authorizeRoles(...paymentRoles),
  [facilityIdQuery, ...paginationValidators, dateValidator('from'), dateValidator('to'),
    query('method').optional().isString().bail().toUpperCase().isIn(paymentMethods)
      .withMessage(`method must be one of: ${paymentMethods.join(', ')}.`),
    query('status').optional().isString().bail().toUpperCase().isIn(paymentStatuses)
      .withMessage(`status must be one of: ${paymentStatuses.join(', ')}.`)],
  validateRequest,
  paymentController.list,
);
router.get(
  '/:id/receipt',
  authenticate,
  authorizeRoles(...paymentRoles),
  paymentIdValidator,
  validateRequest,
  paymentController.receipt,
);
router.post(
  '/:id/confirm',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER'),
  paymentIdValidator,
  validateRequest,
  paymentController.confirm,
);
router.post(
  '/:id/void',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER'),
  paymentIdValidator,
  validateRequest,
  paymentController.voidPayment,
);
router.get(
  '/:id',
  authenticate,
  authorizeRoles(...paymentRoles),
  paymentIdValidator,
  validateRequest,
  paymentController.getById,
);

export default router;
