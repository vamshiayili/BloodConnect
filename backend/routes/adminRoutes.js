import express from 'express';
import {
  getPublicStats,
  getAdminDashboard,
  getAdminUsers,
  toggleUserSuspension,
  getAdminVerifications,
  reviewVerification,
  getAdminRequests,
  flagAdminRequest
} from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.get('/public-stats', getPublicStats);

router.use(protect, authorize('admin'));
router.get('/dashboard', getAdminDashboard);
router.get('/users', getAdminUsers);
router.put('/users/:id/suspend', toggleUserSuspension);
router.get('/verifications', getAdminVerifications);
router.put('/verifications/:id', reviewVerification);
router.get('/requests', getAdminRequests);
router.put('/requests/:id/flag', flagAdminRequest);

export default router;
