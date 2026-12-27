import React from 'react';
import { Droplets, FlaskConical, AlertCircle } from 'lucide-react';

export default function SoilHealthCard({ soilData = null }) {
  if (!soilData || Object.keys(soilData).length === 0) {
    return (
      <div className="soil-health-card soil-empty">
        <AlertCircle size={32} />
        <p>No soil data available</p>
        <span className="empty-hint">Soil health data will appear once you enter soil information</span>
      </div>
    );
  }

  const {
    nitrogen,
    phosphorus,
    potassium,
    ph,
    moisture
  } = soilData;

  const getProgressColor = (value, max) => {
    if (!value) return '#8a9e92';
    const percentage = (value / max) * 100;
    if (percentage < 30) return '#ef4444';
    if (percentage < 60) return '#f59e0b';
    return '#10b981';
  };

  const getProgressWidth = (value, max) => {
    if (!value) return 0;
    return Math.min((value / max) * 100, 100);
  };

  return (
    <div className="soil-health-card">
      <div className="card-header">
        <span className="section-kicker">FIELD HEALTH</span>
        <h3>Soil Health</h3>
      </div>

      <div className="soil-metrics">
        <SoilMetric
          label="N Level"
          value={nitrogen}
          unit="ppm"
          max={140}
          color={getProgressColor(nitrogen, 140)}
          width={getProgressWidth(nitrogen, 140)}
          icon={<FlaskConical size={14} />}
        />
        <SoilMetric
          label="P Level"
          value={phosphorus}
          unit="ppm"
          max={145}
          color={getProgressColor(phosphorus, 145)}
          width={getProgressWidth(phosphorus, 145)}
          icon={<FlaskConical size={14} />}
        />
        <SoilMetric
          label="K Level"
          value={potassium}
          unit="ppm"
          max={205}
          color={getProgressColor(potassium, 205)}
          width={getProgressWidth(potassium, 205)}
          icon={<FlaskConical size={14} />}
        />
      </div>

      <div className="soil-additional">
        <div className="soil-additional-item">
          <Droplets size={14} />
          <span className="additional-label">pH Level</span>
          <span className="additional-value">{ph || '--'}</span>
        </div>
        <div className="soil-additional-item">
          <Droplets size={14} />
          <span className="additional-label">Moisture</span>
          <span className="additional-value">{moisture ? `${moisture}%` : '--'}</span>
        </div>
      </div>

      <div className="soil-status">
        <span className={`status-indicator ${moisture && moisture >= 30 ? 'good' : 'warning'}`}>
          {moisture && moisture >= 30 ? '✓' : '⚠'}
        </span>
        <span className="status-text">
          {moisture && moisture >= 30 ? 'Moisture level optimal' : 'Review moisture level'}
        </span>
      </div>
    </div>
  );
}

function SoilMetric({ label, value, unit, max, color, width, icon }) {
  return (
    <div className="soil-metric">
      <div className="metric-header">
        <span className="metric-icon">{icon}</span>
        <span className="metric-label">{label}</span>
        <span className="metric-value">{value ? `${value} ${unit}` : '--'}</span>
      </div>
      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${width}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
