import express from 'express';
import {
  registerBloodBank,
  getBloodBanks,
  getNearbyBloodBanks,
  getBloodBankById,
  getMyBloodBankDashboard,
  getInventory,
  updateInventory,
  addBloodBankStaff,
  submitBloodBankDocument
} from '../controllers/bloodBankController.js';
import { protect, authorize, optionalAuth } from '../middleware/auth.js';
import { uploadDocumentMiddleware } from '../middleware/upload.js';

const router = express.Router();

router.post(
  '/register',
  protect,
  authorize('blood_bank'),
  uploadDocumentMiddleware.single('document'),
  registerBloodBank
);
router.get('/', getBloodBanks);
router.get('/nearby', getNearbyBloodBanks);
router.get('/my-bank', protect, authorize('blood_bank'), getMyBloodBankDashboard);
router.get('/inventory', optionalAuth, getInventory);
router.put('/inventory', protect, authorize('blood_bank'), updateInventory);
router.post('/staff', protect, authorize('blood_bank'), addBloodBankStaff);
router.post(
  '/documents',
  protect,
  authorize('blood_bank'),
  uploadDocumentMiddleware.single('document'),
  submitBloodBankDocument
);
router.get('/:id', optionalAuth, getBloodBankById);

export default router;
