import rateLimit from 'express-rate-limit';

const isTest = process.env.NODE_ENV === 'test';

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 5000 : 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please slow down and try again shortly.' }
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please wait 15 minutes.' }
});

export const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 500 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many OTP requests. Please wait 15 minutes before trying again.' }
});

export const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 500 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many OTP verification attempts. Please wait 15 minutes.' }
});

export const emergencyRequestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: isTest ? 500 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Request submission limit reached for this hour. Contact admin for bulk hospital needs.' }
});
