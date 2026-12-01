import express from 'express';
import {
  register,
  login,
  logout,
  getMe,
  updateMe,
  verifyOtp,
  resendOtp,
  sendRegistrationOtp,
  verifyRegistrationOtp,
  registerSchema,
  loginSchema,
  sendOtpSchema,
  verifyPreRegOtpSchema,
  verifyAccountOtpSchema
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  authLimiter,
  otpSendLimiter,
  otpVerifyLimiter
} from '../middleware/rateLimiters.js';

const router = express.Router();

router.post('/otp/send', otpSendLimiter, validateBody(sendOtpSchema), sendRegistrationOtp);
router.post('/otp/verify', otpVerifyLimiter, validateBody(verifyPreRegOtpSchema), verifyRegistrationOtp);
router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.put('/me', protect, updateMe);
router.post('/verify-otp', protect, otpVerifyLimiter, validateBody(verifyAccountOtpSchema), verifyOtp);
router.post('/resend-otp', protect, otpSendLimiter, resendOtp);

export default router;
