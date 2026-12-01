import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Cpu,
  Droplets,
  HeartHandshake,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users
} from 'lucide-react';
import pythonApi, { PYTHON_WS_URL } from '../services/pythonApi';
import { BLOOD_COMPONENTS, BLOOD_GROUPS, URGENCY_LEVELS } from '../services/constants';

const SEVERITY_BADGES = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  warning: 'bg-amber-100 text-amber-800 border-amber-200',
  healthy: 'bg-emerald-100 text-emerald-800 border-emerald-200'
};

export default function LiveIntelPage() {
  const [overview, setOverview] = useState(null);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Smart match ranker state
  const [matchForm, setMatchForm] = useState({
    bloodGroup: 'O+',
    component: 'Packed Red Blood Cells (PRBC)',
    unitsRequired: 2,
    urgency: 'high',
    maxRadiusKm: 50
  });
  const [matchResult, setMatchResult] = useState(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const wsRef = useRef(null);

  const fetchOverview = useCallback(async () => {
    try {
      const { data } = await pythonApi.get('/api/intel/live-overview');
      setOverview(data);
      setError('');
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to reach Python FastAPI intelligence service on port 8000.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const runSmartMatch = useCallback(async (params) => {
    setMatchLoading(true);
    try {
      const { data } = await pythonApi.post('/api/intel/match-rank', {
        ...params,
        unitsRequired: Number(params.unitsRequired) || 1,
        maxRadiusKm: Number(params.maxRadiusKm) || 50,
        lat: Number(import.meta.env.VITE_MAP_DEFAULT_LAT || 17.385),
        lng: Number(import.meta.env.VITE_MAP_DEFAULT_LNG || 78.4867)
      });
      setMatchResult(data);
    } catch {
      // handled cleanly via overview error banner if service is offline
    } finally {
      setMatchLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    runSmartMatch(matchForm);
  }, [fetchOverview, runSmartMatch]);

  useEffect(() => {
    let reconnectTimer = null;
    let isUnmounted = false;

    const connectWs = () => {
      if (isUnmounted) return;
      setWsStatus('connecting');
      const ws = new WebSocket(`${PYTHON_WS_URL}/ws/live-intel`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isUnmounted) setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg?.payload) {
            setOverview(msg.payload);
            setLoading(false);
            setError('');
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (isUnmounted) return;
        setWsStatus('reconnecting');
        reconnectTimer = setTimeout(connectWs, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      isUnmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const handleMatchSubmit = (e) => {
    e.preventDefault();
    runSmartMatch(matchForm);
  };

  const summary = overview?.summary || {};
  const matrix = overview?.bloodGroupMatrix || [];
  const alerts = overview?.shortageAlerts || [];
  const events = overview?.recentEvents || [];
  const cities = overview?.cityDemand || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-crimson-50 text-crimson-700 text-xs font-bold border border-crimson-200">
            <Cpu className="w-3.5 h-3.5" />
            Python FastAPI + WebSocket Real-Time Engine
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">
            Live Blood Shortage &amp; Smart Matching Intelligence
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time supply-vs-demand telemetry, shortage risk alerts, and multi-factor donor &amp; blood bank ranking.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
              wsStatus === 'connected'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${wsStatus === 'connected' ? 'animate-pulse text-emerald-600' : ''}`} />
            {wsStatus === 'connected'
              ? 'Live WebSocket Connected'
              : wsStatus === 'connecting'
                ? 'Connecting Stream...'
                : 'Reconnecting Stream...'}
          </div>
          <button
            type="button"
            onClick={() => {
              fetchOverview();
              runSmartMatch(matchForm);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Live Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Verified Banks', value: summary.verifiedBloodBanks ?? '—', icon: Building2 },
          { label: 'Available Donors', value: summary.availableDonors ?? '—', icon: HeartHandshake },
          { label: 'Units in Stock', value: summary.totalUnitsInStock ?? '—', icon: Droplets },
          { label: 'Active Requests', value: summary.activeRequests ?? '—', icon: Activity },
          { label: 'Critical Alerts', value: summary.criticalAlertsCount ?? '—', icon: AlertTriangle },
          {
            label: 'Data Mode',
            value: overview?.dataSource === 'mongodb' ? 'MongoDB' : overview?.dataSource === 'synced-snapshot' ? 'Live Sync' : '—',
            icon: Users
          }
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">{card.label}</span>
                <Icon className="w-4 h-4 text-crimson-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Shortage Alerts */}
      {alerts.length > 0 && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            Real-Time Shortage &amp; Low-Stock Alerts ({alerts.length})
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {alerts.map((alert) => (
              <div
                key={alert.bloodGroup}
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  alert.severity === 'critical'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-sm">{alert.bloodGroup}</span>
                  <span className="uppercase px-2 py-0.5 rounded-full bg-white/80 text-[10px]">
                    {alert.severity}
                  </span>
                </div>
                <p>{alert.message}</p>
                <p className="text-[11px] opacity-80">
                  Consenting donors nearby: {alert.availableDonors}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Blood Group Pressure Matrix */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            Blood Group Supply vs. Active Demand Matrix
          </h2>
          {overview?.generatedAt && (
            <span className="text-xs text-slate-500">
              Updated: {new Date(overview.generatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        {loading && !overview ? (
          <p className="text-sm text-slate-500">Loading real-time matrix...</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {matrix.map((row) => (
              <div key={row.bloodGroup} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-extrabold text-slate-900">{row.bloodGroup}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      SEVERITY_BADGES[row.severity] || SEVERITY_BADGES.healthy
                    }`}
                  >
                    {row.severity}
                  </span>
                </div>
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p>
                    Stock: <strong className="text-slate-900">{row.unitsAvailable}</strong> u
                  </p>
                  <p>
                    Demand: <strong className="text-slate-900">{row.unitsRequested}</strong> u
                  </p>
                  <p>
                    Donors: <strong className="text-slate-900">{row.availableDonors}</strong>
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Smart Match Ranker + Live Event Feed */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-crimson-600" />
              Python Smart Match Scoring Engine
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranks verified blood banks (by stock, proximity, freshness, 24x7 service) and consenting compatible donors.
            </p>
          </div>

          <form onSubmit={handleMatchSubmit} className="grid sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
              <select
                value={matchForm.bloodGroup}
                onChange={(e) => setMatchForm({ ...matchForm, bloodGroup: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Component</label>
              <select
                value={matchForm.component}
                onChange={(e) => setMatchForm({ ...matchForm, component: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                {BLOOD_COMPONENTS.map((comp) => (
                  <option key={comp} value={comp}>
                    {comp}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Units</label>
              <input
                type="number"
                min={1}
                max={20}
                value={matchForm.unitsRequired}
                onChange={(e) => setMatchForm({ ...matchForm, unitsRequired: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <button
                type="submit"
                disabled={matchLoading}
                className="w-full px-4 py-2 rounded-xl bg-crimson-600 text-white text-xs font-bold hover:bg-crimson-700 disabled:opacity-60"
              >
                {matchLoading ? 'Scoring...' : 'Rank Matches'}
              </button>
            </div>
          </form>

          {matchResult && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                  Top Ranked Verified Blood Banks
                </h3>
                {matchResult.rankedBloodBanks?.length === 0 ? (
                  <p className="text-xs text-slate-500">No matching verified blood banks found within radius.</p>
                ) : (
                  <div className="space-y-2">
                    {matchResult.rankedBloodBanks.map((bank) => (
                      <div
                        key={bank.bloodBankId}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">{bank.name}</p>
                          <p className="text-slate-500">
                            {bank.city} &middot; Exact stock: <strong>{bank.exactUnitsAvailable}</strong> u
                            {bank.compatibleUnitsAvailable > 0 && ` (+${bank.compatibleUnitsAvailable} compatible u)`}
                            {bank.distanceKm !== null && ` · ${bank.distanceKm} km`}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="px-2.5 py-1 rounded-lg bg-crimson-600 text-white font-bold">
                            Score {bank.matchScore}
                          </span>
                          <p className="text-[10px] text-slate-500 mt-0.5">{bank.matchTier}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
                  Top Ranked Consenting Voluntary Donors (Privacy-Protected)
                </h3>
                {matchResult.rankedDonors?.length === 0 ? (
                  <p className="text-xs text-slate-500">No compatible consenting donors found within radius.</p>
                ) : (
                  <div className="space-y-2">
                    {matchResult.rankedDonors.map((donor) => (
                      <div
                        key={donor.donorProfileId}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {donor.displayName} ({donor.bloodGroup})
                          </p>
                          <p className="text-slate-500">
                            {donor.addressArea || donor.city}
                            {donor.distanceKm !== null && ` · ~${donor.distanceKm} km`}
                            {` · ${donor.totalDonationsLogged} logged donation(s)`}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">
                          Score {donor.matchScore}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                {matchResult.medicalEligibilityNotice}
              </p>
            </div>
          )}
        </div>

        {/* Live WebSocket Event Stream & City Breakdown */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-600" />
              Live Real-Time Event Feed
            </h2>
            {events.length === 0 ? (
              <p className="text-xs text-slate-500">
                Listening for real-time emergency requests, blood bank stock updates, and donor responses...
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {events.map((evt) => (
                  <div key={evt.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-crimson-700">{evt.eventType}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(evt.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-slate-700">{evt.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">City Demand &amp; Coverage</h2>
            {cities.length === 0 ? (
              <p className="text-xs text-slate-500">No city metrics recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {cities.map((c) => (
                  <div
                    key={c.city}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{c.city}</p>
                      <p className="text-slate-500">
                        {c.verifiedBanks} bank(s) &middot; {c.availableDonors} donor(s)
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-crimson-700">{c.activeRequests} active</p>
                      <p className="text-[11px] text-slate-500">{c.completedRequests} completed</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
