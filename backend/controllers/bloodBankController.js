import { z } from 'zod';
import BloodBank from '../models/BloodBank.js';
import BloodInventory from '../models/BloodInventory.js';
import VerificationDocument from '../models/VerificationDocument.js';
import User from '../models/User.js';
import EmergencyRequest from '../models/EmergencyRequest.js';
import { BLOOD_GROUPS, BLOOD_COMPONENTS } from '../config/constants.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { haversineDistanceKm, parseCoordinates } from '../utils/geo.js';
import { storeVerificationFile } from '../services/cloudinaryService.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitToBloodBank } from '../sockets/index.js';
import { notifyPythonEvent } from '../services/pythonIntelService.js';

async function getBankForUser(userId) {
  return BloodBank.findOne({
    $or: [{ ownerUser: userId }, { staffUsers: userId }]
  });
}

export const registerBloodBank = asyncHandler(async (req, res) => {
  const existingOwned = await BloodBank.findOne({ ownerUser: req.user._id });
  if (existingOwned) {
    return res.status(409).json({ message: 'You have already registered a blood bank.' });
  }

  const schema = z.object({
    name: z.string().trim().min(3).max(150),
    licenseNumber: z.string().trim().min(3).max(80),
    email: z.string().trim().email(),
    phone: z.string().trim().min(8).max(20),
    address: z.string().trim().min(5).max(250),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    pincode: z.string().trim().max(15).optional(),
    operatingHours: z.string().trim().max(100).optional(),
    is24Hours: z.union([z.boolean(), z.string()]).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    documentNumber: z.string().trim().min(3).max(100).optional(),
    documentType: z
      .enum(['license_certificate', 'registration_certificate', 'medical_director_id', 'other'])
      .optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid blood bank data' });
  }

  const d = parsed.data;
  const coords =
    typeof d.lng === 'number' && typeof d.lat === 'number' ? [d.lng, d.lat] : [78.4867, 17.385];

  const bloodBank = await BloodBank.create({
    ownerUser: req.user._id,
    name: d.name,
    licenseNumber: d.licenseNumber,
    email: d.email.toLowerCase(),
    phone: d.phone,
    address: d.address,
    city: d.city,
    state: d.state,
    pincode: d.pincode || '',
    operatingHours: d.operatingHours || '24x7 Emergency Service',
    is24Hours: d.is24Hours === false || d.is24Hours === 'false' ? false : true,
    location: { type: 'Point', coordinates: coords },
    verificationStatus: 'pending'
  });

  let document = null;
  if (req.file || d.documentNumber) {
    const fileInfo = await storeVerificationFile(req.file, 'blood_bank');
    document = await VerificationDocument.create({
      entityType: 'blood_bank',
      entityModel: 'BloodBank',
      entityId: bloodBank._id,
      submittedBy: req.user._id,
      documentType: d.documentType || 'license_certificate',
      documentNumber: d.documentNumber || d.licenseNumber,
      ...fileInfo,
      reviewStatus: 'pending'
    });
  }

  await recordAuditLog({
    actor: req.user,
    action: 'REGISTER_BLOOD_BANK',
    targetType: 'BloodBank',
    targetId: bloodBank._id,
    details: { name: bloodBank.name, licenseNumber: bloodBank.licenseNumber },
    req
  });

  res.status(201).json({
    message: 'Blood bank registered and submitted for administrator verification.',
    bloodBank,
    document
  });
});

export const getBloodBanks = asyncHandler(async (req, res) => {
  const { city, bloodGroup, component, minUnits = 1, page = 1, limit = 12 } = req.query;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));

  const filter = { verificationStatus: 'approved' };
  if (city) {
    filter.city = new RegExp(city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }

  let matchingBankIds = null;
  if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup)) {
    const invFilter = {
      bloodGroup,
      unitsAvailable: { $gte: Math.max(1, Number(minUnits) || 1) }
    };
    if (component && BLOOD_COMPONENTS.includes(component)) {
      invFilter.component = component;
    }
    const invDocs = await BloodInventory.find(invFilter).select('bloodBank');
    matchingBankIds = [...new Set(invDocs.map((i) => i.bloodBank.toString()))];
    filter._id = { $in: matchingBankIds };
  }

  const total = await BloodBank.countDocuments(filter);
  const banks = await BloodBank.find(filter)
    .sort({ lastInventoryUpdatedAt: -1, createdAt: -1 })
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .lean();

  const bankIds = banks.map((b) => b._id);
  const inventories = await BloodInventory.find({ bloodBank: { $in: bankIds } }).lean();
  const invByBank = inventories.reduce((acc, item) => {
    const k = item.bloodBank.toString();
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});

  res.json({
    bloodBanks: banks.map((b) => ({
      ...b,
      inventory: invByBank[b._id.toString()] || []
    })),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum)
    }
  });
});

export const getNearbyBloodBanks = asyncHandler(async (req, res) => {
  const { lat, lng, radiusKm = 25, bloodGroup: rawBloodGroup, component } = req.query;
  const bloodGroup = typeof rawBloodGroup === 'string' ? rawBloodGroup.replace(/ $/, '+') : rawBloodGroup;
  const coords = parseCoordinates(lat, lng);
  if (!coords) {
    return res.status(400).json({ message: 'Valid lat and lng query parameters are required.' });
  }
  if (bloodGroup && !BLOOD_GROUPS.includes(bloodGroup)) {
    return res.status(400).json({ message: 'Invalid bloodGroup query parameter.' });
  }
  if (component && !BLOOD_COMPONENTS.includes(component)) {
    return res.status(400).json({ message: 'Invalid component query parameter.' });
  }

  const maxRadius = Math.min(150, Math.max(1, Number(radiusKm) || 25));
  const banks = await BloodBank.find({
    verificationStatus: 'approved',
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: coords },
        $maxDistance: maxRadius * 1000
      }
    }
  })
    .limit(40)
    .lean();

  const bankIds = banks.map((b) => b._id);
  const inventories = await BloodInventory.find({ bloodBank: { $in: bankIds } }).lean();

  const results = banks
    .map((bank) => {
      const bankInv = inventories.filter((i) => i.bloodBank.toString() === bank._id.toString());
      if (bloodGroup && BLOOD_GROUPS.includes(bloodGroup)) {
        const hasMatch = bankInv.some(
          (i) =>
            i.bloodGroup === bloodGroup &&
            i.unitsAvailable > 0 &&
            (!component || !BLOOD_COMPONENTS.includes(component) || i.component === component)
        );
        if (!hasMatch) return null;
      }
      return {
        ...bank,
        distanceKm: haversineDistanceKm(coords, bank.location?.coordinates),
        inventory: bankInv
      };
    })
    .filter(Boolean);

  res.json({
    bloodBanks: results,
    searchCenter: { lat: coords[1], lng: coords[0], radiusKm: maxRadius }
  });
});

export const getBloodBankById = asyncHandler(async (req, res) => {
  const bank = await BloodBank.findById(req.params.id).lean();
  if (!bank) {
    return res.status(404).json({ message: 'Blood bank not found.' });
  }

  const isAdmin = req.user?.role === 'admin';
  const isMember =
    req.user &&
    (bank.ownerUser.toString() === req.user._id.toString() ||
      (bank.staffUsers || []).some((s) => s.toString() === req.user._id.toString()));

  if (bank.verificationStatus !== 'approved' && !isAdmin && !isMember) {
    return res.status(403).json({ message: 'This blood bank is pending verification and not publicly listed.' });
  }

  const inventory =
    bank.verificationStatus === 'approved' || isAdmin || isMember
      ? await BloodInventory.find({ bloodBank: bank._id }).sort({ bloodGroup: 1, component: 1 }).lean()
      : [];

  res.json({
    bloodBank: bank,
    inventory
  });
});

export const getMyBloodBankDashboard = asyncHandler(async (req, res) => {
  const bank = await getBankForUser(req.user._id);
  if (!bank) {
    return res.json({ bloodBank: null, inventory: [], documents: [], incomingRequests: [] });
  }

  const [inventory, documents, incomingRequests, staff] = await Promise.all([
    BloodInventory.find({ bloodBank: bank._id }).sort({ bloodGroup: 1, component: 1 }).lean(),
    VerificationDocument.find({ entityType: 'blood_bank', entityId: bank._id }).sort({ createdAt: -1 }).lean(),
    EmergencyRequest.find({
      $or: [
        { 'bloodBankConfirmations.bloodBank': bank._id },
        { city: new RegExp(`^${bank.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), status: { $in: ['Pending', 'Searching', 'Donor Responded', 'Blood Bank Confirmed'] } }
      ]
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    User.find({ _id: { $in: bank.staffUsers || [] } }).select('name email phone role isSuspended createdAt').lean()
  ]);

  res.json({
    bloodBank: bank,
    inventory,
    documents,
    incomingRequests,
    staff
  });
});

export const getInventory = asyncHandler(async (req, res) => {
  const { bloodBankId } = req.query;
  if (bloodBankId) {
    const bank = await BloodBank.findById(bloodBankId);
    if (!bank) return res.status(404).json({ message: 'Blood bank not found.' });
    if (bank.verificationStatus !== 'approved') {
      return res.status(403).json({ message: 'Only verified blood banks publish official inventory.' });
    }
    const inventory = await BloodInventory.find({ bloodBank: bank._id }).sort({ bloodGroup: 1, component: 1 });
    return res.json({
      bloodBankName: bank.name,
      lastInventoryUpdatedAt: bank.lastInventoryUpdatedAt,
      inventory
    });
  }

  if (!req.user || req.user.role !== 'blood_bank') {
    return res.status(400).json({ message: 'bloodBankId query parameter is required.' });
  }

  const bank = await getBankForUser(req.user._id);
  if (!bank) {
    return res.status(404).json({ message: 'Blood bank profile not found.' });
  }

  const inventory = await BloodInventory.find({ bloodBank: bank._id }).sort({ bloodGroup: 1, component: 1 });
  res.json({
    bloodBankName: bank.name,
    verificationStatus: bank.verificationStatus,
    lastInventoryUpdatedAt: bank.lastInventoryUpdatedAt,
    inventory
  });
});

export const updateInventory = asyncHandler(async (req, res) => {
  const bank = await getBankForUser(req.user._id);
  if (!bank) {
    return res.status(404).json({ message: 'No blood bank linked to your account.' });
  }
  if (bank.verificationStatus !== 'approved') {
    return res.status(403).json({
      message: 'Only administrator-verified blood banks can publish or update official blood inventory.'
    });
  }

  const itemSchema = z.object({
    bloodGroup: z.enum(BLOOD_GROUPS),
    component: z.enum(BLOOD_COMPONENTS),
    unitsAvailable: z.number().int().min(0).max(10000),
    unitsReserved: z.number().int().min(0).max(10000).optional()
  });

  const payloadSchema = z.union([
    itemSchema,
    z.object({ items: z.array(itemSchema).min(1).max(40) })
  ]);

  const parsed = payloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid inventory payload' });
  }

  const items = 'items' in parsed.data ? parsed.data.items : [parsed.data];
  const now = new Date();
  const updatedRecords = [];

  for (const item of items) {
    const record = await BloodInventory.findOneAndUpdate(
      {
        bloodBank: bank._id,
        bloodGroup: item.bloodGroup,
        component: item.component
      },
      {
        $set: {
          unitsAvailable: item.unitsAvailable,
          ...(typeof item.unitsReserved === 'number' ? { unitsReserved: item.unitsReserved } : {}),
          lastUpdatedBy: req.user._id,
          lastUpdatedAt: now
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    updatedRecords.push(record);
  }

  bank.lastInventoryUpdatedAt = now;
  await bank.save();

  await recordAuditLog({
    actor: req.user,
    action: 'UPDATE_INVENTORY',
    targetType: 'BloodBank',
    targetId: bank._id,
    details: { updatedCount: updatedRecords.length, items },
    req
  });

  emitToBloodBank(bank._id, 'inventory:updated', {
    bloodBankId: bank._id,
    lastInventoryUpdatedAt: now,
    updatedRecords
  });

  notifyPythonEvent({
    eventType: 'inventory:updated',
    summary: `${bank.name} (${bank.city}) updated ${updatedRecords.length} blood inventory item(s)`,
    bloodGroup: items[0]?.bloodGroup || null,
    city: bank.city,
    data: { bloodBankId: bank._id, updatedCount: updatedRecords.length }
  });

  res.json({
    message: 'Inventory updated successfully.',
    lastInventoryUpdatedAt: now,
    updatedRecords
  });
});

export const addBloodBankStaff = asyncHandler(async (req, res) => {
  const bank = await BloodBank.findOne({ ownerUser: req.user._id });
  if (!bank) {
    return res.status(403).json({ message: 'Only the primary blood bank owner can manage staff accounts.' });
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
    role: 'blood_bank',
    isVerified: true
  });

  bank.staffUsers.push(staffUser._id);
  await bank.save();

  await recordAuditLog({
    actor: req.user,
    action: 'ADD_BLOOD_BANK_STAFF',
    targetType: 'BloodBank',
    targetId: bank._id,
    details: { staffUserId: staffUser._id, staffEmail: staffUser.email },
    req
  });

  res.status(201).json({
    message: 'Authorized blood bank staff account created.',
    staff: staffUser.toSafeJSON()
  });
});

export const submitBloodBankDocument = asyncHandler(async (req, res) => {
  const bank = await getBankForUser(req.user._id);
  if (!bank) {
    return res.status(404).json({ message: 'Blood bank profile not found.' });
  }

  const schema = z.object({
    documentType: z
      .enum(['license_certificate', 'registration_certificate', 'medical_director_id', 'other'])
      .default('license_certificate'),
    documentNumber: z.string().trim().min(3).max(100).optional()
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid document metadata.' });
  }
  if (!req.file && !parsed.data.documentNumber) {
    return res.status(400).json({ message: 'Please provide a verification file or document number.' });
  }

  const documentType = parsed.data.documentType;
  const documentNumber = parsed.data.documentNumber || bank.licenseNumber;
  const fileInfo = await storeVerificationFile(req.file, 'blood_bank');

  const doc = await VerificationDocument.create({
    entityType: 'blood_bank',
    entityModel: 'BloodBank',
    entityId: bank._id,
    submittedBy: req.user._id,
    documentType,
    documentNumber,
    ...fileInfo,
    reviewStatus: 'pending'
  });

  res.status(201).json({
    message: 'Verification document submitted for admin review.',
    document: doc
  });
});
