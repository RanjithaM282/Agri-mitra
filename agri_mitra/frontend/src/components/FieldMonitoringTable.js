import React from 'react';
import { AlertCircle } from 'lucide-react';

export default function FieldMonitoringTable({ fields = null }) {
  if (!fields || fields.length === 0) {
    return (
      <div className="field-monitoring-table field-empty">
        <AlertCircle size={32} />
        <p>No field monitoring data available</p>
        <span className="empty-hint">Field data will appear once you have active crop cycles</span>
      </div>
    );
  }

  const getStatusClass = (status) => {
    switch (status?.toLowerCase()) {
      case 'healthy':
        return 'status-healthy';
      case 'needs attention':
        return 'status-warning';
      case 'critical':
        return 'status-critical';
      default:
        return 'status-unknown';
    }
  };

  return (
    <div className="field-monitoring-table">
      <div className="card-header">
        <span className="section-kicker">FIELD MONITORING</span>
        <h3>Field Monitoring Overview</h3>
      </div>

      <div className="table-container">
        <table className="monitoring-table">
          <thead>
            <tr>
              <th>Field Zone</th>
              <th>Crop Type</th>
              <th>Status</th>
              <th>Soil Moisture</th>
              <th>Temp.</th>
              <th>Growth Stage</th>
            </tr>
          </thead>
          <tbody>
            {fields.map(field => (
              <tr key={field.id}>
                <td className="zone-cell">{field.zone || field.name}</td>
                <td className="crop-cell">{field.crop || field.crop_name}</td>
                <td className="status-cell">
                  <span className={`status-badge ${getStatusClass(field.status)}`}>
                    {field.status || 'Unknown'}
                  </span>
                </td>
                <td className="metric-cell">{field.soilMoisture || field.soil_moisture ? `${field.soilMoisture || field.soil_moisture}%` : '--'}</td>
                <td className="metric-cell">{field.temp || field.temperature ? `${field.temp || field.temperature}°C` : '--'}</td>
                <td className="stage-cell">{field.growthStage || field.growth_stage || '--'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
