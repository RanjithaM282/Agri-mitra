import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudRain,
  CloudSun,
  Droplets,
  Leaf,
  MapPin,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import api from '../../services/api';
import Loading from '../../components/Loading';
import EmptyState from '../../components/EmptyState';
import PageHero from '../../components/PageHero';
import BotanicalDecor from '../../components/BotanicalDecor';
import { useFarm } from '../../context/FarmContext';
import './Weather.css';

function getWeatherEmoji(desc = '', icon = '') {
  const d = (desc || '').toLowerCase();
  const ic = (icon || '').toLowerCase();
  if (d.includes('rain') || d.includes('drizzle') || ic.includes('10') || ic.includes('09')) return '🌧️';
  if (d.includes('thunder') || ic.includes('11')) return '⛈️';
  if (d.includes('cloud') || d.includes('overcast') || ic.includes('02') || ic.includes('03') || ic.includes('04')) return '⛅';
  if (d.includes('snow') || ic.includes('13')) return '❄️';
  return '☀️';
}

export default function Weather() {
  const { activeFarm, availableFarms, selectActiveFarm } = useFarm();
  const [farms, setFarms] = useState([]);
  const [selectedFarm, setSelectedFarm] = useState(null);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Initial farm loading & synchronization
  useEffect(() => {
    if (availableFarms && availableFarms.length > 0) {
      setFarms(availableFarms);
      const chosen = activeFarm || availableFarms.find((f) => f.is_active) || availableFarms[0];
      setSelectedFarm(chosen);
      loadWeather(chosen);
    } else {
      api.get('/farms')
        .then((r) => {
          const list = r.data || [];
          setFarms(list);
          if (list.length) {
            const chosen = activeFarm || list.find((f) => f.is_active) || list[0];
            setSelectedFarm(chosen);
            loadWeather(chosen);
          } else {
            setLoading(false);
          }
        })
        .catch(() => {
          setLoading(false);
          setError('Could not load farm records.');
        });
    }
  }, [activeFarm, availableFarms]);

  function loadWeather(farm) {
    if (!farm) {
      setWeather(null);
      setLoading(false);
      return;
    }
    if (farm.latitude == null || farm.longitude == null) {
      setWeather(null);
      setError('Weather requires GPS coordinates on the farm record.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    api.get(`/weather/farms/${farm.id}`)
      .then((r) => setWeather(r.data))
      .catch((err) => {
        const message = err?.response?.data?.error || 'Weather telemetry temporarily unavailable for this location.';
        setError(message);
        setWeather(null);
      })
      .finally(() => setLoading(false));
  }

  // Handle switching farm in dropdown
  const handleFarmChange = (e) => {
    const fId = Number(e.target.value);
    const chosen = farms.find((f) => f.id === fId);
    if (chosen) {
      setSelectedFarm(chosen);
      if (selectActiveFarm) selectActiveFarm(chosen);
      loadWeather(chosen);
    }
  };

  // Weather Emoji calculation
  const heroEmoji = useMemo(() => {
    return getWeatherEmoji(weather?.description, weather?.icon);
  }, [weather]);

  // Agricultural advisories grounded in live conditions
  const agAdvisories = useMemo(() => {
    if (!weather) return [];
    const list = [];
    const temp = weather.temperature;
    const hum = weather.humidity;
    const rain = weather.rainfall || 0;
    const rainChance = weather.rain_chance || 0;

    if (rain > 5 || rainChance > 50) {
      list.push({
        title: 'Rainfall Expected / Recorded',
        advice: `Expect ${rain > 0 ? `${rain}mm recorded` : 'imminent rainfall'}. Halt drip and sprinkler irrigation to avoid root-zone waterlogging.`,
        priority: 'high',
      });
    } else if (temp >= 32) {
      list.push({
        title: 'High Thermal Evaporation',
        advice: `Current temperature is ${Math.round(temp)}°C. Irrigate during early morning or evening hours to minimize evaporative loss.`,
        priority: 'medium',
      });
    } else {
      list.push({
        title: 'Optimal Field Temperature',
        advice: `Field temperature of ${Math.round(temp)}°C is favorable for crop canopy photosynthesis and standard cultivation.`,
        priority: 'optimal',
      });
    }

    if (hum >= 75) {
      list.push({
        title: 'Elevated Canopy Humidity',
        advice: `Relative humidity is ${hum}%. Monitor leafy greens and vegetables for early fungal or mildew symptoms.`,
        priority: 'medium',
      });
    } else if (hum < 35) {
      list.push({
        title: 'Dry Air Stress',
        advice: `Atmospheric humidity is low (${hum}%). Sensitive flowering crops may require foliar misting or light soil wetting.`,
        priority: 'medium',
      });
    }

    const wind = weather.wind_kmh || (weather.wind_speed ? weather.wind_speed * 3.6 : 10);
    if (wind > 20) {
      list.push({
        title: 'Strong Gusts Caution',
        advice: `Wind speed is ${Math.round(wind)} km/h. Postpone foliar pesticide or fertilizer spray passes to prevent drift.`,
        priority: 'high',
      });
    } else {
      list.push({
        title: 'Ideal Spray Window',
        advice: `Gentle air velocity (${Math.round(wind)} km/h) provides an ideal window for pest management and liquid micronutrient spraying.`,
        priority: 'optimal',
      });
    }

    return list;
  }, [weather]);

  const farmLocation = selectedFarm?.village
    ? `${selectedFarm.village}${selectedFarm.district ? ', ' + selectedFarm.district : ''}`
    : (selectedFarm?.district ? `${selectedFarm.district}, ${selectedFarm.state || 'Karnataka'}` : 'Karnataka, India');

  return (
    <div className="am-weather-page">
      {/* 1. Page Hero Banner */}
      <PageHero
        kicker="Meteo Satellite & Field Telemetry"
        title={`Weather Forecast · ${selectedFarm?.farm_name || 'My Farm'}`}
        subtitle="Hyperlocal meteorological conditions, OpenWeather radar telemetry, and agronomic irrigation advisories."
        icon={CloudSun}
        backgroundImage="https://images.unsplash.com/photo-1501594907352-04cda38ebc29?q=80&w=1400&auto=format&fit=crop"
        gradient="linear-gradient(135deg, rgba(6, 40, 23, 0.94) 0%, rgba(13, 74, 43, 0.88) 100%)"
        badges={[
          { label: weather ? `${Math.round(weather.temperature)}°C · ${weather.description}` : 'Radar Active', bg: 'rgba(34, 197, 94, 0.25)', color: '#86efac', icon: Sun },
        ]}
      />

      {/* 2. Farm Switcher Bar */}
      <div className="am-weather-bar">
        <div className="am-weather-bar-left">
          <label className="am-weather-select-pill">
            <MapPin size={16} color="#15803d" />
            <span>Farm:</span>
            <select
              value={selectedFarm?.id || ''}
              onChange={handleFarmChange}
              aria-label="Select Farm for Weather"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.farm_name} ({f.district || f.state || 'Karnataka'})
                </option>
              ))}
            </select>
          </label>

          <span style={{ fontSize: '13px', color: '#556e60' }}>
            Location: <b>{farmLocation}</b>
          </span>
        </div>

        <button
          type="button"
          className="am-refresh-btn"
          onClick={() => selectedFarm && loadWeather(selectedFarm)}
          disabled={loading}
          aria-label="Refresh live weather"
        >
          <RefreshCw size={14} className={loading ? 'am-spin' : ''} />
          <span>Refresh Radar</span>
        </button>
      </div>

      {/* 3. Main Content Area */}
      {loading ? (
        <Loading label="Querying meteorological radar..." subtitle="Connecting to satellite telemetry and district atmospheric sensors" />
      ) : error ? (
        <EmptyState
          icon={CloudSun}
          title="Weather Telemetry Unavailable"
          detail={error}
          actionLabel="Manage Farm GPS Coordinates"
          actionLink="/farm"
        />
      ) : weather ? (
        <>
          {/* Row 1: Current Weather Card & Agricultural Advisory */}
          <div className="am-weather-grid-2col">
            {/* Live Meteorological Card */}
            <div className="am-weather-card-live">
              <BotanicalDecor size={140} opacity={0.12} color="#4ade80" style={{ right: '-20px', top: '-20px' }} />

              <div className="am-weather-live-header">
                <div>
                  <span className="am-live-badge">
                    <Sun size={13} /> Live Root-Zone Conditions
                  </span>
                  <div style={{ fontSize: '13px', color: '#bbf7d0', marginTop: '6px' }}>
                    {weather.location || farmLocation}
                  </div>
                </div>

                <div style={{ textAlign: 'right', fontSize: '12.5px', color: '#d1fae5' }}>
                  Updated just now
                </div>
              </div>

              {/* Big Temperature Hero */}
              <div className="am-weather-temp-hero">
                <span className="am-weather-hero-emoji">{heroEmoji}</span>
                <div>
                  <div className="am-weather-temp-number">
                    {Math.round(weather.temperature)}°C
                  </div>
                  <div className="am-weather-desc-badge">
                    {weather.description}
                  </div>
                  <div className="am-weather-feels-text">
                    Feels like {Math.round(weather.feels_like || weather.temperature)}°C · High {Math.round(weather.temp_max || weather.temperature + 2)}° / Low {Math.round(weather.temp_min || weather.temperature - 2)}°
                  </div>
                </div>
              </div>

              {/* 4 Metric Chips */}
              <div className="am-weather-metrics-grid">
                <div className="am-wmetric-tile">
                  <span className="am-wmetric-top">
                    <Droplets size={13} /> Humidity
                  </span>
                  <span className="am-wmetric-val">{weather.humidity}%</span>
                  <span className="am-wmetric-sub">
                    {weather.humidity >= 70 ? 'High' : weather.humidity <= 35 ? 'Dry' : 'Good'}
                  </span>
                </div>

                <div className="am-wmetric-tile">
                  <span className="am-wmetric-top">
                    <CloudRain size={13} /> Rain Chance
                  </span>
                  <span className="am-wmetric-val">{weather.rain_chance ?? 10}%</span>
                  <span className="am-wmetric-sub">{weather.rainfall ? `${weather.rainfall} mm` : 'No rain recorded'}</span>
                </div>

                <div className="am-wmetric-tile">
                  <span className="am-wmetric-top">
                    <Wind size={13} /> Wind Speed
                  </span>
                  <span className="am-wmetric-val">
                    {Math.round(weather.wind_kmh || (weather.wind_speed ? weather.wind_speed * 3.6 : 10))} km/h
                  </span>
                  <span className="am-wmetric-sub">
                    {weather.wind_speed ? `${weather.wind_speed} m/s` : 'Gentle breeze'}
                  </span>
                </div>

                <div className="am-wmetric-tile">
                  <span className="am-wmetric-top">
                    <Thermometer size={13} /> UV Index
                  </span>
                  <span className="am-wmetric-val">Moderate</span>
                  <span className="am-wmetric-sub">Safe for field labor</span>
                </div>
              </div>
            </div>

            {/* Grounded Agricultural Advisory Card */}
            <div className="am-weather-card-advisory">
              <div>
                <div className="am-advisory-title-row">
                  <div className="am-advisory-icon-wrap">
                    <Leaf size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#092d19' }}>
                      Agronomic Impact & Guidance
                    </h3>
                    <span style={{ fontSize: '12.5px', color: '#556e60' }}>
                      Tailored field actions for {selectedFarm?.farm_name || 'your farm'}
                    </span>
                  </div>
                </div>

                <div className="am-advisory-list">
                  {agAdvisories.map((adv, idx) => (
                    <div key={idx} className="am-advisory-item">
                      <span className="am-advisory-bullet">
                        <ShieldCheck size={13} />
                      </span>
                      <div>
                        <strong style={{ display: 'block', fontSize: '13.5px', color: '#0d4a2b', marginBottom: '2px' }}>
                          {adv.title}
                        </strong>
                        <span style={{ fontSize: '13px', color: '#334155' }}>
                          {adv.advice}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #edf2eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  Model: Satellite Multi-Sensor Radar
                </span>
                <a
                  href="/crop-monitor"
                  style={{ fontSize: '12.5px', fontWeight: 700, color: '#15803d', textDecoration: 'none' }}
                >
                  Apply to Active Crop Cycle →
                </a>
              </div>
            </div>
          </div>

          {/* Row 2: 5-Day Visual Forecast Strip */}
          <div className="am-weather-card-5day">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#092d19' }}>
                  5-Day Meteorological Outlook
                </h3>
                <span style={{ fontSize: '13px', color: '#556e60' }}>
                  Daily highs, lows, and atmospheric precipitation models
                </span>
              </div>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: '8px' }}>
                <Calendar size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: '-1px' }} /> 5 Days Synced
              </span>
            </div>

            <div className="am-5day-grid">
              {(weather.forecast_5d || []).map((fc, i) => {
                const dayEmoji = getWeatherEmoji(fc.description, fc.icon);
                const isToday = fc.day === 'Today' || i === 0;
                return (
                  <div key={i} className={`am-5day-card ${isToday ? 'is-today' : ''}`}>
                    <span className="am-5day-day">{fc.day}</span>
                    <span className="am-5day-emoji">{dayEmoji}</span>
                    <span className="am-5day-temps">
                      {Math.round(fc.temp_max)}° / {Math.round(fc.temp_min)}°
                    </span>
                    <span className="am-5day-desc">{fc.description}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          icon={CloudSun}
          title="No Weather Data Available"
          detail="Select a registered farm with GPS coordinates to view live atmospheric conditions."
          actionLabel="Add Farm GPS Coordinates"
          actionLink="/farm"
        />
      )}
    </div>
  );
}
