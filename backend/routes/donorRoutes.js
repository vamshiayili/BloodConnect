import express from 'express';
import {
  getDonors,
  getNearbyDonors,
  getMyDonorProfile,
  updateMyDonorProfile,
  updateDonorAvailability,
  logDonationRecord
} from '../controllers/donorController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.get('/', getDonors);
router.get('/nearby', getNearbyDonors);
router.get('/profile', protect, authorize('donor'), getMyDonorProfile);
router.put('/profile', protect, authorize('donor'), updateMyDonorProfile);
router.put('/availability', protect, authorize('donor'), updateDonorAvailability);
router.post('/donations', protect, authorize('donor'), logDonationRecord);

export default router;
