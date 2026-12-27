import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sprout,
  Droplets,
  Cpu,
  Calendar,
  CloudSun,
  Store,
  ChevronRight,
  ChevronDown,
  Search,
  Bell,
  Check,
  Clock,
  ArrowRight,
  MapPin,
  TrendingUp,
  Sun,
  CloudRain,
  Wind,
  X,
  Send,
} from 'lucide-react';

import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useFarm } from '../../context/FarmContext';
import farmerMascot from '../../assets/farmer_mascot.jpg';
import { safeCropPhoto } from '../../utils/cropPhotos';
import './NewDashboard.css';

// Realistic High-Aesthetic Crop Photography
const CROP_PHOTOS = {
  wheat: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=600&q=80',
  mustard: '/assets/crops/mustard.png',
  tomato: 'https://images.unsplash.com/photo-1592841200221-a6898f307baa?auto=format&fit=crop&w=600&q=80',
  rice: '/assets/crops/rice.jpg',
  maize: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=600&q=80',
  kidneybeans: '/assets/crops/kidneybeans.png',
  pigeonpeas: '/assets/crops/pigeonpeas.jpg',
  mothbeans: '/assets/crops/mothbeans.jpg',
  mungbean: '/assets/crops/mungbean.jpg',
  blackgram: '/assets/crops/blackgram.jpg',
  coconut: '/assets/crops/coconut.jpg',
  cotton: '/assets/crops/cotton.png',
  groundnut: '/assets/crops/groundnut.png',
  ragi: '/assets/crops/ragi.png',
};

// Friendly Indian Farmer Mascot Artwork URL
const FARMER_AVATAR = farmerMascot;

// Cute Sprout Mascot SVG Component
function AgriMitraMascotSVG({ size = 48, withBulb = false, style = {} }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'inline-block', verticalAlign: 'middle', ...style }}
    >
      {/* Lightbulb if requested */}
      {withBulb && (
        <g transform="translate(68, 8) scale(0.65)">
          <path d="M15 0C6.7 0 0 6.7 0 15C0 20.2 2.7 24.8 6.8 27.5V32H23.2V27.5C27.3 24.8 30 20.2 30 15C30 6.7 23.3 0 15 0Z" fill="#F59E0B" />
          <rect x="9" y="34" width="12" height="4" rx="2" fill="#D97706" />
          <path d="M12 40H18" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          <circle cx="15" cy="15" r="5" fill="#FEF3C7" />
        </g>
      )}

      {/* Head Leaves */}
      <path
        d="M50 32C46 16 30 14 30 14C30 14 36 28 48 33"
        fill="#22C55E"
        stroke="#15803D"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M50 30C55 12 72 10 72 10C72 10 66 26 52 32"
        fill="#4ADE80"
        stroke="#15803D"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sprout Head / Body */}
      <ellipse cx="50" cy="58" rx="28" ry="25" fill="#86EFAC" stroke="#16A34A" strokeWidth="3" />
      {/* Soft Rosy Cheeks */}
      <circle cx="34" cy="62" r="5.5" fill="#FCA5A5" opacity="0.6" />
      <circle cx="66" cy="62" r="5.5" fill="#FCA5A5" opacity="0.6" />

      {/* Cute Big Eyes */}
      <ellipse cx="39" cy="54" rx="4.5" ry="6" fill="#064E3B" />
      <circle cx="37.5" cy="52" r="2" fill="#FFFFFF" />
      <ellipse cx="61" cy="54" rx="4.5" ry="6" fill="#064E3B" />
      <circle cx="59.5" cy="52" r="2" fill="#FFFFFF" />

      {/* Sweet Smile */}
      <path d="M44 65C46 68 54 68 56 65" stroke="#064E3B" strokeWidth="2.8" strokeLinecap="round" />

      {/* Little Hands */}
      <path d="M22 62C16 65 14 70 18 73C22 75 25 69 25 66" fill="#86EFAC" stroke="#16A34A" strokeWidth="2" />
      <path d="M78 62C84 60 88 54 84 51C80 49 76 56 75 62" fill="#86EFAC" stroke="#16A34A" strokeWidth="2" />

      {/* Soil base */}
      <ellipse cx="50" cy="85" rx="34" ry="7" fill="#78350F" opacity="0.85" />
      <ellipse cx="50" cy="84" rx="28" ry="4.5" fill="#92400E" />
    </svg>
  );
}

export default function NewDashboard() {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const { activeFarm: ctxActiveFarm, selectFarm: ctxSelectFarm } = useFarm();

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Dropdown states
  const [showFarmDropdown, setShowFarmDropdown] = useState(false);
  const [selectedFarmId, setSelectedFarmId] = useState('');

  // Live ticking time state
  const [currentTime, setCurrentTime] = useState(new Date());

  // Interactive Task List State
  const [tasksList, setTasksList] = useState([]);

  // Interactive Soil Moisture Chart Tooltip
  const [activeTooltipIndex, setActiveTooltipIndex] = useState(6);

  // Quick Chat Modal State
  const [showChatModal, setShowChatModal] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: "Namaste! I'm Agri Mitra, your smart farming companion. I'm connected to your active farm and live sensors. How can I help you today?",
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Live real-time clock tick
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Dashboard Summary Data
  const loadDashboard = useCallback(async (farmIdToLoad = '') => {
    try {
      setLoading(true);
      const params = farmIdToLoad ? { farm_id: farmIdToLoad } : {};
      const res = await api.get('/dashboard/summary', { params });
      const data = res.data || {};

      setDashboardData(data);
      if (data.tasks?.items) {
        setTasksList(data.tasks.items);
      }

      const activeFarm = data.selected_farm;
      if (activeFarm && activeFarm.id) {
        setSelectedFarmId(String(activeFarm.id));
        if (ctxSelectFarm && !ctxActiveFarm?.id) {
          ctxSelectFarm(activeFarm);
        }
      }
    } catch (err) {
      console.error('Error loading dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [ctxActiveFarm?.id, ctxSelectFarm]);

  useEffect(() => {
    if (ctxActiveFarm?.id) {
      setSelectedFarmId(String(ctxActiveFarm.id));
      loadDashboard(ctxActiveFarm.id);
    } else {
      loadDashboard();
    }
  }, [ctxActiveFarm?.id, loadDashboard]);

  // Handle switching farm from hero dropdown
  const handleSelectFarm = (farm) => {
    setShowFarmDropdown(false);
    if (!farm || !farm.id) return;
    setSelectedFarmId(String(farm.id));
    if (ctxSelectFarm) {
      ctxSelectFarm(farm);
    }
    loadDashboard(farm.id);
  };

  // Toggle task checkbox
  const handleToggleTask = async (taskId) => {
    setTasksList((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const nextStatus = t.status === 'completed' ? 'pending' : 'completed';
          return { ...t, status: nextStatus };
        }
        return t;
      })
    );

    try {
      await api.post(`/dashboard/tasks/${taskId}/toggle`);
    } catch (err) {
      console.warn('Task toggle API notification:', err);
    }
  };

  // Handle Quick Chat submit
  const handleSendChat = async (e) => {
    e?.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const userText = chatInput.trim();
    setChatMessages((prev) => [...prev, { sender: 'user', text: userText }]);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await api.post('/ai/ask', {
        prompt: userText,
        farm_id: selectedFarmId || undefined,
        language: 'en',
      });
      const reply = res.data?.answer || "I've noted that! For optimal crop health, ensure soil moisture remains within 50% - 80% and monitor after upcoming rain.";
      setChatMessages((prev) => [...prev, { sender: 'bot', text: reply }]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: currentFarm
            ? `I am monitoring ${currentFarm.farm_name}. Based on real telemetry and weather conditions, feel free to ask about irrigation, fertilization, or pest management.`
            : "Agri Mitra AI is online and ready to assist you. Select your farm to get personalized advisories.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // Format current date: "Mon, 26 May 2025"
  const formattedDate = useMemo(() => {
    return currentTime.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [currentTime]);

  // Format current time: "07:24 AM"
  const formattedTime = useMemo(() => {
    return currentTime.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }, [currentTime]);

  // Dynamic greeting based on time of day
  const greeting = useMemo(() => {
    const hr = currentTime.getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  }, [currentTime]);

  // Derived state from backend
  const user = dashboardData?.user || authUser || { full_name: 'Farmer', first_name: 'Farmer' };
  const currentFarm = dashboardData?.selected_farm || ctxActiveFarm;
  const farmsList = dashboardData?.farms || [];
  const summary = dashboardData?.summary || {
    active_crops: 0,
    active_crops_change: '0 active',
    growth_stage_count: 0,
  };
  const sensor = dashboardData?.sensor || {
    soil_moisture: null,
    moisture_status: 'No Sensor',
    status: 'Offline',
    last_reading_time: 'Awaiting data',
  };
  const weather = dashboardData?.weather || {
    location: currentFarm?.full_location || currentFarm?.district || 'Karnataka, India',
    temperature: 28,
    description: 'Partly Cloudy',
    feels_like: 29,
    humidity: 60,
    rain_chance: 10,
    wind_speed: 10,
    uv_index: 'Moderate',
    forecast_5day: [],
  };
  const aiInsight = dashboardData?.ai_insight || {
    headline: `Agri Mitra's Insight for ${currentFarm?.farm_name || 'Your Farm'}`,
    message: currentFarm
      ? `Field telemetry active for ${currentFarm.farm_name}. Add your crop cycle to receive stage-specific advisories.`
      : 'Select or add your farm to unlock personalized weather insights, IoT telemetry, and crop guidance.',
    evidence: [
      currentFarm?.full_location ? `Location: ${currentFarm.full_location}` : 'No farm selected',
    ],
  };

  const sensorHistory = useMemo(() => {
    return dashboardData?.sensor_history || [];
  }, [dashboardData]);

  const activeCrops = dashboardData?.crops || [];
  const mandiPrices = dashboardData?.mandi_prices || [];

  // Weather icon emoji derivation
  const weatherEmoji = useMemo(() => {
    const desc = (weather?.description || '').toLowerCase();
    const icon = (weather?.icon || '').toLowerCase();
    if (desc.includes('rain') || desc.includes('drizzle') || icon.includes('10') || icon.includes('09')) return '🌧️';
    if (desc.includes('thunder') || icon.includes('11')) return '⛈️';
    if (desc.includes('cloud') || desc.includes('overcast') || icon.includes('02') || icon.includes('03') || icon.includes('04')) return '⛅';
    if (desc.includes('snow') || icon.includes('13')) return '❄️';
    return '☀️';
  }, [weather?.description, weather?.icon]);

  // Farm display label
  const farmDisplayName = currentFarm?.display_title || currentFarm?.farm_name || 'Select Farm';

  // SVG Chart Dimensions & Coordinate Math for Soil Moisture
  const svgWidth = 520;
  const svgHeight = 180;
  const paddingLeft = 38;
  const paddingRight = 85;
  const paddingTop = 15;
  const paddingBottom = 28;

  const chartAreaWidth = svgWidth - paddingLeft - paddingRight;
  const chartAreaHeight = svgHeight - paddingTop - paddingBottom;

  const getChartX = useCallback(
    (idx) => paddingLeft + (idx / Math.max(1, sensorHistory.length - 1)) * chartAreaWidth,
    [chartAreaWidth, sensorHistory.length]
  );
  const getChartY = useCallback(
    (val) => paddingTop + (1 - val / 100) * chartAreaHeight,
    [chartAreaHeight]
  );

  // Build SVG path
  const curvePath = useMemo(() => {
    if (!sensorHistory.length) return '';
    return sensorHistory.reduce((acc, point, idx) => {
      const x = getChartX(idx);
      const y = getChartY(point.moisture);
      if (idx === 0) return `M ${x} ${y}`;
      const prevX = getChartX(idx - 1);
      const prevY = getChartY(sensorHistory[idx - 1].moisture);
      const cpX1 = prevX + (x - prevX) / 2;
      const cpY1 = prevY;
      const cpX2 = prevX + (x - prevX) / 2;
      const cpY2 = y;
      return `${acc} C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${x} ${y}`;
    }, '');
  }, [sensorHistory, getChartX, getChartY]);

  if (loading && !dashboardData) {
    return (
      <div className="am-dashboard-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
        <div style={{ textAlign: 'center' }}>
          <AgriMitraMascotSVG size={64} />
          <h3 style={{ color: '#07331e', marginTop: '16px', fontSize: '18px' }}>Loading your smart farming control centre...</h3>
          <p style={{ color: '#587161', fontSize: '13px' }}>Syncing soil sensors, weather telemetry, and field milestones</p>
        </div>
      </div>
    );
  }

  return (
    <div className="am-dashboard-page">
      {/* =====================================================================
          1. TOP UTILITY BAR (Search, Notification Bell, Profile)
          ===================================================================== */}
      <div className="am-top-utility">
        <label className="am-search-bar">
          <Search size={16} color="var(--am-text-muted)" />
          <input type="text" placeholder="Search..." aria-label="Search dashboard" />
        </label>

        <button
          type="button"
          className="am-icon-badge-btn"
          aria-label="Notifications"
          onClick={() => navigate('/calendar')}
        >
          <Bell size={18} />
          <span className="am-badge-counter">3</span>
        </button>

        <div className="am-user-profile-pill" onClick={() => navigate('/farm')}>
          <img src={FARMER_AVATAR} alt="User" className="am-user-avatar" />
          <span className="am-user-name">{user?.full_name || 'Farmer'}</span>
          <ChevronDown size={14} color="var(--am-text-muted)" />
        </div>
      </div>

      {/* =====================================================================
          2. HERO BANNER & WELCOME HEADER
          ===================================================================== */}
      <div className="am-hero-banner">
        {/* Left: Greeting & Farm Selector */}
        <div className="am-hero-left">
          <h1 className="am-hero-title">
            {greeting}, {user?.first_name || 'Farmer'}! 👋
          </h1>
          <p className="am-hero-subtitle">
            Here's what's happening on your farm today.
          </p>

          <div
            className="am-farm-selector-pill"
            onClick={() => setShowFarmDropdown(!showFarmDropdown)}
          >
            <MapPin size={16} color="#15803d" />
            <span>{farmDisplayName}</span>
            <ChevronDown size={14} color="#15803d" />

            {showFarmDropdown && (
              <div className="am-farm-dropdown-menu" onClick={(e) => e.stopPropagation()}>
                {farmsList.length > 0 ? (
                  farmsList.map((f) => (
                    <div
                      key={f.id}
                      className={`am-farm-dropdown-item ${String(f.id) === String(selectedFarmId) ? 'active' : ''}`}
                      onClick={() => handleSelectFarm(f)}
                    >
                      <span>{f.display_title || f.farm_name || `Farm #${f.id}`}</span>
                      {String(f.id) === String(selectedFarmId) && <Check size={14} />}
                    </div>
                  ))
                ) : (
                  <div className="am-farm-dropdown-item active">
                    <span>{currentFarm?.farm_name || 'My Farm'}</span>
                    <Check size={14} />
                  </div>
                )}
                <div
                  className="am-farm-dropdown-item"
                  style={{ borderTop: '1px solid #f1f5f9', color: '#15803d' }}
                  onClick={() => navigate('/farm')}
                >
                  <span>+ Manage Farms</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center: Friendly Indian Farmer Illustration & Slogan */}
        <div className="am-hero-center">
          <div className="am-slogan-card">
            <span>Healthy Soil</span>
            <span>Happy Crops</span>
            <span>Prosperous Farmers 🌱</span>
          </div>

          <div className="am-farmer-avatar-wrap">
            <img src={FARMER_AVATAR} alt="Indian Farmer" className="am-farmer-avatar-img" />
          </div>
        </div>

        {/* Right: Date & Time Card */}
        <div className="am-hero-date-card">
          <div className="am-hero-date-text">{formattedDate}</div>
          <div className="am-hero-time-row">
            <span className="am-hero-time-digits">{formattedTime}</span>
            <Sun size={24} className="am-hero-time-sun" />
          </div>
          <p className="am-hero-quote">
            "Good farming today for a better tomorrow!"
          </p>
        </div>
      </div>

      {/* =====================================================================
          3. FOUR MAIN KPI SUMMARY CARDS
          ===================================================================== */}
      <div className="am-kpi-grid">
        {/* Card 1: Active Crops */}
        <Link to="/crop-monitor" className="am-kpi-card">
          <div className="am-kpi-icon-container am-kpi-icon-green">
            <Sprout size={26} strokeWidth={2.2} />
          </div>
          <div className="am-kpi-content">
            <span className="am-kpi-label">Active Crops</span>
            <div className="am-kpi-value-row">
              <span className="am-kpi-value">{summary.active_crops ?? 0}</span>
              <span className="am-kpi-badge am-badge-green">
                <TrendingUp size={12} /> {summary.active_crops_change || `${summary.active_crops ?? 0} active`}
              </span>
            </div>
            <div className="am-kpi-subtext-row">
              <span>{summary.growth_stage_count ?? 0} in growth stage</span>
              <ArrowRight size={14} className="am-kpi-arrow" />
            </div>
          </div>
        </Link>

        {/* Card 2: Soil Moisture */}
        <Link to="/farm" className="am-kpi-card">
          <div className="am-kpi-icon-container am-kpi-icon-blue">
            <Droplets size={26} strokeWidth={2.2} />
          </div>
          <div className="am-kpi-content">
            <span className="am-kpi-label">Soil Moisture</span>
            <div className="am-kpi-value-row">
              <span className="am-kpi-value">
                {sensor.soil_moisture !== null && sensor.soil_moisture !== undefined
                  ? `${Math.round(sensor.soil_moisture)}%`
                  : 'No Data'}
              </span>
              <span className="am-kpi-badge am-badge-green">
                {sensor.moisture_status || 'No Sensor'}
              </span>
            </div>
            <div className="am-kpi-subtext-row">
              <span>Last reading: {sensor.last_reading_time || 'Awaiting reading'}</span>
              <ArrowRight size={14} className="am-kpi-arrow" />
            </div>
          </div>
        </Link>

        {/* Card 3: Arduino / ESP32 */}
        <Link to="/farm" className="am-kpi-card">
          <div className="am-kpi-icon-container am-kpi-icon-purple">
            <Cpu size={26} strokeWidth={2.2} />
          </div>
          <div className="am-kpi-content">
            <span className="am-kpi-label">Arduino / ESP32</span>
            <div className="am-kpi-value-row">
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '18px',
                  fontWeight: 800,
                  color: sensor.status === 'Online' ? '#15803d' : '#d97706',
                }}
              >
                <span
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '50%',
                    backgroundColor: sensor.status === 'Online' ? '#22c55e' : '#f59e0b',
                    boxShadow: sensor.status === 'Online' ? '0 0 8px rgba(34, 197, 94, 0.6)' : 'none',
                  }}
                />
                {sensor.status || 'Offline'}
              </span>
            </div>
            <div className="am-kpi-subtext-row">
              <span>Last data: {sensor.last_reading_time || 'Offline'}</span>
              <ArrowRight size={14} className="am-kpi-arrow" />
            </div>
          </div>
        </Link>

        {/* Card 4: Today's Tasks */}
        <Link to="/calendar" className="am-kpi-card">
          <div className="am-kpi-icon-container am-kpi-icon-orange">
            <Calendar size={26} strokeWidth={2.2} />
          </div>
          <div className="am-kpi-content">
            <span className="am-kpi-label">Today's Tasks</span>
            <div className="am-kpi-value-row">
              <span className="am-kpi-value">
                {tasksList.filter((t) => t.status !== 'completed').length}
              </span>
            </div>
            <div className="am-kpi-subtext-row">
              <span>
                {tasksList.filter((t) => t.status === 'completed').length} completed
              </span>
              <ArrowRight size={14} className="am-kpi-arrow" />
            </div>
          </div>
        </Link>
      </div>

      {/* =====================================================================
          4. ROW 2: WEATHER AT YOUR FARM & AGRI MITRA'S INSIGHT FOR YOU
          ===================================================================== */}
      <div className="am-two-column-grid">
        {/* Weather Card */}
        <div className="am-section-card">
          <div className="am-card-header">
            <div className="am-card-header-left">
              <div className="am-card-icon-pill" style={{ background: '#e0f2fe', color: '#0284c7' }}>
                <CloudSun size={20} />
              </div>
              <div className="am-card-title-group">
                <h3>Weather at Your Farm</h3>
                <span>{weather.location || currentFarm?.full_location || 'Farm Location'}</span>
              </div>
            </div>
            <Link to="/weather" className="am-card-action-link">
              View Forecast <ArrowRight size={13} />
            </Link>
          </div>

          {/* Main Weather Metric Row */}
          <div className="am-weather-main-row">
            <div className="am-weather-temp-badge">
              <span className="am-weather-icon-art">{weatherEmoji}</span>
              <div>
                <div className="am-weather-digits">
                  {weather.temperature != null ? `${Math.round(weather.temperature)}°C` : '--'}
                </div>
                <div className="am-weather-desc">
                  {weather.description || 'Clear Sky'}
                </div>
                <div className="am-weather-feels">
                  {weather.feels_like != null ? `Feels like ${Math.round(weather.feels_like)}°C` : ''}
                </div>
              </div>
            </div>

            <div className="am-weather-stats-chips">
              <div className="am-weather-stat-chip">
                <span className="am-stat-chip-top">
                  <Droplets size={12} color="#0284c7" /> Humidity
                </span>
                <span className="am-stat-chip-val">{weather.humidity != null ? `${weather.humidity}%` : '--'}</span>
              </div>

              <div className="am-weather-stat-chip">
                <span className="am-stat-chip-top">
                  <CloudRain size={12} color="#2563eb" /> Rain Chance
                </span>
                <span className="am-stat-chip-val">{weather.rain_chance != null ? `${weather.rain_chance}%` : '0%'}</span>
              </div>

              <div className="am-weather-stat-chip">
                <span className="am-stat-chip-top">
                  <Wind size={12} color="#64748b" /> Wind
                </span>
                <span className="am-stat-chip-val">{weather.wind_speed != null ? `${weather.wind_speed} km/h` : '--'}</span>
              </div>

              <div className="am-weather-stat-chip">
                <span className="am-stat-chip-top">
                  <Sun size={12} color="#f59e0b" /> UV Index
                </span>
                <span className="am-stat-chip-val">{weather.uv_index || 'Moderate'}</span>
              </div>
            </div>
          </div>

          {/* 5-Day Forecast Row */}
          <div className="am-forecast-strip">
            {(weather.forecast_5day || []).map((fc, i) => (
              <div key={i} className="am-forecast-day-card">
                <span className="am-forecast-day-title">{fc.day}</span>
                <span className="am-forecast-day-icon">{fc.icon || '☀️'}</span>
                <span className="am-forecast-day-temps">
                  {fc.max}° / {fc.min}°
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Agri Mitra's Insight for You Card */}
        <div className="am-section-card am-card-insight">
          <div className="am-card-header">
            <div className="am-card-header-left">
              <AgriMitraMascotSVG size={36} />
              <div className="am-card-title-group">
                <h3>{aiInsight.headline}</h3>
                <span>AI Grounded Guidance</span>
              </div>
            </div>
            <Link to="/ai-assistant" className="am-card-action-link" style={{ color: '#15803d' }}>
              View More <ArrowRight size={13} />
            </Link>
          </div>

          <div className="am-insight-container">
            <div className="am-insight-left">
              <div className="am-insight-speech-bubble">
                {aiInsight.message}
              </div>

              <div className="am-evidence-list">
                {(aiInsight.evidence || []).map((ev, i) => (
                  <div key={i} className="am-evidence-item">
                    <span className="am-check-circle-green">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>{ev}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="am-insight-art-right">
              <AgriMitraMascotSVG size={96} withBulb={true} className="am-lightbulb-mascot" />
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          5. ROW 3: SOIL MOISTURE TREND & TODAY'S FARMING TASKS
          ===================================================================== */}
      <div className="am-two-column-grid">
        {/* Soil Moisture Trend Card */}
        <div className="am-section-card">
          <div className="am-card-header">
            <div className="am-card-header-left">
              <div className="am-card-icon-pill" style={{ background: '#e0f2fe', color: '#0284c7' }}>
                <Droplets size={20} />
              </div>
              <div className="am-card-title-group">
                <h3>Soil Moisture Trend</h3>
                <span>Live root-zone monitoring</span>
              </div>
            </div>
            <select className="am-chart-dropdown" defaultValue="7">
              <option value="7">Last 7 Days</option>
              <option value="14">Last 14 Days</option>
              <option value="30">Last 30 Days</option>
            </select>
          </div>

          {/* SVG Multi-Zone Moisture Chart */}
          <div className="am-moisture-chart-wrap">
            {sensorHistory.length > 0 ? (
              <svg
                className="am-chart-svg"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                preserveAspectRatio="none"
              >
                {/* Moisture Colored Bands */}
                {/* Wet (> 80%) */}
                <rect
                  x={paddingLeft}
                  y={getChartY(100)}
                  width={chartAreaWidth}
                  height={getChartY(80) - getChartY(100)}
                  fill="#e0f2fe"
                  opacity="0.45"
                />
                <text x={svgWidth - 10} y={getChartY(90)} textAnchor="end" className="am-zone-label">
                  Wet (&gt; 80%)
                </text>

                {/* Good (50 - 80%) */}
                <rect
                  x={paddingLeft}
                  y={getChartY(80)}
                  width={chartAreaWidth}
                  height={getChartY(50) - getChartY(80)}
                  fill="#dcfce7"
                  opacity="0.45"
                />
                <text x={svgWidth - 10} y={getChartY(65)} textAnchor="end" className="am-zone-label">
                  Good (50 - 80%)
                </text>

                {/* Low (30 - 50%) */}
                <rect
                  x={paddingLeft}
                  y={getChartY(50)}
                  width={chartAreaWidth}
                  height={getChartY(30) - getChartY(50)}
                  fill="#fef3c7"
                  opacity="0.45"
                />
                <text x={svgWidth - 10} y={getChartY(40)} textAnchor="end" className="am-zone-label">
                  Low (30 - 50%)
                </text>

                {/* Dry (< 30%) */}
                <rect
                  x={paddingLeft}
                  y={getChartY(30)}
                  width={chartAreaWidth}
                  height={getChartY(0) - getChartY(30)}
                  fill="#fee2e2"
                  opacity="0.45"
                />
                <text x={svgWidth - 10} y={getChartY(15)} textAnchor="end" className="am-zone-label">
                  Dry (&lt; 30%)
                </text>

                {/* Horizontal grid lines & Y-Axis labels */}
                {[100, 75, 50, 25, 0].map((val) => (
                  <g key={val}>
                    <line
                      x1={paddingLeft}
                      y1={getChartY(val)}
                      x2={svgWidth - paddingRight}
                      y2={getChartY(val)}
                      stroke="#e2e8f0"
                      strokeDasharray="3,3"
                    />
                    <text
                      x={paddingLeft - 8}
                      y={getChartY(val) + 4}
                      textAnchor="end"
                      className="am-grid-axis-text"
                    >
                      {val}%
                    </text>
                  </g>
                ))}

                {/* Trend Curve Line */}
                <path d={curvePath} className="am-curve-line" />

                {/* Data points & X-Axis labels */}
                {sensorHistory.map((pt, idx) => {
                  const cx = getChartX(idx);
                  const cy = getChartY(pt.moisture);
                  return (
                    <g key={idx}>
                      <circle
                        cx={cx}
                        cy={cy}
                        className="am-curve-dot"
                        onMouseEnter={() => setActiveTooltipIndex(idx)}
                      />
                      <text
                        x={cx}
                        y={svgHeight - 6}
                        textAnchor="middle"
                        className="am-grid-axis-text"
                      >
                        {pt.date}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '180px', color: '#64748b', fontSize: '13px', textAlign: 'center', padding: '20px' }}>
                <Droplets size={32} color="#0284c7" style={{ marginBottom: '8px', opacity: 0.7 }} />
                <span style={{ fontWeight: 600, color: '#334155' }}>No Moisture History for {currentFarm?.farm_name || 'this Farm'}</span>
                <span style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                  Connect your Arduino or ESP32 hardware sensor to record real-time 7-day soil moisture trends.
                </span>
              </div>
            )}

            {/* Interactive Pin Tooltip */}
            {sensorHistory.length > 0 && sensorHistory[activeTooltipIndex] && (
              <div
                className="am-chart-tooltip-pin"
                style={{
                  left: `${(getChartX(activeTooltipIndex) / svgWidth) * 100}%`,
                  top: `${(getChartY(sensorHistory[activeTooltipIndex].moisture) / svgHeight) * 100 - 18}%`,
                  transform: 'translate(-50%, -100%)',
                }}
              >
                {sensorHistory[activeTooltipIndex].tooltip ||
                  `${sensorHistory[activeTooltipIndex].moisture}% | ${sensorHistory[activeTooltipIndex].date}`}
              </div>
            )}
          </div>
        </div>

        {/* Today's Farming Tasks Card */}
        <div className="am-section-card">
          <div className="am-card-header">
            <div className="am-card-header-left">
              <div className="am-card-icon-pill" style={{ background: '#dcfce7', color: '#15803d' }}>
                <Sprout size={20} />
              </div>
              <div className="am-card-title-group">
                <h3>Today's Farming Tasks</h3>
                <span>Priority field activities</span>
              </div>
            </div>
            <Link to="/calendar" className="am-card-action-link">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          <div className="am-task-list">
            {tasksList.length > 0 ? (
              tasksList.map((task) => {
                const isDone = task.status === 'completed';
                return (
                  <div
                    key={task.id}
                    className={`am-task-item ${isDone ? 'is-completed' : ''}`}
                    onClick={() => handleToggleTask(task.id)}
                  >
                    <div className="am-task-left-group">
                      <div
                        className={`am-checkbox-custom ${isDone ? 'checked' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleTask(task.id);
                        }}
                      >
                        {isDone && <Check size={12} strokeWidth={3} />}
                      </div>

                      <div
                        className={`am-task-category-icon ${
                          task.category === 'sensor'
                            ? 'am-cat-icon-wheat'
                            : task.category === 'weeds'
                            ? 'am-cat-icon-weeds'
                            : 'am-cat-icon-fertilizer'
                        }`}
                      >
                        {task.category === 'sensor' ? '🌾' : task.category === 'weeds' ? '🌱' : '🧴'}
                      </div>

                      <div className="am-task-text-group">
                        <h4>{task.title}</h4>
                        <span>{task.field_info}</span>
                      </div>
                    </div>

                    <div className="am-task-right-group">
                      <span className="am-task-time">
                        <Clock size={12} /> {task.time}
                      </span>
                      <span className={isDone ? 'am-pill-completed' : 'am-pill-pending'}>
                        {isDone ? 'Completed' : 'Pending'}
                      </span>
                      <ChevronRight size={14} color="var(--am-text-muted)" />
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{ padding: '28px 16px', textAlign: 'center', background: '#f8fafc', borderRadius: '10px' }}>
                <p style={{ margin: '0 0 10px', fontSize: '13px', color: '#64748b' }}>
                  No field activities scheduled for today on {currentFarm?.farm_name || 'this farm'}.
                </p>
                <Link to="/calendar" className="am-card-action-link" style={{ display: 'inline-flex' }}>
                  + Schedule Task in Calendar <ArrowRight size={12} style={{ marginLeft: '4px' }} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================================
          6. ROW 4: MY ACTIVE CROPS & LATEST MANDI PRICES
          ===================================================================== */}
      <div className="am-two-column-grid">
        {/* My Active Crops Card */}
        <div className="am-section-card">
          <div className="am-card-header">
            <div className="am-card-header-left">
              <div className="am-card-icon-pill" style={{ background: '#dcfce7', color: '#15803d' }}>
                <Sprout size={20} />
              </div>
              <div className="am-card-title-group">
                <h3>My Active Crops</h3>
                <span>Growth cycle progress</span>
              </div>
            </div>
            <Link to="/crop-monitor" className="am-card-action-link">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          <div className="am-crops-cards-row">
            {activeCrops.length > 0 ? (
              activeCrops.map((crop) => (
                <div key={crop.id} className="am-crop-card">
                  <div className="am-crop-photo-wrap">
                    <img
                      src={crop.image_url || safeCropPhoto(crop.crop_name) || CROP_PHOTOS.rice}
                      alt={crop.crop_name}
                      className="am-crop-photo"
                    />
                    <span className="am-crop-stage-badge">{crop.stage}</span>
                  </div>
                  <div className="am-crop-body">
                    <h4 className="am-crop-name">{crop.crop_name}</h4>
                    <span className="am-crop-progress-label">{crop.day_progress}</span>
                    <div className="am-crop-progress-track">
                      <div
                        className="am-crop-progress-fill"
                        style={{ width: `${crop.progress_percent}%` }}
                      />
                    </div>
                    <Link to="/crop-monitor" className="am-crop-link-btn">
                      View Details <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ width: '100%', padding: '28px 16px', textAlign: 'center', background: '#f8fafc', borderRadius: '12px' }}>
                <Sprout size={32} color="#15803d" style={{ marginBottom: '8px' }} />
                <h4 style={{ margin: '0 0 6px', fontSize: '14px', color: '#1e293b' }}>
                  No Active Crop Cycles on {currentFarm?.farm_name || 'this Farm'}
                </h4>
                <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#64748b' }}>
                  Add a crop cycle in Crop Monitor to track growth stages, weather alerts, and yield progress.
                </p>
                <Link to="/crop-monitor" className="am-crop-link-btn" style={{ display: 'inline-flex', width: 'auto', padding: '6px 14px' }}>
                  + Start Crop Cycle <ArrowRight size={12} style={{ marginLeft: '4px' }} />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Latest Mandi Prices Card */}
        <div className="am-section-card">
          <div className="am-card-header">
            <div className="am-card-header-left">
              <div className="am-card-icon-pill" style={{ background: '#dcfce7', color: '#15803d' }}>
                <Store size={20} />
              </div>
              <div className="am-card-title-group">
                <h3>Latest Mandi Prices</h3>
                <span>Real market rates (₹ / Quintal)</span>
              </div>
            </div>
            <Link to="/mandi" className="am-card-action-link">
              View All <ArrowRight size={13} />
            </Link>
          </div>

          <table className="am-mandi-table">
            <thead>
              <tr>
                <th>Commodity</th>
                <th>Market</th>
                <th>Price (₹ / Quintal)</th>
                <th>Change</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {mandiPrices.length > 0 ? (
                mandiPrices.map((row, idx) => (
                  <tr key={idx} onClick={() => navigate('/mandi')}>
                    <td>
                      <div className="am-commodity-cell">
                        <span className="am-commodity-emoji">{row.emoji}</span>
                        <span>{row.commodity}</span>
                      </div>
                    </td>
                    <td>{row.market}</td>
                    <td className="am-mandi-price-val">{row.price}</td>
                    <td>
                      <span
                        className={`am-change-tag ${
                          row.change_type === 'up'
                            ? 'am-change-up'
                            : row.change_type === 'down'
                            ? 'am-change-down'
                            : 'am-change-neutral'
                        }`}
                      >
                        {row.change}
                      </span>
                    </td>
                    <td>
                      <ChevronRight size={14} color="var(--am-text-muted)" />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                    No regional mandi rates available right now. Click View All for market search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* =====================================================================
          7. QUICK AI CHAT MODAL ("Chat with Agri Mitra")
          ===================================================================== */}
      {showChatModal && (
        <div className="am-chat-modal-backdrop" onClick={() => setShowChatModal(false)}>
          <div className="am-chat-modal-window" onClick={(e) => e.stopPropagation()}>
            <div className="am-chat-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AgriMitraMascotSVG size={32} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>Agri Mitra Assistant</h3>
                  <span style={{ fontSize: '11px', color: '#86efac' }}>● Online · Farm Context Active</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChatModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="am-chat-messages-box">
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={msg.sender === 'bot' ? 'am-chat-msg-bot' : 'am-chat-msg-user'}
                >
                  {msg.text}
                </div>
              ))}
              {chatLoading && (
                <div className="am-chat-msg-bot" style={{ fontStyle: 'italic', color: '#64748b' }}>
                  Agri Mitra is thinking...
                </div>
              )}
            </div>

            <form onSubmit={handleSendChat} className="am-chat-modal-input-bar">
              <input
                type="text"
                placeholder="Ask about crops, soil, pests, weather..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                autoFocus
              />
              <button type="submit" className="am-chat-send-btn" disabled={chatLoading}>
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}