import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { register, signIn, me, logout } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireFacilityAccess } from '../middleware/facilityAccessMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import { isStrongPassword } from '../utils/passwordUtils.js';
import { ROLES } from '../utils/permissions.js';

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Try again later.' },
});
const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many user creation attempts. Try again later.' },
});

const emailValidator = () => body('email')
  .isString().withMessage('Email must be a string.')
  .bail()
  .trim()
  .isEmail().withMessage('A valid email address is required.')
  .normalizeEmail();

const passwordValidator = body('password')
  .isString().withMessage('Password must be a string.')
  .bail()
  .custom(isStrongPassword)
  .withMessage('Password must be at least 12 characters and include uppercase, lowercase, and numeric characters; bcrypt accepts at most 72 UTF-8 bytes.');

const registrationValidators = [
  body('full_name')
    .isString().withMessage('Full name must be a string.')
    .bail()
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Full name must be between 2 and 150 characters.'),
  emailValidator(),
  body('phone')
    .optional({ values: 'null' })
    .isString().withMessage('Phone must be a string.')
    .bail()
    .trim()
    .matches(/^\+?[0-9\s()-]{7,32}$/).withMessage('Phone number format is invalid.'),
  passwordValidator,
  body('role')
    .isIn(ROLES).withMessage(`Role must be one of: ${ROLES.join(', ')}.`),
  body('facility_ids')
    .isArray({ min: 1, max: 100 }).withMessage('Select between 1 and 100 facilities.')
    .bail()
    .custom((ids) => ids.every((id) => Number.isSafeInteger(id) && id > 0))
    .withMessage('Facility IDs must be positive safe integers.')
    .bail()
    .custom((ids) => new Set(ids).size === ids.length)
    .withMessage('Facility IDs must not contain duplicates.'),
];

router.post(
  '/login',
  loginLimiter,
  [emailValidator(), body('password').isString().withMessage('Password must be a string.')],
  validateRequest,
  signIn,
);
router.post(
  '/register',
  registrationLimiter,
  authenticate,
  authorizeRoles('OWNER', 'MANAGER'),
  registrationValidators,
  validateRequest,
  requireFacilityAccess((req) => req.body?.facility_ids),
  register,
);
router.get('/me', authenticate, me);
router.post('/logout', authenticate, logout);

export default router;
