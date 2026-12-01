import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Siren, MapPin } from 'lucide-react';
import api from '../services/api';
import MapView from '../components/MapView';
import { BLOOD_GROUPS, BLOOD_COMPONENTS, URGENCY_LEVELS } from '../services/constants';

export default function CreateRequestPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    bloodGroup: 'O+',
    component: 'Packed Red Blood Cells (PRBC)',
    unitsRequired: 2,
    urgency: 'high',
    hospitalName: '',
    hospitalAddress: '',
    city: 'Hyderabad',
    contactPhone: '',
    patientReferenceLabel: '',
    notes: '',
    lat: 17.385,
    lng: 78.4867
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/requests', {
        ...form,
        unitsRequired: Number(form.unitsRequired)
      });
      navigate(`/requests/${data.request._id}`, {
        state: { matchSummary: data.matchSummary }
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit emergency request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 rounded-2xl bg-crimson-600 text-white shadow-sm">
          <Siren className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Create Emergency Blood Request</h1>
          <p className="text-sm text-slate-600">
            Alerts verified blood banks and nearby willing donors. Do not enter sensitive personal medical records.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="req-bg" className="block text-xs font-semibold text-slate-700 mb-1">
              Blood Group *
            </label>
            <select
              id="req-bg"
              value={form.bloodGroup}
              onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="req-comp" className="block text-xs font-semibold text-slate-700 mb-1">
              Required Component *
            </label>
            <select
              id="req-comp"
              value={form.component}
              onChange={(e) => setForm({ ...form, component: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {BLOOD_COMPONENTS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="req-units" className="block text-xs font-semibold text-slate-700 mb-1">
              Units Required *
            </label>
            <input
              id="req-units"
              type="number"
              min={1}
              max={20}
              required
              value={form.unitsRequired}
              onChange={(e) => setForm({ ...form, unitsRequired: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="req-urgency" className="block text-xs font-semibold text-slate-700 mb-1">
              Urgency Level *
            </label>
            <select
              id="req-urgency"
              value={form.urgency}
              onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {URGENCY_LEVELS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="req-phone" className="block text-xs font-semibold text-slate-700 mb-1">
              Hospital / Attendant Contact Phone *
            </label>
            <input
              id="req-phone"
              type="tel"
              required
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              placeholder="e.g. 9876543210"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="req-hosp" className="block text-xs font-semibold text-slate-700 mb-1">
              Hospital Name *
            </label>
            <input
              id="req-hosp"
              type="text"
              required
              value={form.hospitalName}
              onChange={(e) => setForm({ ...form, hospitalName: e.target.value })}
              placeholder="e.g. Osmania General Hospital"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="req-city" className="block text-xs font-semibold text-slate-700 mb-1">
              City *
            </label>
            <input
              id="req-city"
              type="text"
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="req-addr" className="block text-xs font-semibold text-slate-700 mb-1">
            Hospital Address / Ward Landmark *
          </label>
          <input
            id="req-addr"
            type="text"
            required
            value={form.hospitalAddress}
            onChange={(e) => setForm({ ...form, hospitalAddress: e.target.value })}
            placeholder="Street, Area, Landmark"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-crimson-600" />
            Pin Hospital Location on Map ({form.lat}, {form.lng})
          </p>
          <MapView
            center={[form.lat, form.lng]}
            selectable
            onSelectLocation={(picked) => setForm({ ...form, lat: picked.lat, lng: picked.lng })}
            heightClass="h-64"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="req-ref" className="block text-xs font-semibold text-slate-700 mb-1">
              Patient Reference / Ward (Optional, non-sensitive)
            </label>
            <input
              id="req-ref"
              type="text"
              value={form.patientReferenceLabel}
              onChange={(e) => setForm({ ...form, patientReferenceLabel: e.target.value })}
              placeholder="e.g. ICU Bed 4"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="req-notes" className="block text-xs font-semibold text-slate-700 mb-1">
              Coordination Notes (Optional)
            </label>
            <input
              id="req-notes"
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. Requisition slip ready at blood bank desk"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-xl bg-crimson-600 text-white font-bold hover:bg-crimson-700 shadow-sm disabled:opacity-50"
        >
          {loading ? 'Searching Banks & Notifying Donors...' : 'Submit Emergency Blood Request'}
        </button>
      </form>
    </div>
  );
}
