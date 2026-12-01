import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import DonorProfile from '../models/DonorProfile.js';
import BloodBank from '../models/BloodBank.js';
import Hospital from '../models/Hospital.js';
import BloodInventory from '../models/BloodInventory.js';
import EmergencyRequest from '../models/EmergencyRequest.js';
import VerificationDocument from '../models/VerificationDocument.js';

/**
 * Seeds clearly labelled SAMPLE demonstration records for local MVP testing.
 * Never runs in production. Credentials come from environment variables or dev-only placeholders.
 */
export async function seedDatabaseIfEmpty() {
  if (process.env.NODE_ENV === 'production') {
    console.warn('[Seed] Refusing to seed sample data in production.');
    return;
  }

  const existingUsers = await User.countDocuments({});
  if (existingUsers > 0) {
    return;
  }

  const devPassword = process.env.SEED_DEMO_PASSWORD || 'BloodConnect#Demo1';

  const admin = await User.create({
    name: 'Platform Administrator (Sample)',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@bloodconnect.local',
    phone: '+919000000001',
    password: process.env.SEED_ADMIN_PASSWORD || devPassword,
    role: 'admin',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  const patientUser = await User.create({
    name: 'Ramesh Kumar (Sample Patient Family)',
    email: 'patient.sample@bloodconnect.local',
    phone: '+919000000002',
    password: devPassword,
    role: 'patient',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  const donor1User = await User.create({
    name: 'Ananya Reddy (Sample Donor)',
    email: 'donor1.sample@bloodconnect.local',
    phone: '+919000000003',
    password: devPassword,
    role: 'donor',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  const donor2User = await User.create({
    name: 'Karthik Sharma (Sample Donor)',
    email: 'donor2.sample@bloodconnect.local',
    phone: '+919000000004',
    password: devPassword,
    role: 'donor',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  const bankOwner1 = await User.create({
    name: 'Dr. Kavitha Rao (Sample Blood Bank Director)',
    email: 'bank1.sample@bloodconnect.local',
    phone: '+919000000005',
    password: devPassword,
    role: 'blood_bank',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  const bankOwner2 = await User.create({
    name: 'Dr. Suresh Varma (Sample Blood Bank Director)',
    email: 'bank2.sample@bloodconnect.local',
    phone: '+919000000006',
    password: devPassword,
    role: 'blood_bank',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  const hospitalOwner = await User.create({
    name: 'Dr. Meena Devi (Sample Hospital Coordinator)',
    email: 'hospital.sample@bloodconnect.local',
    phone: '+919000000007',
    password: devPassword,
    role: 'hospital',
    isVerified: true,
    emailVerified: true,
    phoneVerified: true
  });

  await DonorProfile.create([
    {
      user: donor1User._id,
      bloodGroup: 'O+',
      isAvailable: true,
      willingnessAcknowledged: true,
      city: 'Hyderabad',
      state: 'Telangana',
      addressArea: 'Banjara Hills Zone (Approx)',
      location: { type: 'Point', coordinates: [78.4482, 17.4156] },
      serviceRadiusKm: 25,
      privacySettings: {
        consentToLocationSearch: true,
        showApproximateLocation: true,
        sharePhoneOnMatch: false
      },
      totalDonationsLogged: 3
    },
    {
      user: donor2User._id,
      bloodGroup: 'A+',
      isAvailable: true,
      willingnessAcknowledged: true,
      city: 'Hyderabad',
      state: 'Telangana',
      addressArea: 'Madhapur Zone (Approx)',
      location: { type: 'Point', coordinates: [78.3915, 17.4486] },
      serviceRadiusKm: 20,
      privacySettings: {
        consentToLocationSearch: true,
        showApproximateLocation: true,
        sharePhoneOnMatch: true
      },
      totalDonationsLogged: 2
    }
  ]);

  const bank1 = await BloodBank.create({
    ownerUser: bankOwner1._id,
    name: 'Deccan Regional Blood Center (Sample)',
    licenseNumber: 'SAMPLE-BB-TS-1001',
    email: 'bank1.sample@bloodconnect.local',
    phone: '040-23001001',
    address: 'Road No. 12, Banjara Hills',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500034',
    location: { type: 'Point', coordinates: [78.4426, 17.4126] },
    verificationStatus: 'approved',
    verifiedBy: admin._id,
    verifiedAt: new Date(),
    operatingHours: '24x7 Emergency Service',
    is24Hours: true,
    lastInventoryUpdatedAt: new Date()
  });

  const bank2 = await BloodBank.create({
    ownerUser: bankOwner2._id,
    name: 'Secunderabad Lifeline Blood Bank (Sample)',
    licenseNumber: 'SAMPLE-BB-TS-1002',
    email: 'bank2.sample@bloodconnect.local',
    phone: '040-27002002',
    address: 'SD Road, Secunderabad',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500003',
    location: { type: 'Point', coordinates: [78.4983, 17.4399] },
    verificationStatus: 'approved',
    verifiedBy: admin._id,
    verifiedAt: new Date(),
    operatingHours: '24x7 Emergency Service',
    is24Hours: true,
    lastInventoryUpdatedAt: new Date()
  });

  await VerificationDocument.create([
    {
      entityType: 'blood_bank',
      entityModel: 'BloodBank',
      entityId: bank1._id,
      submittedBy: bankOwner1._id,
      documentType: 'license_certificate',
      documentNumber: 'SAMPLE-BB-TS-1001',
      storageMode: 'reference_only',
      reviewStatus: 'approved',
      reviewedBy: admin._id,
      reviewedAt: new Date()
    },
    {
      entityType: 'blood_bank',
      entityModel: 'BloodBank',
      entityId: bank2._id,
      submittedBy: bankOwner2._id,
      documentType: 'license_certificate',
      documentNumber: 'SAMPLE-BB-TS-1002',
      storageMode: 'reference_only',
      reviewStatus: 'approved',
      reviewedBy: admin._id,
      reviewedAt: new Date()
    }
  ]);

  await BloodInventory.create([
    {
      bloodBank: bank1._id,
      bloodGroup: 'O+',
      component: 'Packed Red Blood Cells (PRBC)',
      unitsAvailable: 14,
      lastUpdatedBy: bankOwner1._id
    },
    {
      bloodBank: bank1._id,
      bloodGroup: 'A+',
      component: 'Whole Blood',
      unitsAvailable: 8,
      lastUpdatedBy: bankOwner1._id
    },
    {
      bloodBank: bank1._id,
      bloodGroup: 'O-',
      component: 'Packed Red Blood Cells (PRBC)',
      unitsAvailable: 3,
      lastUpdatedBy: bankOwner1._id
    },
    {
      bloodBank: bank2._id,
      bloodGroup: 'B+',
      component: 'Platelets (RDP/SDP)',
      unitsAvailable: 6,
      lastUpdatedBy: bankOwner2._id
    },
    {
      bloodBank: bank2._id,
      bloodGroup: 'AB+',
      component: 'Fresh Frozen Plasma (FFP)',
      unitsAvailable: 10,
      lastUpdatedBy: bankOwner2._id
    }
  ]);

  const hospital = await Hospital.create({
    ownerUser: hospitalOwner._id,
    name: 'Apollo Sample Trauma Care Hospital',
    registrationNumber: 'SAMPLE-HOSP-TS-2001',
    email: 'hospital.sample@bloodconnect.local',
    phone: '040-23555000',
    emergencyDepartmentPhone: '040-23555999',
    address: 'Jubilee Hills Checkpost',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500033',
    location: { type: 'Point', coordinates: [78.4138, 17.4193] },
    verificationStatus: 'approved',
    verifiedBy: admin._id,
    verifiedAt: new Date()
  });

  await EmergencyRequest.create({
    requester: patientUser._id,
    requesterRole: 'patient',
    bloodGroup: 'O+',
    component: 'Packed Red Blood Cells (PRBC)',
    unitsRequired: 2,
    urgency: 'high',
    hospitalName: hospital.name,
    hospitalAddress: hospital.address,
    city: 'Hyderabad',
    location: { type: 'Point', coordinates: [78.4138, 17.4193] },
    contactPhone: patientUser.phone,
    notes: 'Sample emergency request for demonstration only.',
    status: 'Searching',
    statusHistory: [
      {
        status: 'Pending',
        changedBy: patientUser._id,
        changedByRole: 'patient',
        note: 'Sample emergency blood request created.'
      },
      {
        status: 'Searching',
        changedBy: patientUser._id,
        changedByRole: 'system',
        note: 'Alerted nearby sample verified blood banks and voluntary donors.'
      }
    ],
    bloodBankConfirmations: [
      { bloodBank: bank1._id, status: 'pending' },
      { bloodBank: bank2._id, status: 'pending' }
    ]
  });

  console.log('[Seed] Sample demonstration dataset inserted.');
}

// Allow running directly via `node utils/seed.js`
if (process.argv[1]?.endsWith('seed.js')) {
  connectDB()
    .then(() => seedDatabaseIfEmpty())
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Error:', err);
      process.exit(1);
    });
}
