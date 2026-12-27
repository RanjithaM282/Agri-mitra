import React from 'react';
import { AlertTriangle, BellRing, CloudSun, Droplets, Wheat } from 'lucide-react';

const ICONS = { weather: CloudSun, irrigation: Droplets, harvest: Wheat, sensor: AlertTriangle };

// Shows the rule-engine alerts returned by the dashboard API. Every alert is
// derived from real weather / sensor / calendar data and carries its "basis".
export default function AlertsPanel({ alerts = [] }) {
  const visible = (alerts || []).filter(Boolean);

  return (
    <div className="alerts-panel surface-card">
      <div className="card-heading">
        <div><span className="section-kicker">SMART ALERTS</span><h3>Farm alerts</h3></div>
        <BellRing size={20} className="card-icon" />
      </div>

      {visible.length === 0 ? (
        <div className="alerts-empty">
          <BellRing size={24} />
          <strong>No alerts right now</strong>
          <span>Alerts appear when real forecast, sensor or calendar data needs your attention.</span>
        </div>
      ) : (
        <div className="alerts-list">
          {visible.map((alert, index) => {
            const Icon = ICONS[alert.type] || AlertTriangle;
            return (
              <div key={index} className={`alert-item alert-${alert.severity || 'low'}`}>
                <div className="alert-top">
                  <Icon size={15} />
                  <span className="alert-severity">{alert.severity || 'low'}</span>
                </div>
                <strong className="alert-title">{alert.title}</strong>
                {alert.message && <p className="alert-message">{alert.message}</p>}
                {alert.basis && alert.basis.length > 0 && (
                  <div className="alert-basis">
                    {alert.basis.map((b, i) => <span key={i}>{b}</span>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}