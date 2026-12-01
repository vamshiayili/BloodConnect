import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Building2, Users, Eye, XCircle } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

export default function PatientDashboard() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      const { data } = await api.get('/requests');
      setRequests(data.requests || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    if (!socket) return;
    const handler = () => loadRequests();
    socket.on('request:updated', handler);
    return () => socket.off('request:updated', handler);
  }, [socket, loadRequests]);

  const handleCancel = async () => {
    if (!cancelTarget) return;
    try {
      await api.put(`/requests/${cancelTarget}/cancel`, { reason: 'Cancelled by patient/family' });
      setCancelTarget(null);
      loadRequests();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not cancel request.');
      setCancelTarget(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Patient / Family Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Welcome, {user?.name}. Track emergency blood requests and discover verified blood banks.
          </p>
        </div>
        <Link
          to="/create-request"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-crimson-600 text-white font-semibold hover:bg-crimson-700 shadow-sm self-start"
        >
          <PlusCircle className="w-4 h-4" />
          New Emergency Request
        </Link>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Link
          to="/create-request"
          className="p-5 bg-white rounded-2xl border border-slate-200 hover:border-crimson-300 shadow-sm flex items-center gap-4"
        >
          <div className="p-3 rounded-xl bg-crimson-50 text-crimson-600">
            <PlusCircle className="w-6 h-6" />
          </div>
          <div>
            <p className="font-bold text-slate-900 text-sm">Request Blood</p>
            <p className="text-xs text-slate-500">Alert nearby banks & donors</p>
          </div>
        </Link>
        <Link
          to="/find-blood-banks"
          className="p-5 bg-white rounded-2xl border border-slate-200 hover:border-crimson-300 shadow-sm flex items-center gap-4"
        >
          <div className="p-3 rounded-xl bg-teal-50 text-teal-700">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <p className="font-bold text-slate-900 text-sm">Verified Blood Banks</p>
            <p className="text-xs text-slate-500">Check live component stock</p>
          </div>
        </Link>
        <Link
          to="/find-donors"
          className="p-5 bg-white rounded-2xl border border-slate-200 hover:border-crimson-300 shadow-sm flex items-center gap-4"
        >
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-700">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="font-bold text-slate-900 text-sm">Voluntary Donors</p>
            <p className="text-xs text-slate-500">Search consenting donors</p>
          </div>
        </Link>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Your Emergency Blood Requests</h2>
          <span className="text-xs text-slate-500">{requests.length} total</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading your requests...</div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">You have not submitted any blood requests yet.</p>
            <Link
              to="/create-request"
              className="inline-block px-4 py-2 rounded-xl bg-crimson-600 text-white text-xs font-semibold"
            >
              Create First Request
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {requests.map((reqItem) => {
              const confirmedBanks = (reqItem.bloodBankConfirmations || []).filter(
                (b) => b.status === 'confirmed'
              ).length;
              const acceptedDonors = (reqItem.donorResponses || []).filter(
                (d) => d.response === 'accepted'
              ).length;
              const isFinal = ['Completed', 'Cancelled', 'Expired'].includes(reqItem.status);

              return (
                <div key={reqItem._id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-crimson-600 text-white font-bold text-xs">
                        {reqItem.bloodGroup}
                      </span>
                      <span className="font-bold text-slate-900 text-sm">
                        {reqItem.unitsRequired} unit(s) &middot; {reqItem.component}
                      </span>
                      <StatusBadge status={reqItem.status} />
                    </div>
                    <p className="text-xs text-slate-600">
                      {reqItem.hospitalName}, {reqItem.city} &middot; Created{' '}
                      {new Date(reqItem.createdAt).toLocaleString()}
                    </p>
                    <p className="text-xs text-slate-500">
                      Bank Confirmations: <strong>{confirmedBanks}</strong> &middot; Willing Donor Responses:{' '}
                      <strong>{acceptedDonors}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/requests/${reqItem._id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" /> Track
                    </Link>
                    {!isFinal && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(reqItem._id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Emergency Request?"
        message="Confirm cancelling this blood request. Verified blood banks and donors will see it is no longer active."
        confirmLabel="Cancel Request"
        danger
        onConfirm={handleCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
