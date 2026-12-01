import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Hospital as HospitalIcon, PlusCircle, Building2, Users, CheckCircle2, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';
import MapView from '../components/MapView';

export default function HospitalDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const [regForm, setRegForm] = useState({
    name: '',
    registrationNumber: '',
    email: '',
    phone: '',
    emergencyDepartmentPhone: '',
    address: '',
    city: 'Hyderabad',
    state: 'Telangana',
    lat: 17.385,
    lng: 78.4867
  });
  const [docFile, setDocFile] = useState(null);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', phone: '', password: '' });

  const loadData = useCallback(async () => {
    try {
      const res = await api.get('/hospitals/profile');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load hospital dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      const fd = new FormData();
      Object.entries(regForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (docFile) fd.append('document', docFile);

      await api.post('/hospitals/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setMsg('Hospital submitted for administrator verification.');
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Hospital registration failed.');
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.post('/hospitals/staff', staffForm);
      setMsg('Authorized medical staff account added.');
      setStaffForm({ name: '', email: '', phone: '', password: '' });
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add staff.');
    }
  };

  const updateStatus = async (reqId, status) => {
    try {
      await api.put(`/requests/${reqId}/status`, { status });
      setMsg(`Request updated to ${status}.`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status.');
    }
  };

  if (loading) {
    return <div className="max-w-6xl mx-auto p-10 text-center text-sm text-slate-500">Loading Hospital Dashboard...</div>;
  }

  const hospital = data?.hospital;

  if (!hospital) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <HospitalIcon className="w-7 h-7 text-crimson-600" />
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Register Hospital Profile</h1>
              <p className="text-xs text-slate-500">Submit hospital registration & clinical verification credentials.</p>
            </div>
          </div>

          {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                placeholder="Hospital Name *"
                value={regForm.name}
                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Clinical Registration No. *"
                value={regForm.registrationNumber}
                onChange={(e) => setRegForm({ ...regForm, registrationNumber: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Hospital Email *"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="tel"
                required
                placeholder="Main / Emergency Phone *"
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <input
              type="text"
              required
              placeholder="Hospital Address *"
              value={regForm.address}
              onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="City *"
                value={regForm.city}
                onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="State *"
                value={regForm.state}
                onChange={(e) => setRegForm({ ...regForm, state: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <MapView
              center={[regForm.lat, regForm.lng]}
              selectable
              onSelectLocation={(p) => setRegForm({ ...regForm, lat: p.lat, lng: p.lng })}
              heightClass="h-48"
            />

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label htmlFor="hosp-doc" className="block text-xs font-semibold text-slate-700">
                Upload Hospital Registration Document (Optional PDF/Image)
              </label>
              <input
                id="hosp-doc"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="text-xs"
              />
            </div>

            <button type="submit" className="w-full py-3 rounded-xl bg-crimson-600 text-white font-bold hover:bg-crimson-700">
              Submit Hospital for Verification
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{hospital.name}</h1>
          <p className="text-xs text-slate-500 mt-1">
            Reg No: <strong>{hospital.registrationNumber}</strong> &middot; {hospital.address}, {hospital.city}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
              hospital.verificationStatus === 'approved'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {hospital.verificationStatus}
          </span>
          <Link
            to="/create-request"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-crimson-600 text-white text-xs font-semibold hover:bg-crimson-700"
          >
            <PlusCircle className="w-4 h-4" /> Create Patient Blood Request
          </Link>
          <Link
            to="/find-blood-banks"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Building2 className="w-4 h-4" /> Contact Blood Banks
          </Link>
        </div>
      </div>

      {hospital.verificationStatus !== 'approved' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex gap-2">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>Hospital verification is {hospital.verificationStatus}. An administrator will review your credentials.</span>
        </div>
      )}

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {msg}
        </div>
      )}
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900">Hospital Patient Blood Requests</h2>
          {(data.requests || []).length === 0 ? (
            <p className="text-xs text-slate-500">No requests submitted by hospital staff yet.</p>
          ) : (
            <div className="space-y-3">
              {data.requests.map((r) => (
                <div key={r._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-crimson-600 text-white text-xs font-bold">{r.bloodGroup}</span>
                      <span className="font-bold text-sm text-slate-900">
                        {r.unitsRequired}u {r.component}
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {r.patientReferenceLabel ? `Ref: ${r.patientReferenceLabel} · ` : ''}
                      {new Date(r.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link to={`/requests/${r._id}`} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
                      Track
                    </Link>
                    {!['Completed', 'Cancelled', 'Expired'].includes(r.status) && (
                      <button
                        type="button"
                        onClick={() => updateStatus(r._id, 'Completed')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        Mark Completed
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-slate-700" />
            Authorized Medical Staff
          </h2>
          <form onSubmit={handleAddStaff} className="space-y-2.5">
            <input
              type="text"
              required
              placeholder="Doctor / Staff Name"
              value={staffForm.name}
              onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="email"
              required
              placeholder="Staff Email"
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="tel"
              required
              placeholder="Phone"
              value={staffForm.phone}
              onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Temp Password (8+ chars)"
              value={staffForm.password}
              onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <button type="submit" className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold">
              Add Staff Account
            </button>
          </form>
          <div className="space-y-2 pt-2">
            {(data.staff || []).map((s) => (
              <div key={s._id} className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="font-semibold text-slate-800">{s.name}</p>
                <p className="text-slate-500">{s.email}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
