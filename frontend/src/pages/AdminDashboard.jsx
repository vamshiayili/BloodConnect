import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Users, Building2, AlertTriangle, FileText, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

export default function AdminDashboard() {
  const [tab, setTab] = useState('verifications');
  const [dashboard, setDashboard] = useState(null);
  const [verifications, setVerifications] = useState({ bloodBanks: [], hospitals: [] });
  const [users, setUsers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const [dashRes, verRes, usersRes, reqRes, compRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/verifications'),
        api.get('/admin/users'),
        api.get('/admin/requests'),
        api.get('/complaints')
      ]);
      setDashboard(dashRes.data);
      setVerifications(verRes.data);
      setUsers(usersRes.data.users || []);
      setRequests(reqRes.data.requests || []);
      setComplaints(compRes.data.complaints || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin analytics.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const executeConfirm = async () => {
    if (!confirmAction) return;
    setMsg('');
    setError('');
    try {
      if (confirmAction.type === 'verify') {
        await api.put(`/admin/verifications/${confirmAction.id}`, {
          entityType: confirmAction.entityType,
          decision: confirmAction.decision,
          notes: `Reviewed by admin (${confirmAction.decision})`
        });
        setMsg(`Institution marked ${confirmAction.decision}.`);
      } else if (confirmAction.type === 'suspend') {
        await api.put(`/admin/users/${confirmAction.id}/suspend`, {
          isSuspended: confirmAction.nextSuspended,
          reason: confirmAction.nextSuspended ? 'Suspended during admin review' : ''
        });
        setMsg(confirmAction.nextSuspended ? 'User suspended.' : 'User reactivated.');
      }
      setConfirmAction(null);
      loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed.');
      setConfirmAction(null);
    }
  };

  const toggleFlagRequest = async (reqItem) => {
    await api.put(`/admin/requests/${reqItem._id}/flag`, {
      suspiciousFlag: !reqItem.suspiciousFlag,
      suspiciousReason: !reqItem.suspiciousFlag ? 'Flagged for manual review' : ''
    });
    loadAll();
  };

  const updateComplaint = async (id, status) => {
    await api.put(`/complaints/${id}`, { status, adminNotes: `Marked ${status} by administrator.` });
    loadAll();
  };

  const stats = dashboard?.stats || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Administrator Governance Dashboard</h1>
        <p className="text-sm text-slate-600 mt-1">
          Verify licensed blood banks & hospitals, audit emergency requests, and enforce platform safety.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {msg}
        </div>
      )}
      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Total Users', val: stats.totalUsers ?? '—' },
          { label: 'Pending Verifications', val: (stats.pendingBanks || 0) + (stats.pendingHospitals || 0) },
          { label: 'Active Requests', val: stats.activeRequests ?? '—' },
          { label: 'Flagged Requests', val: stats.flaggedRequests ?? '—' },
          { label: 'Open Complaints', val: stats.openComplaints ?? '—' }
        ].map((card) => (
          <div key={card.label} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">{card.label}</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{card.val}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'verifications', label: 'Verifications', icon: ShieldCheck },
          { id: 'requests', label: 'Emergency Requests', icon: AlertTriangle },
          { id: 'users', label: 'User Management', icon: Users },
          { id: 'complaints', label: 'Complaints & Audit Log', icon: FileText }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
                tab === item.id ? 'bg-crimson-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'verifications' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-teal-700" /> Blood Banks ({verifications.bloodBanks.length})
            </h2>
            {verifications.bloodBanks.map((b) => (
              <div key={b._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>{b.name}</span>
                  <span className="uppercase text-crimson-700">{b.verificationStatus}</span>
                </div>
                <p className="text-slate-600">
                  License: <strong>{b.licenseNumber}</strong> &middot; {b.city}
                </p>
                <p className="text-slate-500">
                  Documents submitted: {b.documents?.length || 0}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'verify',
                        entityType: 'blood_bank',
                        id: b._id,
                        decision: 'approved',
                        title: `Approve ${b.name}?`,
                        message: 'Approved blood banks will be publicly searchable and able to publish official inventory.'
                      })
                    }
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'verify',
                        entityType: 'blood_bank',
                        id: b._id,
                        decision: 'rejected',
                        danger: true,
                        title: `Reject ${b.name}?`,
                        message: 'This blood bank will not be allowed to publish inventory.'
                      })
                    }
                    className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900">Hospitals ({verifications.hospitals.length})</h2>
            {verifications.hospitals.map((h) => (
              <div key={h._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>{h.name}</span>
                  <span className="uppercase text-crimson-700">{h.verificationStatus}</span>
                </div>
                <p className="text-slate-600">
                  Reg No: <strong>{h.registrationNumber}</strong> &middot; {h.city}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'verify',
                        entityType: 'hospital',
                        id: h._id,
                        decision: 'approved',
                        title: `Approve ${h.name}?`,
                        message: 'Approve this hospital verification request?'
                      })
                    }
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'verify',
                        entityType: 'hospital',
                        id: h._id,
                        decision: 'rejected',
                        danger: true,
                        title: `Reject ${h.name}?`,
                        message: 'Reject this hospital verification request?'
                      })
                    }
                    className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
          <h2 className="font-bold text-slate-900">Monitor Emergency Requests</h2>
          {requests.map((r) => (
            <div key={r._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-crimson-600 text-white font-bold">{r.bloodGroup}</span>
                  <span className="font-bold text-slate-900">
                    {r.unitsRequired}u {r.component} &middot; {r.hospitalName}
                  </span>
                  <StatusBadge status={r.status} />
                  {(r.suspiciousFlag || r.duplicateWarningFlag) && (
                    <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                      {r.suspiciousFlag ? 'SUSPICIOUS FLAG' : 'DUPLICATE WARNING'}
                    </span>
                  )}
                </div>
                <p className="text-slate-500">
                  Requester: {r.requester?.name} ({r.requester?.email})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link to={`/requests/${r._id}`} className="px-3 py-1 rounded-lg border border-slate-300 font-semibold">
                  Inspect
                </Link>
                <button
                  type="button"
                  onClick={() => toggleFlagRequest(r)}
                  className="px-3 py-1 rounded-lg bg-amber-100 text-amber-900 font-semibold"
                >
                  {r.suspiciousFlag ? 'Clear Flag' : 'Flag Suspicious'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Role</th>
                <th className="py-2">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="py-2.5 font-semibold text-slate-900">{u.name}</td>
                  <td className="py-2.5 text-slate-600">{u.email}</td>
                  <td className="py-2.5 uppercase font-bold text-slate-700">{u.role}</td>
                  <td className="py-2.5">
                    {u.isSuspended ? (
                      <span className="text-red-600 font-bold">Suspended</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">Active</span>
                    )}
                  </td>
                  <td className="py-2.5">
                    {u.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            type: 'suspend',
                            id: u._id,
                            nextSuspended: !u.isSuspended,
                            danger: !u.isSuspended,
                            title: u.isSuspended ? `Reactivate ${u.name}?` : `Suspend ${u.name}?`,
                            message: u.isSuspended
                              ? 'Restore login access for this user.'
                              : 'Suspending prevents login and removes donor search visibility.'
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg font-semibold ${
                          u.isSuspended ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.isSuspended ? 'Reactivate' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'complaints' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
            <h2 className="font-bold text-slate-900">Safety Reports & Complaints</h2>
            {complaints.length === 0 ? (
              <p className="text-xs text-slate-500">No complaints submitted.</p>
            ) : (
              complaints.map((c) => (
                <div key={c._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="flex justify-between font-bold">
                    <span>{c.subject}</span>
                    <span className="uppercase text-crimson-700">{c.status}</span>
                  </div>
                  <p className="text-slate-600">{c.description}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateComplaint(c._id, 'resolved')}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => updateComplaint(c._id, 'dismissed')}
                      className="px-2.5 py-1 rounded border border-slate-300 font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
            <h2 className="font-bold text-slate-900">Recent Admin Audit Logs</h2>
            {(dashboard?.recentAuditLogs || []).map((log) => (
              <div key={log._id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <p className="font-bold text-slate-800">{log.action}</p>
                <p className="text-slate-500">
                  By {log.actor?.email || 'system'} &middot; {new Date(log.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || 'Confirm Action'}
        message={confirmAction?.message || ''}
        danger={Boolean(confirmAction?.danger)}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
