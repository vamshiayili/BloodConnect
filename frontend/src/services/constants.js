export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_COMPONENTS = [
  'Whole Blood',
  'Packed Red Blood Cells (PRBC)',
  'Fresh Frozen Plasma (FFP)',
  'Platelets (RDP/SDP)',
  'Cryoprecipitate'
];

export const URGENCY_LEVELS = [
  { value: 'critical', label: 'Critical (Immediate)' },
  { value: 'high', label: 'High (Within Hours)' },
  { value: 'moderate', label: 'Moderate (Planned / 24h)' }
];

export const REQUEST_STATUSES = [
  'Pending',
  'Searching',
  'Donor Responded',
  'Blood Bank Confirmed',
  'Arranged',
  'Completed',
  'Cancelled',
  'Expired'
];

export const ROLE_DASHBOARD_PATHS = {
  patient: '/dashboard/patient',
  donor: '/dashboard/donor',
  blood_bank: '/dashboard/blood-bank',
  hospital: '/dashboard/hospital',
  admin: '/dashboard/admin'
};

export const STATUS_COLORS = {
  Pending: 'bg-amber-100 text-amber-800 border-amber-200',
  Searching: 'bg-blue-100 text-blue-800 border-blue-200',
  'Donor Responded': 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'Blood Bank Confirmed': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Arranged: 'bg-teal-100 text-teal-800 border-teal-200',
  Completed: 'bg-green-100 text-green-900 border-green-300',
  Cancelled: 'bg-slate-200 text-slate-700 border-slate-300',
  Expired: 'bg-rose-100 text-rose-800 border-rose-200'
};
