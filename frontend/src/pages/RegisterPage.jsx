import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus, ShieldCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { BLOOD_GROUPS, ROLE_DASHBOARD_PATHS } from '../services/constants';

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') || 'patient';
  const { register, refreshMe } = useAuth();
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

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [otpStep, setOtpStep] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpMsg, setOtpMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: form.role,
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
      setOtpStep({
        role: data.user.role,
        isSimulated: data.otpVerification?.isSimulated,
        simulatedOtpPreview: data.otpVerification?.simulatedOtpPreview
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please check your inputs.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/verify-otp', { otp: otpCode });
      await refreshMe();
      navigate(ROLE_DASHBOARD_PATHS[otpStep.role] || '/');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    try {
      const { data } = await api.post('/auth/resend-otp');
      setOtpStep((prev) => ({
        ...prev,
        simulatedOtpPreview: data.simulatedOtpPreview
      }));
      setOtpMsg('New OTP generated.');
    } catch {
      setError('Could not resend OTP.');
    }
  };

  if (otpStep) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-7 h-7 text-crimson-600" />
            <h1 className="text-xl font-extrabold text-slate-900">Verify Your Account (OTP)</h1>
          </div>
          <p className="text-sm text-slate-600">
            Enter the 6-digit verification OTP sent to your registered contact.
          </p>

          {otpStep.isSimulated && otpStep.simulatedOtpPreview && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Demo / Dev Simulated OTP:</strong>{' '}
              <span className="font-mono font-bold text-sm">{otpStep.simulatedOtpPreview}</span>
              <p className="mt-1 text-[11px]">
                Shown only because no external SMS/SMTP provider is configured in this dev environment.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {otpMsg && <p className="text-xs text-emerald-700 font-medium">{otpMsg}</p>}

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label htmlFor="otp-input" className="block text-sm font-medium text-slate-700 mb-1">
                6-Digit OTP
              </label>
              <input
                id="otp-input"
                type="text"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-crimson-500 focus:border-crimson-500 text-sm tracking-widest font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-crimson-600 text-white font-semibold hover:bg-crimson-700 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Continue to Dashboard'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs pt-2">
            <button type="button" onClick={handleResendOtp} className="text-crimson-600 font-semibold hover:underline">
              Resend OTP
            </button>
            <button
              type="button"
              onClick={() => navigate(ROLE_DASHBOARD_PATHS[otpStep.role] || '/')}
              className="text-slate-500 hover:underline"
            >
              Skip for now
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-crimson-50 text-crimson-600">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Create BloodConnect Account</h1>
            <p className="text-xs text-slate-500">Select your role to access tailored emergency workflows</p>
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

          <div className="grid sm:grid-cols-2 gap-4">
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
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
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
            disabled={loading}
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
