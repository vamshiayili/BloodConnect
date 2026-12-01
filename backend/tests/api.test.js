import http from 'http';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

import { createApp } from '../app.js';
import { initSocket } from '../sockets/index.js';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import { setOtpDeliveryOverridesForTests } from '../services/otpDeliveryService.js';

let mongod;
let app;
let httpServer;
let serverUrl;
const capturedOtps = { email: {}, phone: {} };

async function verifyEmailAndPhoneForTest(email, phone) {
  await request(app).post('/api/auth/otp/send').send({ channel: 'email', target: email });
  await request(app).post('/api/auth/otp/send').send({ channel: 'phone', target: phone });

  const emailOtp = capturedOtps.email[email.toLowerCase()];
  const normalizedPhone = phone.startsWith('+') ? phone : `+91${phone}`;
  const phoneOtp = capturedOtps.phone[normalizedPhone];

  const [ev, pv] = await Promise.all([
    request(app).post('/api/auth/otp/verify').send({ channel: 'email', target: email, otp: emailOtp }),
    request(app).post('/api/auth/otp/verify').send({ channel: 'phone', target: phone, otp: phoneOtp })
  ]);
  return {
    emailVerificationToken: ev.body.verificationToken,
    phoneVerificationToken: pv.body.verificationToken
  };
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_for_bloodconnect_vitest_suite';
  setOtpDeliveryOverridesForTests({
    sendEmailOtp: async ({ toEmail, otp }) => {
      capturedOtps.email[toEmail] = otp;
    },
    sendSmsOtp: async ({ toPhone, otp }) => {
      capturedOtps.phone[toPhone] = otp;
    }
  });
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  app = createApp();
  httpServer = http.createServer(app);
  initSocket(httpServer, '*');
  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();
  serverUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  setOtpDeliveryOverridesForTests(null);
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('BloodConnect End-to-End API & Socket.IO Suite', () => {
  let patientToken;
  let donorToken;
  let bankToken;
  let hospitalToken;
  let adminToken;
  let bankId;
  let hospitalId;
  let emergencyRequestId;

  it('registers patient, donor, blood_bank, hospital and prevents self-registration as admin', async () => {
    const adminAttempt = await request(app).post('/api/auth/register').send({
      name: 'Fake Admin',
      email: 'fakeadmin@test.local',
      phone: '9999999990',
      password: 'Password123!',
      role: 'admin'
    });
    expect(adminAttempt.status).toBe(400);

    const patientProofs = await verifyEmailAndPhoneForTest('patient@test.local', '9999999901');
    const pRes = await request(app).post('/api/auth/register').send({
      name: 'Patient Family',
      email: 'patient@test.local',
      phone: '9999999901',
      password: 'Password123!',
      role: 'patient',
      ...patientProofs
    });
    expect(pRes.status).toBe(201);
    expect(pRes.body.user.password).toBeUndefined();
    expect(pRes.body.user.isVerified).toBe(true);
    expect(pRes.body.user.emailVerified).toBe(true);
    expect(pRes.body.user.phoneVerified).toBe(true);
    patientToken = pRes.body.token;

    const donorProofs = await verifyEmailAndPhoneForTest('donor@test.local', '9999999902');
    const dRes = await request(app).post('/api/auth/register').send({
      name: 'Voluntary Donor',
      email: 'donor@test.local',
      phone: '9999999902',
      password: 'Password123!',
      role: 'donor',
      bloodGroup: 'O+',
      city: 'Hyderabad',
      addressArea: 'Banjara Hills Zone',
      lat: 17.4156,
      lng: 78.4482,
      consentToLocationSearch: true,
      ...donorProofs
    });
    expect(dRes.status).toBe(201);
    donorToken = dRes.body.token;

    const bankProofs = await verifyEmailAndPhoneForTest('bank@test.local', '9999999903');
    const bRes = await request(app).post('/api/auth/register').send({
      name: 'City Blood Bank',
      email: 'bank@test.local',
      phone: '9999999903',
      password: 'Password123!',
      role: 'blood_bank',
      ...bankProofs
    });
    expect(bRes.status).toBe(201);
    bankToken = bRes.body.token;

    const hospProofs = await verifyEmailAndPhoneForTest('hosp@test.local', '9999999904');
    const hRes = await request(app).post('/api/auth/register').send({
      name: 'City Hospital',
      email: 'hosp@test.local',
      phone: '9999999904',
      password: 'Password123!',
      role: 'hospital',
      ...hospProofs
    });
    expect(hRes.status).toBe(201);
    hospitalToken = hRes.body.token;

    // Create admin directly in DB & login
    await User.create({
      name: 'System Admin',
      email: 'admin@test.local',
      phone: '9999999999',
      password: 'AdminPassword123!',
      role: 'admin',
      isVerified: true
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminPassword123!'
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.token;
  });

  it('enforces donor willingness acknowledgement and protects donor phone/exact location', async () => {
    // Attempting to enable availability without willingnessAcknowledged fails
    const failAvail = await request(app)
      .put('/api/donors/availability')
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ isAvailable: true });
    expect(failAvail.status).toBe(400);

    const okAvail = await request(app)
      .put('/api/donors/availability')
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ isAvailable: true, willingnessAcknowledged: true });
    expect(okAvail.status).toBe(200);
    expect(okAvail.body.profile.isAvailable).toBe(true);

    const nearby = await request(app).get('/api/donors/nearby?lat=17.41&lng=78.45&radiusKm=20&bloodGroup=O+');
    expect(nearby.status).toBe(200);
    expect(nearby.body.donors.length).toBe(1);
    expect(nearby.body.donors[0].contactProtected).toBe(true);
    expect(nearby.body.donors[0].phone).toBeUndefined();
    expect(nearby.body.donors[0].distanceKm).toBeTypeOf('number');
  });

  it('prevents unverified blood bank from publishing inventory until admin approves', async () => {
    const regBank = await request(app)
      .post('/api/blood-banks/register')
      .set('Authorization', `Bearer ${bankToken}`)
      .send({
        name: 'Verified Hope Blood Bank',
        licenseNumber: 'LIC-TEST-001',
        email: 'bank@test.local',
        phone: '040-12345678',
        address: 'Road 1, Banjara Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        lat: 17.4126,
        lng: 78.4426,
        documentNumber: 'DOC-BB-001'
      });
    expect(regBank.status).toBe(201);
    bankId = regBank.body.bloodBank._id;

    // Pending bank cannot update inventory
    const blockedInv = await request(app)
      .put('/api/blood-banks/inventory')
      .set('Authorization', `Bearer ${bankToken}`)
      .send({
        bloodGroup: 'O+',
        component: 'Packed Red Blood Cells (PRBC)',
        unitsAvailable: 10
      });
    expect(blockedInv.status).toBe(403);

    // Patient cannot access admin dashboard
    const patientForbidden = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(patientForbidden.status).toBe(403);

    // Admin approves blood bank
    const approveRes = await request(app)
      .put(`/api/admin/verifications/${bankId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityType: 'blood_bank', decision: 'approved', notes: 'License verified' });
    expect(approveRes.status).toBe(200);

    // Register & approve hospital
    const regHosp = await request(app)
      .post('/api/hospitals/register')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({
        name: 'Care Test Hospital',
        registrationNumber: 'HOSP-TEST-001',
        email: 'hosp@test.local',
        phone: '040-87654321',
        address: 'Jubilee Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        lat: 17.42,
        lng: 78.41
      });
    expect(regHosp.status).toBe(201);
    hospitalId = regHosp.body.hospital._id;

    const approveHosp = await request(app)
      .put(`/api/admin/verifications/${hospitalId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ entityType: 'hospital', decision: 'approved' });
    expect(approveHosp.status).toBe(200);

    // Approved bank can now update official inventory
    const okInv = await request(app)
      .put('/api/blood-banks/inventory')
      .set('Authorization', `Bearer ${bankToken}`)
      .send({
        bloodGroup: 'O+',
        component: 'Packed Red Blood Cells (PRBC)',
        unitsAvailable: 10
      });
    expect(okInv.status).toBe(200);

    const nearbyBanks = await request(app).get(
      '/api/blood-banks/nearby?lat=17.41&lng=78.44&radiusKm=15&bloodGroup=O%2B'
    );
    expect(nearbyBanks.status).toBe(200);
    expect(nearbyBanks.body.bloodBanks.length).toBe(1);
    expect(nearbyBanks.body.bloodBanks[0].inventory[0].unitsAvailable).toBe(10);

    // Check audit log recorded approval & inventory update
    const logs = await AuditLog.find({});
    expect(logs.length).toBeGreaterThanOrEqual(3);
  });

  it('executes full emergency request workflow with real-time Socket.IO notifications', async () => {
    // Connect patient socket to verify authenticated real-time updates
    const socket = ioClient(serverUrl, {
      auth: { token: patientToken },
      transports: ['websocket']
    });

    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });

    const notificationPromise = new Promise((resolve) => {
      socket.on('notification:new', (notif) => resolve(notif));
    });

    const createReq = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        bloodGroup: 'O+',
        component: 'Packed Red Blood Cells (PRBC)',
        unitsRequired: 2,
        urgency: 'critical',
        hospitalName: 'Care Test Hospital',
        hospitalAddress: 'Jubilee Hills',
        city: 'Hyderabad',
        contactPhone: '9999999901',
        lat: 17.418,
        lng: 78.43
      });

    expect(createReq.status).toBe(201);
    expect(createReq.body.request.status).toBe('Searching');
    expect(createReq.body.matchSummary.verifiedBloodBanksAlerted).toBe(1);
    expect(createReq.body.matchSummary.voluntaryDonorsNotified).toBe(1);
    emergencyRequestId = createReq.body.request._id;

    // Patient cannot force 'Blood Bank Confirmed' or jump straight to 'Completed'
    const illegalBankConfirm = await request(app)
      .put(`/api/requests/${emergencyRequestId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'Blood Bank Confirmed' });
    expect(illegalBankConfirm.status).toBe(403);

    const illegalJump = await request(app)
      .put(`/api/requests/${emergencyRequestId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'Completed' });
    expect(illegalJump.status).toBe(400);

    // Donor responds without disclaimer -> rejected 400
    const noDisclaimer = await request(app)
      .post(`/api/requests/${emergencyRequestId}/donor-respond`)
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ response: 'accepted', medicalDisclaimerAccepted: false });
    expect(noDisclaimer.status).toBe(400);

    // Donor responds with disclaimer -> status becomes 'Donor Responded' (never Blood Bank Confirmed)
    const donorAccept = await request(app)
      .post(`/api/requests/${emergencyRequestId}/donor-respond`)
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ response: 'accepted', medicalDisclaimerAccepted: true });
    expect(donorAccept.status).toBe(200);
    expect(donorAccept.body.request.status).toBe('Donor Responded');

    const realtimeNotif = await notificationPromise;
    expect(realtimeNotif.type).toBe('donor_response');

    // Verified blood bank confirms stock -> status becomes 'Blood Bank Confirmed'
    const bankConfirm = await request(app)
      .post(`/api/requests/${emergencyRequestId}/bank-confirm`)
      .set('Authorization', `Bearer ${bankToken}`)
      .send({ status: 'confirmed', confirmedUnits: 2 });
    expect(bankConfirm.status).toBe(200);
    expect(bankConfirm.body.request.status).toBe('Blood Bank Confirmed');

    // Requester marks Arranged -> Completed
    const arranged = await request(app)
      .put(`/api/requests/${emergencyRequestId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'Arranged' });
    expect(arranged.status).toBe(200);

    const completed = await request(app)
      .put(`/api/requests/${emergencyRequestId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'Completed' });
    expect(completed.status).toBe(200);
    expect(completed.body.request.status).toBe('Completed');

    socket.disconnect();
  });
});
