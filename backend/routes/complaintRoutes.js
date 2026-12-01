import express from 'express';
import {
  createComplaint,
  getComplaints,
  updateComplaintStatus
} from '../controllers/complaintController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);
router.post('/', createComplaint);
router.get('/', getComplaints);
router.put('/:id', authorize('admin'), updateComplaintStatus);

export default router;
