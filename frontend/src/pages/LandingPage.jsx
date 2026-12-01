import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  HeartHandshake,
  Building2,
  Clock,
  ShieldCheck,
  MapPin,
  Search,
  Activity,
  Droplets,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { BLOOD_GROUPS } from '../services/constants';

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Srinivas R. (Sample Patient Relative)',
    city: 'Hyderabad',
    quote:
      'Instead of calling dozens of numbers blindly at midnight, we checked verified blood bank availability in minutes and coordinated directly with licensed staff.'
  },
  {
    name: 'Dr. Lakshmi N. (Sample Blood Bank Officer)',
    city: 'Vijayawada',
    quote:
      'Updating our component stock with timestamps helps families and hospitals avoid wasted trips during critical emergencies.'
  },
  {
    name: 'Praveen K. (Sample Voluntary Donor)',
    city: 'Visakhapatnam',
    quote:
      'I keep my location approximate and toggle availability only when I am rested and ready to visit a licensed blood bank for screening.'
  }
];

export default function LandingPage() {
  const { t } = useLanguage();
  const [stats, setStats] = useState(null);
  const [featuredBanks, setFeaturedBanks] = useState([]);
  const [quickGroup, setQuickGroup] = useState('O+');

  useEffect(() => {
    api
      .get('/admin/public-stats')
      .then((res) => setStats(res.data))
      .catch(() => setStats(null));

    api
      .get('/blood-banks?limit=3')
      .then((res) => setFeaturedBanks(res.data.bloodBanks || []))
      .catch(() => setFeaturedBanks([]));
  }, []);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-crimson-700 via-crimson-600 to-rose-700 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold tracking-wide uppercase">
              <Activity className="w-3.5 h-3.5" />
              Verified Emergency Blood Coordination
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              {t('heroHeadline')}
            </h1>
            <p className="text-base sm:text-lg text-crimson-50 max-w-2xl leading-relaxed">
              {t('heroSub')}
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                to="/create-request"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white text-crimson-700 font-bold shadow-lg hover:bg-crimson-50 transition"
              >
                {t('ctaRequestBlood')}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register?role=donor"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-crimson-800/80 border border-white/30 text-white font-bold hover:bg-crimson-900 transition"
              >
                <HeartHandshake className="w-4 h-4" />
                {t('ctaBecomeDonor')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white text-slate-900 rounded-2xl p-6 shadow-2xl border border-crimson-100 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Search className="w-5 h-5 text-crimson-600" />
              Quick Blood Bank & Donor Lookup
            </h2>
            <p className="text-xs text-slate-500">
              Select a blood group to view verified licensed blood banks or consenting voluntary donors nearby.
            </p>
            <div className="grid grid-cols-4 gap-2">
              {BLOOD_GROUPS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setQuickGroup(bg)}
                  className={`py-2.5 rounded-lg text-sm font-bold border transition ${
                    quickGroup === bg
                      ? 'bg-crimson-600 text-white border-crimson-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-crimson-300'
                  }`}
                >
                  {bg}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Link
                to={`/find-blood-banks?bloodGroup=${encodeURIComponent(quickGroup)}`}
                className="py-2.5 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold text-center hover:bg-slate-800 transition"
              >
                Search Blood Banks ({quickGroup})
              </Link>
              <Link
                to={`/find-donors?bloodGroup=${encodeURIComponent(quickGroup)}`}
                className="py-2.5 px-4 rounded-xl bg-crimson-50 text-crimson-700 border border-crimson-200 text-sm font-semibold text-center hover:bg-crimson-100 transition"
              >
                Search Donors ({quickGroup})
              </Link>
            </div>
            <Link
              to="/live-intel"
              className="block w-full py-2 px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center hover:bg-emerald-100 transition"
            >
              Open Live Python Shortage &amp; Smart Match Monitor &rarr;
            </Link>
          </div>
        </div>
      </section>

      {/* Live Verified Platform Statistics */}
      <section className="bg-white border-b border-slate-200 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Verified Platform Metrics (Live Database Count)
            </h2>
            <span className="text-xs text-slate-400">
              Counts reflect live verified records in the database only
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Verified Blood Banks</p>
              <p className="text-3xl font-extrabold text-slate-900 mt-1">
                {stats ? stats.verifiedBloodBanks : '—'}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Registered Voluntary Donors</p>
              <p className="text-3xl font-extrabold text-crimson-600 mt-1">
                {stats ? stats.registeredDonors : '—'}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Verified Hospitals</p>
              <p className="text-3xl font-extrabold text-slate-900 mt-1">
                {stats ? stats.verifiedHospitals : '—'}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-medium text-slate-500">Completed Emergency Requests</p>
              <p className="text-3xl font-extrabold text-emerald-700 mt-1">
                {stats ? stats.completedRequests : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Find Blood Banks Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Verified Licensed Blood Banks
            </h2>
            <p className="text-slate-600 text-sm mt-1">
              Only administrator-verified blood banks publish official stock and update timestamps.
            </p>
          </div>
          <Link
            to="/find-blood-banks"
            className="text-sm font-semibold text-crimson-600 hover:text-crimson-700 inline-flex items-center gap-1"
          >
            Explore All Blood Banks <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featuredBanks.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-500">
            No verified blood banks published yet. Administrators can review pending blood bank registrations from the Admin Dashboard.
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-6">
            {featuredBanks.map((bank) => (
              <div
                key={bank._id}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                    </span>
                    <span className="text-xs text-slate-500">{bank.operatingHours}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-slate-900">{bank.name}</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-crimson-600" />
                    {bank.address}, {bank.city}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {(bank.inventory || [])
                      .filter((i) => i.unitsAvailable > 0)
                      .slice(0, 5)
                      .map((item) => (
                        <span
                          key={`${item.bloodGroup}-${item.component}`}
                          className="px-2 py-1 rounded-md bg-crimson-50 text-crimson-800 text-xs font-semibold"
                        >
                          {item.bloodGroup}: {item.unitsAvailable}u
                        </span>
                      ))}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Updated:{' '}
                    {bank.lastInventoryUpdatedAt
                      ? new Date(bank.lastInventoryUpdatedAt).toLocaleString()
                      : 'Pending'}
                  </span>
                  <Link
                    to={`/find-blood-banks?city=${encodeURIComponent(bank.city)}`}
                    className="font-semibold text-crimson-600 hover:underline"
                  >
                    Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="bg-slate-100 py-16 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">How BloodConnect Works</h2>
            <p className="text-slate-600 text-sm mt-2">
              A structured medical-safety workflow that coordinates patients, voluntary donors, and licensed blood banks.
            </p>
          </div>
          <div className="grid md:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                icon: Clock,
                title: 'Submit Request',
                desc: 'Patient families or authorized hospital staff submit blood group, component, units, and hospital location.'
              },
              {
                step: '02',
                icon: Building2,
                title: 'Alert Verified Banks',
                desc: 'Nearby licensed blood banks receive instant stock confirmation requests via Socket.IO and notifications.'
              },
              {
                step: '03',
                icon: HeartHandshake,
                title: 'Notify Willing Donors',
                desc: 'Opted-in voluntary donors nearby receive alerts while their exact addresses and phone numbers stay protected.'
              },
              {
                step: '04',
                icon: ShieldCheck,
                title: 'Licensed Screening',
                desc: 'Blood banks confirm stock or screen donors medically before compatibility cross-matching and transfusion.'
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div className="p-2.5 rounded-xl bg-crimson-50 text-crimson-600">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-2xl font-black text-slate-200">{item.step}</span>
                  </div>
                  <h3 className="font-bold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Blood Donation Awareness */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 shadow-sm grid md:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-crimson-600">
              <Droplets className="w-4 h-4" /> Voluntary Donation Awareness
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Why Voluntary, Non-Commercial Donation Matters
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              WHO and national transfusion guidelines emphasize that blood from regular, voluntary, non-remunerated donors is the safest foundation for emergency healthcare. One unit of Whole Blood can be separated into PRBC, Platelets, and Plasma to help multiple patients.
            </p>
            <ul className="space-y-2 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Eligibility is always assessed by qualified medical staff before collection.
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Zero buying or selling of blood is strictly enforced across the platform.
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Pause or resume donor availability anytime from your dashboard.
              </li>
            </ul>
          </div>
          <div className="bg-crimson-50 rounded-2xl p-6 border border-crimson-100 space-y-4">
            <h3 className="font-bold text-crimson-900">Components Supported</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { name: 'Whole Blood', use: 'Acute trauma & severe hemorrhage' },
                { name: 'Packed Red Cells (PRBC)', use: 'Anemia, surgery & ICU care' },
                { name: 'Fresh Frozen Plasma', use: 'Clotting factor deficiencies' },
                { name: 'Platelets (RDP/SDP)', use: 'Dengue, oncology & thrombocytopenia' }
              ].map((comp) => (
                <div key={comp.name} className="bg-white p-3.5 rounded-xl border border-crimson-100">
                  <p className="font-bold text-slate-900">{comp.name}</p>
                  <p className="text-slate-600 mt-1">{comp.use}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Clearly Labelled Sample Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <h2 className="text-2xl font-extrabold text-slate-900">Community Voices</h2>
          <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
            Sample Illustrative Testimonials (Demonstration Content)
          </span>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {SAMPLE_TESTIMONIALS.map((item) => (
            <div key={item.name} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <p className="text-sm text-slate-700 italic leading-relaxed">"{item.quote}"</p>
              <div className="mt-4 pt-3 border-t border-slate-100">
                <p className="text-sm font-bold text-slate-900">{item.name}</p>
                <p className="text-xs text-slate-500">{item.city}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
