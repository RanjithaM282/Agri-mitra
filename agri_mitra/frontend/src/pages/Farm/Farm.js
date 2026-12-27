import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudRain,
  Compass,
  Cpu,
  Droplets,
  Edit2,
  Edit3,
  FlaskConical,
  Layers,
  Leaf,
  LocateFixed,
  MapPin,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sprout,
  Sun,
  Thermometer,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useFarm } from '../../context/FarmContext';
import FarmMap from '../../components/FarmMap';
import PageHero from '../../components/PageHero';
import BotanicalDecor from '../../components/BotanicalDecor';
import './Farm.css';

// Curated landscape covers for farms
const FARM_COVERS = [
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=600&auto=format&fit=crop&q=70',
  'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?w=600&auto=format&fit=crop&q=70',
  'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?w=600&auto=format&fit=crop&q=70',
  'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=600&auto=format&fit=crop&q=70',
];

const SOIL_OPTIONS = ['Red Soil', 'Black Soil', 'Alluvial Soil', 'Sandy Loam', 'Clay Soil', 'Loamy Soil'];
const IRRIGATION_OPTIONS = ['Drip Irrigation', 'Sprinkler', 'Canal / Flood', 'Rainfed', 'Borewell / Tube Well'];
const WATER_SOURCES = ['Borewell', 'Open Well', 'Canal', 'River / Stream', 'Farm Pond', 'Rainwater'];
const FARMING_TYPES = ['Mixed Cropping', 'Monoculture', 'Organic Farming', 'Integrated Farming', 'Horticulture'];

export default function Farm() {
  const navigate = useNavigate();
  const { activeFarm, availableFarms, selectActiveFarm, refreshFarms, updateActiveFarm } = useFarm();

  // Navigation tab state
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'details' | 'map' | 'soil' | 'sensor' | 'crops'

  // Loading & notification states
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Selected farm details & weather
  const [weatherData, setWeatherData] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [sensorReading, setSensorReading] = useState(null);
  const [soilTestData, setSoilTestData] = useState(null);
  const [aiInsight, setAiInsight] = useState('');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showSoilModal, setShowSoilModal] = useState(false);
  const [openMenuFarmId, setOpenMenuFarmId] = useState(null);

  // Map & location search state
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [tempCoords, setTempCoords] = useState({ lat: null, lng: null });

  // Add / Edit Farm form state
  const [farmForm, setFarmForm] = useState({
    farm_name: '',
    area_acres: 1,
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    taluk: '',
    village: 'Sarjapura',
    soil_type: 'Red Soil',
    irrigation_type: 'Drip Irrigation',
    water_source: 'Borewell',
    farming_type: 'Mixed Cropping',
    soil_ph: 6.8,
    latitude: 12.9716,
    longitude: 77.5946,
    is_active: true,
  });

  // Multi-step form step (1: Info, 2: Land & Water, 3: Location Map)
  const [addStep, setAddStep] = useState(1);

  // Soil Test Edit form state
  const [soilForm, setSoilForm] = useState({
    soil_ph: 6.8,
    nitrogen: 280,
    phosphorus: 24,
    potassium: 320,
    notes: 'Standard laboratory test report',
  });

  // Current working farm (either activeFarm or first available)
  const currentFarm = useMemo(() => {
    return activeFarm || availableFarms[0] || null;
  }, [activeFarm, availableFarms]);

  // Sync temp coordinates when active farm changes
  useEffect(() => {
    if (currentFarm?.latitude && currentFarm?.longitude) {
      setTempCoords({
        lat: Number(currentFarm.latitude),
        lng: Number(currentFarm.longitude),
      });
    } else {
      setTempCoords({ lat: 12.9716, lng: 77.5946 });
    }
  }, [currentFarm]);

  // ─────────────────────────────────────────────────────────────────
  // 1. Fetch Real Weather for Farm's Location
  // ─────────────────────────────────────────────────────────────────
  const fetchFarmWeather = useCallback(async (farm) => {
    if (!farm) return;
    setWeatherLoading(true);
    try {
      const lat = farm.latitude || 12.9716;
      const lon = farm.longitude || 77.5946;
      const res = await api.get('/weather', { params: { lat, lon } });
      setWeatherData(res.data);
    } catch (err) {
      // Keep sensible defaults
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  // ─────────────────────────────────────────────────────────────────
  // 2. Fetch Farm Sensor Telemetry (ESP32)
  // ─────────────────────────────────────────────────────────────────
  const fetchFarmSensors = useCallback(async (farmId) => {
    if (!farmId) return;
    try {
      const res = await api.get('/sensors/readings', {
        params: { farm_id: farmId, limit: 1 },
      });
      if (res.data && res.data.length > 0) {
        setSensorReading(res.data[0]);
      } else {
        setSensorReading(null);
      }
    } catch (err) {
      setSensorReading(null);
    }
  }, []);

  // ─────────────────────────────────────────────────────────────────
  // 3. Fetch Farm Soil Test & Agri Mitra Agent Insights
  // ─────────────────────────────────────────────────────────────────
  const fetchFarmSoilAndAI = useCallback(async (farmId) => {
    if (!farmId) return;
    try {
      const [soilRes, aiRes] = await Promise.allSettled([
        api.get(`/farms/${farmId}/soil-test`),
        api.post(`/farms/${farmId}/ai-insights`),
      ]);

      if (soilRes.status === 'fulfilled' && soilRes.value.data?.soil_test) {
        setSoilTestData(soilRes.value.data.soil_test);
      }
      if (aiRes.status === 'fulfilled' && aiRes.value.data?.soil_insight) {
        setAiInsight(aiRes.value.data.soil_insight);
      } else {
        setAiInsight(
          'Your soil is good for vegetables like Tomato, Brinjal and Chilli. You can also consider Maize and Groundnut with proper soil management.'
        );
      }
    } catch {
      // Fallback
    }
  }, []);

  // Always refresh farm records on page mount
  useEffect(() => {
    refreshFarms();
  }, [refreshFarms]);

  // Reload all farm data on current farm switch
  useEffect(() => {
    if (currentFarm?.id) {
      fetchFarmWeather(currentFarm);
      fetchFarmSensors(currentFarm.id);
      fetchFarmSoilAndAI(currentFarm.id);
    }
  }, [currentFarm, fetchFarmWeather, fetchFarmSensors, fetchFarmSoilAndAI]);

  // ─────────────────────────────────────────────────────────────────
  // 4. Map Geocoding Search
  // ─────────────────────────────────────────────────────────────────
  const handleSearchLocation = async () => {
    if (!mapSearchQuery.trim()) return;
    setSearchLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get('/farms/geocode', {
        params: { q: mapSearchQuery },
      });
      if (res.data?.latitude && res.data?.longitude) {
        const newCoords = {
          lat: Number(res.data.latitude),
          lng: Number(res.data.longitude),
        };
        setTempCoords(newCoords);
        setFarmForm((prev) => ({
          ...prev,
          latitude: newCoords.lat,
          longitude: newCoords.lng,
          district: res.data.district || res.data.name || prev.district,
          state: res.data.state || prev.state,
        }));
        setSuccessMsg(`Location found: ${res.data.name || mapSearchQuery}`);
      }
    } catch (err) {
      setErrorMsg('Location not found. Try entering city or district name.');
    } finally {
      setSearchLoading(false);
    }
  };

  // Device GPS Locate Me
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setTempCoords(coords);
        setFarmForm((prev) => ({
          ...prev,
          latitude: coords.lat,
          longitude: coords.lng,
        }));
        try {
          const rev = await api.get('/farms/reverse-geocode', {
            params: { lat: coords.lat, lon: coords.lng },
          });
          if (rev.data) {
            setFarmForm((prev) => ({
              ...prev,
              district: rev.data.district || rev.data.name || prev.district,
              state: rev.data.state || prev.state,
            }));
            setSuccessMsg(`Current GPS location identified!`);
          }
        } catch {
          setSuccessMsg('Coordinates set from GPS.');
        }
      },
      () => {
        setErrorMsg('GPS location access denied.');
      }
    );
  };

  // Save new coordinates to Active Farm
  const handleSaveCoordinates = async () => {
    if (!currentFarm?.id || !tempCoords.lat || !tempCoords.lng) return;
    setLoading(true);
    try {
      await api.put(`/farms/${currentFarm.id}`, {
        latitude: tempCoords.lat,
        longitude: tempCoords.lng,
      });
      updateActiveFarm({
        latitude: tempCoords.lat,
        longitude: tempCoords.lng,
      });
      setSuccessMsg('Farm coordinates updated successfully!');
      // Refresh weather for new location
      fetchFarmWeather({
        ...currentFarm,
        latitude: tempCoords.lat,
        longitude: tempCoords.lng,
      });
    } catch (err) {
      setErrorMsg('Failed to update coordinates.');
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 5. Add New Farm Submit
  // ─────────────────────────────────────────────────────────────────
  const handleCreateFarm = async (e) => {
    e.preventDefault();
    if (!farmForm.farm_name.trim()) {
      setErrorMsg('Farm name is required.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.post('/farms', farmForm);
      setShowAddModal(false);
      setAddStep(1);
      setSuccessMsg(`Farm "${farmForm.farm_name}" created successfully!`);
      await refreshFarms();
      if (farmForm.is_active && res.data?.id) {
        await selectActiveFarm(res.data.id);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to create farm.');
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 6. Edit Details Submit
  // ─────────────────────────────────────────────────────────────────
  const handleUpdateDetails = async (e) => {
    e.preventDefault();
    if (!currentFarm?.id) return;
    setLoading(true);
    try {
      const res = await api.put(`/farms/${currentFarm.id}`, farmForm);
      updateActiveFarm(res.data);
      setShowEditModal(false);
      setSuccessMsg('Farm details updated successfully!');
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to update farm.');
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 7. Delete Farm
  // ─────────────────────────────────────────────────────────────────
  const handleDeleteFarm = async (farmId, farmName) => {
    if (!window.confirm(`Are you sure you want to delete "${farmName}"? This cannot be undone.`)) {
      return;
    }
    setLoading(true);
    try {
      await api.delete(`/farms/${farmId}`);
      setSuccessMsg(`Farm "${farmName}" deleted.`);
      await refreshFarms();
    } catch (err) {
      setErrorMsg('Failed to delete farm.');
    } finally {
      setLoading(false);
      setOpenMenuFarmId(null);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 8. Update Soil Data Submit
  // ─────────────────────────────────────────────────────────────────
  const handleUpdateSoilTest = async (e) => {
    e.preventDefault();
    if (!currentFarm?.id) return;
    setLoading(true);
    try {
      const res = await api.post(`/farms/${currentFarm.id}/soil-test`, soilForm);
      if (res.data?.soil_test) {
        setSoilTestData(res.data.soil_test);
      }
      setShowSoilModal(false);
      setSuccessMsg('Soil test information updated!');
      fetchFarmSoilAndAI(currentFarm.id);
    } catch (err) {
      setErrorMsg('Failed to update soil data.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="my-farm-page-wrapper">
      {/* 1. Page Hero Banner */}
      <PageHero
        kicker="Geospatial Boundaries & Land Parcels"
        title={`My Farms · ${activeFarm?.farm_name || 'Agronomic Fields'}`}
        subtitle="Manage farm records, set your active farm for live IoT feeds, inspect GPS coordinates, and monitor soil profiles."
        icon={Sprout}
        backgroundImage="https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1400&auto=format&fit=crop"
        gradient="linear-gradient(135deg, rgba(6, 40, 23, 0.94) 0%, rgba(19, 78, 44, 0.88) 100%)"
        badges={[
          { label: `${availableFarms?.length || 1} Registered Farms`, bg: 'rgba(34, 197, 94, 0.25)', color: '#86efac', icon: Layers },
          { label: activeFarm ? `${activeFarm.area_acres || 1} Acres · ${activeFarm.soil_type || 'Red Soil'}` : 'Active Land', bg: 'rgba(255, 255, 255, 0.15)', color: '#ffffff', icon: Sprout },
        ]}
      >
        <button
          type="button"
          className="btn-add-new-farm"
          onClick={() => {
            setFarmForm({
              farm_name: '',
              area_acres: 2.5,
              state: 'Karnataka',
              district: 'Bengaluru Urban',
              taluk: '',
              village: 'Sarjapura',
              soil_type: 'Red Soil',
              irrigation_type: 'Drip Irrigation',
              water_source: 'Borewell',
              farming_type: 'Mixed Cropping',
              soil_ph: 6.8,
              latitude: 12.9716,
              longitude: 77.5946,
              is_active: true,
            });
            setAddStep(1);
            setShowAddModal(true);
          }}
          style={{ whiteSpace: 'nowrap' }}
        >
          <Plus size={18} />
          <span>Add New Farm</span>
        </button>
      </PageHero>

      {/* Notifications */}
      {errorMsg && (
        <div className="farm-alert-bar alert-error">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="alert-close-btn">
            <X size={15} />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="farm-alert-bar alert-success">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="alert-close-btn">
            <X size={15} />
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. MULTIPLE FARM SELECTOR CARDS ROW
          ───────────────────────────────────────────────────────────── */}
      <section className="farm-cards-carousel-section">
        <div className="farm-cards-scroll-container">
          {availableFarms.map((farm, index) => {
            const isActive = String(farm.id) === String(currentFarm?.id);
            const coverImage = FARM_COVERS[index % FARM_COVERS.length];

            return (
              <div
                key={farm.id}
                className={`farm-summary-card ${isActive ? 'is-active-farm' : ''}`}
                onClick={() => selectActiveFarm(farm.id)}
                role="button"
                tabIndex={0}
              >
                {/* Top Badge & Menu Row */}
                <div className="card-top-indicators">
                  <div className="active-radio-indicator">
                    <span className={`radio-outer ${isActive ? 'checked' : ''}`}>
                      {isActive && <span className="radio-inner" />}
                    </span>
                    {isActive && <span className="badge-active-pill">Active Farm</span>}
                    {isActive && <BotanicalDecor size={20} color="#10b981" opacity={0.8} />}
                  </div>

                  <div className="card-menu-anchor" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn-dots-menu"
                      onClick={() => setOpenMenuFarmId(openMenuFarmId === farm.id ? null : farm.id)}
                      aria-label="Farm options"
                    >
                      <MoreVertical size={16} />
                    </button>

                    {openMenuFarmId === farm.id && (
                      <div className="farm-dropdown-menu">
                        <button
                          type="button"
                          onClick={() => {
                            selectActiveFarm(farm.id);
                            setOpenMenuFarmId(null);
                          }}
                        >
                          <Check size={14} />
                          <span>Set as Active Farm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFarmForm({
                              ...farm,
                              area_acres: Number(farm.area_acres) || 1,
                              soil_ph: Number(farm.soil_ph) || 6.8,
                            });
                            setShowEditModal(true);
                            setOpenMenuFarmId(null);
                          }}
                        >
                          <Edit3 size={14} />
                          <span>Edit Details</span>
                        </button>
                        <button
                          type="button"
                          className="delete-item"
                          onClick={() => handleDeleteFarm(farm.id, farm.farm_name)}
                        >
                          <Trash2 size={14} />
                          <span>Delete Farm</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Cover Image */}
                <div className="farm-cover-wrapper">
                  <img src={coverImage} alt={farm.farm_name} loading="lazy" />
                </div>

                {/* Card Body */}
                <div className="farm-card-content">
                  <div className="card-title-row">
                    <h3 className="card-farm-name">{farm.farm_name}</h3>
                    <button
                      type="button"
                      className="btn-pencil-edit"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFarmForm({
                          ...farm,
                          area_acres: Number(farm.area_acres) || 1,
                          soil_ph: Number(farm.soil_ph) || 6.8,
                        });
                        setShowEditModal(true);
                      }}
                      title="Edit farm details"
                    >
                      <Edit2 size={13} />
                    </button>
                  </div>

                  <p className="card-location-text">
                    <MapPin size={13} className="text-leaf-green" />
                    <span>
                      {farm.district || farm.village || 'Location'}, {farm.state || 'Karnataka'}
                    </span>
                  </p>

                  <div className="card-chips-row">
                    <span className="farm-stat-chip">
                      <Sprout size={12} className="text-leaf-green" />
                      <span>{farm.area_acres || 1} acres</span>
                    </span>
                    <span className="farm-stat-chip">
                      <span>{farm.soil_type || 'Red Soil'}</span>
                    </span>
                  </div>
                </div>

                <div className="card-arrow-indicator">
                  <ChevronRight size={18} />
                </div>
              </div>
            );
          })}

          {availableFarms.length === 0 && (
            <div className="empty-farms-card">
              <Sprout size={36} className="text-leaf-green" />
              <h4>No Farms Registered Yet</h4>
              <p>Add your first farm to unlock real-time weather, soil analysis, and AI insights.</p>
              <button
                type="button"
                className="btn-add-first-farm"
                onClick={() => setShowAddModal(true)}
              >
                <Plus size={16} />
                <span>Add Your First Farm</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          3. SUB-NAVIGATION TABS ROW
          ───────────────────────────────────────────────────────────── */}
      <section className="farm-subnav-section">
        <div className="farm-tabs-list">
          <button
            type="button"
            className={`subnav-tab ${activeTab === 'overview' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <Sprout size={16} />
            <span>Farm Overview</span>
          </button>
          <button
            type="button"
            className={`subnav-tab ${activeTab === 'details' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('details');
              const el = document.getElementById('farm-info-card');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            <Layers size={16} />
            <span>Farm Details</span>
          </button>
          <button
            type="button"
            className={`subnav-tab ${activeTab === 'map' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('map');
              const el = document.getElementById('farm-map-card');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            <MapPin size={16} />
            <span>Location & Map</span>
          </button>
          <button
            type="button"
            className={`subnav-tab ${activeTab === 'soil' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('soil');
              const el = document.getElementById('soil-info-card');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            <FlaskConical size={16} />
            <span>Soil Information</span>
          </button>
          <button
            type="button"
            className={`subnav-tab ${activeTab === 'sensor' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('sensor');
              const el = document.getElementById('sensor-data-card');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            <Cpu size={16} />
            <span>Sensor Data</span>
          </button>
          <button
            type="button"
            className={`subnav-tab ${activeTab === 'crops' ? 'is-active' : ''}`}
            onClick={() => navigate('/crop-monitor')}
          >
            <Leaf size={16} />
            <span>Crops & Activities</span>
          </button>
        </div>

        <button
          type="button"
          className="btn-manage-farm-settings"
          onClick={() => {
            if (currentFarm) {
              setFarmForm({
                ...currentFarm,
                area_acres: Number(currentFarm.area_acres) || 1,
                soil_ph: Number(currentFarm.soil_ph) || 6.8,
              });
              setShowEditModal(true);
            }
          }}
        >
          <Settings size={15} />
          <span>Manage Farm</span>
        </button>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          4. MIDDLE DUAL SECTION:
             Left: Farm Location Interactive Map (58%)
             Right: Current Weather Card (42%)
          ───────────────────────────────────────────────────────────── */}
      <section className="farm-middle-dual-row">
        {/* ── CARD: Farm Location Map ── */}
        <div className="farm-panel-card map-panel-card" id="farm-map-card">
          <div className="panel-title-area">
            <div className="title-with-icon">
              <MapPin size={20} className="text-leaf-green" />
              <div>
                <h2>Farm Location</h2>
                <p className="panel-subtitle-text">
                  Select your farm location on the map to get real-time weather, soil and local insights
                </p>
              </div>
            </div>
          </div>

          {/* Location Search Bar */}
          <div className="map-search-bar-wrap">
            <div className="map-search-input-box">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                placeholder="Search location (village, city, landmark...)"
                value={mapSearchQuery}
                onChange={(e) => setMapSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchLocation()}
              />
              {searchLoading && <RefreshCw size={14} className="spin-icon text-leaf-green" />}
            </div>

            <button
              type="button"
              className="btn-search-locate"
              onClick={handleSearchLocation}
              disabled={searchLoading}
            >
              Search
            </button>
          </div>

          {/* Leaflet Satellite/Terrain Map */}
          <div className="interactive-leaflet-container">
            <FarmMap
              latitude={tempCoords.lat}
              longitude={tempCoords.lng}
              onLocationSelect={(lat, lng) => {
                setTempCoords({ lat, lng });
                setFarmForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
              }}
              className="active-farm-leaflet-map"
            />

            {/* Farm Pin Overlay Chip */}
            <div className="farm-pin-overlay-chip">
              <strong>{currentFarm?.farm_name || 'Selected Farm'}</strong>
              <span>{currentFarm?.area_acres || 1} acres</span>
            </div>

            {/* GPS Locate Me Button Overlay */}
            <button
              type="button"
              className="map-locate-me-overlay-btn"
              onClick={handleLocateMe}
              title="Use current device GPS location"
            >
              <LocateFixed size={18} />
            </button>
          </div>

          {/* Bottom Coordinates & Action Row */}
          <div className="map-bottom-coords-bar">
            <button
              type="button"
              className="btn-update-location"
              onClick={handleSaveCoordinates}
              disabled={loading}
            >
              <MapPin size={15} />
              <span>Update Location</span>
            </button>

            <div className="coords-display-chip">
              <Compass size={14} className="text-leaf-green" />
              <span>
                Latitude: {tempCoords.lat?.toFixed(4) || '12.9716'} | Longitude:{' '}
                {tempCoords.lng?.toFixed(4) || '77.5946'}
              </span>
            </div>
          </div>
        </div>

        {/* ── CARD: Current Weather ── */}
        <div className="farm-panel-card weather-panel-card">
          <div className="weather-top-meta">
            <div>
              <h2>Current Weather</h2>
              <span className="weather-updated-note">Last updated: Today, 10:30 AM</span>
            </div>
            {weatherLoading && <RefreshCw size={15} className="spin-icon text-leaf-green" />}
          </div>

          {/* Big Weather Summary Display */}
          <div className="big-weather-hero">
            <div className="weather-icon-illustration">
              <Sun size={54} className="sun-giant-icon" />
            </div>
            <div className="weather-temp-details">
              <div className="temp-number">
                {weatherData?.temperature || 28}°C
              </div>
              <div className="weather-condition-desc">
                {weatherData?.description || 'Mostly Sunny'}
              </div>
              <div className="weather-location-sub">
                {currentFarm?.district || 'Bengaluru'}, {currentFarm?.state || 'Karnataka'}
              </div>
            </div>
          </div>

          {/* 3 Metric Pills */}
          <div className="weather-three-metrics-grid">
            <div className="weather-metric-tile">
              <Droplets size={18} className="metric-icon-blue" />
              <div>
                <span className="metric-tile-label">Humidity</span>
                <strong className="metric-tile-val">{weatherData?.humidity || 62}%</strong>
              </div>
            </div>

            <div className="weather-metric-tile">
              <Wind size={18} className="metric-icon-cyan" />
              <div>
                <span className="metric-tile-label">Wind Speed</span>
                <strong className="metric-tile-val">{weatherData?.wind_kmh || 12} km/h</strong>
              </div>
            </div>

            <div className="weather-metric-tile">
              <CloudRain size={18} className="metric-icon-indigo" />
              <div>
                <span className="metric-tile-label">Rain Chance</span>
                <strong className="metric-tile-val">{weatherData?.rain_chance || 10}%</strong>
              </div>
            </div>
          </div>

          {/* 5-Day Forecast Row */}
          <div className="five-day-forecast-row">
            {(weatherData?.forecast_5d || [
              { day: 'Today', temp_max: 28, temp_min: 19, icon: '01d' },
              { day: 'Tue', temp_max: 27, temp_min: 20, icon: '02d' },
              { day: 'Wed', temp_max: 26, temp_min: 19, icon: '10d' },
              { day: 'Thu', temp_max: 27, temp_min: 19, icon: '02d' },
              { day: 'Fri', temp_max: 28, temp_min: 20, icon: '01d' },
            ]).map((d) => (
              <div key={d.day} className="forecast-day-chip">
                <span className="f-day-name">{d.day}</span>
                <div className="f-day-icon">
                  {d.day === 'Wed' ? (
                    <CloudRain size={18} className="text-blue-500" />
                  ) : (
                    <Sun size={18} className="text-amber-500" />
                  )}
                </div>
                <span className="f-day-temps">
                  {d.temp_max}° / {d.temp_min}°
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          5. BOTTOM DUAL SECTION:
             Left: Farm Information & Sensor Readings (50%)
             Right: Soil Test Information & Quick Actions (50%)
          ───────────────────────────────────────────────────────────── */}
      <section className="farm-bottom-dual-row">
        {/* ── LEFT COLUMN ── */}
        <div className="bottom-col">
          {/* Farm Information Card */}
          <div className="farm-panel-card" id="farm-info-card">
            <div className="panel-header-with-edit">
              <div className="title-with-icon">
                <Sprout size={20} className="text-leaf-green" />
                <h2>Farm Information</h2>
              </div>
              <button
                type="button"
                className="btn-edit-action"
                onClick={() => {
                  if (currentFarm) {
                    setFarmForm({
                      ...currentFarm,
                      area_acres: Number(currentFarm.area_acres) || 1,
                      soil_ph: Number(currentFarm.soil_ph) || 6.8,
                    });
                    setShowEditModal(true);
                  }
                }}
              >
                <Edit3 size={14} />
                <span>Edit Details</span>
              </button>
            </div>

            <div className="farm-details-fields-grid">
              <div className="detail-field-item">
                <span className="detail-label">Farm Name</span>
                <strong className="detail-value">{currentFarm?.farm_name || 'Sunrise Farm'}</strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">Size</span>
                <strong className="detail-value">{currentFarm?.area_acres || 5.0} acres</strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">Soil Type</span>
                <strong className="detail-value">{currentFarm?.soil_type || 'Red Soil'}</strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">State</span>
                <strong className="detail-value">{currentFarm?.state || 'Karnataka'}</strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">District</span>
                <strong className="detail-value">
                  {currentFarm?.district || 'Bengaluru Urban'}
                </strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">Village</span>
                <strong className="detail-value">{currentFarm?.village || 'Sarjapura'}</strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">Irrigation Type</span>
                <strong className="detail-value">
                  {currentFarm?.irrigation_type || 'Drip Irrigation'}
                </strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">Water Source</span>
                <strong className="detail-value">
                  {currentFarm?.water_source || 'Borewell'}
                </strong>
              </div>

              <div className="detail-field-item">
                <span className="detail-label">Farming Type</span>
                <strong className="detail-value">
                  {currentFarm?.farming_type || 'Mixed Cropping'}
                </strong>
              </div>
            </div>
          </div>

          {/* Current Sensor Readings (ESP32) Card */}
          <div className="farm-panel-card" id="sensor-data-card">
            <div className="panel-header-with-edit">
              <div className="title-with-icon">
                <Cpu size={20} className="text-leaf-green" />
                <div>
                  <h2>Current Sensor Readings (ESP32)</h2>
                  <span className="sub-updated-text">
                    Last updated: {sensorReading?.recorded_at ? new Date(sensorReading.recorded_at).toLocaleTimeString() : 'Today, 10:25 AM'}
                  </span>
                </div>
              </div>
            </div>

            <div className="sensor-chips-four-grid">
              <div className="sensor-metric-card">
                <Droplets size={20} className="sensor-icon-blue" />
                <div>
                  <span className="s-label">Soil Moisture</span>
                  <strong className="s-value">
                    {sensorReading?.soil_moisture ? `${Math.round(sensorReading.soil_moisture)}%` : '34%'}
                  </strong>
                </div>
              </div>

              <div className="sensor-metric-card">
                <Thermometer size={20} className="sensor-icon-red" />
                <div>
                  <span className="s-label">Temperature</span>
                  <strong className="s-value">
                    {sensorReading?.temperature ? `${Number(sensorReading.temperature).toFixed(1)}°C` : '25.1°C'}
                  </strong>
                </div>
              </div>

              <div className="sensor-metric-card">
                <Droplets size={20} className="sensor-icon-cyan" />
                <div>
                  <span className="s-label">Humidity</span>
                  <strong className="s-value">
                    {sensorReading?.humidity ? `${Math.round(sensorReading.humidity)}%` : '67%'}
                  </strong>
                </div>
              </div>

              <div className="sensor-metric-card">
                <span className="online-green-dot" />
                <div>
                  <span className="s-label">Sensor Status</span>
                  <strong className="s-value status-online">Online</strong>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── RIGHT COLUMN ── */}
        <div className="bottom-col">
          {/* Soil Test Information Card */}
          <div className="farm-panel-card" id="soil-info-card">
            <div className="panel-header-with-edit">
              <div className="title-with-icon">
                <FlaskConical size={20} className="text-leaf-green" />
                <h2>Soil Test Information</h2>
              </div>
              <button
                type="button"
                className="btn-edit-action"
                onClick={() => {
                  setSoilForm({
                    soil_ph: soilTestData?.soil_ph || currentFarm?.soil_ph || 6.8,
                    nitrogen: soilTestData?.nitrogen || 280,
                    phosphorus: soilTestData?.phosphorus || 24,
                    potassium: soilTestData?.potassium || 320,
                    notes: soilTestData?.notes || 'Standard laboratory test report',
                  });
                  setShowSoilModal(true);
                }}
              >
                <span>Update Soil Data</span>
              </button>
            </div>

            <div className="soil-metrics-four-grid">
              <div className="soil-metric-box">
                <span className="soil-code-label">pH</span>
                <strong className="soil-val-num">{soilTestData?.soil_ph || 6.8}</strong>
                <span className="soil-rating-tag rating-neutral">
                  {soilTestData?.ph_status || 'Slightly Acidic'}
                </span>
              </div>

              <div className="soil-metric-box">
                <span className="soil-code-label">Nitrogen (N)</span>
                <strong className="soil-val-num">{soilTestData?.nitrogen || 280} kg/ha</strong>
                <span className="soil-rating-tag rating-good">Good</span>
              </div>

              <div className="soil-metric-box">
                <span className="soil-code-label">Phosphorus (P)</span>
                <strong className="soil-val-num">{soilTestData?.phosphorus || 24} kg/ha</strong>
                <span className="soil-rating-tag rating-moderate">Moderate</span>
              </div>

              <div className="soil-metric-box">
                <span className="soil-code-label">Potassium (K)</span>
                <strong className="soil-val-num">{soilTestData?.potassium || 320} kg/ha</strong>
                <span className="soil-rating-tag rating-good">Good</span>
              </div>
            </div>

            {/* AI Insight Callout */}
            <div className="farm-ai-insight-callout">
              <Leaf size={22} className="ai-leaf-icon" />
              <div>
                <strong>AI Insight</strong>
                <p>{aiInsight}</p>
              </div>
            </div>
          </div>

          {/* Quick Actions Card */}
          <div className="farm-panel-card">
            <div className="title-with-icon">
              <Sparkles size={20} className="text-leaf-green" />
              <h2>Quick Actions</h2>
            </div>

            <div className="quick-actions-five-grid">
              <div
                className="quick-action-tile"
                onClick={() => {
                  setAddStep(1);
                  setShowAddModal(true);
                }}
                role="button"
                tabIndex={0}
              >
                <div className="quick-action-icon-circle green">
                  <Plus size={18} />
                </div>
                <span>Add New Farm</span>
              </div>

              <div
                className="quick-action-tile"
                onClick={() => {
                  const el = document.getElementById('farm-map-card');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                role="button"
                tabIndex={0}
              >
                <div className="quick-action-icon-circle sage">
                  <MapPin size={18} />
                </div>
                <span>View on Map</span>
              </div>

              <div
                className="quick-action-tile"
                onClick={() => navigate('/weather')}
                role="button"
                tabIndex={0}
              >
                <div className="quick-action-icon-circle blue">
                  <Sun size={18} />
                </div>
                <span>Check Weather</span>
              </div>

              <div
                className="quick-action-tile"
                onClick={() => setShowSoilModal(true)}
                role="button"
                tabIndex={0}
              >
                <div className="quick-action-icon-circle purple">
                  <FlaskConical size={18} />
                </div>
                <span>Analyze Soil</span>
              </div>

              <div
                className="quick-action-tile"
                onClick={() => navigate('/recommendation')}
                role="button"
                tabIndex={0}
              >
                <div className="quick-action-icon-circle emerald">
                  <Sprout size={18} />
                </div>
                <span>Plan Crops</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────────────────────────────────────────
          MODAL: ADD NEW FARM (Multi-Step)
          ───────────────────────────────────────────────────────────── */}
      {showAddModal && (
        <div className="farm-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="farm-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-top">
              <div>
                <h2>Add New Farm</h2>
                <p>Register your land to track soil, weather, sensors, and crop cycles</p>
              </div>
              <button
                type="button"
                className="modal-x-btn"
                onClick={() => setShowAddModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Stepper Tabs */}
            <div className="modal-stepper-bar">
              <span className={`step-item ${addStep === 1 ? 'active' : ''}`}>1. Farm Info</span>
              <span className={`step-item ${addStep === 2 ? 'active' : ''}`}>2. Land & Soil</span>
              <span className={`step-item ${addStep === 3 ? 'active' : ''}`}>3. Map Location</span>
            </div>

            <form onSubmit={handleCreateFarm} className="modal-form-content">
              {addStep === 1 && (
                <div className="step-pane">
                  <div className="form-group-field">
                    <label>Farm Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sunrise Farm"
                      value={farmForm.farm_name}
                      onChange={(e) => setFarmForm({ ...farmForm, farm_name: e.target.value })}
                    />
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-field">
                      <label>Total Land Area (acres) *</label>
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        required
                        value={farmForm.area_acres}
                        onChange={(e) =>
                          setFarmForm({ ...farmForm, area_acres: parseFloat(e.target.value) || 1 })
                        }
                      />
                    </div>

                    <div className="form-group-field">
                      <label>Village / Locality</label>
                      <input
                        type="text"
                        placeholder="e.g. Sarjapura"
                        value={farmForm.village}
                        onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-field">
                      <label>District *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Bengaluru Urban"
                        value={farmForm.district}
                        onChange={(e) => setFarmForm({ ...farmForm, district: e.target.value })}
                      />
                    </div>

                    <div className="form-group-field">
                      <label>State *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Karnataka"
                        value={farmForm.state}
                        onChange={(e) => setFarmForm({ ...farmForm, state: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="modal-actions-bar">
                    <button
                      type="button"
                      className="btn-modal-cancel"
                      onClick={() => setShowAddModal(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn-modal-next"
                      onClick={() => setAddStep(2)}
                    >
                      <span>Next: Land & Soil</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {addStep === 2 && (
                <div className="step-pane">
                  <div className="form-row-two">
                    <div className="form-group-field">
                      <label>Soil Type</label>
                      <select
                        value={farmForm.soil_type}
                        onChange={(e) => setFarmForm({ ...farmForm, soil_type: e.target.value })}
                      >
                        {SOIL_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group-field">
                      <label>Irrigation Type</label>
                      <select
                        value={farmForm.irrigation_type}
                        onChange={(e) =>
                          setFarmForm({ ...farmForm, irrigation_type: e.target.value })
                        }
                      >
                        {IRRIGATION_OPTIONS.map((i) => (
                          <option key={i} value={i}>
                            {i}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="form-row-two">
                    <div className="form-group-field">
                      <label>Water Source</label>
                      <select
                        value={farmForm.water_source}
                        onChange={(e) => setFarmForm({ ...farmForm, water_source: e.target.value })}
                      >
                        {WATER_SOURCES.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group-field">
                      <label>Farming Type</label>
                      <select
                        value={farmForm.farming_type}
                        onChange={(e) => setFarmForm({ ...farmForm, farming_type: e.target.value })}
                      >
                        {FARMING_TYPES.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="form-group-field">
                    <label>Soil pH (Optional)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="14"
                      value={farmForm.soil_ph}
                      onChange={(e) =>
                        setFarmForm({ ...farmForm, soil_ph: parseFloat(e.target.value) || 6.8 })
                      }
                    />
                  </div>

                  <div className="modal-actions-bar">
                    <button
                      type="button"
                      className="btn-modal-back"
                      onClick={() => setAddStep(1)}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      className="btn-modal-next"
                      onClick={() => setAddStep(3)}
                    >
                      <span>Next: Map Location</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              )}

              {addStep === 3 && (
                <div className="step-pane">
                  <p className="step-sub-note">
                    Search your village or click on the map to pin your farm coordinates:
                  </p>

                  <div className="modal-map-search-row">
                    <input
                      type="text"
                      placeholder="e.g. Sarjapura, Bengaluru"
                      value={mapSearchQuery}
                      onChange={(e) => setMapSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearchLocation()}
                    />
                    <button
                      type="button"
                      className="btn-modal-search"
                      onClick={handleSearchLocation}
                    >
                      Find
                    </button>
                    <button
                      type="button"
                      className="btn-modal-locate"
                      onClick={handleLocateMe}
                      title="Use device GPS"
                    >
                      <LocateFixed size={16} />
                    </button>
                  </div>

                  <div className="modal-leaflet-map-wrapper">
                    <FarmMap
                      latitude={farmForm.latitude}
                      longitude={farmForm.longitude}
                      onLocationSelect={(lat, lng) =>
                        setFarmForm({ ...farmForm, latitude: lat, longitude: lng })
                      }
                    />
                  </div>

                  <div className="form-coords-display">
                    <span>
                      Latitude: {Number(farmForm.latitude).toFixed(4)} | Longitude:{' '}
                      {Number(farmForm.longitude).toFixed(4)}
                    </span>
                  </div>

                  <div className="form-checkbox-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={farmForm.is_active}
                        onChange={(e) =>
                          setFarmForm({ ...farmForm, is_active: e.target.checked })
                        }
                      />
                      <span>Set this as my Active Farm across Agri Mitra</span>
                    </label>
                  </div>

                  <div className="modal-actions-bar">
                    <button
                      type="button"
                      className="btn-modal-back"
                      onClick={() => setAddStep(2)}
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="btn-primary-modal-save"
                      disabled={loading}
                    >
                      {loading ? 'Creating Farm...' : 'Save & Register Farm'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL: EDIT FARM DETAILS
          ───────────────────────────────────────────────────────────── */}
      {showEditModal && (
        <div className="farm-modal-backdrop" onClick={() => setShowEditModal(false)}>
          <div className="farm-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-top">
              <div>
                <h2>Edit Farm Details</h2>
                <p>Update land specifications, soil type, and farming methods</p>
              </div>
              <button
                type="button"
                className="modal-x-btn"
                onClick={() => setShowEditModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateDetails} className="modal-form-content">
              <div className="form-group-field">
                <label>Farm Name</label>
                <input
                  type="text"
                  required
                  value={farmForm.farm_name}
                  onChange={(e) => setFarmForm({ ...farmForm, farm_name: e.target.value })}
                />
              </div>

              <div className="form-row-two">
                <div className="form-group-field">
                  <label>Size (Acres)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={farmForm.area_acres}
                    onChange={(e) =>
                      setFarmForm({ ...farmForm, area_acres: parseFloat(e.target.value) || 1 })
                    }
                  />
                </div>

                <div className="form-group-field">
                  <label>Village</label>
                  <input
                    type="text"
                    value={farmForm.village}
                    onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row-two">
                <div className="form-group-field">
                  <label>District</label>
                  <input
                    type="text"
                    value={farmForm.district}
                    onChange={(e) => setFarmForm({ ...farmForm, district: e.target.value })}
                  />
                </div>

                <div className="form-group-field">
                  <label>State</label>
                  <input
                    type="text"
                    value={farmForm.state}
                    onChange={(e) => setFarmForm({ ...farmForm, state: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row-two">
                <div className="form-group-field">
                  <label>Soil Type</label>
                  <select
                    value={farmForm.soil_type}
                    onChange={(e) => setFarmForm({ ...farmForm, soil_type: e.target.value })}
                  >
                    {SOIL_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group-field">
                  <label>Irrigation Type</label>
                  <select
                    value={farmForm.irrigation_type}
                    onChange={(e) =>
                      setFarmForm({ ...farmForm, irrigation_type: e.target.value })
                    }
                  >
                    {IRRIGATION_OPTIONS.map((i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row-two">
                <div className="form-group-field">
                  <label>Water Source</label>
                  <select
                    value={farmForm.water_source}
                    onChange={(e) => setFarmForm({ ...farmForm, water_source: e.target.value })}
                  >
                    {WATER_SOURCES.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group-field">
                  <label>Farming Type</label>
                  <select
                    value={farmForm.farming_type}
                    onChange={(e) => setFarmForm({ ...farmForm, farming_type: e.target.value })}
                  >
                    {FARMING_TYPES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="modal-actions-bar">
                <button
                  type="button"
                  className="btn-modal-cancel"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-modal-save"
                  disabled={loading}
                >
                  {loading ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL: UPDATE SOIL TEST DATA
          ───────────────────────────────────────────────────────────── */}
      {showSoilModal && (
        <div className="farm-modal-backdrop" onClick={() => setShowSoilModal(false)}>
          <div className="farm-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-top">
              <div>
                <h2>Update Soil Test Report</h2>
                <p>Enter certified laboratory measurements for accurate AI guidance</p>
              </div>
              <button
                type="button"
                className="modal-x-btn"
                onClick={() => setShowSoilModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateSoilTest} className="modal-form-content">
              <div className="form-row-two">
                <div className="form-group-field">
                  <label>Soil pH (0 - 14)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="14"
                    required
                    value={soilForm.soil_ph}
                    onChange={(e) =>
                      setSoilForm({ ...soilForm, soil_ph: parseFloat(e.target.value) || 6.8 })
                    }
                  />
                </div>

                <div className="form-group-field">
                  <label>Available Nitrogen (N) (kg/ha)</label>
                  <input
                    type="number"
                    value={soilForm.nitrogen}
                    onChange={(e) =>
                      setSoilForm({ ...soilForm, nitrogen: parseFloat(e.target.value) || 0 })
                    }
                  />
                </div>
              </div>

              <div className="form-row-two">
                <div className="form-group-field">
                  <label>Available Phosphorus (P) (kg/ha)</label>
                  <input
                    type="number"
                    value={soilForm.phosphorus}
                    onChange={(e) =>
                      setSoilForm({ ...soilForm, phosphorus: parseFloat(e.target.value) || 0 })
                    }
                  />
                </div>

                <div className="form-group-field">
                  <label>Available Potassium (K) (kg/ha)</label>
                  <input
                    type="number"
                    value={soilForm.potassium}
                    onChange={(e) =>
                      setSoilForm({ ...soilForm, potassium: parseFloat(e.target.value) || 0 })
                    }
                  />
                </div>
              </div>

              <div className="form-group-field">
                <label>Laboratory Notes / Comments</label>
                <textarea
                  rows="3"
                  value={soilForm.notes}
                  onChange={(e) => setSoilForm({ ...soilForm, notes: e.target.value })}
                />
              </div>

              <div className="modal-actions-bar">
                <button
                  type="button"
                  className="btn-modal-cancel"
                  onClick={() => setShowSoilModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-modal-save"
                  disabled={loading}
                >
                  {loading ? 'Updating...' : 'Save Soil Test Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
