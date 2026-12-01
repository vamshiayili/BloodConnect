import { z } from 'zod';
import DonorProfile from '../models/DonorProfile.js';
import DonationRecord from '../models/DonationRecord.js';
import { BLOOD_GROUPS, BLOOD_COMPONENTS, COMPATIBLE_DONOR_GROUPS } from '../config/constants.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { approximateCoordinates, haversineDistanceKm, parseCoordinates } from '../utils/geo.js';
import { notifyPythonEvent } from '../services/pythonIntelService.js';

function formatPublicDonor(profile, originCoords = null) {
  const userObj = profile.user || {};
  const showApprox = profile.privacySettings?.showApproximateLocation !== false;
  const approxCoords = showApprox ? approximateCoordinates(profile.location?.coordinates) : null;
  const distanceKm =
    originCoords && profile.location?.coordinates
      ? haversineDistanceKm(originCoords, profile.location.coordinates)
      : null;

  return {
    _id: profile._id,
    displayName: userObj.name ? `${userObj.name.split(' ')[0]} (Voluntary Donor)` : 'Voluntary Donor',
    bloodGroup: profile.bloodGroup,
    isAvailable: profile.isAvailable,
    city: profile.city || 'Not specified',
    state: profile.state || '',
    addressArea: showApprox ? profile.addressArea || profile.city || '' : 'Area hidden by privacy preference',
    approximateLocation: approxCoords
      ? { type: 'Point', coordinates: approxCoords }
      : null,
    distanceKm,
    serviceRadiusKm: profile.serviceRadiusKm,
    totalDonationsLogged: profile.totalDonationsLogged || 0,
    lastDonationDate: profile.lastDonationDate,
    // Never expose exact address or direct phone in search results
    contactProtected: true,
    medicalEligibilityNotice:
      'Voluntary availability only. Medical eligibility and compatibility must be assessed by qualified staff at a licensed blood bank.'
  };
}

export const getDonors = asyncHandler(async (req, res) => {
  const { bloodGroup, city, compatible, page = 1, limit = 12 } = req.query;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));

  const filter = {
    isAvailable: true,
    willingnessAcknowledged: true,
    'privacySettings.consentToLocationSearch': true
  };

  if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup)) {
    if (compatible === 'true') {
      filter.bloodGroup = { $in: COMPATIBLE_DONOR_GROUPS[bloodGroup] || [bloodGroup] };
    } else {
      filter.bloodGroup = bloodGroup;
    }
  }
  if (city) {
    filter.city = new RegExp(city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }

  const allProfiles = await DonorProfile.find(filter)
    .populate({ path: 'user', select: 'name isSuspended isVerified' })
    .sort({ updatedAt: -1 });

  const activeProfiles = allProfiles.filter((p) => p.user && !p.user.isSuspended);
  const total = activeProfiles.length;
  const paged = activeProfiles.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.json({
    donors: paged.map((p) => formatPublicDonor(p)),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum)
    }
  });
});

export const getNearbyDonors = asyncHandler(async (req, res) => {
  const { lat, lng, radiusKm = 25, bloodGroup, compatible } = req.query;
  const coords = parseCoordinates(lat, lng);
  if (!coords) {
    return res.status(400).json({ message: 'Valid lat and lng query parameters are required.' });
  }

  const maxRadius = Math.min(100, Math.max(1, Number(radiusKm) || 25));
  const filter = {
    isAvailable: true,
    willingnessAcknowledged: true,
    'privacySettings.consentToLocationSearch': true,
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: coords },
        $maxDistance: maxRadius * 1000
      }
    }
  };

  if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup)) {
    filter.bloodGroup =
      compatible === 'true'
        ? { $in: COMPATIBLE_DONOR_GROUPS[bloodGroup] || [bloodGroup] }
        : bloodGroup;
  }

  const profiles = await DonorProfile.find(filter)
    .populate({ path: 'user', select: 'name isSuspended' })
    .limit(50);

  const visible = profiles.filter((p) => {
    if (!p.user || p.user.isSuspended) return false;
    const dist = haversineDistanceKm(coords, p.location?.coordinates);
    return dist === null || dist <= Math.min(maxRadius, p.serviceRadiusKm || maxRadius);
  });

  res.json({
    donors: visible.map((p) => formatPublicDonor(p, coords)),
    searchCenter: { lat: coords[1], lng: coords[0], radiusKm: maxRadius }
  });
});

export const getMyDonorProfile = asyncHandler(async (req, res) => {
  let profile = await DonorProfile.findOne({ user: req.user._id });
  if (!profile) {
    profile = await DonorProfile.create({
      user: req.user._id,
      bloodGroup: 'O+',
      city: 'Hyderabad',
      state: 'Telangana',
      isAvailable: false
    });
  }
  const donations = await DonationRecord.find({ donorUser: req.user._id })
    .populate('bloodBank', 'name city')
    .sort({ donationDate: -1 })
    .limit(20);

  res.json({
    profile,
    donations
  });
});

export const updateMyDonorProfile = asyncHandler(async (req, res) => {
  const schema = z.object({
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    state: z.string().trim().max(80).optional(),
    addressArea: z.string().trim().max(120).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    serviceRadiusKm: z.number().min(1).max(100).optional(),
    lastDonationDate: z.string().nullable().optional(),
    willingnessAcknowledged: z.boolean().optional(),
    privacySettings: z
      .object({
        consentToLocationSearch: z.boolean().optional(),
        showApproximateLocation: z.boolean().optional(),
        sharePhoneOnMatch: z.boolean().optional()
      })
      .optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid donor profile data' });
  }

  const data = parsed.data;
  let profile = await DonorProfile.findOne({ user: req.user._id });
  if (!profile) {
    profile = new DonorProfile({ user: req.user._id, bloodGroup: data.bloodGroup || 'O+' });
  }

  if (data.bloodGroup) profile.bloodGroup = data.bloodGroup;
  if (data.city !== undefined) profile.city = data.city;
  if (data.state !== undefined) profile.state = data.state;
  if (data.addressArea !== undefined) profile.addressArea = data.addressArea;
  if (typeof data.lat === 'number' && typeof data.lng === 'number') {
    profile.location = { type: 'Point', coordinates: [data.lng, data.lat] };
  }
  if (typeof data.serviceRadiusKm === 'number') profile.serviceRadiusKm = data.serviceRadiusKm;
  if (data.lastDonationDate !== undefined) {
    profile.lastDonationDate = data.lastDonationDate ? new Date(data.lastDonationDate) : null;
  }
  if (typeof data.willingnessAcknowledged === 'boolean') {
    profile.willingnessAcknowledged = data.willingnessAcknowledged;
  }
  if (data.privacySettings) {
    profile.privacySettings = {
      ...profile.privacySettings.toObject?.() || profile.privacySettings,
      ...data.privacySettings
    };
  }

  await profile.save();
  res.json({
    message: 'Donor profile updated successfully.',
    profile
  });
});

export const updateDonorAvailability = asyncHandler(async (req, res) => {
  const schema = z.object({
    isAvailable: z.boolean(),
    willingnessAcknowledged: z.boolean().optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'isAvailable boolean is required.' });
  }

  const profile = await DonorProfile.findOne({ user: req.user._id });
  if (!profile) {
    return res.status(404).json({ message: 'Donor profile not found. Complete your profile first.' });
  }

  const ack =
    typeof parsed.data.willingnessAcknowledged === 'boolean'
      ? parsed.data.willingnessAcknowledged
      : profile.willingnessAcknowledged;

  if (parsed.data.isAvailable && !ack) {
    return res.status(400).json({
      message:
        'Please confirm that you are voluntarily willing and potentially eligible to donate, and understand medical eligibility is assessed by qualified blood bank staff.'
    });
  }

  profile.isAvailable = parsed.data.isAvailable;
  profile.willingnessAcknowledged = ack;
  await profile.save();

  notifyPythonEvent({
    eventType: 'donor:availability_updated',
    summary: `Voluntary ${profile.bloodGroup} donor in ${profile.city || 'region'} is now ${profile.isAvailable ? 'available' : 'paused'}`,
    bloodGroup: profile.bloodGroup,
    city: profile.city,
    data: { isAvailable: profile.isAvailable }
  });

  res.json({
    message: profile.isAvailable
      ? 'Availability enabled. You may receive nearby emergency alerts.'
      : 'Availability paused.',
    profile
  });
});

export const logDonationRecord = asyncHandler(async (req, res) => {
  const schema = z.object({
    bloodGroup: z.enum(BLOOD_GROUPS),
    component: z.enum(BLOOD_COMPONENTS).default('Whole Blood'),
    unitsDonated: z.number().int().min(1).max(2).default(1),
    donationDate: z.string(),
    bloodBankName: z.string().trim().max(160).optional(),
    notes: z.string().trim().max(300).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid donation record' });
  }

  const profile = await DonorProfile.findOne({ user: req.user._id });
  const record = await DonationRecord.create({
    donorUser: req.user._id,
    donorProfile: profile?._id,
    bloodGroup: parsed.data.bloodGroup,
    component: parsed.data.component,
    unitsDonated: parsed.data.unitsDonated,
    donationDate: new Date(parsed.data.donationDate),
    bloodBankName: parsed.data.bloodBankName || 'Licensed Blood Bank',
    verificationStatus: 'self_logged',
    notes: parsed.data.notes || ''
  });

  if (profile) {
    profile.totalDonationsLogged = (profile.totalDonationsLogged || 0) + 1;
    if (!profile.lastDonationDate || new Date(parsed.data.donationDate) > profile.lastDonationDate) {
      profile.lastDonationDate = new Date(parsed.data.donationDate);
    }
    await profile.save();
  }

  res.status(201).json({
    message: 'Donation record added to your history.',
    donation: record
  });
});
