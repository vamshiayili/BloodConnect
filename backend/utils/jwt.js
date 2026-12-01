import crypto from 'crypto';
import jwt from 'jsonwebtoken';

let ephemeralDevSecret = null;

export function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be configured in production (min 16 chars).');
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(48).toString('hex');
    console.warn('[Auth] JWT_SECRET not set; using ephemeral in-memory secret for this dev session.');
  }
  return ephemeralDevSecret;
}

export function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d'
    }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}
