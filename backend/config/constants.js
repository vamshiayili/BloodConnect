export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_COMPONENTS = [
  'Whole Blood',
  'Packed Red Blood Cells (PRBC)',
  'Fresh Frozen Plasma (FFP)',
  'Platelets (RDP/SDP)',
  'Cryoprecipitate'
];

export const USER_ROLES = ['patient', 'donor', 'blood_bank', 'hospital', 'admin'];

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

export const URGENCY_LEVELS = ['critical', 'high', 'moderate'];

// Standard ABO + Rh compatibility map (recipient -> compatible donor groups for red cells;
// final compatibility MUST always be verified via cross-matching by licensed medical staff)
export const COMPATIBLE_DONOR_GROUPS = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']
};
