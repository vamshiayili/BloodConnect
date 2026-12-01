import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus, ShieldCheck, AlertCircle, CheckCircle2, Mail, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { BLOOD_GROUPS, ROLE_DASHBOARD_PATHS } from '../services/constants';

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') || 'patient';
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: ['patient', 'donor', 'blood_bank', 'hospital'].includes(initialRole) ? initialRole : 'patient',
    bloodGroup: 'O+',
    city: 'Hyderabad',
    state: 'Telangana',
    addressArea: '',
    consentToLocationSearch: true
  });

  const [emailOtp, setEmailOtp] = useState({
    code: '',
    sent: false,
    verified: false,
    token: '',
    cooldown: 0,
    sending: false,
    verifying: false,
    message: '',
    error: ''
  });

  const [phoneOtp, setPhoneOtp] = useState({
    code: '',
    sent: false,
    verified: false,
    token: '',
    cooldown: 0,
    sending: false,
    verifying: false,
    message: '',
    error: ''
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (emailOtp.cooldown <= 0 && phoneOtp.cooldown <= 0) return;
    const timer = setInterval(() => {
      setEmailOtp((prev) =>
        prev.cooldown > 0 ? { ...prev, cooldown: prev.cooldown - 1 } : prev
      );
      setPhoneOtp((prev) =>
        prev.cooldown > 0 ? { ...prev, cooldown: prev.cooldown - 1 } : prev
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [emailOtp.cooldown, phoneOtp.cooldown]);

  const handleSendOtp = async (channel) => {
    const target = channel === 'email' ? form.email.trim() : form.phone.trim();
    const setState = channel === 'email' ? setEmailOtp : setPhoneOtp;

    if (!target) {
      setState((prev) => ({
        ...prev,
        error:
          channel === 'email'
            ? 'Enter your email address first.'
            : 'Enter your mobile number first.',
        message: ''
      }));
      return;
    }

    setState((prev) => ({ ...prev, sending: true, error: '', message: '' }));
    try {
      const { data } = await api.post('/auth/otp/send', { channel, target });
      setState((prev) => ({
        ...prev,
        sent: true,
        verified: false,
        token: '',
        code: '',
        cooldown: data.cooldownSeconds || 60,
        sending: false,
        message: data.message || 'Verification OTP sent. It expires in 5 minutes.',
        error: ''
      }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        sending: false,
        cooldown: err.response?.data?.retryAfterSeconds || prev.cooldown,
        error: err.response?.data?.message || 'Failed to send verification OTP.',
        message: ''
      }));
    }
  };

  const handleVerifyOtp = async (channel) => {
    const target = channel === 'email' ? form.email.trim() : form.phone.trim();
    const current = channel === 'email' ? emailOtp : phoneOtp;
    const setState = channel === 'email' ? setEmailOtp : setPhoneOtp;

    if (!current.code.trim()) {
      setState((prev) => ({
        ...prev,
        error: 'Please enter the 6-digit OTP code.',
        message: ''
      }));
      return;
    }

    setState((prev) => ({ ...prev, verifying: true, error: '', message: '' }));
    try {
      const { data } = await api.post('/auth/otp/verify', {
        channel,
        target,
        otp: current.code.trim()
      });
      setState((prev) => ({
        ...prev,
        verified: true,
        token: data.verificationToken,
        verifying: false,
        message: data.message || 'Verified successfully.',
        error: ''
      }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        verifying: false,
        verified: false,
        token: '',
        error: err.response?.data?.message || 'OTP verification failed.',
        message: ''
      }));
    }
  };

  const handleEmailChange = (value) => {
    setForm((prev) => ({ ...prev, email: value }));
    setEmailOtp((prev) =>
      prev.sent || prev.verified || prev.token
        ? {
            code: '',
            sent: false,
            verified: false,
            token: '',
            cooldown: 0,
            sending: false,
            verifying: false,
            message: '',
            error: ''
          }
        : prev
    );
  };

  const handlePhoneChange = (value) => {
    setForm((prev) => ({ ...prev, phone: value }));
    setPhoneOtp((prev) =>
      prev.sent || prev.verified || prev.token
        ? {
            code: '',
            sent: false,
            verified: false,
            token: '',
            cooldown: 0,
            sending: false,
            verifying: false,
            message: '',
            error: ''
          }
        : prev
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!emailOtp.verified || !emailOtp.token) {
      setError('Please verify your email address with OTP before creating an account.');
      return;
    }
    if (!phoneOtp.verified || !phoneOtp.token) {
      setError('Please verify your mobile number with OTP before creating an account.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: form.role,
        emailVerificationToken: emailOtp.token,
        phoneVerificationToken: phoneOtp.token,
        ...(form.role === 'donor'
          ? {
              bloodGroup: form.bloodGroup,
              city: form.city,
              state: form.state,
              addressArea: form.addressArea,
              consentToLocationSearch: form.consentToLocationSearch
            }
          : {})
      };
      const data = await register(payload);
      navigate(ROLE_DASHBOARD_PATHS[data.user.role] || '/');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please check your inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-crimson-50 text-crimson-600">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Create BloodConnect Account</h1>
            <p className="text-xs text-slate-500">
              Select your role and verify both Email &amp; Mobile OTP to register
            </p>
          </div>
        </div>

        {/* Separate Verification Status Summary */}
        <div className="mb-5 grid grid-cols-2 gap-3">
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              emailOtp.verified
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Mail className="w-3.5 h-3.5" />
              Email Status
            </span>
            <span className="font-bold">{emailOtp.verified ? 'Verified' : 'Unverified'}</span>
          </div>
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
              phoneOtp.verified
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Phone className="w-3.5 h-3.5" />
              Mobile Status
            </span>
            <span className="font-bold">{phoneOtp.verified ? 'Verified' : 'Unverified'}</span>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-role" className="block text-sm font-medium text-slate-700 mb-1">
              Account Role
            </label>
            <select
              id="reg-role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-crimson-500"
            >
              <option value="patient">Patient / Family (Request Blood)</option>
              <option value="donor">Voluntary Blood Donor</option>
              <option value="blood_bank">Licensed Blood Bank</option>
              <option value="hospital">Hospital / Authorized Medical Staff</option>
            </select>
          </div>

          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1">
              Full Name / Contact Person
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {/* Email + Inline Email OTP */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
                Email Address
              </label>
              {emailOtp.verified && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Email Verified
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="reg-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => handleEmailChange(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              />
              <button
                type="button"
                onClick={() => handleSendOtp('email')}
                disabled={emailOtp.sending || emailOtp.cooldown > 0 || emailOtp.verified}
                className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {emailOtp.sending
                  ? 'Sending...'
                  : emailOtp.cooldown > 0
                    ? `Resend (${emailOtp.cooldown}s)`
                    : emailOtp.sent
                      ? 'Resend OTP'
                      : 'Send Email OTP'}
              </button>
            </div>

            {emailOtp.sent && !emailOtp.verified && (
              <div className="flex gap-2 pt-1">
                <input
                  id="reg-email-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit Email OTP"
                  value={emailOtp.code}
                  onChange={(e) => setEmailOtp((prev) => ({ ...prev, code: e.target.value }))}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest"
                />
                <button
                  type="button"
                  onClick={() => handleVerifyOtp('email')}
                  disabled={emailOtp.verifying}
                  className="px-4 py-2 rounded-xl bg-crimson-600 text-white text-xs font-semibold hover:bg-crimson-700 disabled:opacity-50"
                >
                  {emailOtp.verifying ? 'Verifying...' : 'Verify Email'}
                </button>
              </div>
            )}

            {emailOtp.message && (
              <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {emailOtp.message}
              </p>
            )}
            {emailOtp.error && (
              <p className="text-xs text-red-700 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {emailOtp.error}
              </p>
            )}
          </div>

          {/* Mobile + Inline Mobile OTP */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700">
                Mobile Number
              </label>
              {phoneOtp.verified && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mobile Verified
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                id="reg-phone"
                type="tel"
                required
                placeholder="e.g., 9876543210 or +919876543210"
                value={form.phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              />
              <button
                type="button"
                onClick={() => handleSendOtp('phone')}
                disabled={phoneOtp.sending || phoneOtp.cooldown > 0 || phoneOtp.verified}
                className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {phoneOtp.sending
                  ? 'Sending...'
                  : phoneOtp.cooldown > 0
                    ? `Resend (${phoneOtp.cooldown}s)`
                    : phoneOtp.sent
                      ? 'Resend OTP'
                      : 'Send Mobile OTP'}
              </button>
            </div>

            {phoneOtp.sent && !phoneOtp.verified && (
              <div className="flex gap-2 pt-1">
                <input
                  id="reg-phone-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit Mobile OTP"
                  value={phoneOtp.code}
                  onChange={(e) => setPhoneOtp((prev) => ({ ...prev, code: e.target.value }))}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tracking-widest"
                />
                <button
                  type="button"
                  onClick={() => handleVerifyOtp('phone')}
                  disabled={phoneOtp.verifying}
                  className="px-4 py-2 rounded-xl bg-crimson-600 text-white text-xs font-semibold hover:bg-crimson-700 disabled:opacity-50"
                >
                  {phoneOtp.verifying ? 'Verifying...' : 'Verify Mobile'}
                </button>
              </div>
            )}

            {phoneOtp.message && (
              <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {phoneOtp.message}
              </p>
            )}
            {phoneOtp.error && (
              <p className="text-xs text-red-700 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {phoneOtp.error}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1">
              Password (minimum 8 characters)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {form.role === 'donor' && (
            <div className="p-4 rounded-xl bg-crimson-50/70 border border-crimson-100 space-y-3">
              <p className="text-xs font-bold text-crimson-900 uppercase">Voluntary Donor Profile Details</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-bg" className="block text-xs font-medium text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    id="reg-bg"
                    value={form.bloodGroup}
                    onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {BLOOD_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-city" className="block text-xs font-medium text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    id="reg-city"
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="reg-area" className="block text-xs font-medium text-slate-700 mb-1">
                  Approximate Zone / Locality (Exact home address is never stored)
                </label>
                <input
                  id="reg-area"
                  type="text"
                  placeholder="e.g., Banjara Hills Zone"
                  value={form.addressArea}
                  onChange={(e) => setForm({ ...form, addressArea: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.consentToLocationSearch}
                  onChange={(e) => setForm({ ...form, consentToLocationSearch: e.target.checked })}
                  className="mt-0.5 rounded text-crimson-600"
                />
                <span>
                  I consent to appear in approximate location-based donor searches (exact address and phone remain protected).
                </span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !emailOtp.verified || !phoneOtp.verified}
            className="w-full py-3 rounded-xl bg-crimson-600 text-white font-bold hover:bg-crimson-700 shadow-sm disabled:opacity-50"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-crimson-600 hover:underline">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
