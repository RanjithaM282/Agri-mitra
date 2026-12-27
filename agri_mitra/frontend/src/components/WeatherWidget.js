import React from 'react';
import { CloudSun, Droplets, Wind, Thermometer, Cloud, CloudRain, AlertCircle } from 'lucide-react';

export default function WeatherWidget({ weather = null }) {
  if (!weather) {
    return (
      <div className="weather-widget weather-empty">
        <AlertCircle size={32} />
        <p>No weather data available</p>
        <span className="empty-hint">Weather will appear once you create a farm with location</span>
      </div>
    );
  }

  const {
    temperature,
    humidity,
    rainfall,
    rainfall_basis,
    rainfall_current,
    wind_speed,
    description,
    location,
    city,
    farm_name,
    forecast = []
  } = weather;

  const tomorrow = forecast.find((day) => day.day === 'Tomorrow') || null;
  const today = forecast.find((day) => day.day === 'Today') || null;

  return (
    <div className="weather-widget">
      <div className="weather-header">
        <div className="weather-location">
          <span className="weather-temp-large">{temperature}°</span>
          <span className="weather-location-text">
            {location || 'Your Farm'}
            {city && city !== location && (
              <small className="weather-city">· {city}</small>
            )}
          </span>
        </div>
        <div className="weather-time">
          {description || 'Loading...'}
        </div>
      </div>

      <div className="weather-metrics">
        <div className="weather-metric">
          <Droplets size={16} />
          <span className="metric-label">Humidity</span>
          <span className="metric-value">{humidity}%</span>
        </div>
        <div className="weather-metric">
          <Thermometer size={16} />
          <span className="metric-label">Rain</span>
          <span className="metric-value" title={rainfall_basis === 'seasonal_estimate'
            ? `Seasonal estimate — current measured rain was ${rainfall_current ?? 0} mm`
            : 'Rainfall measured in the last 1–3 hours'}>
            {rainfall}mm{rainfall_basis === 'seasonal_estimate' ? ' · est.' : ''}
          </span>
        </div>
        <div className="weather-metric">
          <Wind size={16} />
          <span className="metric-label">Wind</span>
          <span className="metric-value">{wind_speed}m/s</span>
        </div>
      </div>

      {/* Tomorrow / rain callout — from the weather API, not guessed */}
      {tomorrow ? (
        <div className={`weather-tomorrow ${tomorrow.rain_expected || (tomorrow.rain_probability || 0) >= 50 ? 'rain' : ''}`}>
          <CloudRain size={15} />
          <span>
            <strong>{tomorrow.rain_expected ? 'Rain expected' : 'Weather OK'} tomorrow</strong>
            <small>Rain probability {tomorrow.rain_probability ?? '--'}% · {tomorrow.temp_min}–{tomorrow.temp_max}°C</small>
          </span>
        </div>
      ) : today ? (
        <div className="weather-tomorrow">
          <Cloud size={15} />
          <span>
            <strong>{today.description || 'Today'}</strong>
            <small>{today.temp_min}–{today.temp_max}°C · rain {today.rain_probability ?? '--'}%</small>
          </span>
        </div>
      ) : null}

      {forecast.length > 0 && (
        <div className="weather-forecast">
          <div className="forecast-label">5-day forecast</div>
          <div className="forecast-days">
            {forecast.slice(0, 5).map((day, index) => (
              <div key={index} className="forecast-day" title={day.description || day.day}>
                <span className="forecast-day-name">{day.day}</span>
                <div className="forecast-icon">
                  {day.rain_expected || (day.rain_probability || 0) >= 50
                    ? <CloudRain size={20} />
                    : <CloudSun size={20} />}
                </div>
                <span className="forecast-temp">{day.temp_max}°</span>
                {day.rain_probability > 0 && (
                  <small className="forecast-rain">{day.rain_probability}%</small>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
