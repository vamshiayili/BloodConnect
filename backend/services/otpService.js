import crypto from 'crypto';
import { getJwtSecret } from '../utils/jwt.js';

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const VERIFIED_TOKEN_TTL_MINUTES = 15;

export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizePhone(phone) {
  const cleaned = String(phone || '').replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : '';
  }
  if (/^0\d{10}$/.test(cleaned)) {
    const cc = process.env.DEFAULT_PHONE_COUNTRY_CODE || '+91';
    return `${cc}${cleaned.slice(1)}`;
  }
  if (/^\d{10}$/.test(cleaned)) {
    const cc = process.env.DEFAULT_PHONE_COUNTRY_CODE || '+91';
    return `${cc}${cleaned}`;
  }
  if (/^[1-9]\d{7,14}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return '';
}

function getOtpHmacSecret() {
  return process.env.OTP_HMAC_SECRET || getJwtSecret();
}

export function hashOtp(code, channel = 'legacy', target = 'legacy') {
  return crypto
    .createHmac('sha256', getOtpHmacSecret())
    .update(`${channel}:${target}:${String(code)}`)
    .digest('hex');
}

export function verifyOtpHash(code, storedHash, channel = 'legacy', target = 'legacy') {
  if (!storedHash || !code) return false;
  const candidate = hashOtp(code, channel, target);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateVerificationProofToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashVerificationProofToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}
