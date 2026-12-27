import React, { useEffect } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

function Recenter({ position }) {
  const map = useMap();
  useEffect(() => { map.setView(position, Math.max(map.getZoom(), 13)); }, [map, position]);
  return null;
}

function ClickPicker({ onLocationSelect }) {
  useMapEvents({ click: (event) => onLocationSelect?.(event.latlng.lat, event.latlng.lng) });
  return null;
}

export default function FarmMap({ latitude, longitude, className = '', onLocationSelect }) {
  const hasCoordinates =
    latitude !== '' &&
    latitude !== null &&
    latitude !== undefined &&
    longitude !== '' &&
    longitude !== null &&
    longitude !== undefined;
  const latitudeValue = Number(latitude);
  const longitudeValue = Number(longitude);
  const hasPosition =
    hasCoordinates &&
    Number.isFinite(latitudeValue) &&
    Number.isFinite(longitudeValue) &&
    latitudeValue >= -90 &&
    latitudeValue <= 90 &&
    longitudeValue >= -180 &&
    longitudeValue <= 180;
  const position = hasPosition ? [latitudeValue, longitudeValue] : [20.5937, 78.9629];
  return (
    <MapContainer className={`farm-leaflet-map ${className}`} center={position} zoom={hasPosition ? 13 : 5} scrollWheelZoom zoomControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {hasPosition && <Recenter position={position} />}
      <ClickPicker onLocationSelect={onLocationSelect} />
      {hasPosition && <CircleMarker center={position} radius={10} pathOptions={{ color: '#24543c', fillColor: '#cce98b', fillOpacity: 1, weight: 3 }} />}
    </MapContainer>
  );
}
