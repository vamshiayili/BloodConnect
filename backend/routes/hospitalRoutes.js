import express from 'express';
import {
  registerHospital,
  getHospitalProfile,
  updateHospitalProfile,
  addHospitalStaff,
  submitHospitalDocument
} from '../controllers/hospitalController.js';
import { protect, authorize } from '../middleware/auth.js';
import { uploadDocumentMiddleware } from '../middleware/upload.js';

const router = express.Router();

router.post(
  '/register',
  protect,
  authorize('hospital'),
  uploadDocumentMiddleware.single('document'),
  registerHospital
);
router.get('/profile', protect, authorize('hospital'), getHospitalProfile);
router.put('/profile', protect, authorize('hospital'), updateHospitalProfile);
router.post('/staff', protect, authorize('hospital'), addHospitalStaff);
router.post(
  '/documents',
  protect,
  authorize('hospital'),
  uploadDocumentMiddleware.single('document'),
  submitHospitalDocument
);

export default router;
