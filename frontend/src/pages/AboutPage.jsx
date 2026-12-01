import React from 'react';
import { ShieldCheck, HeartHandshake, Building2, Lock } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-crimson-600">About BloodConnect</span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
          Connecting Emergencies to Verified Care, Responsibly.
        </h1>
        <p className="text-slate-600 leading-relaxed">
          BloodConnect is a non-commercial emergency coordination platform built to cut down frantic phone calls and unverified social media forwards when patients urgently need blood.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {[
          {
            icon: Building2,
            title: 'Licensed Blood Banks First',
            text: 'Only administrator-verified blood banks can publish official component inventory and confirm availability.'
          },
          {
            icon: HeartHandshake,
            title: 'Voluntary, Ethical Donation',
            text: 'We strictly prohibit paid blood solicitation. Donors express voluntary willingness and undergo mandatory screening at licensed centers.'
          },
          {
            icon: ShieldCheck,
            title: 'No Unverified Medical Claims',
            text: 'Donor acceptance never implies medical eligibility or compatibility. Cross-matching and transfusion remain exclusively under qualified medical staff.'
          },
          {
            icon: Lock,
            title: 'Donor Privacy by Design',
            text: 'Exact home addresses are never stored or published. Donors control location-search consent and whether phone numbers are shared on match.'
          }
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <Icon className="w-6 h-6 text-crimson-600" />
              <h2 className="text-lg font-bold text-slate-900">{card.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{card.text}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
