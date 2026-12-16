import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as slotController from '../controllers/slotController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireFacilityAccess } from '../middleware/facilityAccessMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import { isPositiveDatabaseId, objectBodyValidator } from '../utils/validation.js';

const router = Router();
const slotTypes = ['STANDARD', 'ACCESSIBLE', 'EV', 'MOTORCYCLE'];
const slotStatuses = ['AVAILABLE', 'OCCUPIED', 'MAINTENANCE'];

const slotIdValidator = param('id')
  .custom(isPositiveDatabaseId)
  .withMessage('Slot ID must be a positive database ID.');
const facilityIdQuery = () => query('facility_id')
  .optional()
  .custom(isPositiveDatabaseId)
  .withMessage('facility_id must be a positive database ID.');
const statusQuery = query('status')
  .optional()
  .isString().withMessage('status must be a string.')
  .bail()
  .toUpperCase()
  .isIn(slotStatuses).withMessage(`status must be one of: ${slotStatuses.join(', ')}.`);

const slotNumberValidator = (optional = false) => {
  const validator = body('slot_number');
  if (optional) {
    validator.optional();
  }
  return validator
    .isString().withMessage('slot_number must be a string.')
    .bail()
    .trim()
    .toUpperCase()
    .isLength({ min: 1, max: 30 }).withMessage('slot_number must be between 1 and 30 characters.');
};

const createValidators = [
  objectBodyValidator(['facility_id', 'slot_number', 'slot_type']),
  body('facility_id')
    .custom(isPositiveDatabaseId).withMessage('facility_id must be a positive database ID.'),
  slotNumberValidator(),
  body('slot_type')
    .optional()
    .isString().withMessage('slot_type must be a string.')
    .bail()
    .toUpperCase()
    .isIn(slotTypes).withMessage(`slot_type must be one of: ${slotTypes.join(', ')}.`),
];

const updateValidators = [
  objectBodyValidator(['slot_number', 'slot_type']),
  slotNumberValidator(true),
  body('slot_type')
    .optional()
    .isString().withMessage('slot_type must be a string.')
    .bail()
    .toUpperCase()
    .isIn(slotTypes).withMessage(`slot_type must be one of: ${slotTypes.join(', ')}.`),
];

router.get(
  '/',
  authenticate,
  [facilityIdQuery(), statusQuery],
  validateRequest,
  slotController.list,
);
router.get(
  '/availability',
  authenticate,
  facilityIdQuery(),
  validateRequest,
  slotController.availability,
);
router.get('/:id', authenticate, slotIdValidator, validateRequest, slotController.getById);
router.post(
  '/',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER'),
  createValidators,
  validateRequest,
  requireFacilityAccess((req) => [req.body.facility_id]),
  slotController.create,
);
router.put(
  '/:id',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER'),
  slotIdValidator,
  updateValidators,
  validateRequest,
  slotController.update,
);
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER'),
  slotIdValidator,
  [
    objectBodyValidator(['status']),
    body('status')
      .isString().withMessage('status must be a string.')
      .bail()
      .toUpperCase()
      .isIn(slotStatuses).withMessage(`status must be one of: ${slotStatuses.join(', ')}.`),
  ],
  validateRequest,
  slotController.updateStatus,
);

export default router;
