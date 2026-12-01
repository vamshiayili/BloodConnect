import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Clock, PackagePlus, ShieldAlert, Users } from 'lucide-react';
import api from '../services/api';
import { useSocket } from '../context/SocketContext';
import { BLOOD_GROUPS, BLOOD_COMPONENTS } from '../services/constants';
import StatusBadge from '../components/StatusBadge';
import MapView from '../components/MapView';

export default function BloodBankDashboard() {
  const { socket } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Registration form
  const [regForm, setRegForm] = useState({
    name: '',
    licenseNumber: '',
    email: '',
    phone: '',
    address: '',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '',
    operatingHours: '24x7 Emergency Service',
    lat: 17.385,
    lng: 78.4867,
    documentNumber: ''
  });
  const [docFile, setDocFile] = useState(null);

  // Inventory form
  const [invForm, setInvForm] = useState({
    bloodGroup: 'O+',
    component: 'Packed Red Blood Cells (PRBC)',
    unitsAvailable: 5
  });

  // Staff form
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: ''
  });

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get('/blood-banks/my-bank');
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load blood bank dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!socket) return;
    const reload = () => loadDashboard();
    socket.on('request:incoming', reload);
    socket.on('inventory:updated', reload);
    return () => {
      socket.off('request:incoming', reload);
      socket.off('inventory:updated', reload);
    };
  }, [socket, loadDashboard]);

  const handleRegisterBank = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      const fd = new FormData();
      Object.entries(regForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (docFile) fd.append('document', docFile);

      await api.post('/blood-banks/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setMsg('Blood bank submitted for administrator verification.');
      loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
    }
  };

  const handleUpdateInventory = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.put('/blood-banks/inventory', {
        ...invForm,
        unitsAvailable: Number(invForm.unitsAvailable)
      });
      setMsg('Official blood inventory updated.');
      loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Inventory update failed.');
    }
  };

  const handleConfirmRequest = async (reqId, status, units = 1) => {
    setMsg('');
    setError('');
    try {
      await api.post(`/requests/${reqId}/bank-confirm`, {
        status,
        confirmedUnits: units,
        note: status === 'confirmed' ? 'Stock verified by licensed blood bank staff.' : 'Currently out of stock.'
      });
      setMsg(`Request confirmation (${status}) sent.`);
      loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Confirmation failed.');
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.post('/blood-banks/staff', staffForm);
      setMsg('Authorized staff account created.');
      setStaffForm({ name: '', email: '', phone: '', password: '' });
      loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add staff.');
    }
  };

  if (loading) {
    return <div className="max-w-6xl mx-auto p-10 text-center text-sm text-slate-500">Loading Blood Bank Dashboard...</div>;
  }

  const bank = data?.bloodBank;

  if (!bank) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <Building2 className="w-7 h-7 text-teal-700" />
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Register Your Licensed Blood Bank</h1>
              <p className="text-xs text-slate-500">
                Submit license details and verification documents for administrator approval before publishing inventory.
              </p>
            </div>
          </div>

          {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

          <form onSubmit={handleRegisterBank} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                placeholder="Blood Bank Name *"
                value={regForm.name}
                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Government License Number *"
                value={regForm.licenseNumber}
                onChange={(e) => setRegForm({ ...regForm, licenseNumber: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Official Email *"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="tel"
                required
                placeholder="24x7 Helpline Phone *"
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <input
              type="text"
              required
              placeholder="Full Street Address *"
              value={regForm.address}
              onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />

            <div className="grid sm:grid-cols-3 gap-3">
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
              <input
                type="text"
                placeholder="Pincode"
                value={regForm.pincode}
                onChange={(e) => setRegForm({ ...regForm, pincode: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-1">Pin Blood Bank Coordinates:</p>
              <MapView
                center={[regForm.lat, regForm.lng]}
                selectable
                onSelectLocation={(p) => setRegForm({ ...regForm, lat: p.lat, lng: p.lng })}
                heightClass="h-52"
              />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <label htmlFor="bb-doc" className="block text-xs font-semibold text-slate-700">
                Upload License / Accreditation Certificate (PDF/JPG/PNG, max 5MB)
              </label>
              <input
                id="bb-doc"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-crimson-600 text-white font-bold hover:bg-crimson-700"
            >
              Submit Blood Bank for Verification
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
          <h1 className="text-2xl font-extrabold text-slate-900">{bank.name}</h1>
          <p className="text-xs text-slate-500 mt-1">
            License: <strong>{bank.licenseNumber}</strong> &middot; {bank.address}, {bank.city}
          </p>
        </div>
        <div className="text-right">
          <span
            className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase ${
              bank.verificationStatus === 'approved'
                ? 'bg-emerald-100 text-emerald-800'
                : bank.verificationStatus === 'rejected'
                  ? 'bg-red-100 text-red-800'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            Verification: {bank.verificationStatus}
          </span>
          <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-end gap-1">
            <Clock className="w-3 h-3" />
            Last Stock Update:{' '}
            {bank.lastInventoryUpdatedAt ? new Date(bank.lastInventoryUpdatedAt).toLocaleString() : 'Never'}
          </p>
        </div>
      </div>

      {bank.verificationStatus !== 'approved' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex gap-2.5">
          <ShieldAlert className="w-5 h-5 shrink-0 text-amber-700" />
          <span>
            Your blood bank is currently <strong>{bank.verificationStatus}</strong>. Only administrator-verified blood banks can publish official inventory or confirm emergency requests.
            {bank.rejectionReason ? ` Reason: ${bank.rejectionReason}` : ''}
          </span>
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
        {/* Inventory Manager */}
        <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-crimson-600" />
            Manage Official Blood Inventory
          </h2>

          <form onSubmit={handleUpdateInventory} className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="inv-bg" className="block text-xs font-semibold text-slate-600 mb-1">
                Group
              </label>
              <select
                id="inv-bg"
                value={invForm.bloodGroup}
                onChange={(e) => setInvForm({ ...invForm, bloodGroup: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="inv-comp" className="block text-xs font-semibold text-slate-600 mb-1">
                Component
              </label>
              <select
                id="inv-comp"
                value={invForm.component}
                onChange={(e) => setInvForm({ ...invForm, component: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {BLOOD_COMPONENTS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inv-units" className="block text-xs font-semibold text-slate-600 mb-1">
                Units
              </label>
              <input
                id="inv-units"
                type="number"
                min={0}
                value={invForm.unitsAvailable}
                onChange={(e) => setInvForm({ ...invForm, unitsAvailable: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={bank.verificationStatus !== 'approved'}
              className="sm:col-span-4 py-2.5 rounded-xl bg-crimson-600 text-white text-xs font-bold hover:bg-crimson-700 disabled:opacity-50"
            >
              Update Stock & Timestamp
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Group</th>
                  <th className="py-2">Component</th>
                  <th className="py-2">Units</th>
                  <th className="py-2">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.inventory || []).map((item) => (
                  <tr key={item._id}>
                    <td className="py-2 font-bold text-crimson-700">{item.bloodGroup}</td>
                    <td className="py-2 text-slate-700">{item.component}</td>
                    <td className="py-2 font-bold">{item.unitsAvailable}</td>
                    <td className="py-2 text-slate-400">
                      {item.lastUpdatedAt ? new Date(item.lastUpdatedAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Incoming Emergency Requests */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900">Incoming Emergency Blood Requests</h2>
            {(data.incomingRequests || []).length === 0 ? (
              <p className="text-xs text-slate-500">No emergency requests currently routed to your bank.</p>
            ) : (
              <div className="space-y-3">
                {data.incomingRequests.map((r) => (
                  <div key={r._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {r.bloodGroup} &middot; {r.unitsRequired}u ({r.component})
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-xs text-slate-600">
                      {r.hospitalName}, {r.city} &middot; Phone: {r.contactPhone}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        to={`/requests/${r._id}`}
                        className="text-xs font-semibold text-slate-700 hover:underline mr-auto"
                      >
                        Track Request
                      </Link>
                      {bank.verificationStatus === 'approved' &&
                        !['Completed', 'Cancelled', 'Expired'].includes(r.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConfirmRequest(r._id, 'confirmed', r.unitsRequired)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              Confirm Availability
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmRequest(r._id, 'unavailable', 0)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                            >
                              Unavailable
                            </button>
                          </>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Authorized Staff Management */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-slate-700" />
              Authorized Staff Accounts ({data.staff?.length || 0})
            </h2>
            <form onSubmit={handleAddStaff} className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder="Staff Name"
                value={staffForm.name}
                onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="email"
                required
                placeholder="Staff Email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="tel"
                required
                placeholder="Phone"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Temp Password (8+ chars)"
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Add Authorized Staff Account
              </button>
            </form>
            {(data.staff || []).map((s) => (
              <div key={s._id} className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex justify-between">
                <span className="font-semibold text-slate-800">{s.name}</span>
                <span className="text-slate-500">{s.email}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
