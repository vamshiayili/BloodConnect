import { z } from 'zod';
import User from '../models/User.js';
import DonorProfile from '../models/DonorProfile.js';
import BloodBank from '../models/BloodBank.js';
import Hospital from '../models/Hospital.js';
import EmergencyRequest from '../models/EmergencyRequest.js';
import VerificationDocument from '../models/VerificationDocument.js';
import Complaint from '../models/Complaint.js';
import AuditLog from '../models/AuditLog.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { dispatchNotification } from '../services/notificationService.js';
import { notifyPythonEvent } from '../services/pythonIntelService.js';

export const getPublicStats = asyncHandler(async (req, res) => {
  const [verifiedBloodBanks, verifiedHospitals, registeredDonors, completedRequests, activeRequests] =
    await Promise.all([
      BloodBank.countDocuments({ verificationStatus: 'approved' }),
      Hospital.countDocuments({ verificationStatus: 'approved' }),
      DonorProfile.countDocuments({}),
      EmergencyRequest.countDocuments({ status: 'Completed' }),
      EmergencyRequest.countDocuments({
        status: { $in: ['Pending', 'Searching', 'Donor Responded', 'Blood Bank Confirmed', 'Arranged'] }
      })
    ]);

  res.json({
    verifiedBloodBanks,
    verifiedHospitals,
    registeredDonors,
    completedRequests,
    activeRequests
  });
});

export const getAdminDashboard = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalDonors,
    approvedBanks,
    pendingBanks,
    approvedHospitals,
    pendingHospitals,
    totalRequests,
    activeRequests,
    completedRequests,
    flaggedRequests,
    openComplaints,
    recentAuditLogs
  ] = await Promise.all([
    User.countDocuments({}),
    DonorProfile.countDocuments({}),
    BloodBank.countDocuments({ verificationStatus: 'approved' }),
    BloodBank.countDocuments({ verificationStatus: 'pending' }),
    Hospital.countDocuments({ verificationStatus: 'approved' }),
    Hospital.countDocuments({ verificationStatus: 'pending' }),
    EmergencyRequest.countDocuments({}),
    EmergencyRequest.countDocuments({
      status: { $in: ['Pending', 'Searching', 'Donor Responded', 'Blood Bank Confirmed', 'Arranged'] }
    }),
    EmergencyRequest.countDocuments({ status: 'Completed' }),
    EmergencyRequest.countDocuments({ $or: [{ suspiciousFlag: true }, { duplicateWarningFlag: true }] }),
    Complaint.countDocuments({ status: { $in: ['open', 'investigating'] } }),
    AuditLog.find({}).populate('actor', 'name email role').sort({ createdAt: -1 }).limit(15).lean()
  ]);

  const bloodGroupBreakdown = await EmergencyRequest.aggregate([
    { $group: { _id: '$bloodGroup', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);

  res.json({
    stats: {
      totalUsers,
      totalDonors,
      approvedBanks,
      pendingBanks,
      approvedHospitals,
      pendingHospitals,
      totalRequests,
      activeRequests,
      completedRequests,
      flaggedRequests,
      openComplaints
    },
    bloodGroupBreakdown,
    recentAuditLogs
  });
});

export const getAdminUsers = asyncHandler(async (req, res) => {
  const { role, search, page = 1, limit = 25 } = req.query;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

  const filter = {};
  if (role) filter.role = role;
  if (search) {
    const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }

  const total = await User.countDocuments(filter);
  const users = await User.find(filter)
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .lean();

  res.json({
    users,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) }
  });
});

export const toggleUserSuspension = asyncHandler(async (req, res) => {
  const schema = z.object({
    isSuspended: z.boolean(),
    reason: z.string().trim().max(300).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'isSuspended boolean is required.' });
  }

  const { isSuspended, reason } = parsed.data;
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ message: 'User not found.' });
  }
  if (user.role === 'admin') {
    return res.status(400).json({ message: 'Cannot suspend an administrator account.' });
  }

  user.isSuspended = isSuspended;
  user.suspensionReason = user.isSuspended ? reason || 'Suspended by administrator' : '';
  await user.save();

  await recordAuditLog({
    actor: req.user,
    action: user.isSuspended ? 'SUSPEND_USER' : 'REACTIVATE_USER',
    targetType: 'User',
    targetId: user._id,
    details: { email: user.email, reason: user.suspensionReason },
    req
  });

  notifyPythonEvent({
    eventType: user.isSuspended ? 'admin:user_suspended' : 'admin:user_reactivated',
    summary: `Administrator ${user.isSuspended ? 'suspended' : 'reactivated'} ${user.role} account`,
    data: { userId: user._id, isSuspended: user.isSuspended }
  });

  res.json({
    message: user.isSuspended ? 'User account suspended.' : 'User account reactivated.',
    user: user.toSafeJSON()
  });
});

export const getAdminVerifications = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = status ? { verificationStatus: status } : {};

  const [bloodBanks, hospitals, documents] = await Promise.all([
    BloodBank.find(filter).populate('ownerUser', 'name email phone').sort({ createdAt: -1 }).lean(),
    Hospital.find(filter).populate('ownerUser', 'name email phone').sort({ createdAt: -1 }).lean(),
    VerificationDocument.find({}).sort({ createdAt: -1 }).lean()
  ]);

  const docsByEntity = documents.reduce((acc, doc) => {
    const key = doc.entityId.toString();
    if (!acc[key]) acc[key] = [];
    acc[key].push(doc);
    return acc;
  }, {});

  res.json({
    bloodBanks: bloodBanks.map((b) => ({ ...b, documents: docsByEntity[b._id.toString()] || [] })),
    hospitals: hospitals.map((h) => ({ ...h, documents: docsByEntity[h._id.toString()] || [] }))
  });
});

export const reviewVerification = asyncHandler(async (req, res) => {
  const schema = z.object({
    entityType: z.enum(['blood_bank', 'hospital']),
    decision: z.enum(['approved', 'rejected', 'suspended']),
    notes: z.string().trim().max(400).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'entityType and decision (approved/rejected/suspended) are required.' });
  }

  const { entityType, decision, notes } = parsed.data;
  const Model = entityType === 'blood_bank' ? BloodBank : Hospital;
  const entity = await Model.findById(req.params.id);

  if (!entity) {
    return res.status(404).json({ message: `${entityType} not found.` });
  }

  entity.verificationStatus = decision;
  entity.verifiedBy = req.user._id;
  entity.verifiedAt = new Date();
  entity.rejectionReason = decision === 'approved' ? '' : notes || 'Verification criteria not met';
  await entity.save();

  await VerificationDocument.updateMany(
    { entityType, entityId: entity._id, reviewStatus: 'pending' },
    {
      $set: {
        reviewStatus: decision === 'approved' ? 'approved' : 'rejected',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        reviewNotes: notes || ''
      }
    }
  );

  await dispatchNotification({
    recipientId: entity.ownerUser,
    type: 'verification_update',
    title: `${entityType === 'blood_bank' ? 'Blood Bank' : 'Hospital'} Verification ${decision.toUpperCase()}`,
    message:
      decision === 'approved'
        ? `Congratulations! ${entity.name} has been verified and approved on BloodConnect.`
        : `${entity.name} verification status changed to ${decision}. ${notes || ''}`,
    sendEmail: true
  });

  await recordAuditLog({
    actor: req.user,
    action: `VERIFY_${entityType.toUpperCase()}_${decision.toUpperCase()}`,
    targetType: entityType === 'blood_bank' ? 'BloodBank' : 'Hospital',
    targetId: entity._id,
    details: { name: entity.name, decision, notes },
    req
  });

  notifyPythonEvent({
    eventType: `admin:${entityType}_${decision}`,
    summary: `Administrator marked ${entity.name} (${entity.city}) as ${decision}`,
    city: entity.city,
    data: { entityType, entityId: entity._id, decision }
  });

  res.json({
    message: `${entity.name} marked as ${decision}.`,
    entity
  });
});

export const getAdminRequests = asyncHandler(async (req, res) => {
  const { status, flaggedOnly } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (flaggedOnly === 'true') {
    filter.$or = [{ suspiciousFlag: true }, { duplicateWarningFlag: true }];
  }

  const requests = await EmergencyRequest.find(filter)
    .populate('requester', 'name email role isSuspended')
    .populate('fulfilledByBloodBank', 'name city')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({ requests });
});

export const flagAdminRequest = asyncHandler(async (req, res) => {
  const schema = z.object({
    suspiciousFlag: z.boolean(),
    suspiciousReason: z.string().trim().max(300).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'suspiciousFlag boolean is required.' });
  }

  const { suspiciousFlag, suspiciousReason } = parsed.data;
  const reqDoc = await EmergencyRequest.findById(req.params.id);
  if (!reqDoc) {
    return res.status(404).json({ message: 'Emergency request not found.' });
  }

  reqDoc.suspiciousFlag = suspiciousFlag;
  reqDoc.suspiciousReason = suspiciousReason || '';
  await reqDoc.save();

  await recordAuditLog({
    actor: req.user,
    action: reqDoc.suspiciousFlag ? 'FLAG_REQUEST_SUSPICIOUS' : 'CLEAR_REQUEST_FLAG',
    targetType: 'EmergencyRequest',
    targetId: reqDoc._id,
    details: { suspiciousReason },
    req
  });

  res.json({ message: 'Request flag updated.', request: reqDoc });
});
