import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

const STEPS = [
  {
    title: '1. Create an Emergency Blood Request',
    detail:
      'Patients, families, or authorized hospital staff submit blood group, component (Whole Blood, PRBC, FFP, Platelets, Cryoprecipitate), units needed, urgency, and hospital location.'
  },
  {
    title: '2. Automated Geospatial & Blood Group Matching',
    detail:
      'BloodConnect queries nearby administrator-verified blood banks and consenting, available voluntary donors within their chosen service radius.'
  },
  {
    title: '3. Real-Time Alerts via Socket.IO & Notifications',
    detail:
      'Blood banks receive stock confirmation prompts, while matching voluntary donors receive an emergency alert with hospital details.'
  },
  {
    title: '4. Independent Confirmation & Medical Screening',
    detail:
      'Verified blood banks confirm actual stock availability. Willing donors report to the licensed blood bank where qualified staff evaluate medical eligibility and perform cross-matching.'
  },
  {
    title: '5. Live Request Tracking Through Completion',
    detail:
      'Track every status transition (Pending -> Searching -> Donor Responded -> Blood Bank Confirmed -> Arranged -> Completed) in real time.'
  }
];

export default function HowItWorksPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-crimson-600">Workflow</span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-1">How BloodConnect Works</h1>
        <p className="text-slate-600 mt-2">
          Built around clinical responsibility, transparency, and rapid emergency coordination.
        </p>
      </div>

      <div className="space-y-4">
        {STEPS.map((s) => (
          <div key={s.title} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex gap-4">
            <CheckCircle2 className="w-6 h-6 text-crimson-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">{s.title}</h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{s.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 pt-4">
        <Link
          to="/create-request"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-crimson-600 text-white font-semibold hover:bg-crimson-700"
        >
          Submit Emergency Request <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          to="/find-blood-banks"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 bg-white text-slate-800 font-semibold hover:bg-slate-50"
        >
          Find Verified Blood Banks
        </Link>
      </div>
    </div>
  );
}
