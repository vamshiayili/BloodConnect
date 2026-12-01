import { z } from 'zod';
import User from '../models/User.js';
import DonorProfile from '../models/DonorProfile.js';
import BloodBank from '../models/BloodBank.js';
import Hospital from '../models/Hospital.js';
import OtpChallenge from '../models/OtpChallenge.js';
import { BLOOD_GROUPS } from '../config/constants.js';
import { signToken } from '../utils/jwt.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  VERIFIED_TOKEN_TTL_MINUTES,
  generateOtpCode,
  generateVerificationProofToken,
  hashOtp,
  hashVerificationProofToken,
  normalizeEmail,
  normalizePhone,
  verifyOtpHash
} from '../services/otpService.js';
import {
  OtpDeliveryError,
  isEmailOtpConfigured,
  isSmsOtpConfigured,
  sendEmailOtp,
  sendSmsOtp
} from '../services/otpDeliveryService.js';

export const sendOtpSchema = z.object({
  channel: z.enum(['email', 'phone']),
  target: z.string().trim().min(3, 'Valid email or phone number is required').max(120)
});

export const verifyPreRegOtpSchema = z.object({
  channel: z.enum(['email', 'phone']),
  target: z.string().trim().min(3, 'Valid email or phone number is required').max(120),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code')
});

export const verifyAccountOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code')
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email address required'),
  phone: z.string().trim().min(8, 'Valid phone number required').max(20),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['patient', 'donor', 'blood_bank', 'hospital']).default('patient'),
  languagePreference: z.enum(['en', 'te']).optional().default('en'),
  emailVerificationToken: z.string().trim().min(16, 'Email OTP verification is required'),
  phoneVerificationToken: z.string().trim().min(16, 'Mobile OTP verification is required'),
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

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  };
}

function setAuthCookie(res, token) {
  res.cookie('bc_token', token, getCookieOptions());
}

function parseTargetByChannel(channel, rawTarget) {
  if (channel === 'email') {
    const emailCheck = z.string().trim().email().safeParse(rawTarget);
    if (!emailCheck.success) return null;
    return normalizeEmail(emailCheck.data);
  }
  const normalized = normalizePhone(rawTarget);
  return normalized || null;
}

export const sendRegistrationOtp = asyncHandler(async (req, res) => {
  const { channel, target } = req.validatedBody;
  const normalizedTarget = parseTargetByChannel(channel, target);
  if (!normalizedTarget) {
    return res.status(400).json({
      message:
        channel === 'email'
          ? 'Please enter a valid email address.'
          : 'Please enter a valid mobile number (e.g. 10 digits or +country code).'
    });
  }

  // Verify real provider configuration upfront; never pretend OTP was sent
  if (channel === 'email' && !isEmailOtpConfigured()) {
    return res.status(503).json({
      message: 'Email OTP service is not configured. Please configure SMTP settings on the server.'
    });
  }
  if (channel === 'phone' && !isSmsOtpConfigured()) {
    return res.status(503).json({
      message: 'Mobile SMS OTP provider (Twilio) is not configured on the server.'
    });
  }

  const now = new Date();
  const latestChallenge = await OtpChallenge.findOne({
    channel,
    target: normalizedTarget,
    invalidated: false,
    consumedAt: null
  }).sort({ createdAt: -1 });

  if (latestChallenge && latestChallenge.resendAvailableAt > now) {
    const retryAfterSeconds = Math.ceil(
      (latestChallenge.resendAvailableAt.getTime() - now.getTime()) / 1000
    );
    return res.status(429).json({
      message: `Please wait ${retryAfterSeconds}s before requesting a new OTP.`,
      retryAfterSeconds
    });
  }

  // Prevent email/phone enumeration: do not disclose whether the contact is already registered
  const existingUser = await User.findOne(
    channel === 'email' ? { email: normalizedTarget } : { phone: normalizedTarget }
  ).select('_id');

  const genericResponse = {
    message: `If this ${channel === 'email' ? 'email address' : 'mobile number'} is eligible, a 6-digit verification OTP has been sent. It expires in ${OTP_EXPIRY_MINUTES} minutes.`,
    channel,
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS
  };

  if (existingUser) {
    // Still record cooldown marker without exposing registration status or issuing a verifiable OTP
    await OtpChallenge.updateMany(
      { channel, target: normalizedTarget, consumedAt: null, invalidated: false },
      { $set: { invalidated: true } }
    );
    await OtpChallenge.create({
      channel,
      target: normalizedTarget,
      otpHash: hashOtp(generateOtpCode(), channel, normalizedTarget),
      expiresAt: new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000),
      resendAvailableAt: new Date(now.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000),
      invalidated: true
    });
    return res.json(genericResponse);
  }

  // Invalidate any previous unconsumed OTPs for this channel + target
  await OtpChallenge.updateMany(
    { channel, target: normalizedTarget, consumedAt: null, invalidated: false },
    { $set: { invalidated: true } }
  );

  const otp = generateOtpCode();
  const challenge = await OtpChallenge.create({
    channel,
    target: normalizedTarget,
    otpHash: hashOtp(otp, channel, normalizedTarget),
    expiresAt: new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000),
    resendAvailableAt: new Date(now.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000),
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS
  });

  try {
    if (channel === 'email') {
      await sendEmailOtp({
        toEmail: normalizedTarget,
        otp,
        expiryMinutes: OTP_EXPIRY_MINUTES
      });
    } else {
      await sendSmsOtp({
        toPhone: normalizedTarget,
        otp,
        expiryMinutes: OTP_EXPIRY_MINUTES
      });
    }
  } catch (err) {
    // Roll back challenge if delivery failed so the user can retry immediately
    challenge.invalidated = true;
    await challenge.save();
    if (err instanceof OtpDeliveryError) {
      return res.status(err.statusCode).json({ message: err.message });
    }
    throw err;
  }

  return res.json(genericResponse);
});

export const verifyRegistrationOtp = asyncHandler(async (req, res) => {
  const { channel, target, otp } = req.validatedBody;
  const normalizedTarget = parseTargetByChannel(channel, target);
  if (!normalizedTarget) {
    return res.status(400).json({ message: 'Invalid verification target.' });
  }

  const challenge = await OtpChallenge.findOne({
    channel,
    target: normalizedTarget,
    invalidated: false,
    consumedAt: null
  }).sort({ createdAt: -1 });

  if (!challenge) {
    return res.status(400).json({ message: 'Invalid or expired OTP. Please request a new code.' });
  }

  const now = new Date();
  if (challenge.expiresAt < now) {
    challenge.invalidated = true;
    await challenge.save();
    return res.status(400).json({ message: 'OTP has expired. Please request a new OTP.' });
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    challenge.invalidated = true;
    await challenge.save();
    return res.status(429).json({
      message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.'
    });
  }

  const isValid = verifyOtpHash(otp, challenge.otpHash, channel, normalizedTarget);
  if (!isValid) {
    challenge.attempts += 1;
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.invalidated = true;
    }
    await challenge.save();

    if (challenge.attempts >= challenge.maxAttempts) {
      return res.status(429).json({
        message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.'
      });
    }

    return res.status(400).json({
      message: 'Invalid OTP code.',
      remainingAttempts: Math.max(0, challenge.maxAttempts - challenge.attempts)
    });
  }

  const verificationToken = generateVerificationProofToken();
  challenge.consumedAt = now;
  challenge.verifiedTokenHash = hashVerificationProofToken(verificationToken);
  challenge.verifiedExpiresAt = new Date(
    now.getTime() + VERIFIED_TOKEN_TTL_MINUTES * 60 * 1000
  );
  await challenge.save();

  return res.json({
    message: `${channel === 'email' ? 'Email' : 'Mobile number'} verified successfully.`,
    channel,
    verified: true,
    verificationToken
  });
});

export const register = asyncHandler(async (req, res) => {
  const data = req.validatedBody;
  const normalizedEmail = normalizeEmail(data.email);
  const normalizedPhone = normalizePhone(data.phone);
  if (!normalizedPhone) {
    return res.status(400).json({ message: 'Please provide a valid mobile number.' });
  }

  const now = new Date();
  const [emailProof, phoneProof] = await Promise.all([
    OtpChallenge.findOne({
      channel: 'email',
      target: normalizedEmail,
      verifiedTokenHash: hashVerificationProofToken(data.emailVerificationToken),
      consumedAt: { $ne: null },
      verifiedExpiresAt: { $gt: now }
    }),
    OtpChallenge.findOne({
      channel: 'phone',
      target: normalizedPhone,
      verifiedTokenHash: hashVerificationProofToken(data.phoneVerificationToken),
      consumedAt: { $ne: null },
      verifiedExpiresAt: { $gt: now }
    })
  ]);

  if (!emailProof || !phoneProof) {
    return res.status(400).json({
      message: 'Both Email OTP and Mobile OTP verification are required before registering.'
    });
  }

  // Prevent email/phone enumeration with a uniform conflict response
  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { phone: normalizedPhone }]
  }).select('_id');
  if (existing) {
    return res.status(409).json({
      message: 'Registration could not be completed with the provided details. Please sign in or use different contact details.'
    });
  }

  // Consume verification proof tokens immediately so they cannot be reused
  await OtpChallenge.updateMany(
    { _id: { $in: [emailProof._id, phoneProof._id] } },
    { $set: { verifiedTokenHash: null, verifiedExpiresAt: now } }
  );

  const user = await User.create({
    name: data.name,
    email: normalizedEmail,
    phone: normalizedPhone,
    password: data.password,
    role: data.role,
    languagePreference: data.languagePreference || 'en',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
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

  const token = signToken(user);
  setAuthCookie(res, token);

  res.status(201).json({
    message: 'Registration successful.',
    token,
    user: user.toSafeJSON(),
    profile
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;
  const user = await User.findOne({ email: normalizeEmail(email) }).select('+password');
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
  const { maxAge: _unused, ...clearOpts } = getCookieOptions();
  res.clearCookie('bc_token', clearOpts);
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
  if (updates.phone) {
    const normalizedPhone = normalizePhone(updates.phone);
    if (!normalizedPhone) {
      return res.status(400).json({ message: 'Please provide a valid phone number.' });
    }
    if (normalizedPhone !== req.user.phone) {
      const conflict = await User.findOne({
        phone: normalizedPhone,
        _id: { $ne: req.user._id }
      }).select('_id');
      if (conflict) {
        return res.status(409).json({ message: 'Unable to update phone number.' });
      }
      req.user.phone = normalizedPhone;
      req.user.phoneVerified = false;
    }
  }
  if (updates.languagePreference) req.user.languagePreference = updates.languagePreference;

  await req.user.save();
  res.json({
    message: 'Profile updated successfully',
    user: req.user.toSafeJSON()
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { otp } = req.validatedBody;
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
  if (!verifyOtpHash(otp, user.otpCodeHash, 'email', user.email)) {
    return res.status(400).json({ message: 'Invalid OTP code.' });
  }

  user.isVerified = true;
  user.emailVerified = true;
  user.otpCodeHash = undefined;
  user.otpExpiresAt = undefined;
  await user.save();

  res.json({
    message: 'Account verified successfully.',
    user: user.toSafeJSON()
  });
});

export const resendOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+otpCodeHash +otpExpiresAt');
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }
  if (user.isVerified) {
    return res.json({ message: 'Account is already verified.' });
  }
  if (!isEmailOtpConfigured()) {
    return res.status(503).json({
      message: 'Email OTP service is not configured. Configure SMTP settings on the server.'
    });
  }

  const otp = generateOtpCode();
  user.otpCodeHash = hashOtp(otp, 'email', user.email);
  user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  await user.save();

  await sendEmailOtp({
    toEmail: user.email,
    otp,
    expiryMinutes: OTP_EXPIRY_MINUTES
  });

  res.json({
    message: `A new OTP has been sent to your registered email. It expires in ${OTP_EXPIRY_MINUTES} minutes.`
  });
});
