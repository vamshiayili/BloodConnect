import express from 'express';
import {
  register,
  login,
  logout,
  getMe,
  updateMe,
  verifyOtp,
  resendOtp,
  registerSchema,
  loginSchema
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiters.js';

const router = express.Router();

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.put('/me', protect, updateMe);
router.post('/verify-otp', protect, verifyOtp);
router.post('/resend-otp', protect, resendOtp);

export default router;
