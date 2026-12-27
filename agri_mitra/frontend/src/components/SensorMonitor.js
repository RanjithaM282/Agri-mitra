import React, { useEffect, useState } from 'react';
import { Activity, Droplets, Thermometer, Wifi, WifiOff } from 'lucide-react';
import api from '../services/api';

// Live Arduino sensor monitor. Shows the most recent DHT11 + soil-moisture
// reading pushed through the serial bridge. When there is no recent reading the
// card clearly shows "Waiting for Arduino input" instead of inventing values.
export default function SensorMonitor() {
  const [reading, setReading] = useState(null);
  const [arduinoStatus, setArduinoStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;

    function load() {
      Promise.all([
        api.get('/sensors/readings', { params: { limit: 1 } }),
        api.get('/sensors/status'),
      ])
        .then(([readingsResponse, statusResponse]) => {
          if (alive) {
            setReading(readingsResponse.data?.[0] || null);
            setArduinoStatus(statusResponse.data || null);
            setError('');
          }
        })
        .catch(() => { if (alive) setError('Could not reach the sensor service.'); })
        .finally(() => { if (alive) setLoading(false); });
    }

    load();
    // Poll every 5s so the card flips to Connected and shows live values
    // the moment the Arduino starts streaming — no page reload needed.
    const timer = setInterval(load, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  function timeAgo(iso) {
    if (!iso) return '—';
    const secs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (secs < 60) return `${secs}s ago`;
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });
  }

  // "connected" = real live serial link confirmed by backend (never assumed)
  // "fresh"     = the stored reading is recent (< 15 min)
  // Show as online only when the Arduino serial link is live AND has a recent reading.
  const arduinoConnected = arduinoStatus?.port_connected === true;
  const online = Boolean(
    arduinoStatus?.fresh === true && reading?.fresh === true
  );

  if (loading) {
    return (
      <div className="surface-card sensor-card">
        <div className="card-heading">
          <div><span className="section-kicker">LIVE SENSORS</span><h3>Farm sensors</h3></div>
          <Activity size={22} className="card-icon" />
        </div>
        <div className="sensor-loading"><span className="loading-dot" /> Connecting to sensors…</div>
      </div>
    );
  }

  return (
    <div className="surface-card sensor-card">
      <div className="card-heading">
        <div><span className="section-kicker">LIVE SENSORS</span><h3>Farm sensors</h3></div>
        <span className={`sensor-status ${online ? 'on' : arduinoConnected ? 'waiting' : 'off'}`}>
          {online
            ? <><Wifi size={13} /> 🟢 Arduino connected</>
            : arduinoConnected
              ? <><Wifi size={13} /> 🟡 Arduino connected — waiting for data</>
              : arduinoStatus
                ? <><WifiOff size={13} /> 🔴 Arduino not connected</>
                : <><WifiOff size={13} /> 🔴 Arduino status unavailable</>}
        </span>
      </div>

      {online && reading ? (
        <>
          <div className="sensor-readings">
            <div className="sensor-reading">
              <Thermometer size={17} />
              <small>Temperature</small>
              <strong>{reading.temperature != null ? `${reading.temperature}°C` : '—'}</strong>
            </div>
            <div className="sensor-reading">
              <Droplets size={17} />
              <small>Humidity</small>
              <strong>{reading.humidity != null ? `${reading.humidity}%` : '—'}</strong>
            </div>
            <div className="sensor-reading">
              <Droplets size={17} />
              <small>Soil moisture (raw)</small>
              <strong>{reading.soil_moisture != null ? `${reading.soil_moisture}%` : '—'}</strong>
            </div>
          </div>
          <p className="sensor-last">Last updated {timeAgo(reading.recorded_at)}</p>
        </>
      ) : (
        <div className="sensor-offline">
          <WifiOff size={32} />
          <strong>
            {arduinoConnected
              ? 'Arduino connected; waiting for sensor data'
              : arduinoStatus
                ? 'Arduino not connected'
                : 'Arduino connection status unavailable'}
          </strong>
          {reading && reading.recorded_at ? (
            <span className="sensor-last-saved">
              The last saved reading is from {formatDateTime(reading.recorded_at)},
              but the Arduino is not live now.
            </span>
          ) : (
            <span className="sensor-last-saved">No readings have been saved yet.</span>
          )}
          <span>
            Temperature, humidity and soil moisture can only be read from the
            connected Arduino — connect it to continue.
          </span>
          <div className="sensor-hint-box">
            <strong>🔌 To reconnect:</strong>
            <ol>
              <li>Close the Arduino IDE Serial Monitor (if open).</li>
              <li>Plug in the Arduino via USB.</li>
              <li>The backend will reconnect automatically within a few seconds.</li>
            </ol>
          </div>
        </div>
      )}
      {error && <p className="sensor-error">{error}</p>}
    </div>
  );
}
