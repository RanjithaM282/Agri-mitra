import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Polygon, Marker, Popup, useMap } from 'react-leaflet';
import { Plus, Minus, Maximize, Layers, Target, Search, MapPin, X } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import api from '../services/api';

const parcelColors = [
  '#ef4444', // red
  '#f59e0b', // yellow
  '#8b5cf6', // purple
  '#10b981', // green
  '#3b82f6', // blue
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
];

const parcelLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

function MapInstanceBridge({ mapRef }) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
    const container = map.getContainer();
    const timer = setTimeout(() => map.invalidateSize(), 100);
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => map.invalidateSize());

    observer?.observe(container);

    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [map, mapRef]);

  return null;
}

// Distinct blue pin for search-selected locations (vs the parcel label chips).
const searchMarkerIcon = L.divIcon({
  className: 'agri-div-icon',
  iconSize: [34, 44],
  iconAnchor: [17, 42],
  popupAnchor: [0, -38],
  html:
    '<svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">'
    + '<path d="M17 0C7.9 0 0.5 7.4 0.5 16.5 0.5 28 17 44 17 44s16.5-16 16.5-27.5C33.5 7.4 26.1 0 17 0z"'
    + ' fill="#1d4ed8" opacity="0.95"/>'
    + '<circle cx="17" cy="16.5" r="7.5" fill="#ffffff"/>'
    + '<circle cx="17" cy="16.5" r="3" fill="#1d4ed8"/>'
    + '</svg>',
});

export default function EnhancedFarmMap({ parcels = [], center = [0, 0], zoom = 13, onParcelClick, weather = null }) {
  const [mapZoom, setMapZoom] = useState(zoom);
  const [tilesFailed, setTilesFailed] = useState(false);

  // Default centre: India. Never show a blank ocean at [0, 0] (which is what
  // NewDashboard passes when no farm has coordinates yet).
  const centerIsValid = Array.isArray(center)
    && Number.isFinite(Number(center[0])) && Number.isFinite(Number(center[1]))
    && Number(center[0]) !== 0 && Number(center[1]) !== 0;
  const [mapCenter, setMapCenter] = useState(centerIsValid ? center : [20.5937, 78.9629]);
  const [mapLayer, setMapLayer] = useState('satellite');
  const mapRef = React.useRef(null);

  // ── Keep the map in step with the parent ──────────────────────────────────
  // `center`/`zoom` on MapContainer are MOUNT-ONLY in react-leaflet v4, so
  // they are ignored when the prop changes (e.g. the dashboard farm switcher
  // selects a different farm).  React to prop changes here and fly there so
  // switching farms actually moves the map.
  useEffect(() => {
    if (!Array.isArray(center)) return;
    const lat = Number(center[0]);
    const lng = Number(center[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
    const target = [lat, lng];
    setMapCenter(target);
    if (mapRef.current) {
      mapRef.current.setView(target, Math.max(mapRef.current.getZoom(), zoom), { animate: true });
    }
  }, [center, zoom]);

  // ── Google-Maps-style autocomplete search state ──────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selectedPoint, setSelectedPoint] = useState(null);
  const searchTimer = useRef(null);

  const handleZoomIn = () => {
    if (mapRef.current) {
      mapRef.current.setZoom(mapRef.current.getZoom() + 1);
    }
  };

  const handleZoomOut = () => {
    if (mapRef.current) {
      mapRef.current.setZoom(mapRef.current.getZoom() - 1);
    }
  };

  const handleCenter = () => {
    if (mapRef.current) {
      mapRef.current.setView(mapCenter, mapZoom);
    }
  };

  const handleFullscreen = () => {
    const mapElement = mapRef.current?.getContainer();
    if (mapElement) {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        mapElement.requestFullscreen();
      }
    }
  };

  // ── Autocomplete: query the backend geocoder as the farmer types ───────
  // A 700ms debounce + AbortController ensure we never fire overlapping
  // searches while typing (which previously hammered Nominatim and got 429s).
  const searchAbort = useRef(null);

  async function runSearch(query) {
    const q = (query || '').trim();
    if (q.length < 3) { setSearchResults([]); setSearchOpen(false); setSearchError(''); return; }

    if (searchAbort.current) searchAbort.current.abort();
    const controller = new AbortController();
    searchAbort.current = controller;

    setSearching(true);
    setSearchError('');
    try {
      const res = await api.get('/farms/geocode', { params: { q }, signal: controller.signal });
      const results = res.data?.results || [];
      setSearchResults(results);
      setSearchOpen(results.length > 0);
      if (results.length === 0) setSearchError('No matching places found. Try a different spelling.');
    } catch (err) {
      // Ignore aborted requests (a newer keystroke superseded this one).
      if (err.code === 'ERR_CANCELED' || err.name === 'CanceledError') return;
      setSearchResults([]);
      setSearchOpen(false);
      setSearchError(err.response?.data?.error || 'Location search failed. Try again.');
    } finally {
      if (searchAbort.current === controller) {
        setSearching(false);
        searchAbort.current = null;
      }
    }
  }

  function handleSearchChange(value) {
    setSearchQuery(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim().length < 3) {
      setSearchResults([]);
      setSearchOpen(false);
      setSearchError('');
      return;
    }
    searchTimer.current = setTimeout(() => runSearch(value), 700);
  }

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (searchAbort.current) searchAbort.current.abort();
  }, []);

  function selectPlace(item) {
    const lat = Number(item.latitude);
    const lng = Number(item.longitude);
    setSearchQuery(item.display_name || item.name || '');
    setSearchResults([]);
    setSearchOpen(false);
    setSearchError('');
    setSelectedPoint([lat, lng]);
    // Fly the live Leaflet map to the chosen place — like Google Maps.
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 15), { animate: true });
    }
    setMapCenter([lat, lng]);
    setMapZoom((z) => Math.max(z, 15));
  }

  const getParcelColor = (index) => parcelColors[index % parcelColors.length];
  const getParcelLabel = (index) => parcelLabels[index % parcelLabels.length];

  const tileLayerUrl = mapLayer === 'satellite'
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
    : tilesFailed
      ? 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  return (
    <div className="enhanced-farm-map">
      {/* Map Header */}
      <div className="map-header-overlay">
        <div className="map-layer-select">
          <Layers size={16} />
          <select value={mapLayer} onChange={(e) => setMapLayer(e.target.value)}>
            <option value="satellite">Satellite</option>
            <option value="street">Street</option>
          </select>
        </div>
        {/* Autocomplete search — type and suggestions appear instantly */}
        <div className="map-search">
          <div className="map-search-box">
            <Search size={15} className="map-search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onFocus={() => { if (searchResults.length) setSearchOpen(true); }}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              placeholder="Search address or place…"
              aria-label="Search map location"
            />
            {searching && <span className="farm-search-spin" />}
            {searchQuery && !searching && (
              <button
                type="button"
                className="map-search-clear"
                aria-label="Clear search"
                onClick={() => { setSearchQuery(''); setSearchResults([]); setSearchOpen(false); setSelectedPoint(null); }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          {searchOpen && searchResults.length > 0 && (
            <div className="map-search-results" role="listbox">
              {searchResults.map((item, index) => (
                <button
                  type="button"
                  key={`${item.latitude}-${item.longitude}-${index}`}
                  className="map-search-result"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectPlace(item)}
                >
                  <MapPin size={14} />
                  <span>{item.display_name || item.name}</span>
                </button>
              ))}
            </div>
          )}
          {searchError && !searchOpen && <div className="map-search-error">{searchError}</div>}
        </div>
        <button className="map-header-btn" onClick={handleFullscreen} title="Full screen">
          <Maximize size={16} />
        </button>
      </div>

      {/* Weather Info Overlay — real data only, never fabricated */}
      {weather && weather.temperature !== null && weather.temperature !== undefined && (
        <div className="map-weather-overlay">
          <div className="weather-temp">{Math.round(Number(weather.temperature))}&deg;C</div>
          <div className="weather-wind">
            {weather.description || ''}
            {weather.wind_speed != null ? ` · ${weather.wind_speed} m/s` : ''}
          </div>
        </div>
      )}

      {/* Map */}
      <MapContainer
        center={mapCenter}
        zoom={mapZoom}
        className="farm-map-container"
        style={{ height: '100%', width: '100%' }}
      >
        <MapInstanceBridge mapRef={mapRef} />
        <TileLayer
          eventHandlers={{ tileerror: () => setTilesFailed(true) }}
          url={tileLayerUrl}
          attribution={mapLayer === 'satellite' ? 'Esri'
            : tilesFailed
              ? '© OpenStreetMap · © CARTO'
              : '© OpenStreetMap'}
        />

        {/* Parcel Overlays */}
        {parcels.map((parcel, index) => (
          <Polygon
            key={parcel.id}
            positions={parcel.coordinates}
            pathOptions={{
              color: getParcelColor(index),
              weight: 3,
              fillColor: getParcelColor(index),
              fillOpacity: 0.2,
            }}
            eventHandlers={{
              click: () => onParcelClick?.(parcel),
            }}
          >
            <Popup>
              <div className="parcel-popup">
                <strong>{getParcelLabel(index)}: {parcel.name}</strong>
                <p>{parcel.area} ha</p>
                <p>Crop: {parcel.crop}</p>
              </div>
            </Popup>
          </Polygon>
        ))}

        {/* Parcel Labels */}
        {parcels.map((parcel, index) => {
          const center = getPolygonCenter(parcel.coordinates);
          return (
            <Marker
              key={`label-${parcel.id}`}
              position={center}
              icon={createLabelIcon(getParcelLabel(index), getParcelColor(index))}
            />
          );
        })}

        {/* Search-selected location pin */}
        {selectedPoint && (
          <Marker position={selectedPoint} icon={searchMarkerIcon}>
            <Popup>
              <div className="parcel-popup">
                <strong>Selected location</strong>
                <p>{searchQuery}</p>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Map Controls */}
      <div className="map-controls-left">
        <button className="map-control-btn" onClick={handleCenter} title="Center map">
          <Target size={18} />
        </button>
        <button
          className={`map-control-btn ${mapLayer === 'street' ? 'active' : ''}`}
          onClick={() => setMapLayer('street')}
          title="Street map"
        >
          <MapPin size={18} />
        </button>
        <button
          className={`map-control-btn ${mapLayer === 'satellite' ? 'active' : ''}`}
          onClick={() => setMapLayer('satellite')}
          title="Satellite view"
        >
          <Layers size={18} />
        </button>
      </div>

      <div className="map-controls-right">
        <button className="map-control-btn" onClick={handleCenter} title="Center">
          <Target size={18} />
        </button>
        <button className="map-control-btn" onClick={handleZoomIn} title="Zoom in">
          <Plus size={18} />
        </button>
        <button className="map-control-btn" onClick={handleZoomOut} title="Zoom out">
          <Minus size={18} />
        </button>
        <button className="map-control-btn" onClick={handleFullscreen} title="Full screen">
          <Maximize size={18} />
        </button>
        <span className="map-control-btn map-mode-indicator" title="Interactive 2D map">2D</span>
      </div>
    </div>
  );
}

function getPolygonCenter(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length === 0) return [0, 0];
  const latSum = coordinates.reduce((sum, coord) => sum + Number(coord[0]), 0);
  const lngSum = coordinates.reduce((sum, coord) => sum + Number(coord[1]), 0);
  return [latSum / coordinates.length, lngSum / coordinates.length];
}

function createLabelIcon(label, color) {
  return L.divIcon({
    className: 'parcel-label-icon',
    html: `<div style="background: ${color}; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-size: 12px; white-space: nowrap;">${label}</div>`,
    iconSize: [40, 24],
    iconAnchor: [20, 12],
  });
}
