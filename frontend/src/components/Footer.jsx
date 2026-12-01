import React from 'react';
import { Link } from 'react-router-dom';
import { Droplets, ShieldCheck, PhoneCall } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2 text-white font-bold text-lg">
              <Droplets className="w-5 h-5 text-crimson-500" />
              <span>BloodConnect</span>
            </div>
            <p className="text-sm text-slate-400 max-w-md">{t('tagline')}</p>
            <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-slate-300 flex gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('safetyNotice')}</span>
            </div>
          </div>

          <div>
            <h4 className="text-white font-semibold text-sm mb-3">Platform</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/find-blood-banks" className="hover:text-white">Find Blood Banks</Link></li>
              <li><Link to="/find-donors" className="hover:text-white">Find Voluntary Donors</Link></li>
              <li><Link to="/create-request" className="hover:text-white">Emergency Blood Request</Link></li>
              <li><Link to="/how-it-works" className="hover:text-white">How It Works</Link></li>
              <li><Link to="/about" className="hover:text-white">About BloodConnect</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-semibold text-sm mb-3">Trust & Legal</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/privacy-policy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-white">Terms & Conditions</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact & Safety Reports</Link></li>
              <li className="pt-2 flex items-center gap-2 text-xs text-slate-400">
                <PhoneCall className="w-3.5 h-3.5 text-crimson-400" />
                <span>24x7 Support: support@bloodconnect.example</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row justify-between items-center text-xs text-slate-500 gap-2">
          <p>&copy; {new Date().getFullYear()} BloodConnect. Non-commercial Voluntary Coordination Platform.</p>
          <p>Medical procedures & cross-matching remain solely under licensed blood banks.</p>
        </div>
      </div>
    </footer>
  );
}
