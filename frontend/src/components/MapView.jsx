import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

// Fix default Leaflet marker icon paths in Vite builds
const defaultIcon = L.divIcon({
  className: 'custom-pin',
  html: `<div style="width:24px;height:24px;background:#dc2626;border:3px solid white;border-radius:9999px;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

const bankIcon = L.divIcon({
  className: 'custom-bank-pin',
  html: `<div style="width:26px;height:26px;background:#0f766e;border:3px solid white;border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:white;font-weight:bold;font-size:13px;">+</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13]
});

const donorIcon = L.divIcon({
  className: 'custom-donor-pin',
  html: `<div style="width:22px;height:22px;background:#dc2626;border:2px solid white;border-radius:9999px;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11]
});

function RecenterMap({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center.length === 2) {
      map.setView(center, map.getZoom());
    }
  }, [center, map]);
  return null;
}

function ClickPicker({ onPick }) {
  useMapEvents({
    click(e) {
      if (onPick) {
        onPick({ lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) });
      }
    }
  });
  return null;
}

export default function MapView({
  center = [17.385, 78.4867],
  zoom = 12,
  markers = [],
  radiusKm = null,
  heightClass = 'h-80',
  selectable = false,
  onSelectLocation = null
}) {
  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 shadow-sm`}>
      <MapContainer center={center} zoom={zoom} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={center} />
        {selectable && <ClickPicker onPick={onSelectLocation} />}

        {radiusKm && (
          <Circle
            center={center}
            radius={radiusKm * 1000}
            pathOptions={{ color: '#dc2626', fillColor: '#fecaca', fillOpacity: 0.15 }}
          />
        )}

        {selectable && (
          <Marker position={center} icon={defaultIcon}>
            <Popup>Selected Location ({center[0]}, {center[1]})</Popup>
          </Marker>
        )}

        {markers.map((m) => (
          <Marker
            key={m.id}
            position={[m.lat, m.lng]}
            icon={m.type === 'bank' ? bankIcon : m.type === 'donor' ? donorIcon : defaultIcon}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold text-slate-900">{m.title}</p>
                {m.subtitle && <p className="text-slate-600">{m.subtitle}</p>}
                {m.distanceKm !== null && m.distanceKm !== undefined && (
                  <p className="font-semibold text-crimson-700">{m.distanceKm} km away</p>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
