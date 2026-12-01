import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Droplets, Menu, X, User, LogOut, LayoutDashboard, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';
import { ROLE_DASHBOARD_PATHS } from '../services/constants';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { language, changeLanguage, t } = useLanguage();
  const { unreadCount } = useSocket();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardPath = user ? ROLE_DASHBOARD_PATHS[user.role] || '/profile' : '/login';

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-crimson-600 font-semibold' : 'text-slate-600 hover:text-crimson-600'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-crimson-600 text-white flex items-center justify-center shadow-sm group-hover:bg-crimson-700 transition">
              <Droplets className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                Blood<span className="text-crimson-600">Connect</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-slate-500">
                {t('tagline')}
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Main navigation">
            <NavLink to="/" className={navLinkClass}>
              {t('navHome')}
            </NavLink>
            <NavLink to="/find-blood-banks" className={navLinkClass}>
              {t('navFindBanks')}
            </NavLink>
            <NavLink to="/find-donors" className={navLinkClass}>
              {t('navFindDonors')}
            </NavLink>
            <NavLink to="/live-intel" className={navLinkClass}>
              {t('navLiveIntel')}
            </NavLink>
            <NavLink to="/how-it-works" className={navLinkClass}>
              {t('navHowItWorks')}
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              {t('navAbout')}
            </NavLink>
            <NavLink to="/contact" className={navLinkClass}>
              {t('navContact')}
            </NavLink>
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            <button
              type="button"
              onClick={() => changeLanguage(language === 'en' ? 'te' : 'en')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              aria-label="Toggle language between English and Telugu"
            >
              <Globe className="w-3.5 h-3.5 text-crimson-600" />
              {language === 'en' ? 'తెలుగు' : 'English'}
            </button>

            {isAuthenticated ? (
              <>
                <Link
                  to="/notifications"
                  className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 bg-crimson-600 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
                <Link
                  to={dashboardPath}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-crimson-50 text-crimson-700 text-sm font-semibold hover:bg-crimson-100"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  {t('navDashboard')}
                </Link>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <User className="w-4 h-4" />
                  {user.name.split(' ')[0]}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50"
                  aria-label={t('navLogout')}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {t('navLogin')}
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-crimson-600 text-white hover:bg-crimson-700 shadow-sm"
                >
                  {t('navRegister')}
                </Link>
              </>
            )}
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => changeLanguage(language === 'en' ? 'te' : 'en')}
              className="px-2 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-700"
            >
              {language === 'en' ? 'తె' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navHome')}
          </Link>
          <Link to="/find-blood-banks" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navFindBanks')}
          </Link>
          <Link to="/find-donors" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navFindDonors')}
          </Link>
          <Link to="/live-intel" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navLiveIntel')}
          </Link>
          <Link to="/how-it-works" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navHowItWorks')}
          </Link>
          <Link to="/about" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navAbout')}
          </Link>
          <Link to="/contact" onClick={() => setMobileOpen(false)} className="block py-2 text-sm font-medium text-slate-700">
            {t('navContact')}
          </Link>
          <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
            {isAuthenticated ? (
              <>
                <Link to={dashboardPath} onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg bg-crimson-600 text-white text-sm font-semibold text-center">
                  {t('navDashboard')}
                </Link>
                <Link to="/notifications" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg border border-slate-200 text-sm font-medium text-center">
                  {t('navNotifications')} ({unreadCount})
                </Link>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg border border-slate-200 text-sm font-medium text-center">
                  {t('navProfile')}
                </Link>
                <button type="button" onClick={handleLogout} className="py-2 px-3 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium">
                  {t('navLogout')}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg border border-slate-300 text-sm font-semibold text-center">
                  {t('navLogin')}
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg bg-crimson-600 text-white text-sm font-semibold text-center">
                  {t('navRegister')}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
