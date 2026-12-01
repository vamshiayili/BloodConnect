import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

export default function ContactPage() {
  const { isAuthenticated } = useAuth();
  const [form, setForm] = useState({
    category: 'suspicious_request',
    subject: '',
    description: ''
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setError('');
    setSubmitting(true);
    try {
      await api.post('/complaints', form);
      setStatusMsg('Report submitted to BloodConnect safety administrators.');
      setForm({ category: 'suspicious_request', subject: '', description: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid md:grid-cols-12 gap-8">
      <div className="md:col-span-5 space-y-4">
        <h1 className="text-3xl font-extrabold text-slate-900">Contact & Safety Reporting</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Report suspicious activity, commercial blood solicitation, inaccurate inventory, or technical problems directly to platform administrators.
        </p>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3 text-sm">
          <p className="flex items-center gap-2 text-slate-700">
            <Mail className="w-4 h-4 text-crimson-600" /> support@bloodconnect.example
          </p>
          <p className="flex items-center gap-2 text-slate-700">
            <Phone className="w-4 h-4 text-crimson-600" /> +91-40-0000-0000 (Platform Coordination Desk)
          </p>
          <p className="flex items-start gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            For immediate life-threatening emergencies, always call your local hospital emergency room or national ambulance services first.
          </p>
        </div>
      </div>

      <div className="md:col-span-7 bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Submit a Report or Complaint</h2>
        {!isAuthenticated ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
            Please{' '}
            <Link to="/login" className="text-crimson-600 font-semibold hover:underline">
              sign in
            </Link>{' '}
            to submit an audited safety report or complaint.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {statusMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {statusMsg}
              </div>
            )}
            {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

            <div>
              <label htmlFor="comp-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                id="comp-cat"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="suspicious_request">Suspicious or Duplicate Request</option>
                <option value="commercial_solicitation">Commercial Blood Solicitation (Prohibited)</option>
                <option value="incorrect_inventory">Incorrect Blood Bank Inventory</option>
                <option value="harassment">Harassment / Misuse</option>
                <option value="technical_issue">Technical Issue</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="comp-subj" className="block text-xs font-semibold text-slate-700 mb-1">
                Subject
              </label>
              <input
                id="comp-subj"
                type="text"
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="comp-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                Description
              </label>
              <textarea
                id="comp-desc"
                rows={4}
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-crimson-600 text-white text-sm font-semibold hover:bg-crimson-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
