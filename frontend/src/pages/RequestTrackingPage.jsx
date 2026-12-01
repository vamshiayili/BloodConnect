import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { Building2, Clock, HeartHandshake, MapPin, ShieldAlert, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

export default function RequestTrackingPage() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const { socket } = useSocket();
  const [requestDoc, setRequestDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);

  const loadRequest = useCallback(async () => {
    try {
      const { data } = await api.get(`/requests/${id}`);
      setRequestDoc(data.request);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load request details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  useEffect(() => {
    if (!socket || !id) return;
    socket.emit('request:subscribe', id);
    const handler = (payload) => {
      if (payload?.requestId === id) {
        loadRequest();
      }
    };
    socket.on('request:updated', handler);
    return () => {
      socket.emit('request:unsubscribe', id);
      socket.off('request:updated', handler);
    };
  }, [socket, id, loadRequest]);

  const handleStatusChange = async (newStatus) => {
    try {
      await api.put(`/requests/${id}/status`, { status: newStatus });
      setActionMsg(`Request status updated to ${newStatus}.`);
      loadRequest();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleCancel = async () => {
    try {
      await api.put(`/requests/${id}/cancel`, { reason: 'Cancelled by requester' });
      setConfirmCancel(false);
      loadRequest();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not cancel request.');
      setConfirmCancel(false);
    }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto p-10 text-center text-sm text-slate-500">Loading request timeline...</div>;
  }

  if (error || !requestDoc) {
    return (
      <div className="max-w-4xl mx-auto p-10">
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error || 'Request not found'}</div>
      </div>
    );
  }

  const isRequesterOrAdmin =
    user && (requestDoc.requester?._id === user._id || user.role === 'admin');
  const isFinal = ['Completed', 'Cancelled', 'Expired'].includes(requestDoc.status);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {location.state?.matchSummary && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          Request created! Alerted{' '}
          <strong>{location.state.matchSummary.verifiedBloodBanksAlerted}</strong> verified blood bank(s) and{' '}
          <strong>{location.state.matchSummary.voluntaryDonorsNotified}</strong> nearby willing voluntary donor(s).
        </div>
      )}

      {actionMsg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-800">{actionMsg}</div>
      )}

      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 rounded-xl bg-crimson-600 text-white font-extrabold text-lg">
                {requestDoc.bloodGroup}
              </span>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {requestDoc.unitsRequired} Unit(s) &middot; {requestDoc.component}
                </h1>
                <p className="text-xs text-slate-500 uppercase font-semibold">
                  Urgency: {requestDoc.urgency} &middot; Request ID: {requestDoc._id}
                </p>
              </div>
            </div>
          </div>
          <StatusBadge status={requestDoc.status} />
        </div>

        <div className="grid sm:grid-cols-2 gap-4 pt-2 text-sm text-slate-700">
          <div className="space-y-1">
            <p className="font-semibold text-slate-900">{requestDoc.hospitalName}</p>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-crimson-600" />
              {requestDoc.hospitalAddress}, {requestDoc.city}
            </p>
          </div>
          <div className="space-y-1 text-xs text-slate-600">
            <p>Contact Phone: <strong>{requestDoc.contactPhone}</strong></p>
            {requestDoc.patientReferenceLabel && <p>Reference: {requestDoc.patientReferenceLabel}</p>}
            {requestDoc.notes && <p>Notes: {requestDoc.notes}</p>}
          </div>
        </div>

        {isRequesterOrAdmin && !isFinal && (
          <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3">
            {requestDoc.status === 'Blood Bank Confirmed' && (
              <button
                type="button"
                onClick={() => handleStatusChange('Arranged')}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
              >
                Mark Blood Arranged
              </button>
            )}
            {(requestDoc.status === 'Arranged' || requestDoc.status === 'Blood Bank Confirmed') && (
              <button
                type="button"
                onClick={() => handleStatusChange('Completed')}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                Mark Request Completed
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="px-4 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
            >
              Cancel Request
            </button>
          </div>
        )}
      </div>

      {/* Blood Bank Confirmations */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-teal-700" />
            Verified Blood Bank Confirmations
          </h2>
          {requestDoc.bloodBankConfirmations?.length === 0 ? (
            <p className="text-xs text-slate-500">No nearby blood banks linked yet.</p>
          ) : (
            <div className="space-y-3">
              {requestDoc.bloodBankConfirmations.map((c, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{c.bloodBank?.name || 'Verified Blood Bank'}</span>
                    <span
                      className={
                        c.status === 'confirmed'
                          ? 'text-emerald-700'
                          : c.status === 'unavailable'
                            ? 'text-slate-500'
                            : 'text-amber-700'
                      }
                    >
                      {c.status.toUpperCase()}
                    </span>
                  </div>
                  {c.bloodBank?.phone && <p className="text-slate-600">Phone: {c.bloodBank.phone}</p>}
                  {c.status === 'confirmed' && (
                    <p className="text-emerald-700 font-semibold">
                      Confirmed {c.confirmedUnits} unit(s) (subject to cross-matching)
                    </p>
                  )}
                  {c.note && <p className="text-slate-500">{c.note}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Voluntary Donor Responses */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-crimson-600" />
            Voluntary Donor Responses
          </h2>
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              Donor acceptance expresses willingness only — it is NOT medical clearance or compatibility confirmation.
            </span>
          </div>
          {requestDoc.donorResponses?.length === 0 ? (
            <p className="text-xs text-slate-500">Waiting for voluntary donor responses.</p>
          ) : (
            <div className="space-y-3">
              {requestDoc.donorResponses.map((d, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {d.donorUser?.name || 'Donor'} ({d.donorProfile?.bloodGroup || requestDoc.bloodGroup})
                    </span>
                    <span className={d.response === 'accepted' ? 'text-indigo-700' : 'text-slate-500'}>
                      {d.response.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-slate-600">Contact: {d.donorUser?.phone}</p>
                  {d.note && <p className="text-slate-500">{d.note}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Timeline */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <Clock className="w-5 h-5 text-slate-600" />
          Status Audit Timeline
        </h2>
        <div className="space-y-3">
          {(requestDoc.statusHistory || []).map((entry, idx) => (
            <div key={idx} className="flex items-start gap-3 text-xs">
              <CheckCircle2 className="w-4 h-4 text-crimson-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">
                  {entry.status}{' '}
                  <span className="font-normal text-slate-400">
                    &middot; {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </p>
                {entry.note && <p className="text-slate-600 mt-0.5">{entry.note}</p>}
              </div>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel Emergency Request?"
        message="This will mark the request as Cancelled and stop active coordination for this request."
        confirmLabel="Yes, Cancel Request"
        danger
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}
