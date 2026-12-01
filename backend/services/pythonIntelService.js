import BloodBank from '../models/BloodBank.js';
import BloodInventory from '../models/BloodInventory.js';
import DonorProfile from '../models/DonorProfile.js';
import EmergencyRequest from '../models/EmergencyRequest.js';
import Hospital from '../models/Hospital.js';

function getPythonConfig() {
  const isProdOrServerless =
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  if (process.env.NODE_ENV === 'test' && !process.env.PYTHON_INTEL_URL) {
    return null;
  }
  if (isProdOrServerless && !process.env.PYTHON_INTEL_URL) {
    return null;
  }
  const baseUrl = (process.env.PYTHON_INTEL_URL || 'http://localhost:8000').replace(/\/+$/, '');
  const serviceKey = process.env.INTERNAL_SERVICE_KEY || 'bloodconnect_internal_sync_dev_key';
  return { baseUrl, serviceKey };
}

export async function buildPythonSnapshot() {
  const [bloodBanks, inventories, donorProfiles, requests, hospitalsCount] = await Promise.all([
    BloodBank.find({ verificationStatus: 'approved' })
      .select('name city phone is24Hours operatingHours location lastInventoryUpdatedAt')
      .lean(),
    BloodInventory.find({})
      .select('bloodBank bloodGroup component unitsAvailable unitsReserved lastUpdatedAt')
      .lean(),
    DonorProfile.find({
      isAvailable: true,
      willingnessAcknowledged: true,
      'privacySettings.consentToLocationSearch': true
    })
      .populate({ path: 'user', select: 'name isSuspended' })
      .select('bloodGroup isAvailable city addressArea location serviceRadiusKm totalDonationsLogged privacySettings')
      .lean(),
    EmergencyRequest.find({})
      .select('bloodGroup component unitsRequired urgency city status createdAt')
      .sort({ createdAt: -1 })
      .limit(300)
      .lean(),
    Hospital.countDocuments({ verificationStatus: 'approved' })
  ]);

  const donors = donorProfiles
    .filter((d) => d.user && !d.user.isSuspended)
    .map((d) => ({
      _id: d._id,
      displayName: d.user?.name ? `${d.user.name.split(' ')[0]} (Voluntary Donor)` : 'Voluntary Donor',
      bloodGroup: d.bloodGroup,
      isAvailable: d.isAvailable,
      city: d.city,
      addressArea: d.addressArea,
      location: d.location,
      serviceRadiusKm: d.serviceRadiusKm,
      totalDonationsLogged: d.totalDonationsLogged || 0,
      privacySettings: d.privacySettings
    }));

  return {
    bloodBanks,
    inventories,
    donors,
    requests,
    hospitalsCount
  };
}

export async function syncSnapshotToPython() {
  const cfg = getPythonConfig();
  if (!cfg) return false;

  try {
    const snapshot = await buildPythonSnapshot();
    const res = await fetch(`${cfg.baseUrl}/internal/sync-snapshot`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Key': cfg.serviceKey
      },
      body: JSON.stringify(snapshot),
      signal: AbortSignal.timeout(3000)
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function notifyPythonEvent({
  eventType,
  summary = '',
  bloodGroup = null,
  city = null,
  urgency = null,
  data = {},
  includeSnapshot = true
}) {
  const cfg = getPythonConfig();
  if (!cfg) return;

  // Fire-and-forget so primary API responses never block on analytics service
  (async () => {
    try {
      const snapshot = includeSnapshot ? await buildPythonSnapshot() : null;
      await fetch(`${cfg.baseUrl}/internal/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Key': cfg.serviceKey
        },
        body: JSON.stringify({
          eventType,
          summary,
          bloodGroup,
          city,
          urgency,
          data,
          snapshot
        }),
        signal: AbortSignal.timeout(3000)
      });
    } catch {
      // Silently ignore if Python intelligence service is temporarily offline
    }
  })();
}
