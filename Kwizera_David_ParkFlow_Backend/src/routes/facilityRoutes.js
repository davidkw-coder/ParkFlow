import { Router } from 'express';
import { body, param } from 'express-validator';
import * as facilityController from '../controllers/facilityController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import { isPositiveDatabaseId, objectBodyValidator } from '../utils/validation.js';

const router = Router();
const facilityFields = ['name', 'location', 'address', 'description', 'total_capacity'];

const facilityIdValidator = param('id')
  .custom(isPositiveDatabaseId)
  .withMessage('Facility ID must be a positive database ID.');

const createValidators = [
  objectBodyValidator(facilityFields),
  body('name')
    .isString().withMessage('Name must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 150 }).withMessage('Name must be between 1 and 150 characters.'),
  body('location')
    .isString().withMessage('Location must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 255 }).withMessage('Location must be between 1 and 255 characters.'),
  body('address')
    .optional({ values: 'null' })
    .isString().withMessage('Address must be a string or null.')
    .bail()
    .trim()
    .isLength({ max: 500 }).withMessage('Address cannot exceed 500 characters.'),
  body('description')
    .optional({ values: 'null' })
    .isString().withMessage('Description must be a string or null.')
    .bail()
    .isLength({ max: 65535 }).withMessage('Description is too long.'),
  body('total_capacity')
    .isInt({ min: 1, max: 4294967295 }).withMessage('Total capacity must be a positive integer.')
    .bail()
    .toInt(),
];

const updateValidators = [
  objectBodyValidator(facilityFields),
  body('name')
    .optional()
    .isString().withMessage('Name must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 150 }).withMessage('Name must be between 1 and 150 characters.'),
  body('location')
    .optional()
    .isString().withMessage('Location must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 255 }).withMessage('Location must be between 1 and 255 characters.'),
  body('address')
    .optional({ values: 'null' })
    .isString().withMessage('Address must be a string or null.')
    .bail()
    .trim()
    .isLength({ max: 500 }).withMessage('Address cannot exceed 500 characters.'),
  body('description')
    .optional({ values: 'null' })
    .isString().withMessage('Description must be a string or null.')
    .bail()
    .isLength({ max: 65535 }).withMessage('Description is too long.'),
  body('total_capacity')
    .optional()
    .isInt({ min: 1, max: 4294967295 }).withMessage('Total capacity must be a positive integer.')
    .bail()
    .toInt(),
];

router.get('/', authenticate, facilityController.list);
router.get('/:id', authenticate, facilityIdValidator, validateRequest, facilityController.getById);
router.post(
  '/',
  authenticate,
  authorizeRoles('OWNER'),
  createValidators,
  validateRequest,
  facilityController.create,
);
router.put(
  '/:id',
  authenticate,
  authorizeRoles('OWNER'),
  facilityIdValidator,
  updateValidators,
  validateRequest,
  facilityController.update,
);
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('OWNER'),
  facilityIdValidator,
  [
    objectBodyValidator(['is_active']),
    body('is_active')
      .custom((value) => typeof value === 'boolean')
      .withMessage('is_active must be a boolean.'),
  ],
  validateRequest,
  facilityController.updateStatus,
);

export default router;
