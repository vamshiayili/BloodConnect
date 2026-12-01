import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { MapPin, Search, ShieldAlert, Navigation } from 'lucide-react';
import api from '../services/api';
import MapView from '../components/MapView';
import { BLOOD_GROUPS } from '../services/constants';
import { useLanguage } from '../context/LanguageContext';

export default function FindDonorsPage() {
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();
  const [bloodGroup, setBloodGroup] = useState(searchParams.get('bloodGroup') || '');
  const [compatible, setCompatible] = useState(true);
  const [city, setCity] = useState('');
  const [useNearby, setUseNearby] = useState(false);
  const [radiusKm, setRadiusKm] = useState(25);
  const [center, setCenter] = useState([17.385, 78.4867]);
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchDonors = async (geoMode = useNearby, coords = center) => {
    setLoading(true);
    setError('');
    try {
      if (geoMode) {
        const params = new URLSearchParams({
          lat: String(coords[0]),
          lng: String(coords[1]),
          radiusKm: String(radiusKm),
          compatible: String(compatible)
        });
        if (bloodGroup) params.set('bloodGroup', bloodGroup);
        const { data } = await api.get(`/donors/nearby?${params.toString()}`);
        setDonors(data.donors || []);
      } else {
        const params = new URLSearchParams({ compatible: String(compatible) });
        if (bloodGroup) params.set('bloodGroup', bloodGroup);
        if (city.trim()) params.set('city', city.trim());
        const { data } = await api.get(`/donors?${params.toString()}`);
        setDonors(data.donors || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to search donors.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDonors(false);
  }, []);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser. Click on the map to pick a center.');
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
        fetchDonors(true, nextCenter);
      },
      () => {
        setError('Could not access browser location. Click the map to choose a search center.');
      }
    );
  };

  const markers = donors
    .filter((d) => d.approximateLocation?.coordinates)
    .map((d) => ({
      id: d._id,
      type: 'donor',
      lat: d.approximateLocation.coordinates[1],
      lng: d.approximateLocation.coordinates[0],
      title: `${d.bloodGroup} Voluntary Donor`,
      subtitle: d.addressArea || d.city,
      distanceKm: d.distanceKm
    }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Find Voluntary Blood Donors</h1>
          <p className="text-sm text-slate-600 mt-1">
            Only consenting, available voluntary donors appear here. Exact home addresses and phone numbers are protected.
          </p>
        </div>
        <Link
          to="/create-request"
          className="px-4 py-2.5 rounded-xl bg-crimson-600 text-white text-sm font-semibold hover:bg-crimson-700 self-start"
        >
          Create Emergency Request Instead
        </Link>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex gap-2.5">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>{t('donorEligibilityDisclaimer')}</span>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchDonors(useNearby, center);
        }}
        className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
      >
        <div>
          <label htmlFor="donor-bg" className="block text-xs font-semibold text-slate-600 mb-1">
            Blood Group
          </label>
          <select
            id="donor-bg"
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
          <label htmlFor="donor-city" className="block text-xs font-semibold text-slate-600 mb-1">
            City (Text Search)
          </label>
          <input
            id="donor-city"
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
          <label htmlFor="donor-radius" className="block text-xs font-semibold text-slate-600 mb-1">
            Map Radius: {radiusKm} km
          </label>
          <input
            id="donor-radius"
            type="range"
            min="5"
            max="100"
            value={radiusKm}
            onChange={(e) => {
              setRadiusKm(Number(e.target.value));
              setUseNearby(true);
            }}
            className="w-full accent-crimson-600"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pb-2">
          <input
            type="checkbox"
            checked={compatible}
            onChange={(e) => setCompatible(e.target.checked)}
            className="rounded text-crimson-600"
          />
          Include Compatible Groups
        </label>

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
          <p className="text-xs text-slate-500">
            Click anywhere on the map to search donors around that approximate point.
          </p>
          <MapView
            center={center}
            markers={markers}
            radiusKm={useNearby ? radiusKm : null}
            selectable
            onSelectLocation={(picked) => {
              const next = [picked.lat, picked.lng];
              setCenter(next);
              setUseNearby(true);
              fetchDonors(true, next);
            }}
            heightClass="h-96"
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">Searching consenting donors...</div>
          ) : donors.length === 0 ? (
            <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
              No available consenting donors matched your filter. Try expanding your radius or submit an Emergency Blood Request to alert registered donors.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {donors.map((donor) => (
                <div key={donor._id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-lg bg-crimson-600 text-white font-extrabold text-sm">
                      {donor.bloodGroup}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                      Willing & Available
                    </span>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900">{donor.displayName}</h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-crimson-600" />
                      {donor.addressArea || donor.city}
                      {donor.distanceKm !== null && donor.distanceKm !== undefined
                        ? ` (${donor.distanceKm} km away)`
                        : ''}
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 flex justify-between">
                    <span>Radius: {donor.serviceRadiusKm} km</span>
                    <span>Logged Donations: {donor.totalDonationsLogged}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
