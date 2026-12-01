import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { HeartHandshake, ShieldAlert, CheckCircle2, History, Lock } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { BLOOD_GROUPS, BLOOD_COMPONENTS } from '../services/constants';
import MapView from '../components/MapView';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

export default function DonorDashboard() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [profile, setProfile] = useState(null);
  const [donations, setDonations] = useState([]);
  const [nearbyRequests, setNearbyRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Donor Response Modal / Confirmation
  const [respondTarget, setRespondTarget] = useState(null);
  const [disclaimerChecked, setDisclaimerChecked] = useState(false);

  // Donation Log Form
  const [donationForm, setDonationForm] = useState({
    bloodGroup: 'O+',
    component: 'Whole Blood',
    unitsDonated: 1,
    donationDate: new Date().toISOString().slice(0, 10),
    bloodBankName: '',
    notes: ''
  });

  const loadData = useCallback(async () => {
    try {
      const [profRes, reqRes] = await Promise.all([api.get('/donors/profile'), api.get('/requests')]);
      setProfile(profRes.data.profile);
      setDonations(profRes.data.donations || []);
      setNearbyRequests(reqRes.data.requests || []);
      if (profRes.data.profile?.bloodGroup) {
        setDonationForm((prev) => ({ ...prev, bloodGroup: profRes.data.profile.bloodGroup }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load donor dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadData();
    socket.on('notification:new', refresh);
    socket.on('request:updated', refresh);
    return () => {
      socket.off('notification:new', refresh);
      socket.off('request:updated', refresh);
    };
  }, [socket, loadData]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      const coords = profile.location?.coordinates || [78.4867, 17.385];
      const { data } = await api.put('/donors/profile', {
        bloodGroup: profile.bloodGroup,
        city: profile.city,
        state: profile.state,
        addressArea: profile.addressArea,
        lat: coords[1],
        lng: coords[0],
        serviceRadiusKm: Number(profile.serviceRadiusKm),
        willingnessAcknowledged: profile.willingnessAcknowledged,
        privacySettings: profile.privacySettings
      });
      setProfile(data.profile);
      setMsg('Donor profile & privacy settings updated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update donor profile.');
    }
  };

  const handleToggleAvailability = async () => {
    setMsg('');
    setError('');
    try {
      const nextState = !profile.isAvailable;
      const { data } = await api.put('/donors/availability', {
        isAvailable: nextState,
        willingnessAcknowledged: profile.willingnessAcknowledged
      });
      setProfile(data.profile);
      setMsg(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update availability.');
    }
  };

  const submitDonorResponse = async (responseType) => {
    if (!respondTarget) return;
    if (responseType === 'accepted' && !disclaimerChecked) {
      setError('Please check the medical screening acknowledgement before accepting.');
      return;
    }
    try {
      const { data } = await api.post(`/requests/${respondTarget}/donor-respond`, {
        response: responseType,
        medicalDisclaimerAccepted: disclaimerChecked
      });
      setMsg(data.message);
      setRespondTarget(null);
      setDisclaimerChecked(false);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send response.');
    }
  };

  const handleLogDonation = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.post('/donors/donations', {
        ...donationForm,
        unitsDonated: Number(donationForm.unitsDonated)
      });
      setMsg('Donation logged to your personal history.');
      setDonationForm((p) => ({ ...p, bloodBankName: '', notes: '' }));
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log donation.');
    }
  };

  if (loading || !profile) {
    return <div className="max-w-6xl mx-auto p-10 text-center text-sm text-slate-500">Loading Donor Dashboard...</div>;
  }

  const coords = profile.location?.coordinates || [78.4867, 17.385];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Voluntary Donor Dashboard</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {user?.name} &middot; Blood Group: <strong className="text-crimson-600">{profile.bloodGroup}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              profile.isAvailable ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {profile.isAvailable ? 'Available for Alerts' : 'Availability Paused'}
          </span>
          <button
            type="button"
            onClick={handleToggleAvailability}
            className={`px-4 py-2 rounded-xl text-sm font-semibold text-white ${
              profile.isAvailable ? 'bg-slate-700 hover:bg-slate-800' : 'bg-crimson-600 hover:bg-crimson-700'
            }`}
          >
            {profile.isAvailable ? 'Pause Availability' : 'Enable Availability'}
          </button>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex gap-2.5">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          <strong>Medical Eligibility Policy:</strong> Never rely on self-assessment alone. Setting availability indicates voluntary willingness only; qualified blood bank staff determine medical eligibility before any collection.
        </span>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {msg}
        </div>
      )}
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Profile & Privacy */}
        <form onSubmit={handleProfileSave} className="lg:col-span-6 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-crimson-600" />
            Donor Location & Privacy Settings
          </h2>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dp-bg" className="block text-xs font-semibold text-slate-600 mb-1">
                Blood Group
              </label>
              <select
                id="dp-bg"
                value={profile.bloodGroup}
                onChange={(e) => setProfile({ ...profile, bloodGroup: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dp-city" className="block text-xs font-semibold text-slate-600 mb-1">
                City
              </label>
              <input
                id="dp-city"
                type="text"
                value={profile.city || ''}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dp-area" className="block text-xs font-semibold text-slate-600 mb-1">
                Coarse Locality / Zone (No exact address)
              </label>
              <input
                id="dp-area"
                type="text"
                value={profile.addressArea || ''}
                onChange={(e) => setProfile({ ...profile, addressArea: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="dp-rad" className="block text-xs font-semibold text-slate-600 mb-1">
                Service Radius ({profile.serviceRadiusKm} km)
              </label>
              <input
                id="dp-rad"
                type="range"
                min={1}
                max={100}
                value={profile.serviceRadiusKm || 15}
                onChange={(e) => setProfile({ ...profile, serviceRadiusKm: Number(e.target.value) })}
                className="w-full accent-crimson-600 mt-2"
              />
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-600">
              Click map to set approximate preferred service zone:
            </p>
            <MapView
              center={[coords[1], coords[0]]}
              radiusKm={profile.serviceRadiusKm}
              selectable
              onSelectLocation={(picked) =>
                setProfile({
                  ...profile,
                  location: { type: 'Point', coordinates: [picked.lng, picked.lat] }
                })
              }
              heightClass="h-56"
            />
          </div>

          <div className="space-y-2 pt-2 text-xs text-slate-700">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={Boolean(profile.willingnessAcknowledged)}
                onChange={(e) => setProfile({ ...profile, willingnessAcknowledged: e.target.checked })}
                className="mt-0.5 rounded text-crimson-600"
              />
              <span>
                I affirm I am toggling availability strictly as a willing voluntary donor, and medical eligibility will be verified by licensed blood bank staff.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={Boolean(profile.privacySettings?.consentToLocationSearch)}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    privacySettings: { ...profile.privacySettings, consentToLocationSearch: e.target.checked }
                  })
                }
                className="mt-0.5 rounded text-crimson-600"
              />
              <span>Consent to appear in approximate radius-based donor searches</span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={Boolean(profile.privacySettings?.showApproximateLocation)}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    privacySettings: { ...profile.privacySettings, showApproximateLocation: e.target.checked }
                  })
                }
                className="mt-0.5 rounded text-crimson-600"
              />
              <span>Show approximate zone marker (rounded ~1 km) on search maps</span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={Boolean(profile.privacySettings?.sharePhoneOnMatch)}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    privacySettings: { ...profile.privacySettings, sharePhoneOnMatch: e.target.checked }
                  })
                }
                className="mt-0.5 rounded text-crimson-600"
              />
              <span>Share my phone number with the requester ONLY if I explicitly accept a request</span>
            </label>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
          >
            Save Profile & Privacy Preferences
          </button>
        </form>

        {/* Right: Matching Requests & Donation History */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <HeartHandshake className="w-5 h-5 text-crimson-600" />
              Compatible Emergency Requests
            </h2>

            {nearbyRequests.length === 0 ? (
              <p className="text-xs text-slate-500">No active matching emergency requests right now.</p>
            ) : (
              <div className="space-y-3">
                {nearbyRequests.map((reqItem) => {
                  const myResp = (reqItem.donorResponses || []).find(
                    (d) => d.donorUser === user?._id || d.donorUser?._id === user?._id
                  );
                  return (
                    <div key={reqItem._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-crimson-600 text-white text-xs font-bold">
                            {reqItem.bloodGroup}
                          </span>
                          <span className="font-bold text-sm text-slate-900">
                            {reqItem.unitsRequired}u {reqItem.component}
                          </span>
                        </div>
                        <StatusBadge status={reqItem.status} />
                      </div>
                      <p className="text-xs text-slate-600">
                        {reqItem.hospitalName}, {reqItem.city} &middot; Urgency: <strong>{reqItem.urgency}</strong>
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Link
                          to={`/requests/${reqItem._id}`}
                          className="text-xs font-semibold text-slate-700 hover:underline mr-auto"
                        >
                          View Details &rarr;
                        </Link>
                        {myResp ? (
                          <span className="text-xs font-bold text-indigo-700">
                            You responded: {myResp.response.toUpperCase()}
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setDisclaimerChecked(false);
                                setRespondTarget(reqItem._id);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-crimson-600 text-white text-xs font-semibold hover:bg-crimson-700"
                            >
                              Respond Willing
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.post(`/requests/${reqItem._id}/donor-respond`, { response: 'declined' });
                                loadData();
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                            >
                              Decline
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <History className="w-5 h-5 text-slate-700" />
              Donation History ({donations.length})
            </h2>

            <form onSubmit={handleLogDonation} className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <input
                type="date"
                required
                value={donationForm.donationDate}
                onChange={(e) => setDonationForm({ ...donationForm, donationDate: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <select
                value={donationForm.component}
                onChange={(e) => setDonationForm({ ...donationForm, component: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {BLOOD_COMPONENTS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Licensed Blood Bank Name"
                value={donationForm.bloodBankName}
                onChange={(e) => setDonationForm({ ...donationForm, bloodBankName: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <button
                type="submit"
                className="sm:col-span-2 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Log Donation Record
              </button>
            </form>

            {donations.length === 0 ? (
              <p className="text-xs text-slate-500">No donations logged yet.</p>
            ) : (
              <div className="space-y-2">
                {donations.map((d) => (
                  <div key={d._id} className="p-3 rounded-xl border border-slate-100 text-xs flex justify-between">
                    <div>
                      <p className="font-bold text-slate-900">
                        {d.bloodGroup} &middot; {d.component} ({d.unitsDonated}u)
                      </p>
                      <p className="text-slate-500">{d.bloodBank?.name || d.bloodBankName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-slate-700">{new Date(d.donationDate).toLocaleDateString()}</p>
                      <span className="text-[10px] text-slate-400">{d.verificationStatus}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Willingness Disclaimer Modal */}
      {respondTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4 border border-slate-200 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Confirm Voluntary Donor Response</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your response expresses voluntary willingness only. It does NOT confirm medical eligibility or blood compatibility.
            </p>
            <label className="flex items-start gap-2 text-xs text-slate-800 bg-amber-50 p-3 rounded-xl border border-amber-200">
              <input
                type="checkbox"
                checked={disclaimerChecked}
                onChange={(e) => setDisclaimerChecked(e.target.checked)}
                className="mt-0.5 rounded text-crimson-600"
              />
              <span>
                I acknowledge that medical eligibility screening, collection, and cross-matching must be performed by qualified staff at a licensed blood bank.
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRespondTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => submitDonorResponse('accepted')}
                className="px-4 py-2 rounded-lg bg-crimson-600 text-white text-xs font-semibold hover:bg-crimson-700"
              >
                Confirm Willingness
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
