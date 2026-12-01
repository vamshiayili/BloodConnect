import mongoose from 'mongoose';
import { z } from 'zod';
import Complaint from '../models/Complaint.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';

export const createComplaint = asyncHandler(async (req, res) => {
  const schema = z.object({
    targetType: z.enum(['user', 'blood_bank', 'hospital', 'emergency_request', 'platform']).default('platform'),
    targetId: z.string().trim().optional(),
    category: z.enum([
      'suspicious_request',
      'commercial_solicitation',
      'incorrect_inventory',
      'harassment',
      'technical_issue',
      'other'
    ]),
    subject: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(1000)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid report payload' });
  }

  if (parsed.data.targetId && !mongoose.Types.ObjectId.isValid(parsed.data.targetId)) {
    return res.status(400).json({ message: 'Invalid targetId format.' });
  }

  const complaint = await Complaint.create({
    reportedBy: req.user._id,
    targetType: parsed.data.targetType,
    targetId: parsed.data.targetId || null,
    category: parsed.data.category,
    subject: parsed.data.subject,
    description: parsed.data.description
  });

  res.status(201).json({
    message: 'Report submitted to the BloodConnect safety team.',
    complaint
  });
});

export const getComplaints = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { reportedBy: req.user._id };
  const complaints = await Complaint.find(filter)
    .populate('reportedBy', 'name email role')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  res.json({ complaints });
});

export const updateComplaintStatus = asyncHandler(async (req, res) => {
  const schema = z.object({
    status: z.enum(['open', 'investigating', 'resolved', 'dismissed']),
    adminNotes: z.string().trim().max(500).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid complaint status payload.' });
  }

  const { status, adminNotes } = parsed.data;
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) {
    return res.status(404).json({ message: 'Complaint not found.' });
  }

  complaint.status = status;
  if (adminNotes !== undefined) complaint.adminNotes = adminNotes;
  if (status === 'resolved' || status === 'dismissed') {
    complaint.resolvedBy = req.user._id;
    complaint.resolvedAt = new Date();
  }
  await complaint.save();

  await recordAuditLog({
    actor: req.user,
    action: 'UPDATE_COMPLAINT_STATUS',
    targetType: 'Complaint',
    targetId: complaint._id,
    details: { status, adminNotes },
    req
  });

  res.json({ message: 'Complaint updated.', complaint });
});
