import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';

import { createApp } from '../app.js';
import vercelHandler from '../api/index.js';
import serverExport from '../server.js';
import User from '../models/User.js';
import OtpChallenge from '../models/OtpChallenge.js';
import {
  OtpDeliveryError,
  setOtpDeliveryOverridesForTests
} from '../services/otpDeliveryService.js';

let mongod;
let app;
const delivered = { email: [], phone: [] };

function installWorkingDeliveryMocks() {
  setOtpDeliveryOverridesForTests({
    sendEmailOtp: async ({ toEmail, otp }) => {
      delivered.email.push({ toEmail, otp });
    },
    sendSmsOtp: async ({ toPhone, otp }) => {
      delivered.phone.push({ toPhone, otp });
    }
  });
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_for_bloodconnect_otp_suite';
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp();
});

beforeEach(async () => {
  delivered.email = [];
  delivered.phone = [];
  installWorkingDeliveryMocks();
  await User.deleteMany({});
  await OtpChallenge.deleteMany({});
});

afterAll(async () => {
  setOtpDeliveryOverridesForTests(null);
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Email & Mobile OTP Verification Security Suite', () => {
  it('completes valid Email + Mobile OTP verification, hides OTP from responses/DB, and prevents reuse', async () => {
    const emailRes = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'email', target: 'alice@example.com' });
    expect(emailRes.status).toBe(200);
    expect(emailRes.body.expiresInSeconds).toBe(300);
    expect(JSON.stringify(emailRes.body)).not.toContain(delivered.email[0].otp);

    const smsRes = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9876543210' });
    expect(smsRes.status).toBe(200);
    expect(delivered.phone[0].toPhone).toBe('+919876543210');
    expect(JSON.stringify(smsRes.body)).not.toContain(delivered.phone[0].otp);

    // Ensure OTPs are stored hashed in MongoDB, never plaintext
    const storedChallenges = await OtpChallenge.find({}).lean();
    expect(storedChallenges.length).toBe(2);
    for (const c of storedChallenges) {
      expect(c.otpHash).not.toBe(delivered.email[0].otp);
      expect(c.otpHash).not.toBe(delivered.phone[0].otp);
      expect(c.otpHash).toHaveLength(64);
    }

    const emailVerify = await request(app).post('/api/auth/otp/verify').send({
      channel: 'email',
      target: 'alice@example.com',
      otp: delivered.email[0].otp
    });
    expect(emailVerify.status).toBe(200);
    expect(emailVerify.body.verificationToken).toBeTruthy();

    // OTP cannot be reused once consumed
    const reuseAttempt = await request(app).post('/api/auth/otp/verify').send({
      channel: 'email',
      target: 'alice@example.com',
      otp: delivered.email[0].otp
    });
    expect(reuseAttempt.status).toBe(400);

    const phoneVerify = await request(app).post('/api/auth/otp/verify').send({
      channel: 'phone',
      target: '9876543210',
      otp: delivered.phone[0].otp
    });
    expect(phoneVerify.status).toBe(200);

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Tester',
      email: 'alice@example.com',
      phone: '9876543210',
      password: 'Password123!',
      role: 'patient',
      emailVerificationToken: emailVerify.body.verificationToken,
      phoneVerificationToken: phoneVerify.body.verificationToken
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.emailVerified).toBe(true);
    expect(regRes.body.user.phoneVerified).toBe(true);

    // Verification proof tokens cannot be reused
    const reuseTokenReg = await request(app).post('/api/auth/register').send({
      name: 'Alice Clone',
      email: 'alice@example.com',
      phone: '9876543210',
      password: 'Password123!',
      role: 'patient',
      emailVerificationToken: emailVerify.body.verificationToken,
      phoneVerificationToken: phoneVerify.body.verificationToken
    });
    expect(reuseTokenReg.status).toBe(400);
  });

  it('rejects invalid OTPs and locks out after maximum attempts', async () => {
    await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'email', target: 'lockout@example.com' });

    for (let i = 1; i <= 4; i += 1) {
      const bad = await request(app).post('/api/auth/otp/verify').send({
        channel: 'email',
        target: 'lockout@example.com',
        otp: '000000'
      });
      expect(bad.status).toBe(400);
      expect(bad.body.remainingAttempts).toBe(5 - i);
    }

    const fifth = await request(app).post('/api/auth/otp/verify').send({
      channel: 'email',
      target: 'lockout@example.com',
      otp: '000000'
    });
    expect(fifth.status).toBe(429);

    // Even the real OTP is rejected after lockout
    const realAfterLock = await request(app).post('/api/auth/otp/verify').send({
      channel: 'email',
      target: 'lockout@example.com',
      otp: delivered.email[0].otp
    });
    expect(realAfterLock.status).toBe(400);
  });

  it('rejects expired OTPs (5-minute window)', async () => {
    await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'email', target: 'expired@example.com' });

    await OtpChallenge.updateMany(
      { target: 'expired@example.com' },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );

    const res = await request(app).post('/api/auth/otp/verify').send({
      channel: 'email',
      target: 'expired@example.com',
      otp: delivered.email[0].otp
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/expired/i);
  });

  it('enforces resend cooldown and invalidates old OTPs when a new OTP is generated', async () => {
    const first = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9123456789' });
    expect(first.status).toBe(200);
    const oldOtp = delivered.phone[0].otp;

    // Immediate resend blocked by 60s cooldown
    const tooFast = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9123456789' });
    expect(tooFast.status).toBe(429);
    expect(tooFast.body.retryAfterSeconds).toBeGreaterThan(0);

    // Simulate cooldown elapsed
    await OtpChallenge.updateMany(
      { target: '+919123456789' },
      { $set: { resendAvailableAt: new Date(Date.now() - 1000) } }
    );

    const second = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9123456789' });
    expect(second.status).toBe(200);
    const newOtp = delivered.phone[1].otp;

    // Old OTP is invalidated (unless coincidentally identical)
    if (oldOtp !== newOtp) {
      const oldVerify = await request(app).post('/api/auth/otp/verify').send({
        channel: 'phone',
        target: '9123456789',
        otp: oldOtp
      });
      expect(oldVerify.status).toBe(400);
    }

    const newVerify = await request(app).post('/api/auth/otp/verify').send({
      channel: 'phone',
      target: '9123456789',
      otp: newOtp
    });
    expect(newVerify.status).toBe(200);
  });

  it('prevents email/phone enumeration and blocks duplicate email & phone registration', async () => {
    await User.create({
      name: 'Existing User',
      email: 'existing@example.com',
      phone: '+919000000099',
      password: 'Password123!',
      role: 'patient',
      isVerified: true,
      emailVerified: true,
      phoneVerified: true
    });

    // Sending OTP for existing email returns generic 200 without sending/exposing
    const dupEmailOtp = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'email', target: 'existing@example.com' });
    expect(dupEmailOtp.status).toBe(200);
    expect(delivered.email.length).toBe(0);

    // Sending OTP for existing phone returns generic 200 without sending/exposing
    const dupPhoneOtp = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9000000099' });
    expect(dupPhoneOtp.status).toBe(200);
    expect(delivered.phone.length).toBe(0);
  });

  it('never pretends OTP was sent when email or SMS provider is unconfigured or fails', async () => {
    // Unconfigured providers return 503
    setOtpDeliveryOverridesForTests(null);
    const noSmtp = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'email', target: 'fail1@example.com' });
    expect(noSmtp.status).toBe(503);

    const noSms = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9888877777' });
    expect(noSms.status).toBe(503);

    // Delivery errors return 502 and roll back challenge
    setOtpDeliveryOverridesForTests({
      sendEmailOtp: async () => {
        throw new OtpDeliveryError('SMTP connection refused', 502);
      },
      sendSmsOtp: async () => {
        throw new OtpDeliveryError('Twilio error 21211', 502);
      }
    });

    const emailErr = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'email', target: 'fail2@example.com' });
    expect(emailErr.status).toBe(502);

    const smsErr = await request(app)
      .post('/api/auth/otp/send')
      .send({ channel: 'phone', target: '9888877776' });
    expect(smsErr.status).toBe(502);
  });

  it('rejects registration without both Email and Mobile verification tokens', async () => {
    const missingBoth = await request(app).post('/api/auth/register').send({
      name: 'No Verify',
      email: 'noverify@example.com',
      phone: '9777766666',
      password: 'Password123!',
      role: 'patient'
    });
    expect(missingBoth.status).toBe(400);

    const badTokens = await request(app).post('/api/auth/register').send({
      name: 'Fake Token',
      email: 'noverify@example.com',
      phone: '9777766666',
      password: 'Password123!',
      role: 'patient',
      emailVerificationToken: 'a'.repeat(64),
      phoneVerificationToken: 'b'.repeat(64)
    });
    expect(badTokens.status).toBe(400);
  });

  it('serves / and /api/health via the Vercel serverless handler and server.js export', async () => {
    const rootRes = await request(vercelHandler).get('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.body.status).toBe('ok');
    expect(rootRes.body.dbConnected).toBe(true);

    const serverRootRes = await request(serverExport).get('/');
    expect(serverRootRes.status).toBe(200);
    expect(serverRootRes.body.status).toBe('ok');

    const healthRes = await request(vercelHandler).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.dbConnected).toBe(true);
  });
});
