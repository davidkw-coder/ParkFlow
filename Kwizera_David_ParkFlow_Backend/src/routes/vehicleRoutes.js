import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as vehicleController from '../controllers/vehicleController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import {
  isPositiveDatabaseId,
  isSafePhotoReference,
  objectBodyValidator,
} from '../utils/validation.js';
import { normalizeRegistration } from '../utils/normalizeRegistration.js';

const router = Router();
const vehicleTypes = ['CAR', 'MOTORCYCLE', 'VAN', 'TRUCK', 'BUS', 'OTHER'];
const registrationPattern = /^[A-Z0-9]{2,20}$/;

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

const vehicleIdValidator = param('id')
  .custom(isPositiveDatabaseId)
  .withMessage('Vehicle ID must be a positive database ID.');

const registrationSearchValidator = query('registration_number')
  .optional()
  .isString().withMessage('registration_number must be a string.')
  .bail()
  .customSanitizer(normalizeRegistration)
  .matches(/^[A-Z0-9]{1,20}$/)
  .withMessage('registration_number must contain up to 20 letters or numbers.');

const registrationValidators = [
  objectBodyValidator([
    'registration_number',
    'vehicle_type',
    'phone_number',
    'facility_id',
    'slot_id',
    'photo_reference',
  ]),
  body('registration_number')
    .isString().withMessage('registration_number must be a string.')
    .bail()
    .customSanitizer(normalizeRegistration)
    .matches(registrationPattern)
    .withMessage('registration_number must contain 2 to 20 letters or numbers.'),
  body('vehicle_type')
    .isString().withMessage('vehicle_type must be a string.')
    .bail()
    .trim()
    .toUpperCase()
    .isIn(vehicleTypes).withMessage(`vehicle_type must be one of: ${vehicleTypes.join(', ')}.`),
  body('phone_number')
    .optional({ values: 'null' })
    .isString().withMessage('phone_number must be a string or null.')
    .bail()
    .trim()
    .matches(/^\+?[0-9\s().-]{7,32}$/)
    .withMessage('phone_number format is invalid.')
    .bail()
    .custom((value) => value.replace(/\D/g, '').length >= 7)
    .withMessage('phone_number must contain at least 7 digits.'),
  body('facility_id')
    .custom(isPositiveDatabaseId)
    .withMessage('facility_id must be a positive database ID.'),
  body('slot_id')
    .custom(isPositiveDatabaseId)
    .withMessage('slot_id must be a positive database ID.'),
  body('photo_reference')
    .optional({ values: 'null' })
    .isString().withMessage('photo_reference must be a string or null.')
    .bail()
    .trim()
    .isLength({ max: 2048 }).withMessage('photo_reference cannot exceed 2048 characters.')
    .bail()
    .custom(isSafePhotoReference)
    .withMessage('photo_reference must be an HTTPS URL or a path under uploads/vehicles/.'),
];

router.post(
  '/',
  authenticate,
  authorizeRoles('ATTENDANT'),
  registrationValidators,
  validateRequest,
  vehicleController.register,
);
router.get(
  '/',
  authenticate,
  [facilityIdQuery, registrationSearchValidator, ...paginationValidators],
  validateRequest,
  vehicleController.list,
);
router.get(
  '/:id',
  authenticate,
  [vehicleIdValidator, ...paginationValidators],
  validateRequest,
  vehicleController.getById,
);

export default router;
