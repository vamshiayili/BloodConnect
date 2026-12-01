import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, Clock, MapPin, Navigation, Phone, Search, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import MapView from '../components/MapView';
import { BLOOD_GROUPS, BLOOD_COMPONENTS } from '../services/constants';

export default function FindBloodBanksPage() {
  const [searchParams] = useSearchParams();
  const [bloodGroup, setBloodGroup] = useState(searchParams.get('bloodGroup') || '');
  const [component, setComponent] = useState('');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [useNearby, setUseNearby] = useState(false);
  const [radiusKm, setRadiusKm] = useState(30);
  const [center, setCenter] = useState([17.385, 78.4867]);
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchBanks = async (geoMode = useNearby, coords = center) => {
    setLoading(true);
    setError('');
    try {
      if (geoMode) {
        const params = new URLSearchParams({
          lat: String(coords[0]),
          lng: String(coords[1]),
          radiusKm: String(radiusKm)
        });
        if (bloodGroup) params.set('bloodGroup', bloodGroup);
        if (component) params.set('component', component);
        const { data } = await api.get(`/blood-banks/nearby?${params.toString()}`);
        setBanks(data.bloodBanks || []);
      } else {
        const params = new URLSearchParams();
        if (bloodGroup) params.set('bloodGroup', bloodGroup);
        if (component) params.set('component', component);
        if (city.trim()) params.set('city', city.trim());
        const { data } = await api.get(`/blood-banks?${params.toString()}`);
        setBanks(data.bloodBanks || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load verified blood banks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanks(false);
  }, []);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported. Click on the map to choose a search point.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCenter = [
          Number(pos.coords.latitude.toFixed(5)),
          Number(pos.coords.longitude.toFixed(5))
        ];
        setCenter(nextCenter);
        setUseNearby(true);
        fetchBanks(true, nextCenter);
      },
      () => setError('Location permission denied. Click on the map to choose a point.')
    );
  };

  const markers = banks
    .filter((b) => b.location?.coordinates)
    .map((b) => ({
      id: b._id,
      type: 'bank',
      lat: b.location.coordinates[1],
      lng: b.location.coordinates[0],
      title: b.name,
      subtitle: `${b.address}, ${b.city}`,
      distanceKm: b.distanceKm
    }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Find Verified Blood Banks</h1>
        <p className="text-sm text-slate-600 mt-1">
          Only administrator-verified licensed blood banks are displayed with official inventory update timestamps.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchBanks(useNearby, center);
        }}
        className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
      >
        <div>
          <label htmlFor="bb-group" className="block text-xs font-semibold text-slate-600 mb-1">
            Blood Group
          </label>
          <select
            id="bb-group"
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">All Groups</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="bb-comp" className="block text-xs font-semibold text-slate-600 mb-1">
            Component
          </label>
          <select
            id="bb-comp"
            value={component}
            onChange={(e) => setComponent(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">All Components</option>
            {BLOOD_COMPONENTS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="bb-city" className="block text-xs font-semibold text-slate-600 mb-1">
            City
          </label>
          <input
            id="bb-city"
            type="text"
            placeholder="e.g. Hyderabad"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setUseNearby(false);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div>
          <label htmlFor="bb-radius" className="block text-xs font-semibold text-slate-600 mb-1">
            Radius: {radiusKm} km
          </label>
          <input
            id="bb-radius"
            type="range"
            min="5"
            max="120"
            value={radiusKm}
            onChange={(e) => {
              setRadiusKm(Number(e.target.value));
              setUseNearby(true);
            }}
            className="w-full accent-crimson-600"
          />
        </div>

        <button
          type="button"
          onClick={handleLocateMe}
          className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
        >
          <Navigation className="w-4 h-4 text-crimson-600" />
          Near Me
        </button>

        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-crimson-600 text-white text-sm font-semibold hover:bg-crimson-700 inline-flex items-center justify-center gap-1.5"
        >
          <Search className="w-4 h-4" />
          Search
        </button>
      </form>

      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-2">
          <p className="text-xs text-slate-500">Click the map to search verified blood banks near any location.</p>
          <MapView
            center={center}
            markers={markers}
            radiusKm={useNearby ? radiusKm : null}
            selectable
            onSelectLocation={(picked) => {
              const next = [picked.lat, picked.lng];
              setCenter(next);
              setUseNearby(true);
              fetchBanks(true, next);
            }}
            heightClass="h-96"
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">Loading verified blood banks...</div>
          ) : banks.length === 0 ? (
            <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
              No verified blood banks matched these filters.
            </div>
          ) : (
            banks.map((bank) => (
              <div key={bank._id} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-teal-700" />
                      <h3 className="text-lg font-bold text-slate-900">{bank.name}</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-crimson-600" />
                      {bank.address}, {bank.city}, {bank.state}
                      {bank.distanceKm !== undefined && bank.distanceKm !== null && (
                        <span className="ml-2 font-bold text-crimson-700">({bank.distanceKm} km away)</span>
                      )}
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> License: {bank.licenseNumber}
                  </span>
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" /> {bank.phone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {bank.operatingHours}
                  </span>
                  <span>
                    Last Stock Update:{' '}
                    <strong>
                      {bank.lastInventoryUpdatedAt
                        ? new Date(bank.lastInventoryUpdatedAt).toLocaleString()
                        : 'Not yet published'}
                    </strong>
                  </span>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">Available Blood Stock:</p>
                  {bank.inventory && bank.inventory.filter((i) => i.unitsAvailable > 0).length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {bank.inventory
                        .filter((i) => i.unitsAvailable > 0)
                        .map((item) => (
                          <span
                            key={`${item.bloodGroup}-${item.component}`}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs"
                          >
                            <strong className="text-crimson-700">{item.bloodGroup}</strong> &middot; {item.component}:{' '}
                            <strong>{item.unitsAvailable}</strong> unit(s)
                          </span>
                        ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No positive units currently listed. Call bank directly to confirm.</p>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
