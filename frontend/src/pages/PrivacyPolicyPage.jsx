import React from 'react';

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <h1 className="text-3xl font-extrabold text-slate-900">Privacy Policy</h1>
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 space-y-4 text-sm text-slate-700 leading-relaxed">
        <p>
          <strong>1. Donor Location & Contact Protection:</strong> BloodConnect never collects or exposes exact residential street addresses for voluntary donors. Donor coordinates are rounded to approximate zone precision (~1 km) during search, and donors appear in location searches only with explicit consent.
        </p>
        <p>
          <strong>2. Phone Privacy:</strong> Donor phone numbers are hidden on search pages and revealed during an emergency response only if the donor explicitly enables phone sharing on match.
        </p>
        <p>
          <strong>3. Minimal Patient Data:</strong> Emergency requests store only the blood group, component, unit count, hospital location, and coordination phone number. Sensitive clinical histories or government IDs are not stored.
        </p>
        <p>
          <strong>4. Institutional Document Security:</strong> Blood bank and hospital verification documents are accessible solely to the submitting institution and authorized platform administrators.
        </p>
      </div>
    </div>
  );
}
