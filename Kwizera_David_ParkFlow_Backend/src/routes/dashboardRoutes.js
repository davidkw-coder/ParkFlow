import { Router } from 'express';
import * as dashboardController from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validationMiddleware.js';
import { facilityIdValidator } from '../utils/reportQueryValidators.js';

const router = Router();

router.get(
  '/overview',
  authenticate,
  authorizeRoles('OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER'),
  [
    facilityIdValidator(),
  ],
  validateRequest,
  dashboardController.overview,
);

export default router;
