import { z } from 'zod';
import EmergencyRequest from '../models/EmergencyRequest.js';
import BloodBank from '../models/BloodBank.js';
import BloodInventory from '../models/BloodInventory.js';
import DonorProfile from '../models/DonorProfile.js';
import Hospital from '../models/Hospital.js';
import {
  BLOOD_GROUPS,
  BLOOD_COMPONENTS,
  REQUEST_STATUSES,
  URGENCY_LEVELS,
  COMPATIBLE_DONOR_GROUPS
} from '../config/constants.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { haversineDistanceKm } from '../utils/geo.js';
import { dispatchNotification } from '../services/notificationService.js';
import { emitToBloodBank, emitToRequest, emitToRole, emitToUser } from '../sockets/index.js';
import { notifyPythonEvent } from '../services/pythonIntelService.js';

export const createRequestSchema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS),
  component: z.enum(BLOOD_COMPONENTS),
  unitsRequired: z.coerce.number().int().min(1).max(20),
  urgency: z.enum(URGENCY_LEVELS).default('high'),
  hospitalName: z.string().trim().min(2).max(160),
  hospitalAddress: z.string().trim().min(3).max(240),
  city: z.string().trim().min(2).max(80),
  contactPhone: z.string().trim().min(8).max(20),
  patientReferenceLabel: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(400).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional()
});

export const createEmergencyRequest = asyncHandler(async (req, res) => {
  const data = req.validatedBody;
  const coords =
    typeof data.lng === 'number' && typeof data.lat === 'number'
      ? [data.lng, data.lat]
      : [78.4867, 17.385];

  let hospitalDoc = null;
  if (req.user.role === 'hospital') {
    hospitalDoc = await Hospital.findOne({
      $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
    });
  }

  // Detect potential duplicate or suspicious high-frequency requests
  const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const recentSimilar = await EmergencyRequest.countDocuments({
    requester: req.user._id,
    bloodGroup: data.bloodGroup,
    hospitalName: new RegExp(`^${data.hospitalName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    status: { $nin: ['Cancelled', 'Completed', 'Expired'] },
    createdAt: { $gte: thirtyMinsAgo }
  });

  const recentHourCount = await EmergencyRequest.countDocuments({
    requester: req.user._id,
    createdAt: { $gte: oneHourAgo }
  });

  const duplicateWarningFlag = recentSimilar > 0;
  const suspiciousFlag = recentHourCount >= 4;

  // Find verified blood banks nearby (50km) or in the same city
  let nearbyBanks = await BloodBank.find({
    verificationStatus: 'approved',
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: coords },
        $maxDistance: 50000
      }
    }
  }).limit(15);

  if (nearbyBanks.length === 0) {
    nearbyBanks = await BloodBank.find({
      verificationStatus: 'approved',
      city: new RegExp(data.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    }).limit(10);
  }

  const bloodBankConfirmations = nearbyBanks.map((bank) => ({
    bloodBank: bank._id,
    status: 'pending'
  }));

  // Find eligible-willing, location-consenting nearby donors
  const compatibleGroups = COMPATIBLE_DONOR_GROUPS[data.bloodGroup] || [data.bloodGroup];
  const candidateDonors = await DonorProfile.find({
    isAvailable: true,
    willingnessAcknowledged: true,
    'privacySettings.consentToLocationSearch': true,
    bloodGroup: { $in: compatibleGroups },
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: coords },
        $maxDistance: 50000
      }
    }
  })
    .populate('user', 'name isSuspended')
    .limit(40);

  const matchedDonors = candidateDonors.filter((donor) => {
    if (!donor.user || donor.user.isSuspended) return false;
    if (donor.user._id.toString() === req.user._id.toString()) return false;
    const dist = haversineDistanceKm(coords, donor.location?.coordinates);
    return dist === null || dist <= (donor.serviceRadiusKm || 25);
  });

  const initialStatus =
    bloodBankConfirmations.length > 0 || matchedDonors.length > 0 ? 'Searching' : 'Pending';

  const statusHistory = [
    {
      status: 'Pending',
      changedBy: req.user._id,
      changedByRole: req.user.role,
      note: 'Emergency blood request created.'
    }
  ];

  if (initialStatus === 'Searching') {
    statusHistory.push({
      status: 'Searching',
      changedBy: req.user._id,
      changedByRole: 'system',
      note: `Alerted ${nearbyBanks.length} verified blood bank(s) and ${matchedDonors.length} willing voluntary donor(s).`
    });
  }

  const requestDoc = await EmergencyRequest.create({
    requester: req.user._id,
    requesterRole: req.user.role === 'hospital' ? 'hospital' : 'patient',
    hospital: hospitalDoc?._id || null,
    patientReferenceLabel: data.patientReferenceLabel || '',
    bloodGroup: data.bloodGroup,
    component: data.component,
    unitsRequired: data.unitsRequired,
    urgency: data.urgency,
    hospitalName: data.hospitalName,
    hospitalAddress: data.hospitalAddress,
    city: data.city,
    location: { type: 'Point', coordinates: coords },
    contactPhone: data.contactPhone,
    notes: data.notes || '',
    status: initialStatus,
    statusHistory,
    bloodBankConfirmations,
    duplicateWarningFlag,
    suspiciousFlag,
    suspiciousReason: suspiciousFlag
      ? 'High frequency of emergency requests submitted within 1 hour.'
      : duplicateWarningFlag
        ? 'Possible duplicate active request detected.'
        : ''
  });

  // Notify verified blood banks
  for (const bank of nearbyBanks) {
    const recipientIds = new Set([bank.ownerUser.toString(), ...(bank.staffUsers || []).map((s) => s.toString())]);
    for (const rid of recipientIds) {
      await dispatchNotification({
        recipientId: rid,
        type: 'emergency_request',
        title: `Urgent ${data.bloodGroup} (${data.component}) Request`,
        message: `${data.unitsRequired} unit(s) needed at ${data.hospitalName}, ${data.city} [${data.urgency.toUpperCase()}]. Please verify and confirm stock.`,
        relatedRequest: requestDoc._id,
        sendEmail: true
      });
    }
    emitToBloodBank(bank._id, 'request:incoming', {
      requestId: requestDoc._id,
      bloodGroup: data.bloodGroup,
      component: data.component,
      unitsRequired: data.unitsRequired,
      urgency: data.urgency,
      hospitalName: data.hospitalName,
      city: data.city
    });
  }

  // Notify matched voluntary donors
  for (const donor of matchedDonors) {
    await dispatchNotification({
      recipientId: donor.user._id,
      type: 'emergency_request',
      title: `Nearby Emergency Need: ${data.bloodGroup} in ${data.city}`,
      message: `${data.unitsRequired} unit(s) of ${data.component} requested at ${data.hospitalName}. Respond only if voluntarily willing; eligibility will be screened at the blood bank.`,
      relatedRequest: requestDoc._id,
      sendEmail: true,
      sendSms: true
    });
  }

  if (suspiciousFlag || duplicateWarningFlag) {
    emitToRole('admin', 'admin:suspicious_request', {
      requestId: requestDoc._id,
      duplicateWarningFlag,
      suspiciousFlag,
      city: data.city,
      bloodGroup: data.bloodGroup
    });
  }

  // Check current verified inventory snapshots for informational context
  const bankInventories = await BloodInventory.find({
    bloodBank: { $in: nearbyBanks.map((b) => b._id) },
    bloodGroup: data.bloodGroup,
    component: data.component,
    unitsAvailable: { $gt: 0 }
  }).populate('bloodBank', 'name city phone');

  notifyPythonEvent({
    eventType: 'request:created',
    summary: `Emergency ${data.bloodGroup} (${data.unitsRequired} unit(s)) requested at ${data.hospitalName}, ${data.city}`,
    bloodGroup: data.bloodGroup,
    city: data.city,
    urgency: data.urgency,
    data: { requestId: requestDoc._id, component: data.component, status: requestDoc.status }
  });

  res.status(201).json({
    message: 'Emergency request submitted and search initiated.',
    request: requestDoc,
    matchSummary: {
      verifiedBloodBanksAlerted: nearbyBanks.length,
      voluntaryDonorsNotified: matchedDonors.length,
      banksReportingPotentialStock: bankInventories.length,
      duplicateWarningFlag
    }
  });
});

export const getEmergencyRequests = asyncHandler(async (req, res) => {
  const { status, bloodGroup, city, page = 1, limit = 20 } = req.query;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  if (status && !REQUEST_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid status filter.' });
  }
  if (bloodGroup && !BLOOD_GROUPS.includes(bloodGroup)) {
    return res.status(400).json({ message: 'Invalid bloodGroup filter.' });
  }

  const filter = {};
  if (status) filter.status = status;
  if (bloodGroup) filter.bloodGroup = bloodGroup;
  if (city) filter.city = new RegExp(city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

  if (req.user.role === 'patient') {
    filter.requester = req.user._id;
  } else if (req.user.role === 'hospital') {
    const hospital = await Hospital.findOne({
      $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
    });
    filter.$or = [{ requester: req.user._id }];
    if (hospital) filter.$or.push({ hospital: hospital._id });
  } else if (req.user.role === 'blood_bank') {
    const bank = await BloodBank.findOne({
      $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
    });
    if (bank && bank.verificationStatus === 'approved') {
      filter.$or = [
        { 'bloodBankConfirmations.bloodBank': bank._id },
        { city: new RegExp(`^${bank.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
      ];
    } else {
      filter._id = null;
    }
  } else if (req.user.role === 'donor') {
    const profile = await DonorProfile.findOne({ user: req.user._id });
    if (!profile) {
      return res.json({
        requests: [],
        pagination: { page: pageNum, limit: limitNum, total: 0, pages: 0 }
      });
    }
    const compatibleRecipientGroups = BLOOD_GROUPS.filter((rg) =>
      (COMPATIBLE_DONOR_GROUPS[rg] || []).includes(profile.bloodGroup)
    );
    filter.$or = [
      { 'donorResponses.donorUser': req.user._id },
      ...(compatibleRecipientGroups.length > 0
        ? [
            {
              status: { $in: ['Pending', 'Searching', 'Donor Responded'] },
              bloodGroup: { $in: compatibleRecipientGroups },
              ...(profile.city
                ? { city: new RegExp(`^${profile.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
                : {})
            }
          ]
        : [])
    ];
  }

  const total = await EmergencyRequest.countDocuments(filter);
  const requests = await EmergencyRequest.find(filter)
    .populate('bloodBankConfirmations.bloodBank', 'name city phone verificationStatus')
    .populate('fulfilledByBloodBank', 'name city phone address')
    .sort({ createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .lean();

  res.json({
    requests,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum)
    }
  });
});

export const getEmergencyRequestById = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id)
    .populate('requester', 'name role')
    .populate('bloodBankConfirmations.bloodBank', 'name city phone address operatingHours verificationStatus')
    .populate('fulfilledByBloodBank', 'name city phone address')
    .populate('donorResponses.donorUser', 'name phone')
    .populate('donorResponses.donorProfile', 'bloodGroup city addressArea privacySettings');

  if (!requestDoc) {
    return res.status(404).json({ message: 'Emergency request not found.' });
  }

  const userId = req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  const isRequester = requestDoc.requester?._id?.toString() === userId;
  let hasAccess = isAdmin || isRequester;

  if (!hasAccess && req.user.role === 'hospital') {
    const hospital = await Hospital.findOne({
      $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
    }).select('_id');
    if (hospital && requestDoc.hospital?.toString() === hospital._id.toString()) {
      hasAccess = true;
    }
  } else if (!hasAccess && req.user.role === 'blood_bank') {
    const bank = await BloodBank.findOne({
      $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
    }).select('_id city verificationStatus');
    if (bank && bank.verificationStatus === 'approved') {
      const inConfirmations = requestDoc.bloodBankConfirmations.some(
        (b) => b.bloodBank?._id?.toString() === bank._id.toString() || b.bloodBank?.toString() === bank._id.toString()
      );
      const sameCity = bank.city && requestDoc.city && bank.city.toLowerCase() === requestDoc.city.toLowerCase();
      hasAccess = inConfirmations || Boolean(sameCity);
    }
  } else if (!hasAccess && req.user.role === 'donor') {
    const isResponder = requestDoc.donorResponses.some(
      (r) => r.donorUser?._id?.toString() === userId || r.donorUser?.toString() === userId
    );
    if (isResponder) {
      hasAccess = true;
    } else if (['Pending', 'Searching', 'Donor Responded'].includes(requestDoc.status)) {
      const profile = await DonorProfile.findOne({ user: req.user._id }).select('bloodGroup city');
      const compatible = (COMPATIBLE_DONOR_GROUPS[requestDoc.bloodGroup] || []).includes(profile?.bloodGroup);
      const sameCity = !profile?.city || !requestDoc.city || profile.city.toLowerCase() === requestDoc.city.toLowerCase();
      hasAccess = compatible && sameCity;
    }
  }

  if (!hasAccess) {
    return res.status(403).json({ message: 'Not authorized to view this emergency request.' });
  }

  const obj = requestDoc.toObject();
  // Protect donor phone numbers unless donor explicitly opted in to sharePhoneOnMatch AND accepted
  obj.donorResponses = (obj.donorResponses || []).map((resp) => {
    const sharePhone = Boolean(resp.donorProfile?.privacySettings?.sharePhoneOnMatch);
    const isSelf = resp.donorUser?._id?.toString() === userId;
    return {
      ...resp,
      donorUser: {
        _id: resp.donorUser?._id,
        name: resp.donorUser?.name ? resp.donorUser.name.split(' ')[0] : 'Voluntary Donor',
        phone: isSelf || isAdmin || (resp.response === 'accepted' && sharePhone)
          ? resp.donorUser?.phone
          : 'Protected (coordinate via verified blood bank)'
      },
      donorProfile: {
        _id: resp.donorProfile?._id,
        bloodGroup: resp.donorProfile?.bloodGroup,
        city: resp.donorProfile?.city,
        addressArea: resp.donorProfile?.addressArea
      }
    };
  });

  res.json({ request: obj });
});

export const respondAsDonor = asyncHandler(async (req, res) => {
  const schema = z.object({
    response: z.enum(['accepted', 'declined']),
    medicalDisclaimerAccepted: z.boolean().optional(),
    note: z.string().trim().max(250).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid donor response.' });
  }

  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) {
    return res.status(404).json({ message: 'Emergency request not found.' });
  }
  if (['Completed', 'Cancelled', 'Expired'].includes(requestDoc.status)) {
    return res.status(400).json({ message: `This request is already ${requestDoc.status}.` });
  }

  if (parsed.data.response === 'accepted' && !parsed.data.medicalDisclaimerAccepted) {
    return res.status(400).json({
      message:
        'You must acknowledge that donor acceptance is only an expression of willingness and medical eligibility/compatibility will be assessed by licensed blood bank staff.'
    });
  }

  const profile = await DonorProfile.findOne({ user: req.user._id });
  const existingIdx = requestDoc.donorResponses.findIndex(
    (r) => r.donorUser.toString() === req.user._id.toString()
  );

  const entry = {
    donorUser: req.user._id,
    donorProfile: profile?._id || null,
    response: parsed.data.response,
    medicalDisclaimerAccepted: Boolean(parsed.data.medicalDisclaimerAccepted),
    note: parsed.data.note || '',
    respondedAt: new Date()
  };

  if (existingIdx >= 0) {
    requestDoc.donorResponses[existingIdx] = entry;
  } else {
    requestDoc.donorResponses.push(entry);
  }

  // Never treat donor acceptance as blood bank confirmation or medical availability
  if (
    parsed.data.response === 'accepted' &&
    ['Pending', 'Searching'].includes(requestDoc.status)
  ) {
    requestDoc.status = 'Donor Responded';
    requestDoc.statusHistory.push({
      status: 'Donor Responded',
      changedBy: req.user._id,
      changedByRole: 'donor',
      note: 'Voluntary donor expressed willingness to donate (medical screening required at licensed blood bank).'
    });
  }

  await requestDoc.save();

  await dispatchNotification({
    recipientId: requestDoc.requester,
    type: 'donor_response',
    title:
      parsed.data.response === 'accepted'
        ? `Voluntary Donor Responded (${requestDoc.bloodGroup})`
        : 'Donor Update on Request',
    message:
      parsed.data.response === 'accepted'
        ? `A voluntary donor (${profile?.bloodGroup || requestDoc.bloodGroup}) expressed willingness for your request at ${requestDoc.hospitalName}. Final screening must be completed at a licensed blood bank.`
        : `A donor declined the request for ${requestDoc.hospitalName}. Search continues.`,
    relatedRequest: requestDoc._id,
    sendEmail: parsed.data.response === 'accepted'
  });

  emitToRequest(requestDoc._id, 'request:updated', {
    requestId: requestDoc._id,
    status: requestDoc.status
  });
  emitToUser(requestDoc.requester, 'request:updated', {
    requestId: requestDoc._id,
    status: requestDoc.status
  });

  notifyPythonEvent({
    eventType: 'request:donor_responded',
    summary: `Donor ${parsed.data.response} for ${requestDoc.bloodGroup} request at ${requestDoc.hospitalName}`,
    bloodGroup: requestDoc.bloodGroup,
    city: requestDoc.city,
    urgency: requestDoc.urgency,
    data: { requestId: requestDoc._id, response: parsed.data.response, status: requestDoc.status }
  });

  res.json({
    message:
      parsed.data.response === 'accepted'
        ? 'Thank you for volunteering. Please report to the coordinating licensed blood bank for medical screening.'
        : 'Response recorded.',
    request: requestDoc
  });
});

export const confirmAsBloodBank = asyncHandler(async (req, res) => {
  const bank = await BloodBank.findOne({
    $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
  });
  if (!bank) {
    return res.status(404).json({ message: 'Blood bank profile not found.' });
  }
  if (bank.verificationStatus !== 'approved') {
    return res.status(403).json({
      message: 'Only verified blood banks can officially confirm blood availability.'
    });
  }

  const schema = z.object({
    status: z.enum(['confirmed', 'unavailable']),
    confirmedUnits: z.coerce.number().int().min(0).max(20).optional(),
    note: z.string().trim().max(300).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid confirmation payload.' });
  }

  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) {
    return res.status(404).json({ message: 'Emergency request not found.' });
  }
  if (['Completed', 'Cancelled', 'Expired'].includes(requestDoc.status)) {
    return res.status(400).json({ message: `Request is already ${requestDoc.status}.` });
  }

  const idx = requestDoc.bloodBankConfirmations.findIndex(
    (b) => b.bloodBank.toString() === bank._id.toString()
  );

  const confirmationEntry = {
    bloodBank: bank._id,
    status: parsed.data.status,
    confirmedUnits: parsed.data.status === 'confirmed' ? parsed.data.confirmedUnits || requestDoc.unitsRequired : 0,
    confirmedBy: req.user._id,
    note: parsed.data.note || '',
    respondedAt: new Date()
  };

  if (idx >= 0) {
    requestDoc.bloodBankConfirmations[idx] = confirmationEntry;
  } else {
    requestDoc.bloodBankConfirmations.push(confirmationEntry);
  }

  if (parsed.data.status === 'confirmed') {
    requestDoc.status = 'Blood Bank Confirmed';
    requestDoc.fulfilledByBloodBank = bank._id;
    requestDoc.statusHistory.push({
      status: 'Blood Bank Confirmed',
      changedBy: req.user._id,
      changedByRole: 'blood_bank',
      note: `${bank.name} confirmed ${confirmationEntry.confirmedUnits} unit(s) subject to standard compatibility cross-matching.`
    });
  }

  await requestDoc.save();

  await dispatchNotification({
    recipientId: requestDoc.requester,
    type: 'blood_bank_confirmation',
    title:
      parsed.data.status === 'confirmed'
        ? `Blood Bank Confirmed: ${bank.name}`
        : `Blood Bank Stock Update: ${bank.name}`,
    message:
      parsed.data.status === 'confirmed'
        ? `${bank.name} (${bank.city}) confirmed availability of ${confirmationEntry.confirmedUnits} unit(s) for ${requestDoc.bloodGroup} ${requestDoc.component}. Contact: ${bank.phone}.`
        : `${bank.name} reported stock unavailable for ${requestDoc.bloodGroup}.`,
    relatedRequest: requestDoc._id,
    sendEmail: true,
    sendSms: parsed.data.status === 'confirmed'
  });

  emitToRequest(requestDoc._id, 'request:updated', {
    requestId: requestDoc._id,
    status: requestDoc.status
  });
  emitToUser(requestDoc.requester, 'request:updated', {
    requestId: requestDoc._id,
    status: requestDoc.status
  });

  notifyPythonEvent({
    eventType: 'request:bank_confirmed',
    summary: `${bank.name} marked ${parsed.data.status} for ${requestDoc.bloodGroup} (${requestDoc.city})`,
    bloodGroup: requestDoc.bloodGroup,
    city: requestDoc.city,
    urgency: requestDoc.urgency,
    data: { requestId: requestDoc._id, status: requestDoc.status, bankName: bank.name }
  });

  res.json({
    message:
      parsed.data.status === 'confirmed'
        ? 'Availability confirmed and requester notified.'
        : 'Marked as unavailable.',
    request: requestDoc
  });
});

export const updateRequestStatus = asyncHandler(async (req, res) => {
  const schema = z.object({
    status: z.enum(REQUEST_STATUSES),
    note: z.string().trim().max(300).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Valid status is required.' });
  }

  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) {
    return res.status(404).json({ message: 'Emergency request not found.' });
  }

  const isRequester = requestDoc.requester.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  let isBankMember = false;
  if (req.user.role === 'blood_bank') {
    const bank = await BloodBank.findOne({
      $or: [{ ownerUser: req.user._id }, { staffUsers: req.user._id }]
    });
    if (bank && bank.verificationStatus === 'approved') {
      isBankMember = requestDoc.bloodBankConfirmations.some(
        (b) => b.bloodBank.toString() === bank._id.toString()
      );
    }
  }

  if (!isRequester && !isAdmin && !isBankMember) {
    return res.status(403).json({ message: 'Not authorized to update status for this request.' });
  }

  const ALLOWED_TRANSITIONS = {
    Pending: ['Searching', 'Cancelled', 'Expired'],
    Searching: ['Donor Responded', 'Blood Bank Confirmed', 'Cancelled', 'Expired'],
    'Donor Responded': ['Blood Bank Confirmed', 'Searching', 'Cancelled', 'Expired'],
    'Blood Bank Confirmed': ['Arranged', 'Completed', 'Cancelled'],
    Arranged: ['Completed', 'Cancelled'],
    Completed: [],
    Cancelled: [],
    Expired: []
  };

  if (parsed.data.status === 'Blood Bank Confirmed' && req.user.role !== 'blood_bank' && !isAdmin) {
    return res.status(403).json({ message: 'Only a verified blood bank or admin can confirm stock availability.' });
  }

  const allowedNext = ALLOWED_TRANSITIONS[requestDoc.status] || [];
  if (!isAdmin && !allowedNext.includes(parsed.data.status)) {
    return res.status(400).json({
      message: `Cannot transition request from ${requestDoc.status} to ${parsed.data.status}.`
    });
  }

  requestDoc.status = parsed.data.status;
  requestDoc.statusHistory.push({
    status: parsed.data.status,
    changedBy: req.user._id,
    changedByRole: req.user.role,
    note: parsed.data.note || `Status updated to ${parsed.data.status}`
  });

  await requestDoc.save();

  await dispatchNotification({
    recipientId: requestDoc.requester,
    type: 'status_update',
    title: `Request Status: ${requestDoc.status}`,
    message: `Your emergency request for ${requestDoc.bloodGroup} at ${requestDoc.hospitalName} is now ${requestDoc.status}.`,
    relatedRequest: requestDoc._id
  });

  emitToRequest(requestDoc._id, 'request:updated', {
    requestId: requestDoc._id,
    status: requestDoc.status
  });
  emitToUser(requestDoc.requester, 'request:updated', {
    requestId: requestDoc._id,
    status: requestDoc.status
  });

  notifyPythonEvent({
    eventType: 'request:status_updated',
    summary: `Request ${requestDoc.bloodGroup} at ${requestDoc.hospitalName} moved to ${requestDoc.status}`,
    bloodGroup: requestDoc.bloodGroup,
    city: requestDoc.city,
    urgency: requestDoc.urgency,
    data: { requestId: requestDoc._id, status: requestDoc.status }
  });

  res.json({
    message: `Request status updated to ${requestDoc.status}.`,
    request: requestDoc
  });
});

export const cancelEmergencyRequest = asyncHandler(async (req, res) => {
  const requestDoc = await EmergencyRequest.findById(req.params.id);
  if (!requestDoc) {
    return res.status(404).json({ message: 'Emergency request not found.' });
  }

  const isRequester = requestDoc.requester.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  if (!isRequester && !isAdmin) {
    return res.status(403).json({ message: 'Only the requester or administrator can cancel this request.' });
  }

  if (['Completed', 'Cancelled'].includes(requestDoc.status)) {
    return res.status(400).json({ message: `Request is already ${requestDoc.status}.` });
  }

  requestDoc.status = 'Cancelled';
  requestDoc.cancellationReason = req.body?.reason || 'Cancelled by requester';
  requestDoc.statusHistory.push({
    status: 'Cancelled',
    changedBy: req.user._id,
    changedByRole: req.user.role,
    note: requestDoc.cancellationReason
  });

  await requestDoc.save();

  emitToRequest(requestDoc._id, 'request:updated', {
    requestId: requestDoc._id,
    status: 'Cancelled'
  });

  notifyPythonEvent({
    eventType: 'request:cancelled',
    summary: `Emergency ${requestDoc.bloodGroup} request at ${requestDoc.hospitalName} cancelled`,
    bloodGroup: requestDoc.bloodGroup,
    city: requestDoc.city,
    urgency: requestDoc.urgency,
    data: { requestId: requestDoc._id, status: 'Cancelled' }
  });

  res.json({
    message: 'Emergency request cancelled.',
    request: requestDoc
  });
});
