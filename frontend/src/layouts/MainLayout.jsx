import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { BellRing, ShieldAlert, X } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';

export default function MainLayout() {
  const { latestToast, clearToast } = useSocket();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <div className="bg-crimson-50 border-b border-crimson-100 py-2 px-4 text-center text-xs text-crimson-900">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <ShieldAlert className="w-3.5 h-3.5 text-crimson-600 shrink-0" />
          {t('safetyNotice')}
        </span>
      </div>

      {latestToast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-white border-l-4 border-crimson-600 rounded-xl shadow-xl p-4 flex items-start gap-3">
          <BellRing className="w-5 h-5 text-crimson-600 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <p className="font-bold text-slate-900">{latestToast.title}</p>
            <p className="text-slate-600 text-xs mt-1">{latestToast.message}</p>
            {latestToast.relatedRequest && (
              <Link
                to={`/requests/${latestToast.relatedRequest}`}
                onClick={clearToast}
                className="inline-block mt-2 text-xs font-semibold text-crimson-600 hover:underline"
              >
                View Request &rarr;
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={clearToast}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
