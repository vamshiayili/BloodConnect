import { z } from 'zod';
import Hospital from '../models/Hospital.js';
import VerificationDocument from '../models/VerificationDocument.js';
import User from '../models/User.js';
import EmergencyRequest from '../models/EmergencyRequest.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { storeVerificationFile } from '../services/cloudinaryService.js';
import { recordAuditLog } from '../services/auditService.js';

async function getHospitalForUser(userId) {
  return Hospital.findOne({
    $or: [{ ownerUser: userId }, { staffUsers: userId }]
  });
}

export const registerHospital = asyncHandler(async (req, res) => {
  const existing = await Hospital.findOne({ ownerUser: req.user._id });
  if (existing) {
    return res.status(409).json({ message: 'You have already registered a hospital.' });
  }

  const schema = z.object({
    name: z.string().trim().min(3).max(160),
    registrationNumber: z.string().trim().min(3).max(80),
    email: z.string().trim().email(),
    phone: z.string().trim().min(8).max(20),
    emergencyDepartmentPhone: z.string().trim().max(20).optional(),
    address: z.string().trim().min(5).max(250),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    pincode: z.string().trim().max(15).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    documentNumber: z.string().trim().max(100).optional(),
    documentType: z
      .enum(['license_certificate', 'registration_certificate', 'medical_director_id', 'other'])
      .optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid hospital details' });
  }

  const d = parsed.data;
  const coords =
    typeof d.lng === 'number' && typeof d.lat === 'number' ? [d.lng, d.lat] : [78.4867, 17.385];

  const hospital = await Hospital.create({
    ownerUser: req.user._id,
    name: d.name,
    registrationNumber: d.registrationNumber,
    email: d.email.toLowerCase(),
    phone: d.phone,
    emergencyDepartmentPhone: d.emergencyDepartmentPhone || d.phone,
    address: d.address,
    city: d.city,
    state: d.state,
    pincode: d.pincode || '',
    location: { type: 'Point', coordinates: coords },
    verificationStatus: 'pending'
  });

  let document = null;
  if (req.file || d.documentNumber) {
    const fileInfo = await storeVerificationFile(req.file, 'hospital');
    document = await VerificationDocument.create({
      entityType: 'hospital',
      entityModel: 'Hospital',
      entityId: hospital._id,
      submittedBy: req.user._id,
      documentType: d.documentType || 'registration_certificate',
      documentNumber: d.documentNumber || d.registrationNumber,
      ...fileInfo,
      reviewStatus: 'pending'
    });
  }

  await recordAuditLog({
    actor: req.user,
    action: 'REGISTER_HOSPITAL',
    targetType: 'Hospital',
    targetId: hospital._id,
    details: { name: hospital.name, registrationNumber: hospital.registrationNumber },
    req
  });

  res.status(201).json({
    message: 'Hospital registered and submitted for administrator verification.',
    hospital,
    document
  });
});

export const getHospitalProfile = asyncHandler(async (req, res) => {
  const hospital = await getHospitalForUser(req.user._id);
  if (!hospital) {
    return res.json({ hospital: null, documents: [], staff: [], requests: [] });
  }

  const [documents, staff, requests] = await Promise.all([
    VerificationDocument.find({ entityType: 'hospital', entityId: hospital._id }).sort({ createdAt: -1 }).lean(),
    User.find({ _id: { $in: hospital.staffUsers || [] } }).select('name email phone role isSuspended createdAt').lean(),
    EmergencyRequest.find({
      $or: [{ hospital: hospital._id }, { requester: req.user._id }]
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
  ]);

  res.json({
    hospital,
    documents,
    staff,
    requests
  });
});

export const updateHospitalProfile = asyncHandler(async (req, res) => {
  const hospital = await getHospitalForUser(req.user._id);
  if (!hospital) {
    return res.status(404).json({ message: 'Hospital profile not found.' });
  }

  const schema = z.object({
    phone: z.string().trim().min(8).max(20).optional(),
    emergencyDepartmentPhone: z.string().trim().max(20).optional(),
    address: z.string().trim().min(5).max(250).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    state: z.string().trim().min(2).max(80).optional(),
    pincode: z.string().trim().max(15).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid update payload' });
  }

  const d = parsed.data;
  if (d.phone) hospital.phone = d.phone;
  if (d.emergencyDepartmentPhone !== undefined) hospital.emergencyDepartmentPhone = d.emergencyDepartmentPhone;
  if (d.address) hospital.address = d.address;
  if (d.city) hospital.city = d.city;
  if (d.state) hospital.state = d.state;
  if (d.pincode !== undefined) hospital.pincode = d.pincode;
  if (typeof d.lat === 'number' && typeof d.lng === 'number') {
    hospital.location = { type: 'Point', coordinates: [d.lng, d.lat] };
  }

  await hospital.save();
  res.json({ message: 'Hospital profile updated.', hospital });
});

export const addHospitalStaff = asyncHandler(async (req, res) => {
  const hospital = await Hospital.findOne({ ownerUser: req.user._id });
  if (!hospital) {
    return res.status(403).json({ message: 'Only the primary hospital account owner can add staff.' });
  }

  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    phone: z.string().trim().min(8).max(20),
    password: z.string().min(8).max(128)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid staff details' });
  }

  const exists = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (exists) {
    return res.status(409).json({ message: 'A user with this email already exists.' });
  }

  const staffUser = await User.create({
    name: parsed.data.name,
    email: parsed.data.email.toLowerCase(),
    phone: parsed.data.phone,
    password: parsed.data.password,
    role: 'hospital',
    isVerified: true
  });

  hospital.staffUsers.push(staffUser._id);
  await hospital.save();

  await recordAuditLog({
    actor: req.user,
    action: 'ADD_HOSPITAL_STAFF',
    targetType: 'Hospital',
    targetId: hospital._id,
    details: { staffUserId: staffUser._id, staffEmail: staffUser.email },
    req
  });

  res.status(201).json({
    message: 'Authorized hospital staff account created.',
    staff: staffUser.toSafeJSON()
  });
});

export const submitHospitalDocument = asyncHandler(async (req, res) => {
  const hospital = await getHospitalForUser(req.user._id);
  if (!hospital) {
    return res.status(404).json({ message: 'Hospital profile not found.' });
  }

  const schema = z.object({
    documentType: z
      .enum(['license_certificate', 'registration_certificate', 'medical_director_id', 'other'])
      .default('registration_certificate'),
    documentNumber: z.string().trim().min(3).max(100).optional()
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid document metadata.' });
  }
  if (!req.file && !parsed.data.documentNumber) {
    return res.status(400).json({ message: 'Please provide a verification file or document number.' });
  }

  const doc = await VerificationDocument.create({
    entityType: 'hospital',
    entityModel: 'Hospital',
    entityId: hospital._id,
    submittedBy: req.user._id,
    documentType: parsed.data.documentType,
    documentNumber: parsed.data.documentNumber || hospital.registrationNumber,
    ...(await storeVerificationFile(req.file, 'hospital')),
    reviewStatus: 'pending'
  });

  res.status(201).json({
    message: 'Verification document submitted for admin review.',
    document: doc
  });
});
