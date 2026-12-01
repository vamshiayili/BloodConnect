import React from 'react';

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <h1 className="text-3xl font-extrabold text-slate-900">Terms and Conditions</h1>
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 space-y-4 text-sm text-slate-700 leading-relaxed">
        <p>
          <strong>1. Non-Commercial Policy:</strong> BloodConnect strictly prohibits buying, selling, or soliciting monetary compensation for human blood or blood components. Accounts violating this policy are permanently suspended.
        </p>
        <p>
          <strong>2. Medical Responsibility:</strong> BloodConnect is an emergency coordination tool, not a healthcare provider. Blood collection, screening, compatibility testing (cross-matching), storage, and transfusion must be performed exclusively by licensed blood banks and qualified medical personnel.
        </p>
        <p>
          <strong>3. Voluntary Donor Eligibility:</strong> Marking donor availability or accepting a request indicates willingness only. BloodConnect never declares a donor medically eligible.
        </p>
        <p>
          <strong>4. Official Blood Bank Verification:</strong> Only administrator-verified blood banks may publish official stock counts or confirm unit availability.
        </p>
      </div>
    </div>
  );
}
