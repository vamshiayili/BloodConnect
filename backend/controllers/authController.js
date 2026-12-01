import { z } from 'zod';
import User from '../models/User.js';
import DonorProfile from '../models/DonorProfile.js';
import BloodBank from '../models/BloodBank.js';
import Hospital from '../models/Hospital.js';
import { BLOOD_GROUPS } from '../config/constants.js';
import { signToken } from '../utils/jwt.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { generateOtpCode, hashOtp } from '../services/otpService.js';
import { dispatchNotification } from '../services/notificationService.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email address required'),
  phone: z.string().trim().min(8, 'Valid phone number required').max(20),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['patient', 'donor', 'blood_bank', 'hospital']).default('patient'),
  languagePreference: z.enum(['en', 'te']).optional().default('en'),
  // Optional donor fields during registration
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  addressArea: z.string().trim().max(120).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  consentToLocationSearch: z.boolean().optional()
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address required'),
  password: z.string().min(1, 'Password is required')
});

async function loadRoleProfile(user) {
  if (user.role === 'donor') {
    return DonorProfile.findOne({ user: user._id });
  }
  if (user.role === 'blood_bank') {
    return BloodBank.findOne({
      $or: [{ ownerUser: user._id }, { staffUsers: user._id }]
    });
  }
  if (user.role === 'hospital') {
    return Hospital.findOne({
      $or: [{ ownerUser: user._id }, { staffUsers: user._id }]
    });
  }
  return null;
}

function setAuthCookie(res, token) {
  res.cookie('bc_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export const register = asyncHandler(async (req, res) => {
  const data = req.validatedBody;
  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }

  const otp = generateOtpCode();
  const expiryMinutes = Number(process.env.OTP_EXPIRY_MINUTES || 10);

  const user = await User.create({
    name: data.name,
    email: data.email.toLowerCase(),
    phone: data.phone,
    password: data.password,
    role: data.role,
    languagePreference: data.languagePreference || 'en',
    isVerified: false,
    otpCodeHash: hashOtp(otp),
    otpExpiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000)
  });

  let profile = null;
  if (data.role === 'donor') {
    const coords =
      typeof data.lng === 'number' && typeof data.lat === 'number'
        ? [data.lng, data.lat]
        : [78.4867, 17.385];
    profile = await DonorProfile.create({
      user: user._id,
      bloodGroup: data.bloodGroup || 'O+',
      city: data.city || 'Hyderabad',
      state: data.state || 'Telangana',
      addressArea: data.addressArea || '',
      location: { type: 'Point', coordinates: coords },
      isAvailable: false,
      willingnessAcknowledged: false,
      privacySettings: {
        consentToLocationSearch: Boolean(data.consentToLocationSearch),
        showApproximateLocation: true,
        sharePhoneOnMatch: false
      }
    });
  }

  await dispatchNotification({
    recipientId: user._id,
    type: 'system_alert',
    title: 'Verify Your BloodConnect Account',
    message: `Welcome to BloodConnect! Use your 6-digit OTP to verify your account within ${expiryMinutes} minutes.`,
    sendEmail: true,
    sendSms: true
  });

  const token = signToken(user);
  setAuthCookie(res, token);

  const otpGatewayConfigured = Boolean(
    process.env.SMS_PROVIDER_API_KEY || (process.env.SMTP_HOST && process.env.SMTP_USER)
  );

  res.status(201).json({
    message: 'Registration successful. Please verify your OTP.',
    token,
    user: user.toSafeJSON(),
    profile,
    otpVerification: {
      required: true,
      isSimulated: !otpGatewayConfigured,
      ...(process.env.NODE_ENV !== 'production' && !otpGatewayConfigured
        ? {
            simulatedOtpPreview: otp,
            note: 'Simulated OTP shown only in non-production when external SMS/SMTP provider is not configured.'
          }
        : {})
    }
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }
  if (user.isSuspended) {
    return res.status(403).json({
      message: 'Account suspended. Contact platform administrator.',
      reason: user.suspensionReason
    });
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  setAuthCookie(res, token);
  const profile = await loadRoleProfile(user);

  res.json({
    message: 'Login successful',
    token,
    user: user.toSafeJSON(),
    profile
  });
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('bc_token');
  res.json({ message: 'Logged out successfully' });
});

export const getMe = asyncHandler(async (req, res) => {
  const profile = await loadRoleProfile(req.user);
  res.json({
    user: req.user.toSafeJSON(),
    profile
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(8).max(20).optional(),
    languagePreference: z.enum(['en', 'te']).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid input' });
  }

  const updates = parsed.data;
  if (updates.name) req.user.name = updates.name;
  if (updates.phone) req.user.phone = updates.phone;
  if (updates.languagePreference) req.user.languagePreference = updates.languagePreference;

  await req.user.save();
  res.json({
    message: 'Profile updated successfully',
    user: req.user.toSafeJSON()
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { otp } = req.body;
  if (!otp) {
    return res.status(400).json({ message: 'OTP code is required.' });
  }

  const user = await User.findById(req.user._id).select('+otpCodeHash +otpExpiresAt');
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }
  if (user.isVerified) {
    return res.json({ message: 'Account is already verified.', user: user.toSafeJSON() });
  }
  if (!user.otpCodeHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
    return res.status(400).json({ message: 'OTP expired. Please request a new OTP.' });
  }
  if (hashOtp(otp.trim()) !== user.otpCodeHash) {
    return res.status(400).json({ message: 'Invalid OTP code.' });
  }

  user.isVerified = true;
  user.otpCodeHash = undefined;
  user.otpExpiresAt = undefined;
  await user.save();

  res.json({
    message: 'Account verified successfully.',
    user: user.toSafeJSON()
  });
});

export const resendOtp = asyncHandler(async (req, res) => {
  const otp = generateOtpCode();
  const expiryMinutes = Number(process.env.OTP_EXPIRY_MINUTES || 10);

  const user = await User.findById(req.user._id).select('+otpCodeHash +otpExpiresAt');
  user.otpCodeHash = hashOtp(otp);
  user.otpExpiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
  await user.save();

  const otpGatewayConfigured = Boolean(
    process.env.SMS_PROVIDER_API_KEY || (process.env.SMTP_HOST && process.env.SMTP_USER)
  );

  res.json({
    message: 'A new OTP has been generated.',
    isSimulated: !otpGatewayConfigured,
    ...(process.env.NODE_ENV !== 'production' && !otpGatewayConfigured
      ? { simulatedOtpPreview: otp }
      : {})
  });
});
