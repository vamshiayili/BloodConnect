import express from 'express';
import {
  createEmergencyRequest,
  getEmergencyRequests,
  getEmergencyRequestById,
  respondAsDonor,
  confirmAsBloodBank,
  updateRequestStatus,
  cancelEmergencyRequest,
  createRequestSchema
} from '../controllers/requestController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { emergencyRequestLimiter } from '../middleware/rateLimiters.js';

const router = express.Router();

router.post(
  '/',
  protect,
  authorize('patient', 'hospital', 'admin'),
  emergencyRequestLimiter,
  validateBody(createRequestSchema),
  createEmergencyRequest
);
router.get('/', protect, getEmergencyRequests);
router.get('/:id', protect, getEmergencyRequestById);
router.post('/:id/donor-respond', protect, authorize('donor'), respondAsDonor);
router.post('/:id/bank-confirm', protect, authorize('blood_bank'), confirmAsBloodBank);
router.put('/:id/status', protect, updateRequestStatus);
router.put('/:id/cancel', protect, cancelEmergencyRequest);

export default router;
